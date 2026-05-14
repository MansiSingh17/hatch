import Redis from "ioredis";

const url = process.env.REDIS_URL ?? "redis://localhost:6379";

// Two clients: one for normal ops, one dedicated to pub/sub subscribes.
// ioredis requires a separate connection in subscribe mode.
export const redis = new Redis(url, { lazyConnect: false });
export const redisSub = new Redis(url, { lazyConnect: false });

// Presence helpers. Keys look like:  doc:{docId}:presence:{userId}
// Each is a JSON blob with a TTL we refresh on every presence update.
export const PRESENCE_TTL_SECONDS = 30;

export function presenceKey(docId: string, userId: string) {
  return `doc:${docId}:presence:${userId}`;
}

export function presenceChannel(docId: string) {
  return `doc:${docId}:channel`;
}
