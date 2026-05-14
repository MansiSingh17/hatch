import type { FastifyInstance } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import { query } from "../db/pool.js";
import { COOKIE_NAME, getSessionUser } from "../auth/session.js";

async function requireUser(req: { cookies: Record<string, string | undefined> }) {
  const sid = req.cookies[COOKIE_NAME];
  if (!sid) return null;
  return getSessionUser(sid);
}

async function isOwner(docId: string, userId: string): Promise<boolean> {
  const r = await query<{ owner_id: string }>(
    "SELECT owner_id FROM documents WHERE id = $1",
    [docId],
  );
  return r.rows[0]?.owner_id === userId;
}

export async function sharingRoutes(app: FastifyInstance) {
  // Invite a user by email. They must already have an account.
  app.post<{ Params: { id: string } }>("/documents/:id/invite", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    if (!(await isOwner(req.params.id, user.id))) {
      return reply.code(403).send({ error: "forbidden" });
    }
    const body = z.object({ email: z.string().email() }).parse(req.body);
    const u = await query<{ id: string; email: string; name: string; color: string }>(
      "SELECT id, email, name, color FROM users WHERE email = $1",
      [body.email.toLowerCase()],
    );
    if (u.rows.length === 0) return reply.code(404).send({ error: "user_not_found" });
    if (u.rows[0].id === user.id) return reply.code(400).send({ error: "cant_invite_self" });
    await query(
      "INSERT INTO document_members (document_id, user_id, role) VALUES ($1, $2, 'editor') ON CONFLICT DO NOTHING",
      [req.params.id, u.rows[0].id],
    );
    return { member: u.rows[0] };
  });

  // Owner mints a share token. Anyone signed in with the URL can join.
  app.post<{ Params: { id: string } }>("/documents/:id/share-token", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    if (!(await isOwner(req.params.id, user.id))) {
      return reply.code(403).send({ error: "forbidden" });
    }
    const body = z
      .object({
        expires_in_days: z.number().int().min(1).max(365).optional(),
        role: z.enum(["viewer", "editor"]).optional(),
      })
      .parse(req.body ?? {});
    const days = body.expires_in_days ?? 7;
    const role = body.role ?? "editor";
    const token = crypto.randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    await query(
      "INSERT INTO document_share_tokens (token, document_id, role, created_by, expires_at) VALUES ($1, $2, $3, $4, $5)",
      [token, req.params.id, role, user.id, expires],
    );
    return { token, role, expires_at: expires.toISOString() };
  });

  // Use a token to join.
  app.post<{ Params: { token: string } }>("/documents/join/:token", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const t = await query<{ document_id: string; role: "viewer" | "editor"; expires_at: string | null }>(
      "SELECT document_id, role, expires_at FROM document_share_tokens WHERE token = $1",
      [req.params.token],
    );
    if (t.rows.length === 0) return reply.code(404).send({ error: "invalid_token" });
    const row = t.rows[0];
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      return reply.code(410).send({ error: "expired" });
    }
    await query(
      "INSERT INTO document_members (document_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
      [row.document_id, user.id, row.role],
    );
    return { document_id: row.document_id };
  });

  // List members + owner. Any member can see.

  // Resolve a share token to a document id and role. Public (no auth).
  // Used by the viewer page to map /v/:token to a document.
  app.get<{ Params: { token: string } }>("/share-tokens/:token", async (req, reply) => {
    const r = await query<{ document_id: string; role: string; expires_at: string | null }>(
      "SELECT document_id, role, expires_at FROM document_share_tokens WHERE token = $1",
      [req.params.token],
    );
    if (r.rows.length === 0) return reply.code(404).send({ error: "invalid_token" });
    const row = r.rows[0];
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      return reply.code(410).send({ error: "expired" });
    }
    return { documentId: row.document_id, role: row.role };
  });

  app.get<{ Params: { id: string } }>("/documents/:id/members", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const access = await query(
      `SELECT 1 FROM documents d
        WHERE d.id = $1
          AND (d.owner_id = $2
               OR EXISTS (SELECT 1 FROM document_members
                          WHERE document_id = d.id AND user_id = $2))`,
      [req.params.id, user.id],
    );
    if (access.rows.length === 0) return reply.code(403).send({ error: "forbidden" });
    const members = await query(
      `SELECT u.id, u.email, u.name, u.color, dm.role
         FROM document_members dm
         JOIN users u ON u.id = dm.user_id
        WHERE dm.document_id = $1
        UNION
       SELECT u.id, u.email, u.name, u.color, 'owner' as role
         FROM documents d
         JOIN users u ON u.id = d.owner_id
        WHERE d.id = $1`,
      [req.params.id],
    );
    return { members: members.rows };
  });
}
