/**
 * Vesper Intelligence Platform API Routes
 *
 * Unified, authenticated REST endpoints powering:
 *   - Vesper Control Centre (real-time health, live web breakers, optional providers, runtime awareness)
 *   - Knowledge Time Machine (chronological snapshots & shift/contradiction detection)
 *   - Knowledge Gap Radar (18-domain coverage, freshness, provenance & real logged query gaps)
 *   - Research Memory (structured persistent research records)
 *   - Project Decision History (architectural decisions, rationale & alternatives)
 *   - Predictive Problem Detection & Alternative Solution Discovery
 *   - Interactive Answer Workspaces (with Verified Completion Protocol statuses)
 *   - Explainability on Demand (5 levels) & Answer Evolution ("Improve this answer")
 *   - Contextual Conversation Evolution
 *
 * All routes enforce `requireAuth` and strict `ownerId` ownership checks using
 * parameterized SQLite queries. Zero specialist agents; zero external LLM APIs required.
 */

import os from 'node:os';
import type { Express, RequestHandler, Response } from 'express';
import {
  analyzeConversationEvolution,
  buildKnowledgeGapRadar,
  buildKnowledgeTimeMachineReport,
  classifyDomainId,
  compareTimelineEntries,
  detectTimeMachineQuery,
  discoverAlternativeSolutions,
  evolveAnswer,
  extractProjectContinuityFromRecord,
  getVesperArchitectureSnapshot,
  scanForPredictiveProblems,
  TIME_MACHINE_CATALOG,
  transformAnswerExplanation,
} from './core/index.ts';
import {
  getLiveProviderHealthSnapshot,
  runLiveInternetSearchPipeline,
} from './liveInternetPipeline.ts';
import { getProviderHealthSnapshot } from './providerGateway.ts';
import {
  deleteAnswerWorkspace,
  deleteKnowledgeTimelineSnapshot,
  deleteResearchRecord,
  getAnswerWorkspaceById,
  getDatabaseDiagnostics,
  insertKnowledgeTimelineSnapshot,
  insertPredictiveFindings,
  insertProjectDecision,
  listAnswerWorkspaces,
  listKnowledgeGapLogs,
  listKnowledgeTimelineSnapshots,
  listModelVersionRecords,
  listPredictiveFindings,
  listProjectDecisions,
  listResearchRecords,
  listSqlProjects,
  recordKnowledgeGap,
  resolveKnowledgeGap,
  updatePredictiveFindingStatus,
  updateProjectDecisionStatus,
  upsertAnswerWorkspace,
  upsertResearchRecord,
  type SqlAnswerWorkspaceRow,
  type SqlProjectDecisionRow,
  type SqlPredictiveFindingRow,
} from './sqliteDb.ts';
import { getStore } from './store.ts';
import type {
  AuthUser,
  ExplanationLevel,
  GroundingSource,
  ProvenanceOriginKind,
  VerifiedTaskStatus,
} from '../src/types/assistant.ts';

interface AuthReq {
  authUser?: AuthUser;
  body?: Record<string, unknown>;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
}

const VALID_EXPLANATION_LEVELS = new Set<ExplanationLevel>([
  'quick',
  'detailed',
  'technical',
  'evidence',
  'step_by_step',
]);

const VALID_TASK_STATUSES = new Set<VerifiedTaskStatus>([
  'not_started',
  'in_progress',
  'completed',
  'failed',
  'awaiting_approval',
]);

const VALID_DECISION_STATUSES = new Set<SqlProjectDecisionRow['status']>([
  'active',
  'superseded',
  'reverted',
  'proposed',
]);

const VALID_FINDING_STATUSES = new Set<SqlPredictiveFindingRow['status']>([
  'potential',
  'verified',
  'resolved',
  'dismissed',
]);

const VALID_ORIGIN_KINDS = new Set<ProvenanceOriginKind>([
  'internal_knowledge',
  'uploaded_document',
  'external_website',
  'external_ai',
  'calculated_result',
  'verified_information',
  'historical_record',
]);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function asCleanStringArray(val: unknown, maxItems = 20, maxLen = 280): string[] {
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .slice(0, maxItems)
      .map((s) => s.slice(0, maxLen));
  }
  if (typeof val === 'string') {
    return val
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, maxItems)
      .map((s) => s.slice(0, maxLen));
  }
  return [];
}

function getSafeEnvironmentSnapshot() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMemPct = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0;
  const load = os.loadavg();
  const cpus = os.cpus().length || 1;
  return {
    platform: os.platform(),
    arch: os.arch(),
    nodeVersion: process.version,
    cpuCores: cpus,
    loadAvg1m: Number((load[0] ?? 0).toFixed(2)),
    memoryTotalMb: Math.round(totalMem / (1024 * 1024)),
    memoryFreeMb: Math.round(freeMem / (1024 * 1024)),
    memoryUsedPct: usedMemPct,
    processMemoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    uptimeSeconds: Math.round(process.uptime()),
    mode: 'independent_local_server',
    readOnlyTelemetry: true,
    capturedAt: new Date().toISOString(),
  };
}

export function registerPlatformRoutes(
  app: Express,
  deps: { requireAuth: RequestHandler; requireAdmin: RequestHandler },
): void {
  const { requireAuth, requireAdmin } = deps;

  // --- 1. Vesper Control Centre (Admin-Only Consolidated Live System Telemetry) ---
  app.get('/api/platform/control-centre', requireAdmin, async (req: AuthReq, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const store = getStore();
      const [arch, liveProviders] = await Promise.all([
        getVesperArchitectureSnapshot(),
        Promise.resolve(getLiveProviderHealthSnapshot()),
      ]);
      const dbDiag = getDatabaseDiagnostics();
      const gapLogs = listKnowledgeGapLogs(100, false);
      const radar = buildKnowledgeGapRadar({
        facts: store.verifiedFacts,
        gapLogs,
      });
      const workspaces = listAnswerWorkspaces(userId, 50);
      const findings = listPredictiveFindings(userId, undefined, 80);
      const research = listResearchRecords(userId, 50);
      const decisions = listProjectDecisions(userId, undefined, 50);
      const models = listModelVersionRecords(10);
      const activeModel = models.find((m) => m.isActive) ?? null;

      let externalProviders: unknown = [];
      try {
        externalProviders = getProviderHealthSnapshot();
      } catch {
        externalProviders = [];
      }

      res.json({
        ok: true,
        capturedAt: new Date().toISOString(),
        architecture: arch,
        environment: getSafeEnvironmentSnapshot(),
        liveSearch: {
          healthyCount: liveProviders.filter((p) => !p.circuitOpen).length,
          totalProviders: liveProviders.length,
          providers: liveProviders,
        },
        externalProviders,
        modelStatus: {
          mode: 'independent_zero_api',
          activeAdapter: activeModel
            ? {
                version: activeModel.version,
                method: activeModel.trainingMethod,
                promotedAt: activeModel.createdAt,
                trainingKind: 'statistical_ngram_adapter',
              }
            : null,
          totalVersions: models.length,
        },
        knowledgeSummary: {
          totalFacts: store.verifiedFacts.length,
          radarOverallScore: radar.overallScore,
          strongDomains: radar.strongDomains,
          weakOrMissingDomains: radar.weakOrMissingDomains,
          outdatedDomains: radar.outdatedDomains,
          openGaps: radar.totalOpenGaps,
        },
        voiceStatus: {
          browserSpeechRecognition: 'client_supported_hi_en',
          browserSpeechSynthesis: 'client_supported_hi_en',
          serverLiveAudioStream: false,
        },
        desktopCompanion: {
          connected: false,
          mode: 'optional_server_telemetry_only',
          detail: 'Authorized runtime telemetry active (read-only). Optional desktop companion bridge not paired.',
        },
        userWorkspaceSummary: {
          workspacesCount: workspaces.length,
          openWorkspaceTasks: workspaces.reduce(
            (sum, w) => sum + w.tasks.filter((t) => t.status !== 'completed').length,
            0,
          ),
          potentialRisks: findings.filter((f) => f.status === 'potential').length,
          verifiedRisks: findings.filter((f) => f.status === 'verified').length,
          researchRecordsCount: research.length,
          projectDecisionsCount: decisions.length,
        },
        database: {
          engine: 'sqlite_wal',
          tables: dbDiag.tables,
        },
        trainingActive: store.trainingState?.status === 'running',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load Control Centre status.',
      });
    }
  });

  // Safe Read-Only Computer / Runtime Awareness Endpoint (Admin-Only)
  app.get('/api/platform/environment', requireAdmin, (_req: AuthReq, res: Response) => {
    const store = getStore();
    const liveProviders = getLiveProviderHealthSnapshot();
    res.json({
      ok: true,
      environment: getSafeEnvironmentSnapshot(),
      services: {
        trainingLoopActive: store.trainingState?.status === 'running',
        liveWebHealthyProviders: liveProviders.filter((p) => !p.circuitOpen).length,
        liveWebTotalProviders: liveProviders.length,
        sqliteTablesCount: Object.keys(getDatabaseDiagnostics().tables).length,
      },
    });
  });

  // --- 2. Knowledge Gap Radar (Admin-Only Control Centre Module) ---
  app.get('/api/platform/gap-radar', requireAdmin, (_req: AuthReq, res: Response) => {
    const store = getStore();
    const gapLogs = listKnowledgeGapLogs(100, false);
    const report = buildKnowledgeGapRadar({
      facts: store.verifiedFacts,
      gapLogs,
    });
    res.json({ ok: true, report });
  });

  app.post('/api/platform/gap-radar/log', requireAdmin, (req: AuthReq, res: Response) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Manually flagged knowledge gap.';
    if (topic.length < 2) {
      res.status(400).json({ error: 'Topic is required (min 2 chars).' });
      return;
    }
    const domainId =
      typeof req.body?.domainId === 'string' && req.body.domainId.trim()
        ? req.body.domainId.trim()
        : classifyDomainId(topic);
    const sevRaw = typeof req.body?.severity === 'string' ? req.body.severity : 'medium';
    const severity = sevRaw === 'high' || sevRaw === 'low' ? sevRaw : 'medium';
    const gap = recordKnowledgeGap({
      ownerId: req.authUser!.id,
      domainId,
      topic,
      reason,
      severity,
    });
    res.status(201).json({ ok: true, gap });
  });

  app.patch('/api/platform/gap-radar/:id/resolve', requireAdmin, (req: AuthReq, res: Response) => {
    const id = req.params?.id;
    if (!id) {
      res.status(400).json({ error: 'Gap ID is required.' });
      return;
    }
    const updated = resolveKnowledgeGap(id);
    if (!updated) {
      res.status(404).json({ error: 'Knowledge gap not found.' });
      return;
    }
    res.json({ ok: true, id });
  });

  // --- 3. Knowledge Time Machine ---
  app.get('/api/platform/time-machine', requireAuth, async (req: AuthReq, res: Response) => {
    try {
      const rawTopic = typeof req.query?.topic === 'string' ? req.query.topic.trim() : '';
      const includeWeb = req.query?.includeWeb === 'true';
      const parseOptYear = (val: unknown): number | undefined => {
        if (typeof val !== 'string' || !val.trim()) return undefined;
        const n = Number(val.trim());
        return Number.isInteger(n) && n >= 1800 && n <= 2100 ? n : undefined;
      };
      const fromYear = parseOptYear(req.query?.fromYear);
      const toYear = parseOptYear(req.query?.toYear);
      const originFilter = typeof req.query?.origin === 'string' ? req.query.origin.trim() : undefined;
      const eraFilter = typeof req.query?.era === 'string' ? req.query.era.trim() : undefined;

      const parsedNl = detectTimeMachineQuery(rawTopic);
      const queryTopic = (parsedNl.matched ? parsedNl.topic : rawTopic) || 'Black Holes';
      const userId = req.authUser!.id;
      const store = getStore();
      const snapshots = listKnowledgeTimelineSnapshots(userId, queryTopic, 100);

      let externalDatedItems: Array<{
        title: string;
        snippet: string;
        uri: string;
        publishedAt?: string;
        fetchedAt: string;
      }> = [];

      if (includeWeb && queryTopic.length >= 2) {
        try {
          const web = await runLiveInternetSearchPipeline(`${queryTopic} history timeline specification evolution`, {
            maxResults: 6,
          });
          externalDatedItems = web.results.slice(0, 5).map((item) => ({
            title: item.title,
            snippet: item.snippet,
            uri: item.uri,
            publishedAt: item.publishedAt,
            fetchedAt: item.fetchedAt,
          }));
        } catch {
          externalDatedItems = [];
        }
      }

      const report = buildKnowledgeTimeMachineReport({
        topic: rawTopic || 'Black Holes',
        snapshots: snapshots.map((s) => ({
          ...s,
          originKind: VALID_ORIGIN_KINDS.has(s.originKind as ProvenanceOriginKind)
            ? (s.originKind as ProvenanceOriginKind)
            : 'verified_information',
        })),
        facts: store.verifiedFacts,
        externalDatedItems,
        fromYear,
        toYear,
        originFilter,
        eraFilter,
      });
      res.json({
        ok: true,
        report,
        catalog: TIME_MACHINE_CATALOG,
        savedSnapshotsCount: snapshots.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to build timeline report.',
      });
    }
  });

  app.post('/api/platform/time-machine/compare', requireAuth, (req: AuthReq, res: Response) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const fromEntryId = typeof req.body?.fromEntryId === 'string' ? req.body.fromEntryId.trim() : '';
    const toEntryId = typeof req.body?.toEntryId === 'string' ? req.body.toEntryId.trim() : '';
    if (!fromEntryId || !toEntryId) {
      res.status(400).json({ error: 'Provide both fromEntryId and toEntryId.' });
      return;
    }
    const userId = req.authUser!.id;
    const store = getStore();
    const snapshots = listKnowledgeTimelineSnapshots(userId, topic || undefined, 100);
    const report = buildKnowledgeTimeMachineReport({
      topic: topic || 'Black Holes',
      snapshots: snapshots.map((s) => ({
        ...s,
        originKind: VALID_ORIGIN_KINDS.has(s.originKind as ProvenanceOriginKind)
          ? (s.originKind as ProvenanceOriginKind)
          : 'verified_information',
      })),
      facts: store.verifiedFacts,
    });
    const entryA = report.entries.find((e) => e.id === fromEntryId);
    const entryB = report.entries.find((e) => e.id === toEntryId);
    if (!entryA || !entryB) {
      res.status(404).json({ error: 'One or both requested timeline entries were not found.' });
      return;
    }
    res.json({ ok: true, comparison: compareTimelineEntries(entryA, entryB) });
  });

  app.post('/api/platform/time-machine/snapshot', requireAuth, (req: AuthReq, res: Response) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const periodLabel = typeof req.body?.periodLabel === 'string' ? req.body.periodLabel.trim() : '';
    const effectiveDate = typeof req.body?.effectiveDate === 'string' ? req.body.effectiveDate.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const conclusion = typeof req.body?.conclusion === 'string' ? req.body.conclusion.trim() : summary.slice(0, 180);
    const sourceTitle = typeof req.body?.sourceTitle === 'string' ? req.body.sourceTitle.trim() : 'Manual Entry';
    const sourceUrl = typeof req.body?.sourceUrl === 'string' && /^https?:\/\//i.test(req.body.sourceUrl.trim())
      ? req.body.sourceUrl.trim()
      : undefined;
    const rawOrigin = typeof req.body?.originKind === 'string' ? req.body.originKind : 'verified_information';
    const originKind: ProvenanceOriginKind = VALID_ORIGIN_KINDS.has(rawOrigin as ProvenanceOriginKind)
      ? (rawOrigin as ProvenanceOriginKind)
      : 'verified_information';
    const confRaw = typeof req.body?.confidence === 'string' ? req.body.confidence : 'medium';
    const confidence = confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

    if (topic.length < 2 || summary.length < 8 || !/^\d{4}-\d{2}-\d{2}/.test(effectiveDate)) {
      res.status(400).json({
        error: 'Provide topic, effectiveDate (YYYY-MM-DD), and summary (min 8 chars).',
      });
      return;
    }

    const row = insertKnowledgeTimelineSnapshot({
      id: makeId('snap'),
      ownerId: req.authUser!.id,
      topic: topic.slice(0, 120),
      periodLabel: (periodLabel || effectiveDate.slice(0, 10)).slice(0, 80),
      effectiveDate: effectiveDate.slice(0, 10),
      summary: summary.slice(0, 800),
      conclusion: conclusion.slice(0, 400),
      originKind,
      sourceTitle: sourceTitle.slice(0, 160),
      sourceUrl,
      confidence,
      isCurrent: Boolean(req.body?.isCurrent),
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ ok: true, snapshot: row });
  });

  app.delete('/api/platform/time-machine/snapshot/:id', requireAuth, (req: AuthReq, res: Response) => {
    const id = String(req.params?.id ?? '').trim();
    if (!id) {
      res.status(400).json({ error: 'Snapshot id is required.' });
      return;
    }
    const deleted = deleteKnowledgeTimelineSnapshot(req.authUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Snapshot not found or not owned by your account.' });
      return;
    }
    res.json({ ok: true, id });
  });

  // --- 4. Research Memory ---
  app.get('/api/platform/research', requireAuth, (req: AuthReq, res: Response) => {
    res.json({ ok: true, records: listResearchRecords(req.authUser!.id, 80) });
  });

  app.post('/api/platform/research', requireAuth, (req: AuthReq, res: Response) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (topic.length < 2 || question.length < 4) {
      res.status(400).json({ error: 'Topic and research question are required.' });
      return;
    }
    const now = new Date().toISOString();
    const id = typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : makeId('res');
    const confRaw = typeof req.body?.confidence === 'string' ? req.body.confidence : 'medium';
    const confidence = confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';
    const rawSources = Array.isArray(req.body?.sources) ? req.body.sources : [];
    const sources = rawSources
      .map((s) => {
        if (typeof s === 'string' && s.trim()) return { title: s.trim().slice(0, 140) };
        if (s && typeof s === 'object') {
          const obj = s as Record<string, unknown>;
          const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
          const url = typeof obj.url === 'string' && /^https?:\/\//i.test(obj.url.trim()) ? obj.url.trim() : undefined;
          const date = typeof obj.date === 'string' ? obj.date.trim().slice(0, 32) : undefined;
          return title ? { title, url, date } : null;
        }
        return null;
      })
      .filter((x): x is { title: string; url?: string; date?: string } => x !== null)
      .slice(0, 20);

    const saved = upsertResearchRecord({
      id,
      ownerId: req.authUser!.id,
      topic: topic.slice(0, 120),
      question: question.slice(0, 400),
      discoveries: asCleanStringArray(req.body?.discoveries, 20, 320),
      sources,
      technicalSpecs: asCleanStringArray(req.body?.technicalSpecs, 20, 280),
      unresolvedQuestions: asCleanStringArray(req.body?.unresolvedQuestions, 20, 280),
      confidence,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ ok: true, record: saved });
  });

  app.delete('/api/platform/research/:id', requireAuth, (req: AuthReq, res: Response) => {
    const id = req.params?.id;
    if (!id || !deleteResearchRecord(req.authUser!.id, id)) {
      res.status(404).json({ error: 'Research record not found.' });
      return;
    }
    res.json({ ok: true, id });
  });

  // --- 5. Project Decision History ---
  app.get('/api/platform/projects/:projectId/decisions', requireAuth, (req: AuthReq, res: Response) => {
    const projectId = req.params?.projectId || '';
    res.json({
      ok: true,
      decisions: listProjectDecisions(req.authUser!.id, projectId || undefined, 100),
    });
  });

  app.get('/api/platform/decisions', requireAuth, (req: AuthReq, res: Response) => {
    res.json({ ok: true, decisions: listProjectDecisions(req.authUser!.id, undefined, 100) });
  });

  app.post('/api/platform/projects/:projectId/decisions', requireAuth, (req: AuthReq, res: Response) => {
    const projectId = (req.params?.projectId || '').trim();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
    if (!projectId || title.length < 3 || decision.length < 4) {
      res.status(400).json({ error: 'projectId, title, and decision are required.' });
      return;
    }
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status : 'active';
    const status = VALID_DECISION_STATUSES.has(rawStatus as SqlProjectDecisionRow['status'])
      ? (rawStatus as SqlProjectDecisionRow['status'])
      : 'active';
    const now = new Date().toISOString();
    const saved = insertProjectDecision({
      id: makeId('dec'),
      ownerId: req.authUser!.id,
      projectId,
      title: title.slice(0, 140),
      context: typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 500) : '',
      decision: decision.slice(0, 600),
      rationale: typeof req.body?.rationale === 'string' ? req.body.rationale.trim().slice(0, 600) : '',
      alternatives: asCleanStringArray(req.body?.alternatives, 10, 200),
      status,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ ok: true, decision: saved });
  });

  app.patch('/api/platform/decisions/:id', requireAuth, (req: AuthReq, res: Response) => {
    const id = req.params?.id || '';
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!id || !VALID_DECISION_STATUSES.has(rawStatus as SqlProjectDecisionRow['status'])) {
      res.status(400).json({ error: 'Valid decision status is required.' });
      return;
    }
    const ok = updateProjectDecisionStatus(
      req.authUser!.id,
      id,
      rawStatus as SqlProjectDecisionRow['status'],
    );
    if (!ok) {
      res.status(404).json({ error: 'Decision not found.' });
      return;
    }
    res.json({ ok: true, id, status: rawStatus });
  });

  // --- 6. Predictive Problem Detection & Alternative Solution Discovery ---
  app.get('/api/platform/problems', requireAuth, (req: AuthReq, res: Response) => {
    const projectId = typeof req.query?.projectId === 'string' ? req.query.projectId.trim() : undefined;
    res.json({
      ok: true,
      findings: listPredictiveFindings(req.authUser!.id, projectId || undefined, 120),
    });
  });

  app.post('/api/platform/problems/scan', requireAuth, (req: AuthReq, res: Response) => {
    const userId = req.authUser!.id;
    const projectId = typeof req.body?.projectId === 'string' && req.body.projectId.trim()
      ? req.body.projectId.trim()
      : undefined;
    const sourceText = typeof req.body?.sourceText === 'string' ? req.body.sourceText.slice(0, 60_000) : '';
    const customLabel = typeof req.body?.targetLabel === 'string' ? req.body.targetLabel.trim() : '';

    let projectState = undefined;
    if (projectId) {
      const found = listSqlProjects(userId).find((p) => p.id === projectId);
      if (found) {
        projectState = extractProjectContinuityFromRecord(found);
      }
    }

    if (!projectState && sourceText.trim().length < 5) {
      res.status(400).json({
        error: 'Provide either a valid projectId or source code/config text to scan.',
      });
      return;
    }

    const detected = scanForPredictiveProblems({
      ownerId: userId,
      targetLabel: customLabel || projectState?.projectName || 'Code/Config Scan',
      sourceText,
      projectId,
      project: projectState,
    });

    if (detected.length > 0) {
      insertPredictiveFindings(detected);
    }

    res.status(201).json({
      ok: true,
      scannedTarget: customLabel || projectState?.projectName || 'Code/Config Scan',
      findingsCount: detected.length,
      findings: detected,
      allFindings: listPredictiveFindings(userId, projectId, 120),
    });
  });

  app.patch('/api/platform/problems/:id', requireAuth, (req: AuthReq, res: Response) => {
    const id = req.params?.id || '';
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!id || !VALID_FINDING_STATUSES.has(rawStatus as SqlPredictiveFindingRow['status'])) {
      res.status(400).json({ error: 'Valid finding status (potential|verified|resolved|dismissed) required.' });
      return;
    }
    const ok = updatePredictiveFindingStatus(
      req.authUser!.id,
      id,
      rawStatus as SqlPredictiveFindingRow['status'],
    );
    if (!ok) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }
    res.json({ ok: true, id, status: rawStatus });
  });

  app.post('/api/platform/solutions/compare', requireAuth, (req: AuthReq, res: Response) => {
    const problem = typeof req.body?.problem === 'string' ? req.body.problem.trim() : '';
    if (problem.length < 3) {
      res.status(400).json({ error: 'Describe the problem to compare alternatives.' });
      return;
    }
    const prioRaw = typeof req.body?.priority === 'string' ? req.body.priority : 'reliability';
    const priority = (
      ['simplicity', 'reliability', 'performance', 'scalability', 'cost'].includes(prioRaw)
        ? prioRaw
        : 'reliability'
    ) as 'simplicity' | 'reliability' | 'performance' | 'scalability' | 'cost';
    const result = discoverAlternativeSolutions({ problem, priority });
    res.json({ ok: true, ...result });
  });

  // --- 7. Interactive Answer Workspaces (Verified Completion Protocol) ---
  app.get('/api/platform/workspaces', requireAuth, (req: AuthReq, res: Response) => {
    res.json({ ok: true, workspaces: listAnswerWorkspaces(req.authUser!.id, 60) });
  });

  app.post('/api/platform/workspaces', requireAuth, (req: AuthReq, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (title.length < 2) {
      res.status(400).json({ error: 'Workspace title is required.' });
      return;
    }
    const now = new Date().toISOString();
    const rawTasks = Array.isArray(req.body?.tasks) ? req.body.tasks : [];
    const tasks: SqlAnswerWorkspaceRow['tasks'] = [];
    for (let idx = 0; idx < rawTasks.length && tasks.length < 40; idx += 1) {
      const t = rawTasks[idx];
      if (!t || typeof t !== 'object') continue;
      const obj = t as Record<string, unknown>;
      const taskTitle = typeof obj.title === 'string' ? obj.title.trim().slice(0, 180) : '';
      if (!taskTitle) continue;
      const statusRaw = typeof obj.status === 'string' ? obj.status : 'not_started';
      const status: VerifiedTaskStatus = VALID_TASK_STATUSES.has(statusRaw as VerifiedTaskStatus)
        ? (statusRaw as VerifiedTaskStatus)
        : 'not_started';
      tasks.push({
        id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `t_${idx + 1}_${makeId('wk')}`,
        title: taskTitle,
        status,
        evidence: typeof obj.evidence === 'string' ? obj.evidence.trim().slice(0, 280) : undefined,
      });
    }

    const saved = upsertAnswerWorkspace({
      id: typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : makeId('ws'),
      ownerId: req.authUser!.id,
      title: title.slice(0, 140),
      sourceMessageId: typeof req.body?.sourceMessageId === 'string' ? req.body.sourceMessageId : undefined,
      sourceConversationId: typeof req.body?.sourceConversationId === 'string' ? req.body.sourceConversationId : undefined,
      architectureNotes: typeof req.body?.architectureNotes === 'string' ? req.body.architectureNotes.slice(0, 12_000) : '',
      featureSpecs: typeof req.body?.featureSpecs === 'string' ? req.body.featureSpecs.slice(0, 12_000) : '',
      codeNotes: typeof req.body?.codeNotes === 'string' ? req.body.codeNotes.slice(0, 16_000) : '',
      testingNotes: typeof req.body?.testingNotes === 'string' ? req.body.testingNotes.slice(0, 8_000) : '',
      tasks:
        tasks.length > 0
          ? tasks
          : [
              { id: makeId('t'), title: 'Review architecture & assumptions', status: 'not_started' },
              { id: makeId('t'), title: 'Implement core slice', status: 'not_started' },
              { id: makeId('t'), title: 'Run verification tests', status: 'not_started' },
            ],
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ ok: true, workspace: saved });
  });

  app.patch('/api/platform/workspaces/:id', requireAuth, (req: AuthReq, res: Response) => {
    const id = req.params?.id || '';
    const existing = getAnswerWorkspaceById(req.authUser!.id, id);
    if (!existing) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    const rawTasks = Array.isArray(req.body?.tasks) ? req.body.tasks : existing.tasks;
    const tasks: SqlAnswerWorkspaceRow['tasks'] = [];
    for (let idx = 0; idx < rawTasks.length && tasks.length < 40; idx += 1) {
      const t = rawTasks[idx];
      if (!t || typeof t !== 'object') continue;
      const obj = t as Record<string, unknown>;
      const taskTitle = typeof obj.title === 'string' ? obj.title.trim().slice(0, 180) : '';
      if (!taskTitle) continue;
      const statusRaw = typeof obj.status === 'string' ? obj.status : 'not_started';
      const status: VerifiedTaskStatus = VALID_TASK_STATUSES.has(statusRaw as VerifiedTaskStatus)
        ? (statusRaw as VerifiedTaskStatus)
        : 'not_started';
      tasks.push({
        id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `t_${idx + 1}`,
        title: taskTitle,
        status,
        evidence: typeof obj.evidence === 'string' ? obj.evidence.trim().slice(0, 280) : undefined,
      });
    }

    const updated = upsertAnswerWorkspace({
      ...existing,
      title: typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 140) : existing.title,
      architectureNotes: typeof req.body?.architectureNotes === 'string' ? req.body.architectureNotes.slice(0, 12_000) : existing.architectureNotes,
      featureSpecs: typeof req.body?.featureSpecs === 'string' ? req.body.featureSpecs.slice(0, 12_000) : existing.featureSpecs,
      codeNotes: typeof req.body?.codeNotes === 'string' ? req.body.codeNotes.slice(0, 16_000) : existing.codeNotes,
      testingNotes: typeof req.body?.testingNotes === 'string' ? req.body.testingNotes.slice(0, 8_000) : existing.testingNotes,
      tasks,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true, workspace: updated });
  });

  app.delete('/api/platform/workspaces/:id', requireAuth, (req: AuthReq, res: Response) => {
    const id = req.params?.id || '';
    if (!id || !deleteAnswerWorkspace(req.authUser!.id, id)) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    res.json({ ok: true, id });
  });

  // --- 8. Explainability on Demand & Answer Evolution ---
  app.post('/api/platform/answers/explain', requireAuth, (req: AuthReq, res: Response) => {
    const answer = typeof req.body?.answer === 'string' ? req.body.answer : '';
    const levelRaw = typeof req.body?.level === 'string' ? req.body.level : 'detailed';
    const level: ExplanationLevel = VALID_EXPLANATION_LEVELS.has(levelRaw as ExplanationLevel)
      ? (levelRaw as ExplanationLevel)
      : 'detailed';
    const sources = Array.isArray(req.body?.sources) ? (req.body.sources as GroundingSource[]) : [];
    const result = transformAnswerExplanation({
      answer,
      level,
      prompt: typeof req.body?.prompt === 'string' ? req.body.prompt : undefined,
      sources,
      confidenceTier: typeof req.body?.confidenceTier === 'string' ? req.body.confidenceTier : undefined,
      confidenceLabel: typeof req.body?.confidenceLabel === 'string' ? req.body.confidenceLabel : undefined,
    });
    res.json({ ok: true, ...result });
  });

  app.post('/api/platform/answers/evolve', requireAuth, (req: AuthReq, res: Response) => {
    const answer = typeof req.body?.answer === 'string' ? req.body.answer : '';
    const sources = Array.isArray(req.body?.sources) ? (req.body.sources as GroundingSource[]) : [];
    const result = evolveAnswer({
      answer,
      prompt: typeof req.body?.prompt === 'string' ? req.body.prompt : undefined,
      sources,
      confidenceTier: typeof req.body?.confidenceTier === 'string' ? req.body.confidenceTier : undefined,
    });
    res.json({ ok: true, ...result });
  });

  // --- 9. Contextual Conversation Evolution ---
  app.post('/api/platform/conversations/evolution', requireAuth, (req: AuthReq, res: Response) => {
    const currentMessage = typeof req.body?.currentMessage === 'string' ? req.body.currentMessage : '';
    const previousUserMessages = asCleanStringArray(req.body?.previousUserMessages, 20, 400);
    const report = analyzeConversationEvolution(previousUserMessages, currentMessage);
    res.json({ ok: true, report });
  });
}
