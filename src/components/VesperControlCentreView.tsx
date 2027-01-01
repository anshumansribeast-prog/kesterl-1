import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  History,
  Layers,
  Loader2,
  Plus,
  Radar,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AlternativeSolutionOption,
  AnswerWorkspace,
  KnowledgeGapLogEntry,
  PredictiveProblemFinding,
  ProblemFindingStatus,
  ProjectRecord,
  ResearchRecord,
  VerifiedTaskStatus,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import { KnowledgeTimeMachinePanel } from './KnowledgeTimeMachinePanel';

interface ControlCentrePayload {
  capturedAt: string;
  architecture: {
    coreVersion: string;
    modules: Array<{
      id: string;
      name: string;
      version: string;
      category: string;
      health: { ok: boolean; status: string; detail: string };
    }>;
  };
  environment: {
    platform: string;
    arch: string;
    nodeVersion: string;
    cpuCores: number;
    loadAvg1m: number;
    memoryTotalMb: number;
    memoryFreeMb: number;
    memoryUsedPct: number;
    processMemoryMb: number;
    uptimeSeconds: number;
    readOnlyTelemetry: boolean;
  };
  liveSearch: {
    healthyCount: number;
    totalProviders: number;
    providers: Array<{
      provider: string;
      circuitOpen: boolean;
      consecutiveFailures: number;
      totalOk: number;
      totalFail: number;
    }>;
  };
  modelStatus: {
    mode: string;
    totalVersions: number;
    activeAdapter: {
      version: string;
      method: string;
      promotedAt?: string;
      trainingKind: string;
    } | null;
  };
  knowledgeSummary: {
    totalFacts: number;
    radarOverallScore: number;
    strongDomains: number;
    weakOrMissingDomains: number;
    outdatedDomains: number;
    openGaps: number;
  };
  voiceStatus: {
    browserSpeechRecognition: string;
    browserSpeechSynthesis: string;
    serverLiveAudioStream: boolean;
  };
  desktopCompanion: {
    connected: boolean;
    mode: string;
    detail: string;
  };
  userWorkspaceSummary: {
    workspacesCount: number;
    openWorkspaceTasks: number;
    potentialRisks: number;
    verifiedRisks: number;
    researchRecordsCount: number;
    projectDecisionsCount: number;
  };
  database: {
    engine: string;
    tables: Record<string, number>;
  };
  trainingActive: boolean;
}

interface RadarDomainMetric {
  domainId: string;
  label: string;
  factCount: number;
  withSourceCount: number;
  staleCount: number;
  openGapCount: number;
  strengthScore: number;
  freshnessScore: number;
  provenanceScore: number;
  status: 'strong' | 'moderate' | 'weak' | 'outdated' | 'missing';
  recommendedAction: string;
}

interface GapRadarPayload {
  overallScore: number;
  strongDomains: number;
  weakOrMissingDomains: number;
  outdatedDomains: number;
  totalFacts: number;
  totalOpenGaps: number;
  domains: RadarDomainMetric[];
  topGaps: KnowledgeGapLogEntry[];
}

type ControlTab = 'overview' | 'radar' | 'timemachine' | 'problems' | 'workspaces';

const TASK_STATUS_LABEL: Record<VerifiedTaskStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  failed: 'Failed',
  awaiting_approval: 'Awaiting approval',
};

const DOMAIN_STATUS_STYLE: Record<RadarDomainMetric['status'], string> = {
  strong: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  moderate: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  weak: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  outdated: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300',
  missing: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const SEVERITY_STYLE: Record<PredictiveProblemFinding['severity'], string> = {
  critical: 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  high: 'border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300',
  medium: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  low: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300',
};

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${sec % 60}s`;
}

function KnowledgeRadarSvg({ domains }: { domains: RadarDomainMetric[] }) {
  const subset = useMemo(() => domains.slice(0, 10), [domains]);
  const size = 280;
  const center = size / 2;
  const maxR = 100;
  const step = (Math.PI * 2) / Math.max(subset.length, 1);

  const pointAt = (idx: number, pct: number) => {
    const angle = -Math.PI / 2 + idx * step;
    const r = (pct / 100) * maxR;
    return [center + Math.cos(angle) * r, center + Math.sin(angle) * r] as const;
  };

  const polygonPoints = subset
    .map((d, i) => {
      const [x, y] = pointAt(i, Math.max(8, d.strengthScore));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-[260px] w-full max-w-[300px]"
        role="img"
        aria-label="Knowledge Gap Radar across primary domains"
      >
        {[25, 50, 75, 100].map((ring) => {
          const pts = subset
            .map((_, i) => {
              const [x, y] = pointAt(i, ring);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              className="stroke-slate-300/70 dark:stroke-slate-700/80"
              strokeWidth={1}
            />
          );
        })}
        {subset.map((d, i) => {
          const [x, y] = pointAt(i, 100);
          const [lx, ly] = pointAt(i, 121);
          const RADAR_SHORT_LABELS: Record<string, string> = {
            general_knowledge: 'General',
            mathematics: 'Math',
            physics: 'Physics',
            chemistry: 'Chem',
            biology: 'Biology',
            computer_science: 'CS',
            programming: 'Code',
            artificial_intelligence: 'AI',
            engineering: 'Eng',
            astronomy: 'Astro',
          };
          const shortLabel = RADAR_SHORT_LABELS[d.domainId] ?? d.label.split(' ')[0];
          return (
            <g key={d.domainId}>
              <line
                x1={center}
                y1={center}
                x2={x}
                y2={y}
                className="stroke-slate-300/60 dark:stroke-slate-700/60"
                strokeWidth={1}
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-600 text-[9.5px] font-medium dark:fill-slate-300"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
        <polygon
          points={polygonPoints}
          className="fill-violet-500/25 stroke-cyan-500 dark:fill-violet-500/30 dark:stroke-cyan-400"
          strokeWidth={2}
        />
        {subset.map((d, i) => {
          const [px, py] = pointAt(i, Math.max(8, d.strengthScore));
          return (
            <circle
              key={`dot_${d.domainId}`}
              cx={px}
              cy={py}
              r={3.2}
              className={
                d.status === 'missing'
                  ? 'fill-rose-500'
                  : d.status === 'weak'
                    ? 'fill-amber-400'
                    : d.status === 'outdated'
                      ? 'fill-orange-400'
                      : 'fill-cyan-400'
              }
            />
          );
        })}
      </svg>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        Top 10 core domains shown; full 18-domain matrix listed alongside.
      </p>
    </div>
  );
}

interface VesperControlCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function VesperControlCentreView({ authFetch }: VesperControlCentreViewProps) {
  const [tab, setTab] = useState<ControlTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Overview state
  const [control, setControl] = useState<ControlCentrePayload | null>(null);
  // Gap Radar state
  const [radar, setRadar] = useState<GapRadarPayload | null>(null);
  const [newGapTopic, setNewGapTopic] = useState('');
  const [newGapReason, setNewGapReason] = useState('');
  // Predictive Problems + Alternative Solutions
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [findings, setFindings] = useState<PredictiveProblemFinding[]>([]);
  const [scanProjectId, setScanProjectId] = useState('');
  const [scanLabel, setScanLabel] = useState('');
  const [scanCode, setScanCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [altProblem, setAltProblem] = useState('Choose database storage for a multi-user SaaS platform');
  const [altPriority, setAltPriority] = useState<'simplicity' | 'reliability' | 'performance' | 'scalability' | 'cost'>('reliability');
  const [altOptions, setAltOptions] = useState<AlternativeSolutionOption[]>([]);
  const [altSummary, setAltSummary] = useState('');
  // Research & Answer Workspaces
  const [researchRecords, setResearchRecords] = useState<ResearchRecord[]>([]);
  const [resTopic, setResTopic] = useState('');
  const [resQuestion, setResQuestion] = useState('');
  const [resDiscoveries, setResDiscoveries] = useState('');
  const [resUnresolved, setResUnresolved] = useState('');
  const [workspaces, setWorkspaces] = useState<AnswerWorkspace[]>([]);
  const [wsTitle, setWsTitle] = useState('');
  const [wsArch, setWsArch] = useState('');

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3500);
  };

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ctrlRes, radarRes, projRes, probRes, resRes, wsRes] = await Promise.all([
        authFetch('/api/platform/control-centre'),
        authFetch('/api/platform/gap-radar'),
        authFetch('/api/projects/overview'),
        authFetch('/api/platform/problems'),
        authFetch('/api/platform/research'),
        authFetch('/api/platform/workspaces'),
      ]);
      if (ctrlRes.ok) {
        const d = await safeParseJsonResponse<ControlCentrePayload>(ctrlRes, 'Failed to load control centre');
        setControl(d);
      }
      if (radarRes.ok) {
        const d = await safeParseJsonResponse<{ report: GapRadarPayload }>(radarRes, 'Failed to load gap radar');
        setRadar(d.report);
      }
      if (projRes.ok) {
        const d = await safeParseJsonResponse<{ sqlProjects?: ProjectRecord[] }>(projRes, 'Failed to load projects');
        setProjects(d.sqlProjects ?? []);
      }
      if (probRes.ok) {
        const d = await safeParseJsonResponse<{ findings?: PredictiveProblemFinding[] }>(probRes, 'Failed to load findings');
        setFindings(d.findings ?? []);
      }
      if (resRes.ok) {
        const d = await safeParseJsonResponse<{ records?: ResearchRecord[] }>(resRes, 'Failed to load research');
        setResearchRecords(d.records ?? []);
      }
      if (wsRes.ok) {
        const d = await safeParseJsonResponse<{ workspaces?: AnswerWorkspace[] }>(wsRes, 'Failed to load workspaces');
        setWorkspaces(d.workspaces ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Vesper Control Centre.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const handleAddGap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newGapTopic.trim().length < 2) return;
    const res = await authFetch('/api/platform/gap-radar/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: newGapTopic.trim(),
        reason: newGapReason.trim() || 'Flagged for targeted dataset/source enrichment.',
        severity: 'medium',
      }),
    });
    if (res.ok) {
      setNewGapTopic('');
      setNewGapReason('');
      showNotice('Knowledge gap logged to Gap Radar.');
      await loadCore();
    }
  };

  const handleResolveGap = async (id: string) => {
    const res = await authFetch(`/api/platform/gap-radar/${encodeURIComponent(id)}/resolve`, {
      method: 'PATCH',
    });
    if (res.ok) {
      showNotice('Gap marked resolved.');
      await loadCore();
    }
  };

  const handleScanProblems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanProjectId && scanCode.trim().length < 5) return;
    setScanning(true);
    setError(null);
    try {
      const res = await authFetch('/api/platform/problems/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: scanProjectId || undefined,
          targetLabel: scanLabel.trim() || undefined,
          sourceText: scanCode,
        }),
      });
      const data = await safeParseJsonResponse<{ findingsCount?: number; allFindings?: PredictiveProblemFinding[]; error?: string }>(
        res,
        'Scan failed.',
      );
      if (!res.ok) throw new Error(data.error || 'Scan failed.');
      setFindings(data.allFindings ?? []);
      showNotice(`Scan completed: ${data.findingsCount ?? 0} potential issue(s) flagged.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete predictive scan.');
    } finally {
      setScanning(false);
    }
  };

  const handleUpdateFindingStatus = async (id: string, status: ProblemFindingStatus) => {
    const res = await authFetch(`/api/platform/problems/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setFindings((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
    }
  };

  const handleCompareAlternatives = async (e: React.FormEvent) => {
    e.preventDefault();
    if (altProblem.trim().length < 3) return;
    const res = await authFetch('/api/platform/solutions/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem: altProblem.trim(), priority: altPriority }),
    });
    const data = await safeParseJsonResponse<{
      options?: AlternativeSolutionOption[];
      recommendationSummary?: string;
    }>(res, 'Comparison failed.');
    if (res.ok) {
      setAltOptions(data.options ?? []);
      setAltSummary(data.recommendationSummary ?? '');
    }
  };

  const handleCreateResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resTopic.trim().length < 2 || resQuestion.trim().length < 4) return;
    const res = await authFetch('/api/platform/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: resTopic.trim(),
        question: resQuestion.trim(),
        discoveries: resDiscoveries,
        unresolvedQuestions: resUnresolved,
        confidence: 'medium',
      }),
    });
    if (res.ok) {
      setResTopic('');
      setResQuestion('');
      setResDiscoveries('');
      setResUnresolved('');
      showNotice('Research memory saved.');
      await loadCore();
    }
  };

  const handleDeleteResearch = async (id: string) => {
    const res = await authFetch(`/api/platform/research/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setResearchRecords((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wsTitle.trim().length < 2) return;
    const res = await authFetch('/api/platform/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: wsTitle.trim(),
        architectureNotes: wsArch.trim(),
      }),
    });
    if (res.ok) {
      setWsTitle('');
      setWsArch('');
      showNotice('Answer Workspace created.');
      await loadCore();
    }
  };

  const handleCycleTaskStatus = async (ws: AnswerWorkspace, taskId: string, nextStatus: VerifiedTaskStatus) => {
    const nextTasks = ws.tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t));
    const res = await authFetch(`/api/platform/workspaces/${encodeURIComponent(ws.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tasks: nextTasks }),
    });
    if (res.ok) {
      setWorkspaces((prev) => prev.map((w) => (w.id === ws.id ? { ...w, tasks: nextTasks } : w)));
    }
  };

  const handleDeleteWorkspace = async (id: string) => {
    const res = await authFetch(`/api/platform/workspaces/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    }
  };

  const tabs: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-3.5 w-3.5" /> },
    { id: 'radar', label: 'Gap Radar', icon: <Radar className="h-3.5 w-3.5" /> },
    { id: 'timemachine', label: 'Time Machine', icon: <History className="h-3.5 w-3.5" /> },
    { id: 'problems', label: 'Problem Radar', icon: <ShieldAlert className="h-3.5 w-3.5" /> },
    { id: 'workspaces', label: 'Research & Workspaces', icon: <Layers className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-600 dark:text-cyan-400">
              Vesper Platform
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Control Centre
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
              Unified intelligence monitoring, Knowledge Gap Radar, Knowledge Time Machine,
              Predictive Problem Detection, and persistent Answer Workspaces — zero external LLM APIs required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCore()}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Notices / Errors */}
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {/* Underline Tab Bar */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
                  active
                    ? 'border-violet-600 text-violet-700 dark:border-cyan-400 dark:text-cyan-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        {loading && !control ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading live platform telemetry…
          </div>
        ) : null}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && control && (
          <div className="space-y-6">
            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10131F]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Knowledge Score</span>
                  <Radar className="h-4 w-4 text-cyan-500" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                  {control.knowledgeSummary.radarOverallScore}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {control.knowledgeSummary.totalFacts} facts · {control.knowledgeSummary.openGaps} open gap(s)
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10131F]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Live Web Providers</span>
                  <Globe className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                  {control.liveSearch.healthyCount}/{control.liveSearch.totalProviders}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Automatic circuit-breaker failover
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10131F]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Runtime Memory</span>
                  <Cpu className="h-4 w-4 text-violet-500" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                  {control.environment.memoryUsedPct}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {control.environment.cpuCores} cores · up {formatUptime(control.environment.uptimeSeconds)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#10131F]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Workspaces & Risks</span>
                  <Layers className="h-4 w-4 text-amber-500" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                  {control.userWorkspaceSummary.workspacesCount}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {control.userWorkspaceSummary.openWorkspaceTasks} open tasks · {control.userWorkspaceSummary.potentialRisks} potential risks
                </p>
              </div>
            </div>

            {/* Subsystem Health Grid */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-violet-500" />
                  Core Unified Modules ({control.architecture.modules.length})
                </h2>
                <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                  {control.architecture.modules.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800/80 dark:bg-slate-900/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800 dark:text-slate-100">{m.name}</p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{m.health.detail}</p>
                      </div>
                      <span
                        className={`ml-3 shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          m.health.ok
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {m.health.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Database className="h-4 w-4 text-cyan-500" />
                    Model, Voice & Environment Status
                  </h2>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <dt className="text-slate-500 dark:text-slate-400">Core Engine Mode</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-100">Independent · Zero LLM API Keys</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <dt className="text-slate-500 dark:text-slate-400">Active Adapter</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-100">
                        {control.modelStatus.activeAdapter
                          ? `${control.modelStatus.activeAdapter.version} (statistical n-gram)`
                          : 'Baseline retrieval (no adapter promoted)'}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <dt className="text-slate-500 dark:text-slate-400">Voice System (HI/EN)</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-100">Browser STT & TTS active</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <dt className="text-slate-500 dark:text-slate-400">Computer Awareness</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-100">
                        {control.environment.platform}/{control.environment.arch} · {control.environment.nodeVersion} (read-only)
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">Database</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-100">
                        SQLite WAL · {Object.keys(control.database.tables).length} tables
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Globe className="h-4 w-4 text-emerald-500" />
                    Live Search Failover Health
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {control.liveSearch.providers.map((p) => (
                      <div
                        key={p.provider}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <p className="truncate font-medium text-slate-800 dark:text-slate-100">{p.provider}</p>
                        <p className={p.circuitOpen ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}>
                          {p.circuitOpen ? 'Circuit open' : 'Healthy'} · {p.totalOk ?? 0} ok / {p.totalFail ?? 0} err
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: KNOWLEDGE GAP RADAR */}
        {tab === 'radar' && radar && (
          <div className="space-y-6">
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#10131F]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Knowledge Gap Radar
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Visualizes domain strength, citation provenance, freshness, and open chat knowledge gaps.
                </p>
                <div className="mt-4">
                  <KnowledgeRadarSvg domains={radar.domains} />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-emerald-500/10 py-2">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300">{radar.strongDomains}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Strong</p>
                  </div>
                  <div className="rounded-lg bg-orange-500/10 py-2">
                    <p className="font-semibold text-orange-700 dark:text-orange-300">{radar.outdatedDomains}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Outdated</p>
                  </div>
                  <div className="rounded-lg bg-rose-500/10 py-2">
                    <p className="font-semibold text-rose-700 dark:text-rose-300">{radar.weakOrMissingDomains}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Weak/Missing</p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#10131F]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Open Knowledge Gaps ({radar.totalOpenGaps})
                </h2>
                <form onSubmit={(e) => void handleAddGap(e)} className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={newGapTopic}
                    onChange={(e) => setNewGapTopic(e.target.value)}
                    placeholder="Flag missing topic (e.g. Quantum Error Correction)"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    value={newGapReason}
                    onChange={(e) => setNewGapReason(e.target.value)}
                    placeholder="Reason / missing source"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Log Gap
                  </button>
                </form>

                <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
                  {radar.topGaps.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      No open query gaps logged yet. Low-confidence Tier D chat turns appear here automatically.
                    </p>
                  ) : (
                    radar.topGaps.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 dark:text-slate-100">
                            {g.topic}{' '}
                            <span className="ml-1 text-[10px] text-slate-500 dark:text-slate-400">
                              · {g.domainId} · ×{g.occurrences}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{g.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleResolveGap(g.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Resolve
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* 18-Domain Coverage Matrix */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                18-Domain Knowledge Coverage Matrix
              </h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {radar.domains.map((d) => (
                  <div
                    key={d.domainId}
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100">{d.label}</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${DOMAIN_STATUS_STYLE[d.status]}`}>
                        {d.status}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                        style={{ width: `${Math.max(3, d.strengthScore)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {d.strengthScore}% · {d.factCount} facts · {d.provenanceScore}% cited · {d.freshnessScore}% fresh
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: KNOWLEDGE TIME MACHINE */}
        {tab === 'timemachine' && (
          <KnowledgeTimeMachinePanel
            authFetch={authFetch}
            onNotice={showNotice}
            onError={setError}
          />
        )}

        {/* TAB 4: PREDICTIVE PROBLEM DETECTION & ALTERNATIVE SOLUTIONS */}
        {tab === 'problems' && (
          <div className="space-y-6">
            <div className="grid gap-5 lg:grid-cols-2">
              <form
                onSubmit={(e) => void handleScanProblems(e)}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#10131F]"
              >
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                  Predictive Problem Scanner
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scans saved project architecture or pasted code, SQL, and manifests for security, DB, API, dependency, config, and performance risks.
                  All findings remain labeled <strong>potential</strong> until verified.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={scanProjectId}
                    onChange={(e) => setScanProjectId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Optional: pick saved project…</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={scanLabel}
                    onChange={(e) => setScanLabel(e.target.value)}
                    placeholder="Scan label (e.g. api/routes.ts)"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <textarea
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  rows={5}
                  placeholder="Paste code, SQL schema, package.json, or config to inspect..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  Run Predictive Scan
                </button>
              </form>

              <form
                onSubmit={(e) => void handleCompareAlternatives(e)}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#10131F]"
              >
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Scale className="h-4 w-4 text-cyan-500" />
                  Alternative Solution Discovery
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Evaluates three engineering approaches across Simplicity, Reliability, Performance, Maintenance, Cost, and Scalability.
                </p>
                <input
                  value={altProblem}
                  onChange={(e) => setAltProblem(e.target.value)}
                  placeholder="Problem or architecture decision to evaluate..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={altPriority}
                    onChange={(e) => setAltPriority(e.target.value as typeof altPriority)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="reliability">Priority: Reliability</option>
                    <option value="simplicity">Priority: Simplicity</option>
                    <option value="performance">Priority: Performance</option>
                    <option value="scalability">Priority: Scalability</option>
                    <option value="cost">Priority: Cost</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-cyan-600 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-700"
                  >
                    Compare Options
                  </button>
                </div>
                {altSummary && (
                  <p className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-800 dark:text-cyan-200">
                    {altSummary}
                  </p>
                )}
                <div className="space-y-2">
                  {altOptions.map((opt) => (
                    <div
                      key={opt.id}
                      className={`rounded-lg border p-3 text-xs ${
                        opt.recommended
                          ? 'border-cyan-500/40 bg-cyan-500/5'
                          : 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {opt.title} {opt.recommended ? '· Recommended' : ''}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                          {opt.weightedTotal}/10
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{opt.summary}</p>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <strong>Trade-off:</strong> {opt.tradeOffs[0]}
                      </p>
                    </div>
                  ))}
                </div>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Persisted Risk Findings ({findings.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {findings.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    No findings recorded yet. Run a scan above to detect potential risks proactively.
                  </p>
                ) : (
                  findings.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_STYLE[f.severity]}`}>
                            {f.severity}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">{f.title}</span>
                          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {f.status}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {f.category} · {f.targetLabel}
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          {(['verified', 'resolved', 'dismissed'] as ProblemFindingStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void handleUpdateFindingStatus(f.id, st)}
                              className={`rounded border px-2 py-0.5 text-[10px] capitalize transition ${
                                f.status === st
                                  ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-cyan-300'
                                  : 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">{f.evidence}</p>
                      <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                        <strong>Mitigation:</strong> {f.mitigation}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: RESEARCH MEMORY & INTERACTIVE ANSWER WORKSPACES */}
        {tab === 'workspaces' && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Answer Workspaces */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#10131F]">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Layers className="h-4 w-4 text-violet-500" />
                  Interactive Answer Workspaces ({workspaces.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Track living architecture specs and Verified Completion Protocol statuses per task.
                </p>
              </div>
              <form onSubmit={(e) => void handleCreateWorkspace(e)} className="space-y-2">
                <input
                  value={wsTitle}
                  onChange={(e) => setWsTitle(e.target.value)}
                  placeholder="Workspace title (e.g. Offline Sync Architecture)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <textarea
                  value={wsArch}
                  onChange={(e) => setWsArch(e.target.value)}
                  rows={2}
                  placeholder="Architecture notes / specs..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Workspace
                </button>
              </form>
              <div className="space-y-3">
                {workspaces.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Promote any chat answer with the <strong>Workspace</strong> button or create one above.
                  </p>
                ) : (
                  workspaces.map((ws) => (
                    <div
                      key={ws.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{ws.title}</p>
                          {ws.architectureNotes && (
                            <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {ws.architectureNotes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteWorkspace(ws.id)}
                          aria-label={`Delete workspace ${ws.title}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2.5 space-y-1.5">
                        {ws.tasks.map((t) => (
                          <div key={t.id} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[11px] text-slate-700 dark:text-slate-200">{t.title}</span>
                            <select
                              value={t.status}
                              onChange={(e) => void handleCycleTaskStatus(ws, t.id, e.target.value as VerifiedTaskStatus)}
                              aria-label={`Status for ${t.title}`}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {(Object.keys(TASK_STATUS_LABEL) as VerifiedTaskStatus[]).map((st) => (
                                <option key={st} value={st}>
                                  {TASK_STATUS_LABEL[st]}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Research Memory */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#10131F]">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <BookOpenCheck className="h-4 w-4 text-cyan-500" />
                  Structured Research Memory ({researchRecords.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Preserve research questions, discoveries, and unresolved questions to avoid redundant research.
                </p>
              </div>
              <form onSubmit={(e) => void handleCreateResearch(e)} className="space-y-2">
                <input
                  value={resTopic}
                  onChange={(e) => setResTopic(e.target.value)}
                  placeholder="Topic (e.g. SQLite WAL Concurrency)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  value={resQuestion}
                  onChange={(e) => setResQuestion(e.target.value)}
                  placeholder="Core research question..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <textarea
                  value={resDiscoveries}
                  onChange={(e) => setResDiscoveries(e.target.value)}
                  rows={2}
                  placeholder="Key discoveries (comma or newline separated)..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  value={resUnresolved}
                  onChange={(e) => setResUnresolved(e.target.value)}
                  placeholder="Unresolved questions..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-cyan-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Research Record
                </button>
              </form>

              <div className="space-y-3">
                {researchRecords.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    No structured research records saved yet.
                  </p>
                ) : (
                  researchRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{rec.topic}</p>
                          <p className="mt-0.5 text-[11px] italic text-slate-500 dark:text-slate-400">{rec.question}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteResearch(rec.id)}
                          aria-label={`Delete research ${rec.topic}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {rec.discoveries.length > 0 && (
                        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600 dark:text-slate-300">
                          {rec.discoveries.slice(0, 4).map((d, idx) => (
                            <li key={idx}>{d}</li>
                          ))}
                        </ul>
                      )}
                      {rec.unresolvedQuestions.length > 0 && (
                        <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                          Open: {rec.unresolvedQuestions.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
