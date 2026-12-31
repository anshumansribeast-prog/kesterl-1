import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type {
  ChatMessage,
  MemoryNote,
  ProjectWebsiteProfile,
  VerifiedFact,
} from '../src/types/assistant.ts';
import { logChatTurnToFile } from './chatLogger.ts';
import { retrieveContextChunks } from './contextRetrieval.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';
import { extractLastingFactsFromMessage, mergeExtractedMemories } from './memoryManager.ts';
import { buildConversationMessagesArray, loadSystemPrompt } from './systemPrompt.ts';

const SAMPLE_FACTS: VerifiedFact[] = [
  {
    id: 'fact-kestrel-sync',
    topic: 'Kestrel Daily Backup Schedule',
    summary:
      'Automated nightly backups run at 02:30 UTC and snapshot the data folder behind Caddy TLS on port 3000.',
    category: 'Operations',
    sourceUrls: ['https://example.com/ops'],
    sourceTitles: ['Ops Runbook'],
    confidence: 0.96,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const SAMPLE_PROJECTS: ProjectWebsiteProfile[] = [
  {
    id: 'proj-cosmso-punah-pro',
    ownerId: 'admin-owner',
    name: 'Cosmso',
    domain: 'cosmso.punah.pro',
    url: 'https://cosmso.punah.pro',
    description: 'Creative workspace project hosted behind Caddy.',
    fedData: 'Focus on landing clarity and fast typography.',
    recommendationChoices: ['seo', 'design_ux'],
    customGuidance: 'Keep hero lightweight.',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

test('loadSystemPrompt loads standalone file and places system prompt first', () => {
  const prompt = loadSystemPrompt();
  assert.match(prompt, /You are Vesper/i);
  assert.match(prompt, /CORE (?:DOCTRINE|PHILOSOPHY)/);
  assert.match(prompt, /ADAPTIVE INTELLIGENCE BY TASK DOMAIN|DUAL-MODE ADAPTABILITY/);
  assert.match(prompt, /memory/i);
  assert.doesNotMatch(prompt, /laptop activity bridge/i);

  const history: ChatMessage[] = Array.from({ length: 24 }, (_, idx) => ({
    id: `m-${idx}`,
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `Turn ${idx}`,
    createdAt: '2026-12-01T00:00:00.000Z',
  }));

  const messages = buildConversationMessagesArray({
    systemPrompt: prompt,
    memoryNotesBlock: "- [identity] User's name is Alex",
    contextBlock: '[Context 1] Caddy handles TLS.',
    history,
    userText: 'Hello there',
    maxHistoryMessages: 16,
  });

  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /MEMORY NOTES/);
  assert.match(messages[0].content, /CONTEXT/);
  // 1 system + 16 trimmed history + 1 current user = 18
  assert.equal(messages.length, 18);
  assert.equal(messages[messages.length - 1].content, 'Hello there');
});

test('1. Greeting: hi returns warm natural response and never echoes', () => {
  const res = runKestrelNativeEngine({
    ownerId: 'u-1',
    userName: 'Friend',
    userText: 'hi',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });

  assert.notEqual(res.replyText.trim().toLowerCase(), 'hi');
  assert.ok(res.replyText.length > 20);
  assert.match(res.replyText, /hey|good to hear from you|help|working on/i);
});

test('2. Follow-up question stays on the active conversation topic', () => {
  const first = runKestrelNativeEngine({
    ownerId: 'u-1',
    userName: 'Alex',
    userText: 'Explain HTTPS and TLS security.',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(first.replyText, /HTTPS|TLS/i);

  const history: ChatMessage[] = [
    {
      id: 'u1',
      role: 'user',
      content: 'Explain HTTPS and TLS security.',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'a1',
      role: 'assistant',
      content: first.replyText,
      createdAt: '2026-12-01T00:00:01.000Z',
    },
  ];

  const followUp = runKestrelNativeEngine({
    ownerId: 'u-1',
    userName: 'Alex',
    userText: 'Tell me more detail about that.',
    history,
    verifiedFacts: [],
    memoryNotes: [],
  });

  assert.match(followUp.replyText, /HTTPS|TLS|certificate|AES-GCM/i);
});

test('3. Topic change pivots cleanly without forcing the old topic', () => {
  const history: ChatMessage[] = [
    {
      id: 'u1',
      role: 'user',
      content: 'Explain HTTPS and TLS security.',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'a1',
      role: 'assistant',
      content: 'HTTPS encrypts web traffic using TLS certificates.',
      createdAt: '2026-12-01T00:00:01.000Z',
    },
  ];

  const topicShift = runKestrelNativeEngine({
    ownerId: 'u-1',
    userName: 'Alex',
    userText: 'Write a TypeScript debounce function.',
    history,
    verifiedFacts: [],
    memoryNotes: [],
  });

  assert.match(topicShift.replyText, /debounce/i);
  assert.doesNotMatch(topicShift.replyText, /X\.509|AES-GCM/i);
});

test('4. Memory recall: extracts lasting facts and answers "what is my name?" accurately', () => {
  const unknownName = runKestrelNativeEngine({
    ownerId: 'u-2',
    userName: 'Guest',
    userText: 'what is my name?',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(unknownName.replyText, /don't have your name saved/i);

  const shareName = runKestrelNativeEngine({
    ownerId: 'u-2',
    userName: 'Guest',
    userText: 'My name is Priya and I am building a weather dashboard.',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });

  assert.ok(shareName.extractedMemories.length >= 1);
  assert.ok(
    shareName.updatedOwnerMemories.some((m) => /Priya/i.test(m.content)),
  );

  // Ask across a brand-new conversation (empty history, only persisted memoryNotes)
  const recallName = runKestrelNativeEngine({
    ownerId: 'u-2',
    userName: 'Guest',
    userText: 'what is my name?',
    history: [],
    verifiedFacts: [],
    memoryNotes: shareName.updatedOwnerMemories,
  });
  assert.match(recallName.replyText, /Priya/);
});

test('5. Verified facts and project profile CONTEXT retrieval grounds answers in chunks', () => {
  const chunks = retrieveContextChunks({
    query: 'What is the daily backup schedule behind Caddy TLS?',
    verifiedFacts: SAMPLE_FACTS,
    projectProfiles: SAMPLE_PROJECTS,
  });
  assert.ok(chunks.length >= 1);
  assert.equal(chunks[0].title, 'Kestrel Daily Backup Schedule');

  const res = runKestrelNativeEngine({
    ownerId: 'admin-owner',
    isAdmin: true,
    userName: 'Admin',
    userText: 'What is the Kestrel daily backup schedule?',
    history: [],
    verifiedFacts: SAMPLE_FACTS,
    projectProfiles: SAMPLE_PROJECTS,
    memoryNotes: [],
  });

  assert.equal(res.verificationStatus, 'verified_database');
  assert.match(res.replyText, /02:30 UTC/i);
  assert.match(res.replyText, /Kestrel Daily Backup Schedule/);
  assert.doesNotMatch(res.replyText, /CONVERSATION STYLE/);
});

test('fact extraction updates existing name cleanly and file logger appends valid JSONL', () => {
  const existing: MemoryNote[] = [
    {
      id: 'mem-1',
      ownerId: 'u-3',
      content: "User's name is OldName",
      category: 'identity',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const facts = extractLastingFactsFromMessage('Call me Rohan');
  const merged = mergeExtractedMemories(existing, 'u-3', facts);
  assert.equal(merged.updatedNotes.length, 1);
  assert.equal(merged.updatedNotes[0].content, "User's name is Rohan");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kestrel-log-'));
  const tmpLog = path.join(tmpDir, 'chat-logs.jsonl');
  logChatTurnToFile(
    {
      timestamp: '2026-12-03T00:00:00.000Z',
      userId: 'u-3',
      conversationId: 'conv-test',
      userMessage: 'hi',
      assistantReply: 'Hey! Good to hear from you.',
      historyMessagesIncluded: 0,
      memoryNotesCount: 1,
      contextChunksUsed: [],
      extractedMemories: [],
      messagesSent: [{ role: 'user', content: 'hi' }],
      verificationStatus: 'conversational',
      latencyMs: 2,
    },
    tmpLog,
  );
  const lines = fs.readFileSync(tmpLog, 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.userMessage, 'hi');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('casual greetings know account username and include "how are you" quotes', () => {
  const hiRes = runKestrelNativeEngine({
    ownerId: 'u-named',
    userName: 'Aarav Sharma',
    userText: 'hi',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(hiRes.replyText, /Aarav/);
  assert.match(hiRes.replyText, /"/);

  const howAreYouRes = runKestrelNativeEngine({
    ownerId: 'u-named',
    userName: 'Aarav Sharma',
    userText: 'hi how are you?',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(howAreYouRes.replyText, /Aarav/);
  assert.match(howAreYouRes.replyText, /doing|energized|wonderfully/i);
  assert.match(howAreYouRes.replyText, /"/);

  const morningRes = runKestrelNativeEngine({
    ownerId: 'u-named',
    userName: 'Aarav Sharma',
    userText: 'good morning kestrel',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(morningRes.replyText, /Good morning, Aarav/i);

  const thanksRes = runKestrelNativeEngine({
    ownerId: 'u-named',
    userName: 'Aarav Sharma',
    userText: 'thank you!',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(thanksRes.replyText, /welcome, Aarav/i);

  const recallAccountName = runKestrelNativeEngine({
    ownerId: 'u-named',
    userName: 'Aarav Sharma',
    userText: 'what is my name?',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(recallAccountName.replyText, /Aarav Sharma/);
});

test('custom Firebase greeting quotes override defaults cleanly', () => {
  const customReply = runKestrelNativeEngine({
    ownerId: 'u-custom',
    userName: 'Maya',
    userText: 'how are you?',
    history: [],
    verifiedFacts: [],
    greetingQuotes: [
      {
        id: 'greet-firebase-custom-1',
        category: 'how_are_you',
        triggers: ['how are you'],
        quoteText: 'Stay curious, stay kind, keep shipping.',
        replyTemplate: 'Feelin great, {name}! "{quote}" Ready when you are!',
        visibility: 'public_greeting',
        createdByUid: 'admin-1',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
    ],
    memoryNotes: [],
  });
  assert.equal(
    customReply.replyText,
    'Feelin great, Maya! "Stay curious, stay kind, keep shipping." Ready when you are!',
  );
});

test('Free Chat Guest is not addressed as "Free" in Hindi casual replies', () => {
  const res = runKestrelNativeEngine({
    ownerId: 'guest-1',
    userName: 'Free Chat Guest',
    userText: 'नमस्ते! मेरे दोस्त के साथ एक मज़ेदार बातचीत शुरू करो',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.doesNotMatch(res.replyText, /\bFree\b/i);
  assert.match(res.replyText, /दोस्त|बातचीत|किस्सा/);
});

test('greeting-prefixed natural math queries solve deterministically instead of matching capabilities boilerplate', () => {
  const res = runKestrelNativeEngine({
    ownerId: 'guest-2',
    userName: 'Free Chat Guest',
    userText: 'Hello Vesper, what is the square root of 144?',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(res.replyText, /\*\*12\*\*/);
  assert.doesNotMatch(res.replyText, /verified knowledge database/i);

  const capRes = runKestrelNativeEngine({
    ownerId: 'guest-2',
    userName: 'Free Chat Guest',
    userText: 'what can Vesper do?',
    history: [],
    verifiedFacts: [],
    memoryNotes: [],
  });
  assert.match(capRes.replyText, /Image Studio/);
});

