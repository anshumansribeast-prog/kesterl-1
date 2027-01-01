import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FlaskConical,
  GitBranch,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Terminal,
} from 'lucide-react';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface VesperIntelligenceLabViewProps {
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

interface LabDomainScore {
  domain: string;
  label: string;
  passed: number;
  total: number;
  scorePct: number;
}

interface LabEvaluationReport {
  evaluatedAt: string;
  modelVersion: string;
  overallScorePct: number;
  baselineScorePct: number;
  deltaPct: number;
  regressionDetected: boolean;
  consistencyPct: number;
  heldOutTestPerplexity: number;
  domains: LabDomainScore[];
  summary: string;
}

interface LabDataset {
  id: string;
  name: string;
  source: string;
  sourceUrl?: string;
  license: string;
  licenseStatus: string;
  downloadedAt: string;
  fileSizeBytes: number;
  recordCount: number;
  trainCount: number;
  validationCount: number;
  testCount: number;
  processingStatus: string;
  qualityScore: number;
  categories: string[];
  rejectionReason?: string;
  updatedAt: string;
}

interface LabModelVersion {
  id: string;
  version: string;
  baseModel: string;
  trainingMethod: string;
  trainSamples: number;
  valSamples: number;
  testSamples: number;
  trainLoss?: number;
  valLoss?: number;
  evalScore: number;
  baselineScore: number;
  evalBreakdown?: LabEvaluationReport;
  checkpointPath: string;
  status: string;
  isActive: boolean;
  rollbackReady: boolean;
  notes: string;
  createdAt: string;
}

interface LabJob {
  id: string;
  jobType: string;
  phase: string;
  status: string;
  detail: string;
  durationMs: number;
  createdAt: string;
}

interface LabOverview {
  run: {
    id: string;
    state: string;
    phase: string;
    baseModel: string;
    targetModel: string;
    startedAt?: string;
    updatedAt: string;
    pausedAt?: string;
    stoppedAt?: string;
    retryCount: number;
    maxRetries: number;
    cyclesCompleted: number;
    samplesProcessed: number;
    trainLoss?: number;
    valLoss?: number;
    checkpointPath?: string;
    errorText?: string;
  };
  hardware: {
    checkedAt: string;
    cpuModel: string;
    cpuCores: number;
    loadAvg1m: number;
    ramTotalMb: number;
    ramFreeMb: number;
    ramUsedPct: number;
    diskTotalGb: number;
    diskFreeGb: number;
    gpuAvailable: boolean;
    gpuName: string | null;
    gpuVramTotalMb: number | null;
    pythonVersion: string | null;
    pytorchAvailable: boolean;
    transformersAvailable: boolean;
    peftAvailable: boolean;
    ollamaReachable: boolean;
    ollamaModels: string[];
    safeToTrain: boolean;
    safetyReasons: string[];
  };
  modelInspection: {
    primaryChatProvider: string;
    primaryChatModel: string;
    primaryChatContextWindow: number;
    primaryChatWeightsTunable: boolean;
    primaryChatNote: string;
    activeAdapterVersion: string | null;
    trainableLocalTarget: string;
    trainableMethod: string;
    loraScriptReady: boolean;
  };
  datasets: LabDataset[];
  versions: LabModelVersion[];
  jobs: LabJob[];
  activeVersion: LabModelVersion | null;
  domainCounts: Array<{ domain: string; datasetCount: number; recordCount: number }>;
}

const PHASES: Array<{ id: string; label: string }> = [
  { id: 'discover', label: '1. Discover' },
  { id: 'acquire', label: '2. Acquire' },
  { id: 'process', label: '3. Process' },
  { id: 'index', label: '4. Index' },
  { id: 'train', label: '5. Train' },
  { id: 'evaluate', label: '6. Evaluate' },
  { id: 'save', label: '7. Save' },
  { id: 'repeat', label: '8. Repeat' },
];

type LabTab = 'overview' | 'datasets' | 'versions' | 'logs';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function VesperIntelligenceLabView({ authFetch }: VesperIntelligenceLabViewProps) {
  const [overview, setOverview] = useState<LabOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<LabTab>('overview');

  const fetchOverview = useCallback(
    async (refreshHardware = false) => {
      try {
        const res = await authFetch(
          `/api/training/lab/overview${refreshHardware ? '?refreshHardware=1' : ''}`,
        );
        const parsed = await safeParseJsonResponse<{ overview?: LabOverview; error?: string }>(res);
        if (!res.ok || !parsed.overview) {
          throw new Error(parsed.error || `HTTP ${res.status}`);
        }
        setOverview(parsed.overview);
      } catch (err) {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Failed to load Intelligence Lab overview.',
        });
      } finally {
        setLoading(false);
      }
    },
    [authFetch],
  );

  useEffect(() => {
    void fetchOverview(true);
  }, [fetchOverview]);

  const runAction = async (
    actionName: string,
    endpoint: string,
    body?: Record<string, unknown>,
    successMsg?: string,
  ) => {
    setBusyAction(actionName);
    setNotice(null);
    try {
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await safeParseJsonResponse<{
        overview?: LabOverview;
        message?: string;
        detail?: string;
        reason?: string;
        error?: string;
        report?: LabEvaluationReport;
      }>(res);
      if (!res.ok) {
        throw new Error(data.reason || data.error || data.message || `Request failed (${res.status})`);
      }
      if (data.overview) {
        setOverview(data.overview);
      } else {
        await fetchOverview(true);
      }
      setNotice({
        kind: 'ok',
        text:
          successMsg ||
          data.report?.summary ||
          data.reason ||
          data.detail ||
          data.message ||
          `${actionName} completed.`,
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : `${actionName} failed.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#526079] dark:text-[#929AAF]">
        Inspecting hardware, model checkpoints, and dataset registry...
      </div>
    );
  }

  const run = overview?.run;
  const hw = overview?.hardware;
  const insp = overview?.modelInspection;
  const activeEval = overview?.activeVersion?.evalBreakdown;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1360px] space-y-5">
        {/* Header + Controls */}
        <section className="rounded-xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-[#7C3AED] dark:text-[#B9A2FF]" />
                <h2 className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F5F7FF]">
                  Vesper Intelligence Lab
                </h2>
                <span className="rounded-md border border-[#D8E0EE] bg-[#F6F8FC] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]">
                  {run?.state || 'idle'}
                </span>
              </div>
              <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                Continuous open-corpus dataset acquisition, 18-domain knowledge indexing, statistical n-gram adapter training (optional GPU LoRA script ready), regression gating, and versioned checkpoints.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction !== null || run?.state === 'running'}
                onClick={() =>
                  void runAction('Start Training', '/api/training/lab/start', { runImmediate: false })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Start Training</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null || run?.state !== 'running'}
                onClick={() => void runAction('Pause Training', '/api/training/lab/pause')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F6F8FC] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF] dark:hover:bg-[#171E30]"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null || run?.state === 'running'}
                onClick={() =>
                  void runAction('Resume Training', '/api/training/lab/resume', { runImmediate: false })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F6F8FC] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF] dark:hover:bg-[#171E30]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Resume</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null || run?.state === 'stopped'}
                onClick={() => void runAction('Stop Training', '/api/training/lab/stop')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop Training</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('Run Cycle', '/api/training/lab/cycle')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{busyAction === 'Run Cycle' ? 'Running...' : 'Run Training Cycle'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('Acquire Dataset', '/api/training/lab/acquire')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F6F8FC] disabled:opacity-45 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Acquire Dataset</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('Evaluate Model', '/api/training/lab/evaluate')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F6F8FC] disabled:opacity-45 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Evaluate Model</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('Rollback Model', '/api/training/lab/rollback')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F6F8FC] disabled:opacity-45 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Rollback</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void fetchOverview(true)}
                aria-label="Refresh telemetry"
                className="inline-flex items-center rounded-lg border border-[#D8E0EE] bg-white p-1.5 text-[#526079] hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {notice && (
            <div
              className={`mt-4 rounded-lg border px-3 py-2 text-xs ${
                notice.kind === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {notice.text}
            </div>
          )}

          {run?.errorText && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{run.errorText}</span>
            </div>
          )}

          {/* 8-Phase Loop Indicator */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
            {PHASES.map((p) => {
              const active = run?.phase === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-2.5 py-1.5 text-center font-mono text-[11px] font-medium ${
                    active
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#D4C4FF]'
                      : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF]'
                  }`}
                >
                  {p.label}
                </div>
              );
            })}
          </div>
        </section>

        {/* Key Telemetry Metrics */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center justify-between text-xs text-[#526079] dark:text-[#929AAF]">
              <span>Active Model & Adapter</span>
              <GitBranch className="h-4 w-4 text-[#7C3AED]" />
            </div>
            <div className="mt-1.5 truncate font-mono text-sm font-bold text-[#0F172A] dark:text-[#F5F7FF]">
              {overview?.activeVersion?.version || 'vesper-adapter-v1.0.0'}
            </div>
            <div className="mt-1 text-[11px] text-[#526079] dark:text-[#929AAF]">
              Normal Engine: <span className="font-mono">{insp?.primaryChatModel}</span> (Independent) · Method:{' '}
              <span className="font-mono">{insp?.trainableMethod}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center justify-between text-xs text-[#526079] dark:text-[#929AAF]">
              <span>Training & Eval Metrics</span>
              <Activity className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-1.5 font-mono text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F5F7FF]">
              Eval: {overview?.activeVersion?.evalScore ?? 0}% · Loss:{' '}
              {typeof run?.trainLoss === 'number' ? `${run.trainLoss} / ${run.valLoss ?? 'n/a'}` : 'Baseline'}
            </div>
            <div className="mt-1 font-mono text-[11px] tabular-nums text-[#526079] dark:text-[#929AAF]">
              Cycles: {run?.cyclesCompleted ?? 0} · Samples: {run?.samplesProcessed ?? 0} · Retries:{' '}
              {run?.retryCount ?? 0}/{run?.maxRetries ?? 3}
            </div>
          </div>

          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center justify-between text-xs text-[#526079] dark:text-[#929AAF]">
              <span>Host Compute & GPU Probe</span>
              <Cpu className="h-4 w-4 text-cyan-500" />
            </div>
            <div className="mt-1.5 font-mono text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F5F7FF]">
              {hw?.ramFreeMb ?? 0} MB free / {hw?.ramTotalMb ?? 0} MB RAM
            </div>
            <div className="mt-1 text-[11px] text-[#526079] dark:text-[#929AAF]">
              GPU: <span className="font-mono">{hw?.gpuAvailable ? hw.gpuName : 'Not present (CPU-only host)'}</span> ·
              LoRA Script: <span className="font-mono">{insp?.loraScriptReady ? 'Ready' : 'Missing'}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center justify-between text-xs text-[#526079] dark:text-[#929AAF]">
              <span>Storage & Dataset Registry</span>
              <HardDrive className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-1.5 font-mono text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F5F7FF]">
              {overview?.datasets.length ?? 0} Datasets · {hw?.diskFreeGb ?? 0} GB Free
            </div>
            <div className="mt-1 font-mono text-[11px] tabular-nums text-[#526079] dark:text-[#929AAF]">
              Python {hw?.pythonVersion || 'none'} · torch:{String(hw?.pytorchAvailable ?? false)} · peft:
              {String(hw?.peftAvailable ?? false)}
            </div>
          </div>
        </section>

        {/* Honest Inspection Notice */}
        {insp && (
          <div
            data-testid="lab-architecture-integrity"
            className="rounded-xl border border-[#D8E0EE] bg-[#F8FAFD] px-4 py-3 text-xs text-[#526079] dark:border-[#252D40] dark:bg-[#0D111D] dark:text-[#929AAF]"
          >
            <strong className="text-[#0F172A] dark:text-[#F5F7FF]">Architecture Integrity:</strong>{' '}
            {insp.primaryChatNote} Trainable local weights target{' '}
            <code className="font-mono text-[#0F172A] dark:text-[#F5F7FF]">
              {insp.trainableLocalTarget}
            </code>{' '}
            with zero fabrication of cloud weight updates or synthetic GPU metrics.
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#D8E0EE] pb-2 dark:border-[#252D40]">
          {(
            [
              { id: 'overview', label: '8-Domain Eval & 18-Domain Index' },
              { id: 'datasets', label: `Dataset Registry (${overview?.datasets.length ?? 0})` },
              { id: 'versions', label: `Model Versions (${overview?.versions.length ?? 0})` },
              { id: 'logs', label: `Training Logs (${overview?.jobs.length ?? 0})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? 'bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#D4C4FF]'
                  : 'text-[#526079] hover:bg-[#E2E8F4]/60 dark:text-[#929AAF] dark:hover:bg-[#171E30]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview & Benchmarks & 18 Domains */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Last Evaluation Breakdown ({activeEval?.modelVersion || 'Baseline'})
                </h3>
                {activeEval && (
                  <span className="font-mono text-xs tabular-nums text-[#526079] dark:text-[#929AAF]">
                    Test Perplexity: {activeEval.heldOutTestPerplexity} · Delta:{' '}
                    {activeEval.deltaPct >= 0 ? '+' : ''}
                    {activeEval.deltaPct}%
                  </span>
                )}
              </div>
              {activeEval ? (
                <div className="space-y-2.5">
                  {activeEval.domains.map((d) => (
                    <div key={d.domain} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                          {d.label}
                        </span>
                        <span className="font-mono tabular-nums text-[#526079] dark:text-[#929AAF]">
                          {d.passed}/{d.total} ({d.scorePct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF2F9] dark:bg-[#1A2136]">
                        <div
                          className="h-full rounded-full bg-[#7C3AED]"
                          style={{ width: `${Math.max(4, d.scorePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                  Run Evaluate Model to capture domain benchmark breakdown.
                </p>
              )}
            </section>

            <section className="rounded-xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
              <h3 className="mb-3 text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                18 Knowledge Development Domains
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(overview?.domainCounts ?? []).map((dc) => (
                  <div
                    key={dc.domain}
                    className="rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 dark:border-[#252D40] dark:bg-[#090B12]"
                  >
                    <div className="truncate text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                      {dc.domain}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#526079] dark:text-[#929AAF]">
                      {dc.datasetCount} ds · {dc.recordCount} rec
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Tab 2: Dataset Registry */}
        {activeTab === 'datasets' && (
          <section className="overflow-hidden rounded-xl border border-[#D8E0EE] bg-white dark:border-[#252D40] dark:bg-[#101525]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Dataset Name</th>
                    <th className="px-4 py-2.5 font-semibold">License & Gate</th>
                    <th className="px-4 py-2.5 font-semibold">Splits (Train/Val/Test)</th>
                    <th className="px-4 py-2.5 font-semibold">Quality</th>
                    <th className="px-4 py-2.5 font-semibold">Size</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E0EE] dark:divide-[#252D40]">
                  {(overview?.datasets ?? []).map((ds) => (
                    <tr key={ds.id} className="hover:bg-[#F6F8FC]/60 dark:hover:bg-[#161C2E]/60">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                          <Database className="h-3.5 w-3.5 shrink-0 text-[#7C3AED]" />
                          <span>{ds.name}</span>
                        </div>
                        <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                          {ds.source} · {ds.categories.slice(0, 4).join(', ')}
                        </div>
                        {ds.rejectionReason && (
                          <div className="mt-0.5 text-[11px] text-red-500">{ds.rejectionReason}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        <div>{ds.license}</div>
                        <div className="text-[#526079] dark:text-[#929AAF]">{ds.licenseStatus}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {ds.recordCount} ({ds.trainCount} / {ds.validationCount} / {ds.testCount})
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {Math.round(ds.qualityScore * 100)}%
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {formatBytes(ds.fileSizeBytes)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] uppercase">
                        {ds.processingStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 3: Model Versions & Checkpoints */}
        {activeTab === 'versions' && (
          <section className="overflow-hidden rounded-xl border border-[#D8E0EE] bg-white dark:border-[#252D40] dark:bg-[#101525]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#929AAF]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Version</th>
                    <th className="px-4 py-2.5 font-semibold">Method</th>
                    <th className="px-4 py-2.5 font-semibold">Train / Val Loss</th>
                    <th className="px-4 py-2.5 font-semibold">Eval Score</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E0EE] dark:divide-[#252D40]">
                  {(overview?.versions ?? []).map((v) => (
                    <tr key={v.id} className="hover:bg-[#F6F8FC]/60 dark:hover:bg-[#161C2E]/60">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                          {v.version} {v.isActive ? '(ACTIVE)' : ''}
                        </div>
                        <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">{v.notes}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{v.trainingMethod}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {v.trainLoss ?? 'n/a'} / {v.valLoss ?? 'n/a'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {v.evalScore}% (base {v.baselineScore}%)
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{v.status}</td>
                      <td className="px-4 py-2.5 text-right">
                        {!v.isActive && v.rollbackReady && v.status !== 'rejected_regression' && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void runAction(
                                `Activate ${v.version}`,
                                '/api/training/lab/activate',
                                { versionId: v.id },
                              )
                            }
                            className="rounded-md border border-[#D8E0EE] px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-[#EEF2F9] dark:border-[#252D40] dark:text-[#F5F7FF] dark:hover:bg-[#1A2136]"
                          >
                            Activate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 4: Training Logs & Jobs */}
        {activeTab === 'logs' && (
          <section className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              <Terminal className="h-4 w-4 text-[#7C3AED]" />
              <span>Continuous Training Job History</span>
            </div>
            {(overview?.jobs ?? []).length === 0 ? (
              <p className="text-xs text-[#526079] dark:text-[#929AAF]">No training jobs logged yet.</p>
            ) : (
              <div className="space-y-2">
                {(overview?.jobs ?? []).map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-col justify-between gap-1 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 text-xs sm:flex-row sm:items-center dark:border-[#252D40] dark:bg-[#090B12]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                        [{job.phase}] {job.jobType}
                      </span>{' '}
                      <span className="text-[#526079] dark:text-[#929AAF]">— {job.detail}</span>
                    </div>
                    <div className="shrink-0 font-mono text-[11px] tabular-nums text-[#526079] dark:text-[#929AAF]">
                      {job.status} · {job.durationMs}ms · {job.createdAt.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
