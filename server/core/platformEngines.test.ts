import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildKnowledgeGapRadar,
  buildKnowledgeTimeMachineReport,
  classifyDomainId,
  compareTimelineEntries,
  detectTimelineShifts,
  detectTimeMachineQuery,
  extractEffectiveDateFromText,
  formatTimeMachineMarkdown,
  TIME_MACHINE_CATALOG,
  VESPER_18_DOMAINS,
} from './knowledgeTimeMachine.ts';
import {
  discoverAlternativeSolutions,
  scanForPredictiveProblems,
} from './predictiveProblemEngine.ts';
import {
  analyzeConversationEvolution,
  evolveAnswer,
  transformAnswerExplanation,
} from './answerIntelligence.ts';
import {
  deleteAnswerWorkspace,
  deleteKnowledgeTimelineSnapshot,
  deleteResearchRecord,
  insertKnowledgeTimelineSnapshot,
  insertPredictiveFindings,
  insertProjectDecision,
  listAnswerWorkspaces,
  listKnowledgeGapLogs,
  listKnowledgeTimelineSnapshots,
  listPredictiveFindings,
  listProjectDecisions,
  listResearchRecords,
  recordKnowledgeGap,
  resolveKnowledgeGap,
  updatePredictiveFindingStatus,
  updateProjectDecisionStatus,
  upsertAnswerWorkspace,
  upsertResearchRecord,
} from '../sqliteDb.ts';
import type { VerifiedFact } from '../../src/types/assistant.ts';

const SAMPLE_FACTS: VerifiedFact[] = [
  {
    id: 'f1',
    topic: 'Black Holes Event Horizon',
    summary: 'Event horizons mark the boundary beyond which light cannot escape gravity.',
    category: 'physics',
    sourceTitles: ['NASA Astrophysics'],
    sourceUrls: ['https://science.nasa.gov/'],
    confidence: 0.92,
    verifiedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'f2',
    topic: 'SQLite WAL Transactions',
    summary: 'Write-Ahead Logging allows concurrent readers alongside one writer in SQLite.',
    category: 'programming',
    sourceTitles: ['SQLite Docs'],
    sourceUrls: ['https://www.sqlite.org/wal.html'],
    confidence: 0.95,
    verifiedAt: '2024-01-10T00:00:00.000Z',
    updatedAt: '2024-01-10T00:00:00.000Z',
  },
];

describe('Knowledge Time Machine & Gap Radar', () => {
  it('builds chronological timeline distinguishing historical vs current black hole knowledge', () => {
    const report = buildKnowledgeTimeMachineReport({
      topic: 'Black Holes',
      snapshots: [],
      facts: [
        ...SAMPLE_FACTS,
        {
          id: 'f_noise',
          topic: 'CRISPR cholesterol trial',
          summary: 'CRISPR gene-editing therapy safely lowers cholesterol and triglycerides.',
          category: 'biology',
          sourceTitles: ['MedicalXpress'],
          sourceUrls: ['https://example.com/crispr'],
          confidence: 0.9,
          verifiedAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
    });
    assert.ok(report.entries.length >= 3);
    assert.ok(report.historicalCount >= 1);
    assert.ok(report.currentCount >= 1);
    assert.equal(report.entries[0].era, 'historical');
    assert.equal(report.entries[report.entries.length - 1].era, 'current');
    assert.equal(report.entries.some((e) => e.summary.includes('cholesterol')), false);
  });

  it('parses natural-language evolution queries with year ranges without hijacking build prompts', () => {
    const sci = detectTimeMachineQuery('Show me how our understanding of black holes has evolved');
    assert.equal(sci.matched, true);
    assert.equal(sci.topic.toLowerCase(), 'black holes');
    assert.equal(sci.category, 'scientific');

    const spec = detectTimeMachineQuery('How has TLS evolved from 1999 to 2024?');
    assert.equal(spec.matched, true);
    assert.equal(spec.fromYear, 1999);
    assert.equal(spec.toYear, 2024);
    assert.equal(spec.category, 'technical_spec');

    const buildReq = detectTimeMachineQuery('Create a website about the history of space');
    assert.equal(buildReq.matched, false);
  });

  it('supports scientific & technical-spec catalog, year/origin filtering, side-by-side diffs, and markdown output', () => {
    assert.ok(TIME_MACHINE_CATALOG.some((c) => c.category === 'scientific'));
    assert.ok(TIME_MACHINE_CATALOG.some((c) => c.category === 'technical_spec'));

    const tlsReport = buildKnowledgeTimeMachineReport({
      topic: 'TLS',
      snapshots: [],
      facts: [],
      fromYear: 1999,
      toYear: 2020,
    });
    assert.equal(tlsReport.category, 'technical_spec');
    assert.ok(tlsReport.entries.every((e) => {
      const yr = Number(e.effectiveDate.slice(0, 4));
      return yr >= 1999 && yr <= 2020;
    }));
    assert.ok(tlsReport.entries.some((e) => e.specVersion === 'TLS 1.3'));
    assert.ok(tlsReport.comparison !== null);

    const diff = compareTimelineEntries(tlsReport.entries[0], tlsReport.entries[tlsReport.entries.length - 1]);
    assert.ok(diff.yearsElapsed >= 18);
    assert.equal(diff.shiftKind, 'contradiction');

    const md = formatTimeMachineMarkdown(tlsReport);
    assert.ok(md.includes('Knowledge Time Machine — TLS'));
    assert.ok(md.includes('#/time-machine'));

    assert.equal(extractEffectiveDateFromText('RFC 8446 published in 2018-08 defined TLS 1.3', '2027-01-01'), '2018-08-01');
  });

  it('detects contradictions and refinements across dated timeline entries', () => {
    const shifts = detectTimelineShifts([
      {
        id: '1',
        effectiveDate: '2020-01-01',
        periodLabel: '2020',
        summary: 'Monolithic database handled reads smoothly.',
        conclusion: 'Single node was sufficient.',
        originKind: 'historical_record',
        sourceKind: 'snapshot',
        sourceTitle: 'Arch v1',
        confidence: 'medium',
        era: 'historical',
      },
      {
        id: '2',
        effectiveDate: '2026-01-01',
        periodLabel: '2026',
        summary: 'However, single node is no longer sufficient and was replaced by read replicas.',
        conclusion: 'Revised architecture needed for multi-region scale.',
        originKind: 'verified_information',
        sourceKind: 'snapshot',
        sourceTitle: 'Arch v2',
        confidence: 'high',
        era: 'current',
      },
    ]);
    assert.equal(shifts.length, 1);
    assert.equal(shifts[0].kind, 'contradiction');
  });

  it('computes Gap Radar across all 18 domains and flags outdated/missing domains accurately', () => {
    const radar = buildKnowledgeGapRadar({
      facts: SAMPLE_FACTS,
      gapLogs: [
        {
          id: 'g1',
          domainId: 'chemistry',
          topic: 'Organic Reaction Mechanisms',
          reason: 'Tier D miss during chat',
          severity: 'high',
          resolved: false,
          occurrences: 2,
          lastSeenAt: new Date().toISOString(),
        },
      ],
      nowMs: Date.parse('2027-01-01T00:00:00.000Z'),
    });
    assert.equal(radar.domains.length, VESPER_18_DOMAINS.length);
    assert.equal(VESPER_18_DOMAINS.length, 18);
    assert.ok(radar.totalOpenGaps === 1);
    const chem = radar.domains.find((d) => d.domainId === 'chemistry');
    assert.equal(chem?.status, 'missing');
    assert.equal(classifyDomainId('LIGO gravitational waves'), 'physics');
  });
});

describe('Predictive Problem Detection & Alternative Solution Discovery', () => {
  it('flags security, SQL, config, and dependency risks strictly as potential', () => {
    const riskyCode = `
      const API_KEY = "sk_live_1234567890abcdef";
      app.post('/items', (req, res) => {
        const sql = "SELECT * FROM items WHERE id = " + req.body.id;
        return eval(req.body.expr);
      });
      // {"moment": "latest"}
      const deps = { "axios": "*" };
    `;
    const findings = scanForPredictiveProblems({
      ownerId: 'u_test',
      targetLabel: 'server.js',
      sourceText: riskyCode,
    });
    assert.ok(findings.length >= 4);
    assert.ok(findings.every((f) => f.status === 'potential'));
    assert.ok(findings.some((f) => f.category === 'security' && f.severity === 'critical'));
    assert.ok(findings.some((f) => f.category === 'dependency'));
  });

  it('scores 3 alternative solutions and adapts recommendation to priority', () => {
    const simpleRes = discoverAlternativeSolutions({
      problem: 'Choose database storage for our app',
      priority: 'simplicity',
    });
    const scaleRes = discoverAlternativeSolutions({
      problem: 'Choose database storage for our app',
      priority: 'scalability',
    });
    assert.equal(simpleRes.options.length, 3);
    assert.equal(scaleRes.options.length, 3);
    assert.equal(simpleRes.options.filter((o) => o.recommended).length, 1);
    assert.equal(scaleRes.options[0].title, 'Hybrid Read-Cache + Relational Primary');
    assert.equal(simpleRes.options[0].title, 'Embedded SQLite (WAL mode)');
  });
});

describe('Answer Intelligence & Conversation Evolution', () => {
  it('transforms answers across all 5 explainability levels cleanly', () => {
    const base = 'SQLite WAL enables concurrent reads while a single write transaction commits. Always keep backups verified. Check schema indexes on owner_id columns.';
    for (const level of ['quick', 'detailed', 'technical', 'evidence', 'step_by_step'] as const) {
      const out = transformAnswerExplanation({
        answer: base,
        level,
        confidenceTier: 'A',
        confidenceLabel: 'Verified',
        sources: [{ title: 'SQLite WAL', uri: 'https://www.sqlite.org/wal.html' }],
      });
      assert.equal(out.level, level);
      assert.ok(out.content.length > 20);
    }
  });

  it('evolves dense answers while preserving factual content and adding structure', () => {
    const dense =
      'Vesper uses SQLite WAL for local persistence. It supports atomic writes with foreign keys enabled. Queries remain parameterized to stop injection. Backups should run regularly to protect state.';
    const evolved = evolveAnswer({
      answer: dense,
      prompt: 'Explain Vesper database architecture',
      confidenceTier: 'A',
    });
    assert.ok(evolved.improvementsApplied.length >= 2);
    assert.ok(evolved.improvedContent.includes('SQLite WAL'));
    assert.ok(evolved.improvedContent.includes('Provenance:'));
  });

  it('detects deepening vs topic_shift accurately across astronomy to finance', () => {
    const deep = analyzeConversationEvolution(
      ['Tell me about astronomy', 'Explain black holes'],
      'How do gravitational waves work?',
    );
    assert.equal(deep.transition, 'deepening');
    assert.ok(deep.topicChain.length >= 2);

    const shift = analyzeConversationEvolution(
      ['Explain black holes'],
      '100 USD to INR exchange rate',
    );
    assert.equal(shift.transition, 'topic_shift');
  });
});

describe('SQLite Migration 12 Persistence CRUD', () => {
  it('persists snapshots, research records, decisions, findings, workspaces, and gap logs scoped by owner', () => {
    const ownerId = `test_owner_${Date.now()}`;
    const now = new Date().toISOString();

    const snap = insertKnowledgeTimelineSnapshot({
      id: `snap_${Date.now()}`,
      ownerId,
      topic: 'Vesper Test Topic',
      periodLabel: '2027 QA',
      effectiveDate: '2027-01-01',
      summary: 'Verified initial snapshot for migration 12.',
      conclusion: 'Migration 12 works cleanly.',
      originKind: 'verified_information',
      sourceTitle: 'Unit Test',
      confidence: 'high',
      isCurrent: true,
      createdAt: now,
    });
    assert.ok(listKnowledgeTimelineSnapshots(ownerId, 'Vesper Test Topic').some((s) => s.id === snap.id));
    assert.equal(deleteKnowledgeTimelineSnapshot('wrong_owner', snap.id), false);
    assert.equal(deleteKnowledgeTimelineSnapshot(ownerId, snap.id), true);

    const resRec = upsertResearchRecord({
      id: `res_${Date.now()}`,
      ownerId,
      topic: 'WAL Mode',
      question: 'Does WAL allow concurrent reads?',
      discoveries: ['Yes, readers do not block writers'],
      sources: [{ title: 'SQLite Docs' }],
      technicalSpecs: ['PRAGMA journal_mode=WAL'],
      unresolvedQuestions: ['Multi-host NFS caveats'],
      confidence: 'high',
      createdAt: now,
      updatedAt: now,
    });
    assert.ok(listResearchRecords(ownerId).some((r) => r.id === resRec.id));
    assert.equal(deleteResearchRecord(ownerId, resRec.id), true);

    const dec = insertProjectDecision({
      id: `dec_${Date.now()}`,
      ownerId,
      projectId: 'proj_test',
      title: 'Use SQLite WAL',
      context: 'Need embedded reliable persistence',
      decision: 'SQLite WAL with versioned migrations',
      rationale: 'Zero external infra dependency',
      alternatives: ['In-memory JSON', 'External Postgres'],
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    assert.ok(listProjectDecisions(ownerId, 'proj_test').some((d) => d.id === dec.id));
    assert.equal(updateProjectDecisionStatus(ownerId, dec.id, 'superseded'), true);

    const findings = scanForPredictiveProblems({
      ownerId,
      targetLabel: 'test.ts',
      sourceText: 'eval("1+1")',
    });
    insertPredictiveFindings(findings);
    assert.ok(listPredictiveFindings(ownerId).length >= 1);
    assert.equal(updatePredictiveFindingStatus(ownerId, findings[0].id, 'resolved'), true);

    const ws = upsertAnswerWorkspace({
      id: `ws_${Date.now()}`,
      ownerId,
      title: 'Test Workspace',
      architectureNotes: 'Notes',
      featureSpecs: 'Specs',
      codeNotes: 'Code',
      testingNotes: 'Tests',
      tasks: [{ id: 't1', title: 'Run tests', status: 'in_progress' }],
      createdAt: now,
      updatedAt: now,
    });
    assert.ok(listAnswerWorkspaces(ownerId).some((w) => w.id === ws.id));
    assert.equal(deleteAnswerWorkspace(ownerId, ws.id), true);

    const gap = recordKnowledgeGap({
      ownerId,
      domainId: 'astronomy',
      topic: `Test Gap ${Date.now()}`,
      reason: 'Unit test gap entry',
      severity: 'low',
    });
    assert.ok(listKnowledgeGapLogs(100).some((g) => g.id === gap.id));
    assert.equal(resolveKnowledgeGap(gap.id), true);
  });
});
