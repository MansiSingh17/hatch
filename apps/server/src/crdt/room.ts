// In-memory map of doc rooms.
//
// Each room holds:
//   - a Document (CRDT state)
//   - the set of connected WebSocket clients
//   - a debounced snapshot writer
//
// Cross-instance sync: every op gets published to a Redis channel
// for the room. Other server instances subscribe and apply the op
// to their in-memory copy. This is the bare-minimum approach; for
// production you'd add idempotency keys and a fencing token.

import type { WebSocket } from "ws";
import { Document } from "./document.js";
import { query } from "../db/pool.js";
import { redis, redisSub, presenceChannel } from "../db/redis.js";
import type { Op, ServerMsg, Shape } from "@whiteboard/shared";

interface Client {
  ws: WebSocket;
  userId: string;
}

export class Room {
  docId: string;
  doc: Document;
  clients = new Set<Client>();
  private snapshotTimer: NodeJS.Timeout | null = null;
  private opsSinceSnapshot = 0;

  constructor(docId: string, doc: Document) {
    this.docId = docId;
    this.doc = doc;
  }

  broadcast(msg: ServerMsg, exceptUserId?: string) {
    const data = JSON.stringify(msg);
    for (const c of this.clients) {
      if (exceptUserId && c.userId === exceptUserId) continue;
      try {
        c.ws.send(data);
      } catch {
        // Connection probably gone; cleanup happens on close.
      }
    }
  }

  async applyAndPersist(op: Op, actorId: string, hlc: string) {
    const result = this.doc.apply(op);
    if (!result.applied || !result.effect) return null;

    // Persist to op log. We do this on every applied op; fine at our scale.
    await query(
      "INSERT INTO document_ops (document_id, actor_id, hlc, op) VALUES ($1, $2, $3, $4)",
      [this.docId, actorId, hlc, result.effect],
    );

    // Fan out to other server instances.
    await redis.publish(`doc:${this.docId}:ops`, JSON.stringify({ op: result.effect, from: actorId }));

    this.opsSinceSnapshot += 1;
    if (this.opsSinceSnapshot >= 50) this.scheduleSnapshot();

    return result.effect;
  }

  private scheduleSnapshot() {
    if (this.snapshotTimer) return;
    this.snapshotTimer = setTimeout(async () => {
      this.snapshotTimer = null;
      const shapes = this.doc.snapshot();
      const version = Date.now();
      try {
        await query(
          "INSERT INTO document_snapshots (document_id, version, data) VALUES ($1, $2, $3)",
          [this.docId, version, JSON.stringify({ shapes })],
        );
        await query("UPDATE documents SET updated_at = now() WHERE id = $1", [this.docId]);
        this.opsSinceSnapshot = 0;
      } catch (err) {
        console.error("snapshot failed", err);
      }
    }, 2000);
  }
}

const rooms = new Map<string, Room>();

export async function getRoom(docId: string): Promise<Room> {
  const existing = rooms.get(docId);
  if (existing) return existing;

  // Load latest snapshot, then replay ops since.
  const snapRes = await query<{ data: { shapes: Shape[] }; version: string }>(
    "SELECT data, version FROM document_snapshots WHERE document_id = $1 ORDER BY version DESC LIMIT 1",
    [docId],
  );

  let doc: Document;
  if (snapRes.rows.length > 0) {
    doc = Document.fromSnapshot(snapRes.rows[0].data.shapes, "0:0:bootstrap");
  } else {
    doc = new Document();
  }

  const opsRes = await query<{ op: Op }>(
    "SELECT op FROM document_ops WHERE document_id = $1 ORDER BY seq ASC",
    [docId],
  );
  for (const row of opsRes.rows) doc.apply(row.op);

  const room = new Room(docId, doc);
  rooms.set(docId, room);

  // Subscribe for cross-instance fan-in.
  await redisSub.subscribe(`doc:${docId}:ops`);
  // (We attach one global message handler in index.ts to avoid leaks.)

  return room;
}

export function getAllRooms(): Map<string, Room> {
  return rooms;
}
