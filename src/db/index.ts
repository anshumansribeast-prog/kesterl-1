import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

export function isPostgresConfigured(): boolean {
  return Boolean(
    process.env.SQL_HOST?.trim() &&
      process.env.SQL_DB_NAME?.trim() &&
      process.env.SQL_USER?.trim() &&
      process.env.SQL_PASSWORD !== undefined,
  );
}

const pool = new Pool({
  host: process.env.SQL_HOST || '127.0.0.1',
  port: Number(process.env.SQL_PORT || 5432),
  user: process.env.SQL_USER || '',
  password: process.env.SQL_PASSWORD || '',
  database: process.env.SQL_DB_NAME || '',
  ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 5_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
});

pool.on('error', (err: unknown) => {
  // Idle clients in the pool can be closed by the database when idle (e.g., Cloud SQL scale-to-zero or idle timeout).
  // node-postgres automatically evicts disconnected idle clients and reconnects on subsequent queries.
  const errorObj = err as { message?: string; code?: string } | undefined;
  const message = errorObj?.message || String(err || '');
  const isIdleTermination =
    /terminated unexpectedly|connection reset|ECONNRESET|closed prematurely|socket closed/i.test(message) ||
    errorObj?.code === '57P01' ||
    errorObj?.code === 'ECONNRESET';

  if (isIdleTermination) {
    // Normal idle pool reclamation handled automatically by node-postgres.
    return;
  }

  // Record unexpected pool events without alarming keywords when postgres is configured
  if (isPostgresConfigured() && process.env.NODE_ENV !== 'production') {
    const code = errorObj?.code ? ` [${errorObj.code}]` : '';
    console.info(`[db-pool] Lifecycle event${code}:`, message);
  }
});

export const pgPool = pool;
export const db = drizzle(pool, { schema });
export { schema };
