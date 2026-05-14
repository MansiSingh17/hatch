import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { query } from "../db/pool.js";
import { COOKIE_NAME, getSessionUser } from "../auth/session.js";

async function requireUser(req: { cookies: Record<string, string | undefined> }) {
  const sid = req.cookies[COOKIE_NAME];
  if (!sid) return null;
  return getSessionUser(sid);
}

export async function documentRoutes(app: FastifyInstance) {
  app.get("/documents", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const res = await query(
      `SELECT id, title, owner_id, created_at, updated_at
         FROM documents
        WHERE owner_id = $1
           OR id IN (SELECT document_id FROM document_members WHERE user_id = $1)
        ORDER BY updated_at DESC`,
      [user.id],
    );
    return { documents: res.rows };
  });

  app.post("/documents", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const body = z.object({ title: z.string().min(1).max(120).optional() }).parse(req.body ?? {});
    const res = await query<{ id: string }>(
      "INSERT INTO documents (title, owner_id) VALUES ($1, $2) RETURNING id, title, owner_id, created_at, updated_at",
      [body.title ?? "Untitled", user.id],
    );
    return { document: res.rows[0] };
  });

  app.get<{ Params: { id: string } }>("/documents/:id", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const res = await query(
      `SELECT d.id, d.title, d.owner_id, d.created_at, d.updated_at
         FROM documents d
        WHERE d.id = $1
          AND (d.owner_id = $2
               OR EXISTS (SELECT 1 FROM document_members
                          WHERE document_id = d.id AND user_id = $2))`,
      [req.params.id, user.id],
    );
    if (res.rows.length === 0) return reply.code(404).send({ error: "not_found" });
    return { document: res.rows[0] };
  });

  // Rename. Owner only.
  app.patch<{ Params: { id: string } }>("/documents/:id", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const body = z.object({ title: z.string().min(1).max(120) }).parse(req.body);
    const res = await query(
      `UPDATE documents SET title = $1, updated_at = now()
        WHERE id = $2 AND owner_id = $3
        RETURNING id, title, owner_id, created_at, updated_at`,
      [body.title, req.params.id, user.id],
    );
    if (res.rows.length === 0) return reply.code(403).send({ error: "forbidden" });
    return { document: res.rows[0] };
  });

  // Delete. Owner only. Cascade handles members, ops, snapshots, share tokens.
  app.delete<{ Params: { id: string } }>("/documents/:id", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    const res = await query(
      "DELETE FROM documents WHERE id = $1 AND owner_id = $2 RETURNING id",
      [req.params.id, user.id],
    );
    if (res.rows.length === 0) return reply.code(403).send({ error: "forbidden" });
    return { deleted: res.rows[0].id };
  });
}
