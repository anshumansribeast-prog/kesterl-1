import assert from 'node:assert/strict';
import test from 'node:test';
import {
  configureOfflineStorageForTests,
} from '../offline/offlineRuntime.ts';
import { kestrelFetch, safeParseJsonResponse } from './kestrelApi.ts';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

test('kestrelFetch falls back to offlineRuntime when a static host returns <!DOCTYPE html> for /api/*', async () => {
  configureOfflineStorageForTests(createMemoryStorage());
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('<!DOCTYPE html><html><body>SPA Fallback</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });

  try {
    const statusRes = await kestrelFetch('/api/auth/status');
    assert.equal(statusRes.status, 200);
    const status = await safeParseJsonResponse<{ headAdminEmail: string }>(statusRes);
    assert.equal(status.headAdminEmail, 'anshumansribeast@gmail.com');

    const regRes = await kestrelFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Static Browser User',
        email: 'static@example.com',
        password: 'password1234',
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = await safeParseJsonResponse<{ token: string; user: { email: string } }>(regRes);
    assert.ok(regJson.token.startsWith('offline-tok'));
    assert.equal(regJson.user.email, 'static@example.com');
  } finally {
    globalThis.fetch = originalFetch;
    configureOfflineStorageForTests(null);
  }
});

test('kestrelFetch preserves real 401 JSON auth errors from backend without masking them', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: 'Invalid email or password.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });

  try {
    const res = await kestrelFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'wrongpassword' }),
    });
    assert.equal(res.status, 401);
    const data = await safeParseJsonResponse<{ error: string }>(res);
    assert.equal(data.error, 'Invalid email or password.');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('kestrelFetch turns 502 HTML gateway errors into structured JSON and safeParseJsonResponse rejects raw HTML cleanly', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('<!DOCTYPE html><html><title>502 Bad Gateway</title></html>', {
      status: 502,
      headers: { 'Content-Type': 'text/html' },
    });

  try {
    const res = await kestrelFetch('/api/auth/login', {
      method: 'POST',
      body: '{}',
    });
    assert.equal(res.status, 502);
    const data = await safeParseJsonResponse<{ error: string }>(res);
    assert.ok(data.error.includes('unexpected HTML response'));
  } finally {
    globalThis.fetch = originalFetch;
  }

  const rawHtmlRes = new Response('<!DOCTYPE html><html><body>Error</body></html>', {
    status: 500,
    headers: { 'Content-Type': 'text/html' },
  });
  await assert.rejects(
    () => safeParseJsonResponse(rawHtmlRes),
    /HTML page instead of JSON/,
  );
});

test('offlineRuntime handles POST /api/auth/firebase JWT payloads cleanly', async () => {
  configureOfflineStorageForTests(createMemoryStorage());
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('<!DOCTYPE html><html><body>Not Found</body></html>', {
      status: 404,
      headers: { 'Content-Type': 'text/html' },
    });

  try {
    const payloadB64 = Buffer.from(
      JSON.stringify({
        user_id: 'uid-google-1',
        email: 'google.user@example.com',
        name: 'Google Tester',
      }),
      'utf8',
    ).toString('base64url');
    const fakeJwt = `header.${payloadB64}.sig`;

    const res = await kestrelFetch('/api/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: fakeJwt }),
    });
    assert.equal(res.status, 200);
    const data = await safeParseJsonResponse<{ token: string; user: { email: string; authProvider: string } }>(res);
    assert.ok(data.token.startsWith('offline-tok'));
    assert.equal(data.user.email, 'google.user@example.com');
    assert.equal(data.user.authProvider, 'firebase');
  } finally {
    globalThis.fetch = originalFetch;
    configureOfflineStorageForTests(null);
  }
});

test('offlineRuntime and kestrelFetch create Free Chat guest workspace on POST /api/auth/guest', async () => {
  configureOfflineStorageForTests(createMemoryStorage());
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('<!DOCTYPE html><html><body>Static Host</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });

  try {
    const res = await kestrelFetch('/api/auth/guest', { method: 'POST' });
    assert.equal(res.status, 201);
    const data = await safeParseJsonResponse<{
      token: string;
      user: { isGuest?: boolean; name: string; role: string };
      snapshot: { conversations: unknown[] };
    }>(res);
    assert.ok(data.token.startsWith('offline-tok'));
    assert.equal(data.user.isGuest, true);
    assert.equal(data.user.name, 'Free Chat Guest');
    assert.equal(data.user.role, 'user');
    assert.ok(data.snapshot.conversations.length >= 1);
  } finally {
    globalThis.fetch = originalFetch;
    configureOfflineStorageForTests(null);
  }
});

