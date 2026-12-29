import crypto from 'node:crypto';
import type { AuthUser, UserRole } from '../src/types/assistant.ts';
import { adminAuth, firebaseProjectId } from '../src/lib/firebase-admin.ts';
import {
  pgCreateSession,
  pgIsSessionActive,
  pgRevokeSession,
  pgUpsertUser,
} from '../src/db/postgresRepo.ts';

let cachedSigningSecret: string | null = null;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'anshumansribeast@gmail.com';

let warnedMissingSessionSecret = false;

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!cachedSigningSecret) {
    cachedSigningSecret = crypto.randomBytes(32).toString('hex');
  }
  if (process.env.NODE_ENV === 'production' && !warnedMissingSessionSecret) {
    warnedMissingSessionSecret = true;
    console.warn('[auth] SESSION_SECRET is not set; using ephemeral in-memory signing secret.');
  }
  return cachedSigningSecret;
}

export function getFirebaseProjectId(): string | null {
  if (!firebaseProjectId || firebaseProjectId === 'remixed-project-id') {
    return null;
  }
  return firebaseProjectId;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
} | null> {
  if (!getFirebaseProjectId()) {
    return null;
  }
  const decoded = await adminAuth.verifyIdToken(idToken);
  const email = (decoded.email || '').trim().toLowerCase();
  if (!decoded.uid || !email) {
    return null;
  }
  return {
    uid: decoded.uid,
    email,
    name: (decoded.name || email.split('@')[0] || 'Kestrel User').trim().slice(0, 60),
    emailVerified: Boolean(decoded.email_verified),
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

interface SessionPayload {
  jti: string;
  sub: string;
  name: string;
  email: string;
  role: UserRole;
  adminTier?: 'head' | 'granted';
  isHeadAdmin?: boolean;
  isGuest?: boolean;
  authProvider: 'local' | 'firebase';
  createdAt: string;
  exp: number;
}

const revokedTokenIds = new Set<string>();

export function issueSessionToken(
  user: AuthUser,
  meta?: { userAgent?: string; ipAddress?: string },
): string {
  const jti = crypto.randomUUID();
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payload: SessionPayload = {
    jti,
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    ...(user.adminTier ? { adminTier: user.adminTier } : {}),
    ...(typeof user.isHeadAdmin === 'boolean' ? { isHeadAdmin: user.isHeadAdmin } : {}),
    ...(user.isGuest ? { isGuest: true } : {}),
    authProvider: user.authProvider === 'firebase' ? 'firebase' : 'local',
    createdAt: user.createdAt,
    exp,
  };

  // Persist user & session asynchronously to PostgreSQL so revocations/sessions survive restarts
  void pgUpsertUser(user)
    .then(() =>
      pgCreateSession({
        jti,
        userId: user.id,
        expiresAt: new Date(exp),
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
      }),
    )
    .catch(() => {
      // Non-blocking mirror when DB isn't reachable in local unit tests
    });

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string,
): { user: AuthUser; jti: string } | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now() ||
      revokedTokenIds.has(parsed.jti)
    ) {
      return null;
    }
    const role: UserRole = parsed.role === 'admin' ? 'admin' : 'user';
    const isHeadAdmin =
      role === 'admin' &&
      (parsed.isHeadAdmin === true ||
        parsed.sub === 'admin-owner' ||
        parsed.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL);
    const adminTier =
      role === 'admin' ? (isHeadAdmin ? 'head' : 'granted') : undefined;
    return {
      jti: parsed.jti,
      user: {
        id: parsed.sub,
        name: parsed.name,
        email: parsed.email,
        role,
        ...(adminTier ? { adminTier } : {}),
        ...(role === 'admin' ? { isHeadAdmin } : {}),
        ...(parsed.isGuest ? { isGuest: true } : {}),
        authProvider: parsed.authProvider === 'firebase' ? 'firebase' : 'local',
        createdAt: parsed.createdAt,
      },
    };
  } catch {
    return null;
  }
}

export async function verifySessionTokenPersistent(
  token: string,
): Promise<{ user: AuthUser; jti: string } | null> {
  const verified = verifySessionToken(token);
  if (!verified) return null;
  const active = await pgIsSessionActive(verified.jti);
  if (!active) {
    revokedTokenIds.add(verified.jti);
    return null;
  }
  return verified;
}

export function revokeSessionToken(token: string): void {
  const verified = verifySessionToken(token);
  if (verified) {
    revokedTokenIds.add(verified.jti);
    void pgRevokeSession(verified.jti).catch(() => {
      // Non-blocking mirror
    });
  }
}
