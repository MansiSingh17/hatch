import pg from "pg";

const { Pool } = pg;

// Build connection config explicitly. We strip any query string from
// DATABASE_URL because pg's connection-string SSL flags can conflict
// with the explicit `ssl` option below in confusing ways.
const isProd = process.env.NODE_ENV === "production";
const rawUrl = process.env.DATABASE_URL ?? "";
const cleanUrl = rawUrl.split("?")[0];

export const pool = new Pool({
  connectionString: cleanUrl,
  // Prod = encrypted, but don't verify the cert chain (we don't ship the
  // Amazon CA bundle). Dev = no SSL.
  ssl: isProd ? { rejectUnauthorized: false } : false,
});

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params as never);
}
