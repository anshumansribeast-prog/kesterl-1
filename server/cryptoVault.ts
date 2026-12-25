import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
let ephemeralKey: Buffer | null = null;
let warnedEphemeral = false;

function getMasterKey(): Buffer {
  const configured = process.env.API_KEY_ENCRYPTION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  const sessionFallback = process.env.SESSION_SECRET?.trim();
  if (sessionFallback && sessionFallback.length >= 16) {
    return crypto.createHash('sha256').update(`vault:${sessionFallback}`, 'utf8').digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('API_KEY_ENCRYPTION_SECRET (or a stable SESSION_SECRET fallback) must be configured in production; refusing to encrypt keys with a restart-unstable key.');
  }
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32);
    if (!warnedEphemeral) {
      warnedEphemeral = true;
      console.warn(
        '[cryptoVault] API_KEY_ENCRYPTION_SECRET is not set; using ephemeral in-memory key. Stored keys will not decrypt after restart.',
      );
    }
  }
  return ephemeralKey;
}

export function encryptSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) {
    throw new Error('Cannot encrypt an empty secret.');
  }
  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted secret format.');
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = getMasterKey();
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(dataB64, 'base64url');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskSecret(value?: string | null): string {
  if (!value) return '';
  const clean = value.trim();
  if (clean.length <= 4) return '****';
  return `****${clean.slice(-4)}`;
}

export function isVaultSecretConfigured(): boolean {
  return Boolean(
    (process.env.API_KEY_ENCRYPTION_SECRET?.trim() || '').length >= 16 ||
      (process.env.SESSION_SECRET?.trim() || '').length >= 16,
  );
}
