import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

// Use an isolated temporary SQLite/JSON data dir so tests never touch production data
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vesper-core-test-'));
process.env.VESPER_DATA_DIR = tempDir;

import { initSqliteDb } from '../sqliteDb.ts';
import { evaluateWithIntelligenceMirror } from './intelligenceMirror.ts';
import {
  analyzeLearningRequest,
  listLearningProgress,
  recordLearningProgress,
} from './learningMode.ts';
import {
  deleteGraphNodeForOwner,
  formatProjectContinuityContext,
  syncMemoryGraphForOwner,
  upsertProjectContinuityState,
} from './memoryGraph.ts';
import { extractStructuredDocumentText } from './documentParser.ts';
import {
  detectRequestedExportFormat,
  generateStructuredExport,
} from './outputExporter.ts';
import { saveExportArtifact, getExportArtifactForOwner } from './exportStore.ts';
import { generateSemanticConversationTitle } from './titleGenerator.ts';
import { synthesizeAcrossDocuments } from '../knowledge/documentSynthesis.ts';
import {
  cleanEvidenceSearchQuery,
  extractTopicFocusTokens,
  isEvidenceRelevantToQuery,
  splitComparisonEntities,
} from '../newsSync.ts';
import { extractLastingFactsFromMessage } from '../memoryManager.ts';

initSqliteDb();

test('Intelligence Mirror grades verified vs unknown responses honestly and strips placeholder URLs', () => {
  const verified = evaluateWithIntelligenceMirror({
    userText: 'Explain TCP vs UDP',
    draftReplyText:
      'TCP guarantees ordered delivery while UDP prioritizes low-latency datagrams. Check https://example.com/fake-link for details.',
    verificationStatus: 'verified_web',
    providerUsed: 'kestrel-native',
    sources: [{ title: 'Wikipedia — TCP', uri: 'https://en.wikipedia.org/wiki/TCP' }],
    contextChunks: [],
  });
  assert.equal(verified.confidenceTier, 'A');
  assert.ok(!verified.repairedReplyText.includes('https://example.com/fake-link'));
  assert.ok(verified.repairsApplied.length >= 1);

  const unknown = evaluateWithIntelligenceMirror({
    userText: 'What is the stock price right now?',
    draftReplyText: 'I cannot verify or confirm that current figure right now.',
    verificationStatus: 'unverified_fallback',
    providerUsed: 'kestrel-native',
    sources: [],
    contextChunks: [],
  });
  assert.equal(unknown.confidenceTier, 'D');
  assert.equal(unknown.knowledgeGaps.hasGap, true);
  assert.equal(unknown.knowledgeGaps.needsExternalResearch, true);
});

test('Intelligence Mirror detects JavaScript syntax errors cleanly without execution', () => {
  const badCode = evaluateWithIntelligenceMirror({
    userText: 'Write a JS helper',
    draftReplyText: '```js\nfunction broken( { return 1; }\n```',
    verificationStatus: 'conversational',
    providerUsed: 'gemini',
    sources: [],
    contextChunks: [],
  });
  const jsCheck = badCode.verificationChecks.find((c) => c.kind === 'code_syntax');
  assert.ok(jsCheck);
  assert.equal(jsCheck.ran, true);
  assert.equal(jsCheck.passed, false);
});

test('Memory Graph tracks active preferences, supersedes outdated memories, and enforces owner isolation', () => {
  const ownerA = 'owner-test-a';
  const ownerB = 'owner-test-b';
  const graph = syncMemoryGraphForOwner({
    ownerId: ownerA,
    userName: 'Alex',
    memoryNotes: [
      {
        id: 'm1',
        ownerId: ownerA,
        content: 'User prefers JavaScript for backend APIs',
        category: 'preference',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'm2',
        ownerId: ownerA,
        content: 'User prefers TypeScript for backend APIs',
        category: 'preference',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ],
  });

  assert.ok(graph.nodes.length >= 3);
  assert.ok(graph.edges.some((e) => e.relation === 'prefers'));
  assert.equal(deleteGraphNodeForOwner(ownerB, 'memnode-m1'), false);
  assert.equal(deleteGraphNodeForOwner(ownerA, 'memnode-m1'), true);
});

test('Project Continuity Engine stores and retrieves stack, components, bugs, and pending tasks', () => {
  const ownerId = 'owner-proj-1';
  const saved = upsertProjectContinuityState(ownerId, {
    projectName: 'Nova CMMS',
    objective: 'Factory preventative maintenance platform',
    architecture: 'Modular Express + SQLite + React SPA',
    stack: ['TypeScript', 'React', 'SQLite'],
    components: ['Work Orders', 'Asset Registry'],
    knownBugs: ['PDF print margin clip'],
    completedTasks: ['Auth schema'],
    pendingTasks: ['Implement QR asset scanner'],
    decisions: ['Use SQLite WAL mode for local reliability'],
  });
  assert.equal(saved.projectName, 'Nova CMMS');
  const ctx = formatProjectContinuityContext([saved], 'continue working on Nova CMMS pending tasks');
  assert.match(ctx, /Implement QR asset scanner/);
  assert.match(ctx, /PDF print margin clip/);
});

test('Interactive Learning Mode adapts levels and records topic progress in SQLite', () => {
  const plan = analyzeLearningRequest("Explain closures like I'm a beginner");
  assert.equal(plan.isLearningMode, true);
  assert.equal(plan.level, 'beginner');
  assert.match(plan.topic.toLowerCase(), /closures/);

  recordLearningProgress({
    ownerId: 'learner-1',
    topic: plan.topic,
    level: plan.level,
    conceptCovered: 'Lexical scope',
    incrementQuiz: true,
  });
  const list = listLearningProgress('learner-1');
  assert.equal(list.length, 1);
  assert.equal(list[0].checkQuestionsAnswered, 1);
});

test('Structured Output Engine exports valid XLSX, DOCX, PPTX, PDF and Document Parser extracts text back accurately', async () => {
  const sampleMarkdown = [
    '# Q4 Equipment Maintenance Report',
    '',
    '| Asset | Status | Cost |',
    '| --- | --- | --- |',
    '| Pump A1 | Operational | $420 |',
    '| Compressor B2 | Scheduled PM | $890 |',
  ].join('\n');

  for (const fmt of ['xlsx', 'docx', 'pptx', 'pdf'] as const) {
    const exported = generateStructuredExport({
      title: 'Equipment Report',
      content: sampleMarkdown,
      format: fmt,
    });
    assert.ok(exported.buffer.length > 100);
    if (fmt === 'pdf') {
      assert.ok(exported.buffer.subarray(0, 4).toString('latin1') === '%PDF');
    } else {
      assert.equal(exported.buffer.readUInt32LE(0), 0x04034b50); // PKZIP signature
    }

    const parsed = await extractStructuredDocumentText({
      buffer: exported.buffer,
      mimeType: exported.mimeType,
      originalName: exported.filename,
    });
    assert.ok(
      parsed.text.includes('Pump A1') || parsed.text.includes('Q4 Equipment Maintenance Report'),
      `Expected extracted text for ${fmt} to contain report data, got: ${parsed.text.slice(0, 200)}`,
    );
  }

  assert.equal(detectRequestedExportFormat('Make this into an Excel file'), 'xlsx');
  assert.equal(detectRequestedExportFormat('Export this as a PDF'), 'pdf');
  assert.equal(detectRequestedExportFormat('Download as Word doc'), 'docx');
  assert.equal(detectRequestedExportFormat('Export this in CMMS format'), 'csv');

  // Shared owner-isolated export registry check
  const sampleCsv = generateStructuredExport({
    title: 'CMMS Work Orders',
    content: sampleMarkdown,
    format: 'csv',
  });
  const ref = saveExportArtifact('user-1', sampleCsv);
  assert.ok(getExportArtifactForOwner('user-1', ref.id));
  assert.equal(getExportArtifactForOwner('user-2', ref.id), null);
});

test('Multi-Document Synthesis detects themes, contradictions, and gaps', () => {
  const report = synthesizeAcrossDocuments({
    query: 'Compare warranty latency terms across vendor proposals',
    chunks: [
      {
        id: 'chunk-1',
        sourceId: 'doc-1',
        sourceType: 'knowledge_document',
        title: 'Vendor Alpha Proposal',
        category: 'document',
        text: 'Vendor Alpha offers 24 month warranty and 99.9% uptime guarantees on all modules.',
        score: 0.9,
      },
      {
        id: 'chunk-2',
        sourceId: 'doc-2',
        sourceType: 'knowledge_document',
        title: 'Vendor Beta Proposal',
        category: 'document',
        text: 'Vendor Beta provides a 12 month warranty and 99.5% uptime guarantees across regions.',
        score: 0.88,
      },
    ],
  });
  assert.ok(report);
  assert.equal(report.documentCount, 2);
  assert.ok(report.contradictions.length >= 1);
  assert.ok(report.gaps.some((g) => g.toLowerCase().includes('latency')));
});

test('Semantic Title Generator and Live Evidence Query Cleaning prevent noisy titles and off-topic Wikipedia hits', () => {
  const title = generateSemanticConversationTitle({
    userText: 'Explain the difference between TCP and UDP with a compact comparison table.',
  });
  assert.match(title, /TCP.*UDP/i);

  const cleaned = cleanEvidenceSearchQuery(
    'Explain the difference between TCP and UDP with a compact comparison table.',
  );
  assert.equal(cleaned, 'TCP and UDP');
  const entities = splitComparisonEntities(
    cleaned,
    'Explain the difference between TCP and UDP with a compact comparison table.',
  );
  assert.deepEqual(entities, ['TCP', 'UDP']);
  const focus = extractTopicFocusTokens(
    'Explain the difference between TCP and UDP with a compact comparison table.',
  );
  assert.equal(
    isEvidenceRelevantToQuery({
      title: 'Bluetooth',
      bodyText: 'Bluetooth is a short-range wireless technology standard.',
      focusTokens: focus,
      entityQueries: entities,
    }),
    false,
  );
  assert.equal(
    isEvidenceRelevantToQuery({
      title: 'Transmission Control Protocol',
      bodyText: 'One of the main protocols of the Internet protocol suite.',
      focusTokens: focus,
      entityQueries: entities,
    }),
    true,
  );
});

test('Memory extractor ignores analogy level modifiers and Intelligence Mirror grades fetch-failure as Tier D', () => {
  const candidates = extractLastingFactsFromMessage("Explain closures like I'm a beginner");
  assert.equal(candidates.length, 0);

  const fallbackEval = evaluateWithIntelligenceMirror({
    userText: 'Explain closures like I am a beginner',
    draftReplyText:
      'I could not fetch a live answer right this second. Please send it once more in a moment.',
    verificationStatus: 'conversational',
    providerUsed: 'kestrel-native',
    sources: [],
    contextChunks: [],
  });
  assert.equal(fallbackEval.confidenceTier, 'D');
});
