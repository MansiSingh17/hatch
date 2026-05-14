import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  COOKIE_NAME,
  COOKIE_MAX_AGE_SEC,
  createSession,
  destroySession,
  getSessionUser,
  login,
  register,
} from "../auth/session.js";

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (req, reply) => {
    const body = z
      .object({ email: z.string().email(), name: z.string().min(1).max(60), password: z.string().min(8) })
      .parse(req.body);
    try {
      const user = await register(body.email, body.name, body.password);
      const sessionId = await createSession(user.id);
      reply.setCookie(COOKIE_NAME, sessionId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: COOKIE_MAX_AGE_SEC,
      });
      return { user };
    } catch (err: unknown) {
      if (err && typeof err === "object" && "code" in err && err.code === "23505") {
        return reply.code(409).send({ error: "email_taken" });
      }
      throw err;
    }
  });

  app.post("/auth/login", async (req, reply) => {
    const body = z.object({ email: z.string().email(), password: z.string() }).parse(req.body);
    const user = await login(body.email, body.password);
    if (!user) return reply.code(401).send({ error: "invalid_credentials" });
    const sessionId = await createSession(user.id);
    reply.setCookie(COOKIE_NAME, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: COOKIE_MAX_AGE_SEC,
    });
    return { user };
  });

  app.post("/auth/logout", async (req, reply) => {
    const sid = req.cookies[COOKIE_NAME];
    if (sid) await destroySession(sid);
    reply.clearCookie(COOKIE_NAME, { path: "/" });
    return { ok: true };
  });

  app.get("/auth/me", async (req, reply) => {
    const sid = req.cookies[COOKIE_NAME];
    if (!sid) return reply.code(401).send({ error: "no_session" });
    const user = await getSessionUser(sid);
    if (!user) return reply.code(401).send({ error: "invalid_session" });
    return { user };
  });
}
