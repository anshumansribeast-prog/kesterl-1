/**
 * Vesper Core — Database Abstraction Layer (Phase 6)
 *
 * Provides a uniform VesperDatabaseAdapter contract over the active SQLite
 * runtime while exposing PostgreSQL migration readiness, retention helpers,
 * and sanitized diagnostics without exposing credentials or raw secrets.
 */

import fs from 'node:fs';
import { sql } from 'drizzle-orm';
import { db as pgDb, isPostgresConfigured } from '../../src/db/index.ts';
import { getDatabaseDiagnostics } from '../sqliteDb.ts';
import { getStore } from '../store.ts';
import type { VesperCoreModule } from './contracts.ts';

export type DatabaseEngineKind = 'sqlite' | 'postgresql';

export interface DatabaseDiagnosticsSnapshot {
  activeEngine: DatabaseEngineKind;
  postgresConfigured: boolean;
  postgresReachable: boolean;
  schemaVersion: number;
  sqliteBytes: number;
  tableCounts: Record<string, number>;
  migrationNotes: string[];
  checkedAt: string;
}

export interface RetentionPolicyResult {
  retentionDays: number;
  cutoffIso: string;
  targetTables: string[];
}

export interface VesperDatabaseAdapter {
  readonly engine: DatabaseEngineKind;
  getDiagnostics(): Promise<DatabaseDiagnosticsSnapshot>;
  exportSanitizedMetadata(): Promise<{
    exportedAt: string;
    engine: DatabaseEngineKind;
    userCount: number;
    tableCounts: Record<string, number>;
  }>;
  computeRetentionCutoff(retentionDays: number): RetentionPolicyResult;
}

export function computeRetentionCutoff(
  retentionDays: number,
  nowMs: number = Date.now(),
): RetentionPolicyResult {
  const safeDays = Math.max(7, Math.min(3650, Math.floor(retentionDays)));
  const cutoffIso = new Date(nowMs - safeDays * 86_400_000).toISOString();
  return {
    retentionDays: safeDays,
    cutoffIso,
    targetTables: ['tool_audit_logs', 'model_usage_logs', 'evaluation_runs', 'sessions'],
  };
}

async function pingPostgresSafe(): Promise<boolean> {
  if (!isPostgresConfigured()) return false;
  try {
    await pgDb.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}

export class SqliteDatabaseAdapter implements VesperDatabaseAdapter {
  readonly engine: DatabaseEngineKind = 'sqlite';

  async getDiagnostics(): Promise<DatabaseDiagnosticsSnapshot> {
    const raw = getDatabaseDiagnostics();
    const pgConfigured = isPostgresConfigured();
    const pgReachable = pgConfigured ? await pingPostgresSafe() : false;
    const notes: string[] = [
      'SQLite is active for low-latency primary persistence.',
      pgConfigured
        ? pgReachable
          ? 'PostgreSQL target is reachable and ready for primary cutover.'
          : 'PostgreSQL environment variables are set, but connection failed.'
        : 'Set SQL_HOST, SQL_DB_NAME, SQL_USER, and SQL_PASSWORD to enable PostgreSQL migration.',
      'Legacy voice_* columns remain in SQLite users preferences table for backward compatibility.',
    ];

    let sqliteBytes = 0;
    try {
      if (raw.dbPath && fs.existsSync(raw.dbPath)) {
        sqliteBytes = fs.statSync(raw.dbPath).size;
      }
    } catch {
      sqliteBytes = 0;
    }

    return {
      activeEngine: this.engine,
      postgresConfigured: pgConfigured,
      postgresReachable: pgReachable,
      schemaVersion: raw.migrationVersion,
      sqliteBytes,
      tableCounts: raw.tables,
      migrationNotes: notes,
      checkedAt: new Date().toISOString(),
    };
  }

  async exportSanitizedMetadata() {
    const diag = await this.getDiagnostics();
    const userCount = getStore().users.length;
    return {
      exportedAt: new Date().toISOString(),
      engine: this.engine,
      userCount,
      tableCounts: diag.tableCounts,
    };
  }

  computeRetentionCutoff(retentionDays: number): RetentionPolicyResult {
    return computeRetentionCutoff(retentionDays);
  }
}

export const databaseAdapter: VesperDatabaseAdapter = new SqliteDatabaseAdapter();

export const databaseAdapterModule: VesperCoreModule = {
  id: 'vesper-database-adapter',
  name: 'Vesper Database Abstraction Layer',
  version: '2.0.0',
  category: 'database',
  capabilities: [
    'sqlite_adapter',
    'postgres_readiness_check',
    'retention_policy',
    'sanitized_backup_metadata',
  ],
  getHealth: async () => {
    const diag = await databaseAdapter.getDiagnostics();
    return {
      ok: true,
      status: diag.postgresConfigured && !diag.postgresReachable ? 'degraded' : 'healthy',
      detail: `Active: ${diag.activeEngine} (schema v${diag.schemaVersion}). Postgres: ${
        diag.postgresConfigured ? (diag.postgresReachable ? 'reachable' : 'unreachable') : 'not configured'
      }.`,
      checkedAt: diag.checkedAt,
    };
  },
};
