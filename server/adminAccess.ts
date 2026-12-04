import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from './auth.ts';

export const HEAD_ADMIN_EMAIL = 'anshumansribeast@gmail.com';
export const MAX_INVITE_FAILED_ATTEMPTS = 5;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function normalizeSpecialCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function generateSpecialAccessCode(): string {
  let body = '';
  for (let i = 0; i < 10; i++) {
    body += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return `KST-${body.slice(0, 5)}-${body.slice(5, 10)}`;
}

export function buildSpecialCodePreview(formattedCode: string): string {
  const clean = normalizeSpecialCode(formattedCode);
  const tail = clean.slice(-4) || 'CODE';
  return `KST-••••-${tail}`;
}

export function hashSpecialCode(rawCode: string): string {
  return hashPassword(normalizeSpecialCode(rawCode));
}

export function verifySpecialCode(rawCode: string, storedHash: string): boolean {
  const normalized = normalizeSpecialCode(rawCode);
  if (normalized.length < 8 || !storedHash) {
    return false;
  }
  return verifyPassword(normalized, storedHash);
}

export function buildRequestAccessMailto(input: {
  headAdminEmail?: string;
  requesterName: string;
  requesterEmail: string;
  reason?: string;
}): string {
  const to = encodeURIComponent(input.headAdminEmail || HEAD_ADMIN_EMAIL);
  const subject = encodeURIComponent(
    `Kestrel Admin Access Request - ${input.requesterName || input.requesterEmail}`,
  );
  const body = encodeURIComponent(
    [
      'Hello Head Admin,',
      '',
      `I would like to request Admin Workspace access on Kestrel AI.`,
      `Name: ${input.requesterName || 'N/A'}`,
      `Email: ${input.requesterEmail}`,
      input.reason?.trim() ? `Note: ${input.reason.trim()}` : '',
      '',
      'Please review and reply with my Special Access Code when approved.',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

export function buildSendCodeMailto(input: {
  targetEmail: string;
  targetName?: string;
  specialCode: string;
  headAdminEmail?: string;
}): string {
  const to = encodeURIComponent(input.targetEmail);
  const subject = encodeURIComponent('Your Kestrel Admin Access Special Code');
  const body = encodeURIComponent(
    [
      `Hello${input.targetName ? ` ${input.targetName}` : ''},`,
      '',
      `You have been granted Admin Workspace access on Kestrel AI by ${input.headAdminEmail || HEAD_ADMIN_EMAIL}.`,
      '',
      `Your one-time Special Access Code: ${input.specialCode}`,
      '',
      'How to activate:',
      '1. Open Kestrel -> click Admin Access (or Sign Out -> Enter Special Code).',
      '2. Enter your email, this Special Code, and your password.',
      '3. Your account will be unlocked and counted in the Kestrel Admin Workspace.',
    ].join('\n'),
  );
  return `mailto:${to}?subject=${subject}&body=${body}`;
}
