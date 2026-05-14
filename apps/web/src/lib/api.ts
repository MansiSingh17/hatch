// Thin wrapper around fetch with cookie credentials and JSON.
// Base is "/api" in dev (Vite proxy) or VITE_API_BASE in prod.

const BASE = import.meta.env.VITE_API_BASE ?? "/api";

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string> ?? {}) };
  // Only declare JSON content-type when we actually send a body.
  if (init?.body !== undefined && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(BASE + path, {
    credentials: "include",
    ...init,
    headers,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return (await res.json()) as T;
}

export function wsUrl(docId: string): string {
  const base = import.meta.env.VITE_WS_BASE;
  if (base) return `${base}/ws?doc=${encodeURIComponent(docId)}`;
  // Dev: same origin, Vite proxies /ws
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${location.host}/ws?doc=${encodeURIComponent(docId)}`;
}
