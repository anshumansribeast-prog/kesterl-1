import assert from 'node:assert/strict';
import test from 'node:test';
import {
  configureOfflineStorageForTests,
  handleOfflineApiRequest,
  syncSnapshotToOfflineCache,
  type OfflineStorageAdapter,
} from './offlineRuntime.ts';

function createMemoryStorage(): OfflineStorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('offline auth register, login, streamed chat, memory persistence across reload', async () => {
  configureOfflineStorageForTests(createMemoryStorage());

  const statusRes = await handleOfflineApiRequest('/api/auth/status');
  assert.equal(statusRes.status, 200);
  const status = await statusRes.json();
  assert.equal(status.adminClaimed, false);

  const regRes = await handleOfflineApiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Riya Offline',
      email: 'riya@example.com',
      password: 'offline-password-123',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token);
  const convId = regData.snapshot.conversations[0].id;

  const streamRes = await handleOfflineApiRequest('/api/chat/stream', {
    method: 'POST',
    headers: { Authorization: `Bearer ${regData.token}` },
    body: JSON.stringify({
      conversationId: convId,
      message: 'My name is Riya and I am building a desktop app without internet',
    }),
  });
  assert.equal(streamRes.status, 200);
  const sseText = await streamRes.text();
  assert.match(sseText, /"type":"delta"/);
  assert.match(sseText, /"type":"done"/);

  // Simulate app reload reading /api/state with stored token
  const stateRes = await handleOfflineApiRequest('/api/state', {
    headers: { Authorization: `Bearer ${regData.token}` },
  });
  assert.equal(stateRes.status, 200);
  const state = await stateRes.json();
  assert.ok(
    state.memoryNotes.some((n: { content: string }) =>
      n.content.includes("User's name is Riya"),
    ),
  );
  assert.equal(state.conversations[0].messages.length, 2);

  // Offline website builder generates self-contained CSS without external Tailwind CDN
  const siteRes = await handleOfflineApiRequest('/api/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${regData.token}` },
    body: JSON.stringify({
      conversationId: convId,
      message: 'Build a clean website for Studio Offline',
    }),
  });
  const sitePayload = await siteRes.json();
  assert.ok(sitePayload.assistantMessage.artifact);
  assert.equal(
    sitePayload.assistantMessage.artifact.html.includes('cdn.tailwindcss.com'),
    false,
  );
  assert.match(sitePayload.assistantMessage.artifact.html, /<style>/);
});

test('offline head admin claim, project audits, fed data, greetings, and special code invite work offline', async () => {
  configureOfflineStorageForTests(createMemoryStorage());

  const claimRes = await handleOfflineApiRequest('/api/auth/admin-claim', {
    method: 'POST',
    body: JSON.stringify({ passcode: 'offline-owner-pass' }),
  });
  assert.equal(claimRes.status, 200);
  const claimData = await claimRes.json();
  assert.equal(claimData.user.role, 'admin');

  const convId = claimData.snapshot.conversations[0].id;
  const feedAndAuditRes = await handleOfflineApiRequest('/api/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${claimData.token}` },
    body: JSON.stringify({
      conversationId: convId,
      message:
        'Feed data for cosmso.punah.pro with SEO and UX focus: Interactive cosmic visualizer launch',
    }),
  });
  const feedData = await feedAndAuditRes.json();
  assert.match(feedData.assistantMessage.content, /cosmso\.punah\.pro/i);

  const auditRes = await handleOfflineApiRequest('/api/projects/audit', {
    method: 'POST',
    headers: { Authorization: `Bearer ${claimData.token}` },
    body: JSON.stringify({}),
  });
  assert.equal(auditRes.status, 200);
  const auditJson = await auditRes.json();
  assert.equal(auditJson.auditedProjects.length, 2);
  assert.match(auditJson.auditedProjects[0].lastAudit.error, /Offline Mode/);

  // Grant admin invite & redeem offline
  const grantRes = await handleOfflineApiRequest('/api/admin/access/grant', {
    method: 'POST',
    headers: { Authorization: `Bearer ${claimData.token}` },
    body: JSON.stringify({ email: 'teammate@example.com', name: 'Teammate' }),
  });
  const grantData = await grantRes.json();
  assert.match(grantData.specialCode, /^KST-[A-Z0-9]{5}-[A-Z0-9]{5}$/);

  const redeemRes = await handleOfflineApiRequest('/api/auth/redeem-admin-code', {
    method: 'POST',
    body: JSON.stringify({
      email: 'teammate@example.com',
      specialCode: grantData.specialCode,
      password: 'team-password-999',
    }),
  });
  assert.equal(redeemRes.status, 200);
  const redeemData = await redeemRes.json();
  assert.equal(redeemData.user.role, 'admin');
});

test('syncSnapshotToOfflineCache allows seamless continuation when switching from online to offline', async () => {
  configureOfflineStorageForTests(createMemoryStorage());

  syncSnapshotToOfflineCache('server-tok-123', {
    user: {
      id: 'usr-synced',
      name: 'Anshuman',
      email: 'anshuman@example.com',
      role: 'user',
      authProvider: 'local',
      createdAt: new Date().toISOString(),
    },
    conversations: [
      {
        id: 'conv-synced',
        ownerId: 'usr-synced',
        title: 'Synced Chat',
        updatedAt: new Date().toISOString(),
        messages: [
          {
            id: 'm1',
            role: 'user',
            content: 'Hello from online',
            createdAt: new Date().toISOString(),
          },
        ],
      },
    ],
    memoryNotes: [
      {
        id: 'mem-synced',
        ownerId: 'usr-synced',
        content: 'User prefers fast offline-ready apps',
        category: 'preference',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    greetingQuotes: [],
    verifiedFacts: [],
  });

  const offlineStateRes = await handleOfflineApiRequest('/api/state', {
    headers: { Authorization: 'Bearer server-tok-123' },
  });
  assert.equal(offlineStateRes.status, 200);
  const state = await offlineStateRes.json();
  assert.equal(state.user.name, 'Anshuman');
  assert.equal(state.conversations[0].id, 'conv-synced');
  assert.equal(state.memoryNotes.length, 1);
});

test('offline workspace centres, explicit-only summoning, and Hindi bilingual chat work end-to-end', async () => {
  configureOfflineStorageForTests(createMemoryStorage());

  const guestRes = await handleOfflineApiRequest('/api/auth/guest', {
    method: 'POST',
  });
  assert.equal(guestRes.status, 201);
  const guest = await guestRes.json();
  const authHeader = { Authorization: `Bearer ${guest.token}` };
  const convId = guest.snapshot.conversations[0].id;

  // 1. All workspace centre GET endpoints must return 200 (never 404/501)
  for (const endpoint of [
    '/api/plans',
    '/api/subscription',
    '/api/agents',
    '/api/tasks',
    '/api/knowledge/graph',
    '/api/models/router',
    '/api/projects/overview',
    '/api/activity',
    '/api/settings/kestrel',
  ]) {
    const res = await handleOfflineApiRequest(endpoint, { headers: authHeader });
    assert.equal(res.status, 200, `Expected 200 from offline ${endpoint}`);
  }

  // 2. Normal Hindi chat does NOT summon specialist agents and answers in Hindi Devanagari
  const hiGreet = await handleOfflineApiRequest('/api/chat', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      conversationId: convId,
      message: 'नमस्ते, आप कैसे हैं?',
    }),
  });
  const hiGreetJson = await hiGreet.json();
  assert.equal(hiGreetJson.assistantMessage.summonedAgents?.length ?? 0, 0);
  assert.match(hiGreetJson.assistantMessage.content, /[\u0900-\u097F]/);

  // 3. Hindi name memory capture & recall
  const hiName = await handleOfflineApiRequest('/api/chat', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      conversationId: convId,
      message: 'मेरा नाम राहुल है',
    }),
  });
  assert.equal(hiName.status, 200);

  const hiRecall = await handleOfflineApiRequest('/api/chat', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      conversationId: convId,
      message: 'मेरा नाम क्या है?',
    }),
  });
  const hiRecallJson = await hiRecall.json();
  assert.match(hiRecallJson.assistantMessage.content, /राहुल|Rahul/);

  // 4. Explicit summon triggers matching agent and updates Task Centre + Knowledge Graph
  const summonChat = await handleOfflineApiRequest('/api/chat', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      conversationId: convId,
      message: 'Kestrel, summon the database engineer',
    }),
  });
  const summonChatJson = await summonChat.json();
  assert.equal(summonChatJson.assistantMessage.summonedAgents.length, 1);
  assert.equal(
    summonChatJson.assistantMessage.summonedAgents[0].definitionId,
    'database-engineer',
  );

  // 5. Agent Centre summon + register + categorized memory + settings + subscription checkout
  const registerAgent = await handleOfflineApiRequest('/api/agents/register', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      name: 'Hindi Tutor Agent',
      role: 'Bilingual Tutor',
      category: 'Creative & Communication',
      specialisation: 'Conversational Hindi coaching',
    }),
  });
  assert.equal(registerAgent.status, 201);

  const directSummon = await handleOfflineApiRequest('/api/agents/summon', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({ agentIds: [], taskDescription: 'Audit SQL schema' }),
  });
  assert.equal(directSummon.ok, true);
  const directJson = await directSummon.json();
  assert.ok(directJson.instances.length >= 2);

  const memPost = await handleOfflineApiRequest('/api/memories/categorized', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      content: 'Use PostgreSQL with read replicas',
      memoryType: 'project',
    }),
  });
  assert.equal(memPost.ok, true);

  const sqlPost = await handleOfflineApiRequest('/api/projects/sql', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({ name: 'Atlas DB', techSpecs: 'PostgreSQL 16' }),
  });
  assert.equal(sqlPost.ok, true);

  const graphAfter = await (
    await handleOfflineApiRequest('/api/knowledge/graph', { headers: authHeader })
  ).json();
  assert.ok(graphAfter.graph.nodes.length >= 4);
  assert.ok(graphAfter.categorizedMemories.length >= 1);

  const subRes = await handleOfflineApiRequest('/api/subscription/checkout', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({ planId: 'pro', confirmed: true }),
  });
  assert.equal(subRes.status, 200);
  const subJson = await subRes.json();
  assert.equal(subJson.subscription.planId, 'pro');
  assert.equal(subJson.subscription.priceMonthlyUsd, 1);

  const settingsPut = await handleOfflineApiRequest('/api/settings/kestrel', {
    method: 'PUT',
    headers: authHeader,
    body: JSON.stringify({ preferredLanguage: 'hi', voiceOutputEnabled: true }),
  });
  assert.equal(settingsPut.status, 200);
  const settingsJson = await settingsPut.json();
  assert.equal(settingsJson.preferences.preferredLanguage, 'hi');
  assert.equal(settingsJson.preferences.voiceOutputEnabled, true);
});

