// WebSocket entry point.
//
// Connection auth has two modes:
//
//   1. Authenticated (cookie present): user must be document owner or member.
//      Can edit.
//
//   2. Anonymous (no cookie, but ?token=<viewToken> query string): token
//      must exist, not be expired, and match the requested document.
//      Server invents a guest identity (id, name, color). Cannot edit;
//      ops sent are silently dropped. Cursor presence is broadcast normally
//      so others see the guest on the board.
//
// We hold a soft cap of 50 clients per room as a sanity guard.

import type { IncomingMessage } from "node:http";
import crypto from "node:crypto";
import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import type { ClientMsg, ServerMsg } from "@whiteboard/shared";
import { PROTOCOL_VERSION } from "@whiteboard/shared";
import { getRoom } from "../crdt/room.js";
import { COOKIE_NAME, getSessionUser } from "../auth/session.js";
import { presenceKey, PRESENCE_TTL_SECONDS, redis, redisSub } from "../db/redis.js";
import { query } from "../db/pool.js";

const MAX_CLIENTS_PER_ROOM = 50;

const GUEST_NAMES = [
  "Curious Otter", "Bright Finch", "Quiet Lynx", "Bold Falcon",
  "Sunny Heron", "Calm Beaver", "Quick Hare", "Wise Owl",
];
const GUEST_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#a855f7", "#ec4899",
];

interface Identity {
  id: string;
  name: string;
  color: string;
  canEdit: boolean;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k) out[k] = decodeURIComponent(rest.join("="));
  }
  return out;
}

async function resolveIdentity(
  authedUserId: string | null,
  docId: string,
  viewToken: string | null,
): Promise<{ ok: true; identity: Identity } | { ok: false; code: number; reason: string }> {
  if (authedUserId) {
    // Member or owner check.
    const access = await query(
      `SELECT 1 FROM documents d
        WHERE d.id = $1
          AND (d.owner_id = $2
               OR EXISTS (SELECT 1 FROM document_members
                          WHERE document_id = d.id AND user_id = $2))`,
      [docId, authedUserId],
    );
    if (access.rows.length === 0) {
      return { ok: false, code: 4403, reason: "forbidden" };
    }
    // We already validated the cookie upstream; refetch the user record
    // to get name/color for presence.
    const u = await query<{ id: string; name: string; color: string }>(
      "SELECT id, name, color FROM users WHERE id = $1",
      [authedUserId],
    );
    if (u.rows.length === 0) return { ok: false, code: 4401, reason: "no_session" };
    return {
      ok: true,
      identity: { id: u.rows[0].id, name: u.rows[0].name, color: u.rows[0].color, canEdit: true },
    };
  }

  if (viewToken) {
    const t = await query<{ document_id: string; role: string; expires_at: string | null }>(
      "SELECT document_id, role, expires_at FROM document_share_tokens WHERE token = $1",
      [viewToken],
    );
    if (t.rows.length === 0) return { ok: false, code: 4403, reason: "invalid_token" };
    const row = t.rows[0];
    if (row.document_id !== docId) {
      return { ok: false, code: 4403, reason: "token_doc_mismatch" };
    }
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      return { ok: false, code: 4403, reason: "token_expired" };
    }
    return {
      ok: true,
      identity: {
        id: "guest_" + crypto.randomUUID(),
        name: GUEST_NAMES[Math.floor(Math.random() * GUEST_NAMES.length)],
        color: GUEST_COLORS[Math.floor(Math.random() * GUEST_COLORS.length)],
        // Anonymous: never canEdit, regardless of token role. The "editor"
        // role on a token requires the user to sign in and use /join/<token>.
        canEdit: false,
      },
    };
  }

  return { ok: false, code: 4401, reason: "unauthorized" };
}

export function attachWebSocket(server: import("node:http").Server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  redisSub.on("message", async (channel, raw) => {
    const m = channel.match(/^doc:([^:]+):ops$/);
    if (!m) return;
    const docId = m[1];
    const room = await getRoom(docId);
    try {
      const { op, from } = JSON.parse(raw);
      const r = room.doc.apply(op);
      if (r.applied) room.broadcast({ t: "op", op, from }, from);
    } catch (err) {
      console.error("redis fanin parse", err);
    }
  });

  wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url ?? "/", "http://x");
    const docId = url.searchParams.get("doc");
    if (!docId) {
      ws.close(4400, "missing_doc");
      return;
    }
    const viewToken = url.searchParams.get("token");

    // Resolve auth: cookie first, fall back to view token.
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[COOKIE_NAME];
    const authedUser = sid ? await getSessionUser(sid) : null;

    const identityResult = await resolveIdentity(authedUser?.id ?? null, docId, viewToken);
    if (!identityResult.ok) {
      ws.close(identityResult.code, identityResult.reason);
      return;
    }
    const identity = identityResult.identity;

    let room;
    try {
      room = await getRoom(docId);
    } catch (err) {
      console.error("getRoom failed", err);
      ws.close(4500, "room_load_failed");
      return;
    }

    if (room.clients.size >= MAX_CLIENTS_PER_ROOM) {
      ws.close(4429, "room_full");
      return;
    }

    const client = { ws, userId: identity.id };
    room.clients.add(client);

    const send = (msg: ServerMsg) => {
      try {
        ws.send(JSON.stringify(msg));
      } catch {
        /* ignore */
      }
    };

    send({
      t: "welcome",
      userId: identity.id,
      snapshot: { shapes: room.doc.snapshot(), clock: Date.now() },
    });

    async function writePresence(
      cursor: { x: number; y: number } | null,
      selection: string[],
    ) {
      const presence = {
        userId: identity.id,
        name: identity.name,
        color: identity.color,
        cursor,
        selection,
        lastSeen: Date.now(),
      };
      await redis.set(
        presenceKey(docId!, identity.id),
        JSON.stringify(presence),
        "EX",
        PRESENCE_TTL_SECONDS,
      );
      room.broadcast({ t: "presence", presence }, identity.id);
    }

    ws.on("message", async (data) => {
      let msg: ClientMsg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      switch (msg.t) {
        case "hello":
          if (msg.v !== PROTOCOL_VERSION) {
            send({ t: "error", code: "protocol_mismatch", message: "version" });
            ws.close(4426, "protocol_mismatch");
          }
          return;
        case "ping":
          send({ t: "pong" });
          return;
        case "op": {
          // Anonymous viewers are silently ignored on op messages.
          if (!identity.canEdit) return;
          const op = msg.op;
          const hlc =
            "hlc" in op
              ? op.hlc
              : Object.values(op.patch ?? {})[0]?.hlc ?? `${Date.now()}:0:${identity.id}`;
          await room.applyAndPersist(op, identity.id, hlc);
          room.broadcast({ t: "op", op, from: identity.id }, identity.id);
          return;
        }
        case "presence":
          await writePresence(msg.cursor, msg.selection);
          return;
      }
    });

    ws.on("close", async () => {
      room.clients.delete(client);
      await redis.del(presenceKey(docId, identity.id));
      room.broadcast({ t: "presence_leave", userId: identity.id });
    });

    ws.on("error", (err) => {
      console.error("ws error", err);
    });
  });

  return wss;
}
