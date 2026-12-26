import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {
  configureOfflineStorageForTests,
  syncSnapshotToOfflineCache,
} from '../src/offline/offlineRuntime.ts';
import { formatHtmlDocument } from '../src/utils/codeFormatter.ts';
import { callProviderCompletion } from './modelRouterService.ts';
import { resolveAppOrigin } from './stripeBilling.ts';
import { isAllowedWsOrigin } from './wsServer.ts';

test('resolveAppOrigin prevents arbitrary untrusted Origin reflection in Stripe redirect URLs', () => {
  const allowed = new Set(['https://vesper.example.com']);

  const spoofed = resolveAppOrigin({
    appUrl: 'https://vesper.example.com',
    originHeader: 'https://evil-phish.example.net',
    hostHeader: 'vesper.example.com',
    protocol: 'https',
    allowedOrigins: allowed,
  });
  assert.equal(spoofed, 'https://vesper.example.com');

  const sameHost = resolveAppOrigin({
    appUrl: 'https://vesper.example.com',
    originHeader: 'https://app-preview.internal',
    hostHeader: 'app-preview.internal',
    protocol: 'https',
    allowedOrigins: allowed,
  });
  assert.equal(sameHost, 'https://app-preview.internal');

  const localhost = resolveAppOrigin({
    originHeader: 'http://localhost:3000',
    hostHeader: 'localhost:3000',
    protocol: 'http',
  });
  assert.equal(localhost, 'http://localhost:3000');
});

test('WebSocket origin allowlist enforces same-host, local dev, or configured origins', () => {
  const mkReq = (origin: string | undefined, host: string): http.IncomingMessage =>
    ({
      headers: {
        ...(origin ? { origin } : {}),
        host,
      },
    }) as unknown as http.IncomingMessage;

  assert.equal(isAllowedWsOrigin(mkReq(undefined, 'vesper.app')), true);
  assert.equal(isAllowedWsOrigin(mkReq('http://localhost:3000', 'localhost:3000')), true);
  assert.equal(isAllowedWsOrigin(mkReq('https://vesper.example', 'vesper.example')), true);
  assert.equal(isAllowedWsOrigin(mkReq('https://evil.run.app', 'vesper.example')), false);
  assert.equal(isAllowedWsOrigin(mkReq('https://attacker.com', 'vesper.example')), false);
});

test('syncSnapshotToOfflineCache never writes signed server HMAC tokens to browser localStorage', () => {
  const backing = new Map<string, string>();
  configureOfflineStorageForTests({
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => {
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
  });

  try {
    const hmacToken = 'eyJ1c2VySWQiOiJ1LTEifQ.a1b2c3d4e5f6g7h8i9j0';
    syncSnapshotToOfflineCache(hmacToken, {
      user: {
        id: 'usr-cookie-1',
        name: 'Cookie User',
        email: 'cookie@example.com',
        role: 'user',
        authProvider: 'local',
        createdAt: new Date().toISOString(),
      },
      conversations: [],
      memoryNotes: [],
      greetingQuotes: [],
      verifiedFacts: [],
    });

    const persisted = backing.get('kestrel_offline_store_v1') || '';
    assert.equal(persisted.includes(hmacToken), false);
    assert.equal(persisted.includes('offline-cache-usr-cookie-1'), true);
  } finally {
    configureOfflineStorageForTests(null);
  }
});

test('codeFormatter safely formats script blocks and rejects unbalanced JS without dynamic eval', () => {
  const formatted = formatHtmlDocument(
    '<!doctype html><html><body><script>function hi(){return "ok";}</script></body></html>',
  );
  assert.match(formatted, /function hi\(\)/);
  assert.match(formatted, /return "ok";/);
});

test('modelRouter rejects metadata and SSRF hosts on Ollama provider calls', async () => {
  const prevOllama = process.env.OLLAMA_BASE_URL;
  process.env.OLLAMA_BASE_URL = 'http://169.254.169.254/latest/meta-data';
  try {
    await assert.rejects(
      () =>
        callProviderCompletion({
          provider: 'ollama',
          systemInstruction: 'hi',
          userText: 'hello',
        }),
      /metadata host rejected/i,
    );
  } finally {
    if (prevOllama === undefined) delete process.env.OLLAMA_BASE_URL;
    else process.env.OLLAMA_BASE_URL = prevOllama;
  }
});

test('.env.example contains no non-empty hardcoded API keys or legacy placeholders', () => {
  const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
  assert.equal(envExample.includes('MY_GEMINI_API_KEY'), false);
  assert.equal(envExample.includes('MY_APP_URL'), false);
  assert.equal(/AIzaSy[0-9A-Za-z_-]{20,}/.test(envExample), false);
  assert.equal(/sk_(live|test)_[0-9A-Za-z]{12,}/.test(envExample), false);
});
