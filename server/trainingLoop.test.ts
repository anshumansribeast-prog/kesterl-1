import assert from 'node:assert/strict';
import test from 'node:test';
import { initSqliteDb } from './sqliteDb.ts';
import {
  deleteVerifiedFact,
  listAllVerifiedFacts,
  updateTrainingState,
} from './store.ts';
import {
  configureTrainingDepsForTests,
  getTrainingState,
  parseTrainingChatCommand,
  pickNextTrainingTopic,
  runMaxKnowledgeTrainingSession,
  runSingleTrainingCycle,
  startTrainingLoop,
  stopTrainingLoop,
} from './trainingLoop.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';

test('parseTrainingChatCommand detects start, stop, status, and ignores normal questions', () => {
  const stop1 = parseTrainingChatCommand('stop');
  assert.equal(stop1.action, 'stop');

  const stop2 = parseTrainingChatCommand('Please stop the training loop now.');
  assert.equal(stop2.action, 'stop');

  const start = parseTrainingChatCommand(
    'Train my chatbot continuously every 30 seconds on Rust ownership, WebSockets until I say stop',
  );
  assert.equal(start.action, 'start');
  assert.equal(start.intervalSeconds, 30);
  assert.deepEqual(start.customTopics, ['Rust ownership', 'WebSockets']);

  const startUserPrompt = parseTrainingChatCommand(
    'training of LLM should be started now and until i say it to stop the training and the facts should be reala nd original and all types of knowledge it shuold have'
  );
  assert.equal(startUserPrompt.action, 'start');

  const status = parseTrainingChatCommand('What is the training status?');
  assert.equal(status.action, 'status');

  const normalQuestion = parseTrainingChatCommand('How do I stop memory leaks in React?');
  assert.equal(normalQuestion.action, 'none');
});

test('pickNextTrainingTopic prioritizes user custom topics and avoids duplicating verified facts', () => {
  const picked = pickNextTrainingTopic({
    customTopics: ['Already Saved Topic', 'Edge Computing'],
    existingFacts: [
      {
        id: 'f-1',
        topic: 'Already Saved Topic',
        summary: 'Saved summary text.',
        category: 'Tech',
        sourceUrls: ['https://example.com'],
        sourceTitles: ['Example'],
        confidence: 0.95,
        verifiedAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    dynamicQueue: [],
  });

  assert.equal(picked.topic, 'Edge Computing');
  assert.equal(picked.category, 'User Focus');
});

test('accuracy gate rejects low-confidence or sourceless findings and preserves clean verified facts', async () => {
  const uniqueTopic = `UnitTest Topic ${Date.now()}`;
  updateTrainingState({ status: 'idle', autoRun: false, customTopics: [] });

  // 1. Low confidence rejection
  configureTrainingDepsForTests({
    researchTopic: async () => ({
      verified: true,
      topic: `${uniqueTopic} Unreliable`,
      category: 'Test',
      summary: 'This summary is too uncertain to save into the verified dataset.',
      confidence: 0.52,
      sources: [{ title: 'Source', uri: 'https://example.com/unreliable' }],
    }),
    embed: async () => undefined,
  });

  const rejected = await runSingleTrainingCycle(`${uniqueTopic} Unreliable`);
  assert.equal(rejected.saved, false);
  assert.equal(rejected.log.status, 'rejected');
  assert.equal(
    listAllVerifiedFacts().some((f) => f.topic === `${uniqueTopic} Unreliable`),
    false,
  );

  // 2. Valid high-confidence & source-verified save
  configureTrainingDepsForTests({
    researchTopic: async () => ({
      verified: true,
      topic: uniqueTopic,
      category: 'AI & ML',
      summary:
        'Verified factual summary confirmed across authoritative official documentation with concrete architectural details and benchmark references.',
      confidence: 0.94,
      sources: [
        {
          title: 'Official Docs',
          uri: 'https://developer.mozilla.org/en-US/',
        },
      ],
    }),
    embed: async () => [0.1, 0.2, 0.3],
  });

  const accepted = await runSingleTrainingCycle(uniqueTopic);
  assert.equal(accepted.saved, true);
  assert.equal(accepted.log.status, 'added');
  assert.ok(
    listAllVerifiedFacts().some(
      (f) => f.topic === uniqueTopic && f.sourceUrls.length === 1,
    ),
  );
  if (accepted.fact) {
    deleteVerifiedFact(accepted.fact.id);
  }

  configureTrainingDepsForTests();
});

test('startTrainingLoop runs scheduled cycles until stopTrainingLoop halts it cleanly', async () => {
  const prevState = getTrainingState();
  const testTopic = `LoopCheck-${Date.now()}`;
  let callCount = 0;

  configureTrainingDepsForTests({
    researchTopic: async () => {
      callCount += 1;
      return {
        verified: true,
        topic: `${testTopic}-${callCount}`,
        category: 'Software Engineering',
        summary:
          'Authoritative Google-verified technical reference summarizing clean modular architecture and verification steps accurately.',
        confidence: 0.93,
        sources: [{ title: 'MDN Docs', uri: 'https://developer.mozilla.org/' }],
      };
    },
    embed: async () => [0.25, 0.75],
    expandTopics: async () => [],
  });

  try {
    const started = startTrainingLoop({
      intervalSeconds: 15,
      customTopics: [testTopic],
      delayMsOverride: 25,
    });
    assert.equal(started.status, 'running');
    assert.equal(started.autoRun, true);

    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.ok(callCount >= 1, `Expected at least 1 cycle to execute, got ${callCount}`);

    const stopped = stopTrainingLoop('Stopped by unit test');
    assert.equal(stopped.status, 'stopped');
    assert.equal(stopped.autoRun, false);
    assert.equal(stopped.nextCycleAt, undefined);

    const countAtStop = callCount;
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(callCount, countAtStop);
  } finally {
    for (const f of listAllVerifiedFacts()) {
      if (f.topic.startsWith(testTopic)) {
        deleteVerifiedFact(f.id);
      }
    }
    updateTrainingState({
      status: prevState.status,
      autoRun: prevState.autoRun,
      intervalSeconds: prevState.intervalSeconds,
      customTopics: prevState.customTopics.filter((t) => !t.startsWith('LoopCheck-')),
      recentLogs: prevState.recentLogs.filter((l) => !l.topic.includes('LoopCheck-')),
      cyclesCompleted: prevState.cyclesCompleted,
      factsAddedCount: prevState.factsAddedCount,
      factsUpdatedCount: prevState.factsUpdatedCount,
      stoppedAt: prevState.stoppedAt,
      currentTopic: undefined,
    });
    configureTrainingDepsForTests();
  }
});

test('parseTrainingChatCommand recognizes max-knowledge training command and runMaxKnowledgeTrainingSession populates DB + RAG', async () => {
  initSqliteDb(':memory:');
  const cmd1 = parseTrainingChatCommand('train my LLM to max knowledge');
  assert.equal(cmd1.action, 'max_train');
  const cmd2 = parseTrainingChatCommand('Run maximum knowledge training now');
  assert.equal(cmd2.action, 'max_train');

  const res = await runMaxKnowledgeTrainingSession({ liveWebCycles: 0 });
  assert.ok(
    res.totalVerifiedFacts >= 28,
    `Expected >= 28 verified facts after max training, got ${res.totalVerifiedFacts}`,
  );
  assert.ok(
    res.totalRagDocuments >= 25,
    `Expected >= 25 RAG documents in SQLite after max training, got ${res.totalRagDocuments}`,
  );

  // Verify English and Hindi knowledge retrieval works cleanly from the trained corpus
  const enReply = runKestrelNativeEngine({
    ownerId: 'user-max-test',
    isAdmin: false,
    userName: 'Tester',
    userText: 'Explain Transformer architecture and self-attention',
    history: [],
    verifiedFacts: listAllVerifiedFacts(),
    greetingQuotes: [],
    memoryNotes: [],
    projectProfiles: [],
  });
  assert.match(enReply.replyText, /attention|Transformer|Query|Key|Value/i);

  const hiReply = runKestrelNativeEngine({
    ownerId: 'user-max-test',
    isAdmin: false,
    userName: 'Tester',
    userText: 'ISRO चंद्रयान-3 के बारे में बताओ',
    history: [],
    verifiedFacts: listAllVerifiedFacts(),
    greetingQuotes: [],
    memoryNotes: [],
    projectProfiles: [],
  });
  assert.match(hiReply.replyText, /ISRO|इसरो|Chandrayaan|चंद्रयान/i);
});
