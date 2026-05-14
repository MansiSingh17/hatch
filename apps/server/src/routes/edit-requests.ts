// Edit-access requests.
//
// Anonymous viewers can sign in and request edit access to a document.
// The owner sees a list of pending requests and can approve (which adds
// the user to document_members) or deny (which deletes the request row).

import type { FastifyInstance } from "fastify";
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

export async function editRequestsRoutes(app: FastifyInstance) {
  // Authenticated user asks for edit access.
  app.post<{ Params: { id: string } }>("/documents/:id/request-edit", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });

    const doc = await query<{ id: string; owner_id: string }>(
      "SELECT id, owner_id FROM documents WHERE id = $1",
      [req.params.id],
    );
    if (doc.rows.length === 0) return reply.code(404).send({ error: "not_found" });
    if (doc.rows[0].owner_id === user.id) {
      return reply.code(400).send({ error: "owner_already_has_access" });
    }
    const member = await query(
      "SELECT 1 FROM document_members WHERE document_id = $1 AND user_id = $2",
      [req.params.id, user.id],
    );
    if (member.rows.length > 0) {
      return reply.code(400).send({ error: "already_member" });
    }

    await query(
      `INSERT INTO edit_requests (document_id, user_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [req.params.id, user.id],
    );
    return { ok: true };
  });

  // Owner lists pending requests.
  app.get<{ Params: { id: string } }>("/documents/:id/edit-requests", async (req, reply) => {
    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });
    if (!(await isOwner(req.params.id, user.id))) {
      return reply.code(403).send({ error: "forbidden" });
    }
    const r = await query(
      `SELECT u.id, u.email, u.name, u.color, er.created_at
         FROM edit_requests er JOIN users u ON u.id = er.user_id
        WHERE er.document_id = $1
        ORDER BY er.created_at DESC`,
      [req.params.id],
    );
    return { requests: r.rows };
  });

  // Owner approves a request -> user becomes an editor member.
  app.post<{ Params: { id: string; userId: string } }>(
    "/documents/:id/edit-requests/:userId/approve",
    async (req, reply) => {
      const user = await requireUser(req);
      if (!user) return reply.code(401).send({ error: "no_session" });
      if (!(await isOwner(req.params.id, user.id))) {
        return reply.code(403).send({ error: "forbidden" });
      }
      await query(
        `INSERT INTO document_members (document_id, user_id, role)
         VALUES ($1, $2, 'editor') ON CONFLICT DO NOTHING`,
        [req.params.id, req.params.userId],
      );
      await query(
        "DELETE FROM edit_requests WHERE document_id = $1 AND user_id = $2",
        [req.params.id, req.params.userId],
      );
      return { ok: true };
    },
  );

  // Owner denies a request -> just delete the row.
  app.post<{ Params: { id: string; userId: string } }>(
    "/documents/:id/edit-requests/:userId/deny",
    async (req, reply) => {
      const user = await requireUser(req);
      if (!user) return reply.code(401).send({ error: "no_session" });
      if (!(await isOwner(req.params.id, user.id))) {
        return reply.code(403).send({ error: "forbidden" });
      }
      await query(
        "DELETE FROM edit_requests WHERE document_id = $1 AND user_id = $2",
        [req.params.id, req.params.userId],
      );
      return { ok: true };
    },
  );
}
