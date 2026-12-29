import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isPostgresConfigured, pgPool } from '../src/db/index.ts';

dotenv.config();

async function main(): Promise<void> {
  if (!isPostgresConfigured()) {
    throw new Error('PostgreSQL is not configured. Set SQL_HOST, SQL_DB_NAME, SQL_USER, and SQL_PASSWORD.');
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const migrationPath = path.resolve(here, '../src/db/migrations/0002_api_keys.sql');
  const migrationSql = await fs.readFile(migrationPath, 'utf8');

  await pgPool.query('BEGIN');
  try {
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS app_schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const existing = await pgPool.query(
      'SELECT version FROM app_schema_migrations WHERE version = $1',
      ['0002_api_keys'],
    );
    if (existing.rowCount === 0) {
      await pgPool.query(migrationSql);
      await pgPool.query(
        'INSERT INTO app_schema_migrations (version) VALUES ($1)',
        ['0002_api_keys'],
      );
      console.log('Applied migration 0002_api_keys.');
    } else {
      console.log('Migration 0002_api_keys is already applied.');
    }

    await pgPool.query('COMMIT');
  } catch (error) {
    await pgPool.query('ROLLBACK');
    throw error;
  } finally {
    await pgPool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Database migration failed.');
  process.exitCode = 1;
});
