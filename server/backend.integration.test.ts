import assert from 'node:assert/strict';
import test from 'node:test';
import {
  issueSessionToken,
  revokeSessionToken,
  verifyPassword,
  hashPassword,
  verifySessionToken,
} from './auth.ts';
import { decryptSecret, encryptSecret, maskSecret } from './cryptoVault.ts';
import { isAllowedMimeType, resolveSafeUploadPath } from './fileStorage.ts';
import { callProviderCompletion, testProviderConnection } from './modelRouterService.ts';
import { checkRateLimitManual, resetRateLimitsForTests } from './rateLimiter.ts';
import { executeBackendTool, isPrivateOrUnsafeHost } from './toolExecutor.ts';

test('cryptoVault encrypts, decrypts, and masks secrets cleanly', () => {
  const secret = 'sk-test-1234567890abcdef';
  const encrypted = encryptSecret(secret);
  assert.ok(encrypted.startsWith('v1:'), 'Expected versioned AES-256-GCM envelope');
  assert.ok(!encrypted.includes(secret), 'Ciphertext must never expose plaintext');
  assert.equal(decryptSecret(encrypted), secret);
  assert.equal(maskSecret(secret), '****cdef');
  assert.equal(maskSecret('ab'), '****');
});

test('rateLimiter blocks requests exceeding configured window threshold', () => {
  resetRateLimitsForTests();
  const key = 'test-ip-limit';
  assert.equal(checkRateLimitManual(key, 60_000, 2), true);
  assert.equal(checkRateLimitManual(key, 60_000, 2), true);
  assert.equal(checkRateLimitManual(key, 60_000, 2), false);
});

test('fileStorage enforces MIME allowlist and path confinement', () => {
  assert.equal(isAllowedMimeType('text/plain'), true);
  assert.equal(isAllowedMimeType('application/json'), true);
  assert.equal(isAllowedMimeType('application/pdf'), true);
  assert.equal(isAllowedMimeType('image/png'), true);
  assert.equal(isAllowedMimeType('application/x-msdownload'), false);
  assert.equal(isAllowedMimeType('text/html'), true);

  const safe = resolveSafeUploadPath('../../etc/passwd');
  assert.ok(safe.endsWith('passwd'), 'Path basename stripped safely');
  assert.ok(safe.includes('data'), 'Path remains confined inside data/uploads');
});

test('SSRF protection blocks localhost, private ranges, and metadata IP', () => {
  assert.equal(isPrivateOrUnsafeHost('http://127.0.0.1:8080/secret'), true);
  assert.equal(isPrivateOrUnsafeHost('http://169.254.169.254/latest/meta-data'), true);
  assert.equal(isPrivateOrUnsafeHost('http://10.0.0.5/internal'), true);
  assert.equal(isPrivateOrUnsafeHost('http://192.168.1.1/admin'), true);
  assert.equal(isPrivateOrUnsafeHost('file:///etc/passwd'), true);
  assert.equal(isPrivateOrUnsafeHost('https://api.openai.com/v1/chat/completions'), false);
});

test('code_sandbox runs safe JS and blocks unsafe globals', async () => {
  const okRes = await executeBackendTool({
    ownerId: 'u-test',
    conversationId: 'c-test',
    toolId: 'code_sandbox',
    args: { code: 'console.log("hi"); 6 * 7' },
  });
  assert.equal(okRes.ok, true);
  assert.equal((okRes.data as { returnValue: string }).returnValue, '42');

  const blockedRes = await executeBackendTool({
    ownerId: 'u-test',
    conversationId: 'c-test',
    toolId: 'code_sandbox',
    args: { code: 'require("fs").readFileSync("/etc/passwd")' },
  });
  assert.equal(blockedRes.ok, false);
  assert.match(blockedRes.error || '', /Blocked unsafe/i);
});

test('toolExecutor enforces admin RBAC for db_inspect and honest error for unconfigured github_ops', async () => {
  const dbDenied = await executeBackendTool({
    ownerId: 'u-regular',
    conversationId: 'c-test',
    toolId: 'db_inspect',
    args: {},
    isAdmin: false,
  });
  assert.equal(dbDenied.ok, false);
  assert.match(dbDenied.error || '', /Admin role/i);

  const prevToken = process.env.GITHUB_TOKEN;
  delete process.env.GITHUB_TOKEN;
  try {
    const ghRes = await executeBackendTool({
      ownerId: 'u-admin',
      conversationId: 'c-test',
      toolId: 'github_ops',
      args: { repo: 'openai/node' },
      isAdmin: true,
    });
    assert.equal(ghRes.ok, false);
    assert.match(ghRes.error || '', /GITHUB_TOKEN/i);
  } finally {
    if (prevToken !== undefined) process.env.GITHUB_TOKEN = prevToken;
  }
});

test('modelRouter reports honest failure when provider credentials are missing', async () => {
  const prevAnthropic = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    await assert.rejects(
      () =>
        callProviderCompletion({
          provider: 'anthropic',
          systemInstruction: 'hi',
          userText: 'ping',
        }),
      /Anthropic API key is not configured/i,
    );

    const pingRes = await testProviderConnection({ provider: 'anthropic' });
    assert.equal(pingRes.ok, false);
    assert.match(pingRes.message, /Anthropic/i);
  } finally {
    if (prevAnthropic !== undefined) process.env.ANTHROPIC_API_KEY = prevAnthropic;
  }
});

test('auth scrypt password verification and session token revocation work', () => {
  const hash = hashPassword('StrongPass!2026');
  assert.equal(verifyPassword('StrongPass!2026', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const token = issueSessionToken({
    id: 'u-123',
    name: 'Test Engineer',
    email: 'eng@example.com',
    role: 'user',
    authProvider: 'local',
    createdAt: new Date().toISOString(),
  });
  const valid = verifySessionToken(token);
  assert.equal(valid?.user.id, 'u-123');

  revokeSessionToken(token);
  assert.equal(verifySessionToken(token), null);
});
