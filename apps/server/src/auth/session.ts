// Session auth. Cookie carries an opaque session id; we look up the user.
// Argon2 for password hashing.

import argon2 from "argon2";
import { query } from "../db/pool.js";

const SESSION_DAYS = 14;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  color: string;
}

const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#a855f7", "#ec4899"];

function pickColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

export async function register(email: string, name: string, password: string): Promise<SessionUser> {
  const hash = await argon2.hash(password);
  const color = pickColor();
  const res = await query<SessionUser>(
    "INSERT INTO users (email, name, password_hash, color) VALUES ($1, $2, $3, $4) RETURNING id, email, name, color",
    [email.toLowerCase(), name, hash, color],
  );
  return res.rows[0];
}

export async function login(email: string, password: string): Promise<SessionUser | null> {
  const res = await query<{ id: string; email: string; name: string; color: string; password_hash: string }>(
    "SELECT id, email, name, color, password_hash FROM users WHERE email = $1",
    [email.toLowerCase()],
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  const ok = await argon2.verify(row.password_hash, password);
  if (!ok) return null;
  return { id: row.id, email: row.email, name: row.name, color: row.color };
}

export async function createSession(userId: string): Promise<string> {
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const res = await query<{ id: string }>(
    "INSERT INTO sessions (user_id, expires_at) VALUES ($1, $2) RETURNING id",
    [userId, expires],
  );
  return res.rows[0].id;
}

export async function getSessionUser(sessionId: string): Promise<SessionUser | null> {
  const res = await query<SessionUser>(
    `SELECT u.id, u.email, u.name, u.color
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now()`,
    [sessionId],
  );
  return res.rows[0] ?? null;
}

export async function destroySession(sessionId: string): Promise<void> {
  await query("DELETE FROM sessions WHERE id = $1", [sessionId]);
}

export const COOKIE_NAME = "wb_session";
export const COOKIE_MAX_AGE_SEC = SESSION_DAYS * 24 * 60 * 60;
