import crypto from 'node:crypto';
import type { AuthUser } from '../src/types/assistant.ts';
import { isPostgresConfigured, pgPool } from '../src/db/index.ts';

export const API_KEY_SCOPES = [
  'account:read',
  'chat:read',
  'chat:write',
  'embeddings:write',
  'files:write',
  'models:read',
  'usage:read',
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export interface CreatedApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  expiresAt: string | null;
  token: string;
}

export interface StoredApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface VerifiedApiKey {
  apiKeyId: string;
  scopes: ApiKeyScope[];
  user: AuthUser;
}

function ensureDatabase(): void {
  if (!isPostgresConfigured()) {
    throw new Error('PostgreSQL must be configured before developer API keys can be used.');
  }
}

function normalizeScopes(scopes: unknown): ApiKeyScope[] {
  if (!Array.isArray(scopes)) return ['chat:read', 'chat:write', 'models:read'];
  const allowed = new Set<string>(API_KEY_SCOPES);
  const normalized = Array.from(new Set(scopes.filter(
    (scope): scope is ApiKeyScope => typeof scope === 'string' && allowed.has(scope),
  )));
  if (normalized.length === 0) {
    throw new Error('At least one valid API key scope is required.');
  }
  return normalized;
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function createApiKeyForOwner(input: {
  ownerId: string;
  name: string;
  scopes: unknown;
  expiresAt?: string | null;
}): Promise<CreatedApiKey> {
  ensureDatabase();
  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) throw new Error('API key name must contain at least 2 characters.');

  const scopes = normalizeScopes(input.scopes);
  let expiresAt: Date | null = null;
  if (input.expiresAt) {
    expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      throw new Error('API key expiration must be a valid future date.');
    }
    if (expiresAt.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) {
      throw new Error('API key expiration cannot be more than one year away.');
    }
  }

  const id = `vkey-${crypto.randomUUID()}`;
  const token = `vsk_live_${crypto.randomBytes(32).toString('base64url')}`;
  const prefix = token.slice(0, 16);

  await pgPool.query(
    `INSERT INTO api_keys (id, owner_id, name, key_hash, key_prefix, scopes_json, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, input.ownerId, name, sha256(token), prefix, JSON.stringify(scopes), expiresAt],
  );

  return {
    id,
    name,
    prefix,
    scopes,
    createdAt: new Date().toISOString(),
    expiresAt: expiresAt?.toISOString() ?? null,
    token,
  };
}

export async function listApiKeysForOwner(ownerId: string): Promise<StoredApiKey[]> {
  ensureDatabase();
  const result = await pgPool.query(
    `SELECT id, name, key_prefix, scopes_json, created_at, last_used_at, expires_at, revoked_at
     FROM api_keys WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
    [ownerId],
  );
  return result.rows.map((row) => {
    let scopes: ApiKeyScope[] = [];
    try {
      scopes = normalizeScopes(JSON.parse(String(row.scopes_json || '[]')));
    } catch {
      scopes = [];
    }
    return {
      id: String(row.id),
      name: String(row.name),
      prefix: String(row.key_prefix),
      scopes,
      createdAt: toIso(row.created_at) || new Date(0).toISOString(),
      lastUsedAt: toIso(row.last_used_at),
      expiresAt: toIso(row.expires_at),
      revokedAt: toIso(row.revoked_at),
    };
  });
}

export async function revokeApiKeyForOwner(ownerId: string, keyId: string): Promise<boolean> {
  ensureDatabase();
  const result = await pgPool.query(
    `UPDATE api_keys SET revoked_at = NOW()
     WHERE owner_id = $1 AND id = $2 AND revoked_at IS NULL`,
    [ownerId, keyId],
  );
  return (result.rowCount || 0) > 0;
}

export async function verifyApiKey(token: string): Promise<VerifiedApiKey | null> {
  if (!isPostgresConfigured() || !/^vsk_live_[A-Za-z0-9_-]{30,}$/.test(token)) return null;
  const result = await pgPool.query(
    `SELECT k.id AS api_key_id, k.scopes_json,
            u.id AS user_id, u.name, u.email, u.role, u.admin_tier,
            u.is_head_admin, u.is_guest, u.auth_provider, u.created_at
     FROM api_keys k
     JOIN users u ON u.id = k.owner_id
     WHERE k.key_hash = $1
       AND k.revoked_at IS NULL
       AND (k.expires_at IS NULL OR k.expires_at > NOW())
     LIMIT 1`,
    [sha256(token)],
  );
  const row = result.rows[0];
  if (!row) return null;

  // Update last-used asynchronously; authentication does not wait on telemetry writes.
  void pgPool.query('UPDATE api_keys SET last_used_at = NOW() WHERE id = $1', [row.api_key_id]).catch(() => undefined);

  let scopes: ApiKeyScope[] = [];
  try {
    scopes = normalizeScopes(JSON.parse(String(row.scopes_json || '[]')));
  } catch {
    return null;
  }

  const role = String(row.role) === 'admin' ? 'admin' : 'user';
  const isHeadAdmin = role === 'admin' && Boolean(row.is_head_admin);
  return {
    apiKeyId: String(row.api_key_id),
    scopes,
    user: {
      id: String(row.user_id),
      name: String(row.name),
      email: String(row.email),
      role,
      ...(role === 'admin' ? { adminTier: isHeadAdmin ? 'head' : 'granted', isHeadAdmin } : {}),
      ...(Boolean(row.is_guest) ? { isGuest: true } : {}),
      authProvider: row.auth_provider === 'firebase' ? 'firebase' : 'local',
      createdAt: toIso(row.created_at) || new Date(0).toISOString(),
    },
  };
}
