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
  ssl: false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.warn('[postgres] Non-fatal idle client connection error (automatically reconnected by pool):', err.message);
});

export const pgPool = pool;
export const db = drizzle(pool, { schema });
export { schema };
