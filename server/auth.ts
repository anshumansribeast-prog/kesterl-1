import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import type { AuthUser, UserRole } from '../src/types/assistant.ts';

const SECRET_FILE_PATH = path.resolve(
  process.cwd(),
  'data',
  '.kestrel-session-secret',
);
let cachedSigningSecret: string | null = null;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'anshumansribeast@gmail.com';

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (cachedSigningSecret) {
    return cachedSigningSecret;
  }
  try {
    if (fs.existsSync(SECRET_FILE_PATH)) {
      const stored = fs.readFileSync(SECRET_FILE_PATH, 'utf8').trim();
      if (stored.length >= 32) {
        cachedSigningSecret = stored;
        return cachedSigningSecret;
      }
    }
    const dir = path.dirname(SECRET_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE_PATH, generated, { mode: 0o600 });
    cachedSigningSecret = generated;
    return cachedSigningSecret;
  } catch {
    cachedSigningSecret = crypto.randomBytes(32).toString('hex');
    return cachedSigningSecret;
  }
}

export function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
    };
    const pid = parsed?.projectId?.trim();
    if (!pid || pid === 'remixed-project-id') {
      return null;
    }
    return pid;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
} | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    return null;
  }
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId });
  const decoded = await getAdminAuth(app).verifyIdToken(idToken);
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
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== derivedBuf.length) {
    return false;
  }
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

export function issueSessionToken(user: AuthUser): string {
  const payload: SessionPayload = {
    jti: crypto.randomUUID(),
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    ...(user.adminTier ? { adminTier: user.adminTier } : {}),
    ...(typeof user.isHeadAdmin === 'boolean' ? { isHeadAdmin: user.isHeadAdmin } : {}),
    ...(user.isGuest ? { isGuest: true } : {}),
    authProvider: user.authProvider === 'firebase' ? 'firebase' : 'local',
    createdAt: user.createdAt,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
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
  if (dotIdx <= 0) {
    return null;
  }
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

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

export function revokeSessionToken(token: string): void {
  const verified = verifySessionToken(token);
  if (verified) {
    revokedTokenIds.add(verified.jti);
  }
}
