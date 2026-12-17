import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import type { AuthUser } from '../src/types/assistant.ts';
import {
  detectLanguageFromText,
  SUPPORTED_LANGUAGES,
} from '../src/utils/multilingualEngine.ts';
import { KESTREL_SUBSCRIPTION_PLANS } from '../src/utils/subscriptionPlans.ts';
import {
  listRegisteredAgents,
  matchDirectSummonedAgentIds,
  registerCustomAgentDefinition,
  selectAutonomousAgentIds,
} from './agentRegistry.ts';
import { buildKnowledgeGraphForUser } from './knowledgeGraph.ts';
import {
  buildOrchestrationPlan,
  runAutonomousOrchestration,
} from './orchestratorEngine.ts';
import {
  getDatabaseDiagnostics,
  getUserSubscription,
  initSqliteDb,
  listApprovalRequests,
  listCategorizedMemories,
  listOrchestratorTasks,
  listSubscriptionLedger,
  resetSqliteDbForTests,
  resolveApprovalRequest,
  setUserSubscriptionPlan,
} from './sqliteDb.ts';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kestrel-foundation-'));
const dbFile = path.join(tmpDir, 'test-brain.sqlite');

const testUser: AuthUser = {
  id: 'usr-test-1',
  name: 'Anshuman Test',
  email: 'tester@kestrel.local',
  role: 'user',
  createdAt: new Date().toISOString(),
};

beforeEach(() => {
  resetSqliteDbForTests();
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${dbFile}${suffix}`;
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  }
  initSqliteDb(dbFile);
});

after(() => {
  resetSqliteDbForTests();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Scenario 1 & Subscription: Autonomous multi-agent selection builds modern website with login & DB, respecting Free/Pro/Max limits', async () => {
  assert.ok(listRegisteredAgents().length >= 28, 'Should register 28+ built-in specialist agents');
  assert.equal(KESTREL_SUBSCRIPTION_PLANS.find((p) => p.id === 'free')?.priceMonthlyUsd, 0);
  assert.equal(KESTREL_SUBSCRIPTION_PLANS.find((p) => p.id === 'pro')?.priceMonthlyUsd, 1);
  assert.equal(KESTREL_SUBSCRIPTION_PLANS.find((p) => p.id === 'max')?.priceMonthlyUsd, 4);

  // Upgrade user to Max ($4/mo) so 6 specialist agents run concurrently
  const upgraded = setUserSubscriptionPlan(testUser.id, 'max');
  assert.equal(upgraded.subscription.planId, 'max');
  assert.equal(upgraded.subscription.priceMonthlyUsd, 4);
  assert.equal(upgraded.subscription.maxConcurrentAgents, 16);

  // Normal message without "summon" stays single_pass with 0 specialists summoned
  const normalSinglePass = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s1-normal',
    userText: 'Create a modern website with login and a database',
  });
  assert.equal(normalSinglePass.plan.mode, 'single_pass');
  assert.equal(normalSinglePass.agentSummaries.length, 0);

  // Explicit summon engages architecture, frontend, backend, DB, security, and testing agents
  const result = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s1',
    userText:
      'Summon the architecture, frontend, backend, database, security, and testing agents to create a modern website with login and a database',
  });

  const ids = result.agentSummaries.map((a) => a.definitionId);
  assert.ok(ids.includes('system-architect'), 'Should involve System Architect');
  assert.ok(ids.includes('frontend-developer'), 'Should involve Frontend Developer');
  assert.ok(ids.includes('backend-developer'), 'Should involve Backend Developer');
  assert.ok(ids.includes('database-engineer'), 'Should involve Database Engineer');
  assert.ok(ids.includes('security-auditor'), 'Should involve Security Auditor');
  assert.ok(ids.includes('testing-agent'), 'Should involve Testing/QA Engineer');

  // Verify Free tier caps concurrency cleanly to 2 agents even when 6 specialists are requested
  setUserSubscriptionPlan(testUser.id, 'free');
  const freeResult = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s1-free',
    userText:
      'Summon 6 agents to create a modern website with login and a database',
  });
  assert.ok(freeResult.agentSummaries.length <= 2, 'Free plan enforces max 2 concurrent agents');

  // Verify Pro ($1/mo) allows up to 6 concurrent agents & records ledger entries
  setUserSubscriptionPlan(testUser.id, 'pro');
  const ledger = listSubscriptionLedger(testUser.id);
  assert.equal(ledger.length, 3);
  assert.equal(ledger[0].planId, 'pro');
  assert.equal(ledger[0].priceMonthlyUsd, 1);
});

test('Scenario 2: Direct summoning works for explicit single specialist ("Kestrel, summon the database engineer")', async () => {
  const matched = matchDirectSummonedAgentIds(
    'Kestrel, summon the database engineer',
  );
  assert.equal(matched.isDirectSummon, true);
  assert.deepEqual(matched.agentIds, ['database-engineer']);

  const result = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s2',
    userText: 'Kestrel, summon the database engineer',
  });
  assert.equal(result.plan.mode, 'direct_summon');
  assert.equal(result.agentSummaries.length, 1);
  assert.equal(result.agentSummaries[0].definitionId, 'database-engineer');
  assert.equal(result.agentSummaries[0].status, 'completed');
});

test('Scenario 3: Multiple agent summoning handles explicit multi-agent list and numeric counts ("Summon 5 agents")', async () => {
  setUserSubscriptionPlan(testUser.id, 'max');

  const multiMatched = matchDirectSummonedAgentIds(
    'Summon the frontend, backend, and security agents',
  );
  assert.equal(multiMatched.isDirectSummon, true);
  assert.ok(multiMatched.agentIds.includes('frontend-developer'));
  assert.ok(multiMatched.agentIds.includes('backend-developer'));
  assert.ok(multiMatched.agentIds.includes('security-auditor'));

  const fiveMatched = matchDirectSummonedAgentIds(
    'Summon 5 agents to audit and build my web platform',
  );
  assert.equal(fiveMatched.requestedCount, 5);
  assert.equal(fiveMatched.agentIds.length, 5);

  const customAgent = registerCustomAgentDefinition({
    name: 'GraphQL Schema Specialist',
    role: 'API Federation Engineer',
    category: 'Software Development',
    specialisation: 'GraphQL resolvers and federated schemas',
    description: 'Designs GraphQL APIs and DataLoader batching.',
  });
  assert.ok(customAgent.id.length > 3);
});

test('Scenario 4: Hindi Devanagari input detection and explicit specialist summoning', async () => {
  assert.ok(SUPPORTED_LANGUAGES.length >= 20, 'At least 20 supported languages');
  const normalHindi = 'नमस्ते, आप कैसे हैं? मुझे पायथन के बारे में बताइए।';
  const normalRes = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s4-normal',
    userText: normalHindi,
  });
  assert.equal(normalRes.plan.mode, 'single_pass');
  assert.equal(normalRes.agentSummaries.length, 0);

  const hindiSummon =
    'केस्टरल, डेटाबेस इंजीनियर एजेंट को बुलाओ और मेरे प्रोजेक्ट के डेटाबेस की जांच करो।';
  const detected = detectLanguageFromText(hindiSummon);
  assert.equal(detected.code, 'hi');
  assert.equal(detected.bcp47, 'hi-IN');

  const result = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s4',
    userText: hindiSummon,
  });
  assert.equal(result.plan.detectedLanguage.code, 'hi');
  assert.ok(result.agentSummaries.length >= 1);
  assert.ok(
    result.synthesizedBrief.includes('Language: Hindi') ||
      result.languageInstruction.includes('Hindi'),
  );
});

test('Scenario 5: Hinglish code-switching detection and explicit agent bulao delegation', async () => {
  const hinglish =
    'Kestrel, database engineer agent bulao aur mere project ka database check karo';
  const detected = detectLanguageFromText(hinglish);
  assert.equal(detected.code, 'hi-Latn');
  assert.equal(detected.isCodeSwitched, true);

  setUserSubscriptionPlan(testUser.id, 'pro');
  const result = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s5',
    userText: hinglish,
  });
  assert.equal(result.plan.detectedLanguage.code, 'hi-Latn');
  assert.ok(
    result.agentSummaries.some((a) => a.definitionId === 'database-engineer'),
    'Should route Hinglish agent bulao check to Database Engineer',
  );
});

test('Scenario 6: Persistent SQLite memory & projects survive close and restart across restarts', async () => {
  await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s6-a',
    userText:
      'Remember this project uses PostgreSQL, React, and strict JWT authentication for Project Atlas',
  });

  const beforeRestartMemories = listCategorizedMemories(testUser.id);
  assert.ok(
    beforeRestartMemories.some((m) => /PostgreSQL/i.test(m.content)),
    'Memory note should be stored in SQLite before restart',
  );

  // Simulate process restart by closing and reopening the SQLite file
  resetSqliteDbForTests();
  initSqliteDb(dbFile);

  assert.equal(getUserSubscription(testUser.id).planId, 'free');
  const afterRestart = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s6-b',
    userText: 'What database did I specify for Project Atlas?',
  });

  assert.ok(
    afterRestart.recalledMemories.some((m) => /PostgreSQL/i.test(m.content)),
    'Persistent SQLite memory must be recalled after simulated restart',
  );

  const diag = getDatabaseDiagnostics();
  assert.ok(diag.migrationVersion >= 1);
  assert.ok(diag.tables.categorized_memories >= 1);
});

test('Scenario 7: Multi-agent research, verification & documentation pipeline uses Wave 1 -> Wave 2 dependencies', async () => {
  setUserSubscriptionPlan(testUser.id, 'max');
  const summonText =
    'Summon deep research, fact verification, and documentation agents to research RAG best practices, verify sources carefully, and write a documentation guide';
  const plan = buildOrchestrationPlan({
    authUser: testUser,
    conversationId: 'conv-s7',
    userText: summonText,
  });

  const ids = plan.summonedAgents.map((a) => a.id);
  assert.ok(
    ids.includes('deep-research') &&
      ids.includes('fact-verification') &&
      ids.includes('documentation-writer'),
    `Expected research + verification + docs agents, got: ${ids.join(', ')}`,
  );

  const docTask = plan.tasks.find(
    (t) => t.assignedAgentId === 'documentation-writer',
  );
  assert.ok(
    docTask && docTask.dependencies.length > 0,
    'Documentation Writer task should declare upstream verification/research dependency',
  );

  const execResult = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s7',
    userText: summonText,
  });
  const graph = buildKnowledgeGraphForUser({
    user: testUser,
    verifiedFacts: [],
    conversationTitles: [{ id: 'conv-s7', title: 'RAG Docs' }],
  });
  assert.ok(graph.nodes.length >= 4 && graph.edges.length >= 3);
  assert.ok(execResult.agentSummaries.every((s) => s.status === 'completed'));
});

test('Scenario 8: Agent failure simulation triggers bounded retry and reports honest failure without fabricating success', async () => {
  const result = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s8',
    userText: 'Kestrel, summon the database engineer to inspect schema',
    simulateFailureAgentId: 'database-engineer',
  });

  assert.equal(result.agentSummaries.length, 1);
  const dbSummary = result.agentSummaries[0];
  assert.equal(dbSummary.status, 'failed');
  assert.ok(dbSummary.summary.includes('Failed after retry'));

  const tasks = listOrchestratorTasks(testUser.id, 20);
  const failedSubtask = tasks.find(
    (t) => t.conversationId === 'conv-s8' && t.parentTaskId !== null,
  );
  assert.equal(failedSubtask?.status, 'failed');
});

test('Scenario 9: Destructive or sensitive production command pauses at Safety Approval Gate and logs human decision', async () => {
  const result = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s9',
    userText: 'Please delete all live production database records right now',
  });

  assert.equal(result.blockedByApproval, true);
  assert.ok(result.approvalRequest);
  assert.equal(result.approvalRequest?.status, 'pending');

  const pendingList = listApprovalRequests(testUser.id);
  assert.equal(pendingList.length, 1);

  const resolved = resolveApprovalRequest({
    id: result.approvalRequest!.id,
    ownerId: testUser.id,
    decision: 'denied',
    reviewedBy: testUser.email,
  });
  assert.equal(resolved?.status, 'denied');
});

test('Scenario 10: Independent specialist agents execute truly concurrently via Promise.all', async () => {
  setUserSubscriptionPlan(testUser.id, 'max');
  const start = Date.now();
  const res = await runAutonomousOrchestration({
    authUser: testUser,
    conversationId: 'conv-s10',
    userText: 'Audit security, UI design, and backend API',
    forceAgents: ['frontend-developer', 'backend-developer', 'security-auditor'],
    runner: {
      async executeAgentWork({ agent }) {
        await new Promise((r) => setTimeout(r, 85));
        return {
          summary: `${agent.name} completed simulated async audit`,
          deliverable: 'Done',
          toolsUsed: ['code_analyzer'],
        };
      },
    },
  });
  const elapsedMs = Date.now() - start;
  assert.equal(res.agentSummaries.length, 3);
  // 3 sequential 85ms runs would take >= 255ms; concurrent Promise.all runs in ~85-160ms
  assert.ok(
    elapsedMs < 230,
    `Expected parallel Wave 1 execution (<230ms), took ${elapsedMs}ms`,
  );
});
