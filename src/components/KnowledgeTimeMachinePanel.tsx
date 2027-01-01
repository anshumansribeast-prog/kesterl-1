import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Download,
  ExternalLink,
  Filter,
  GitCompare,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ProvenanceOriginKind } from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

export interface TimeMachineEntry {
  id: string;
  effectiveDate: string;
  periodLabel: string;
  summary: string;
  conclusion: string;
  originKind: ProvenanceOriginKind | string;
  sourceKind?: 'snapshot' | 'verified_fact' | 'builtin_reference' | 'live_web';
  sourceTitle: string;
  sourceUrl?: string;
  confidence: 'high' | 'medium' | 'low';
  era: 'historical' | 'transitional' | 'current';
  specVersion?: string;
}

export interface TimeMachineShift {
  fromDate: string;
  toDate: string;
  fromPeriod: string;
  toPeriod: string;
  description: string;
  kind: 'refinement' | 'contradiction' | 'expansion';
}

export interface TimeMachineComparison {
  fromEntryId: string;
  toEntryId: string;
  fromPeriod: string;
  toPeriod: string;
  fromDate: string;
  toDate: string;
  yearsElapsed: number;
  shiftKind: 'contradiction' | 'refinement' | 'expansion';
  whatWasThen: string;
  whatChangedNow: string;
  sourceUpgrade: string;
  summary: string;
}

export interface TimeMachineCatalogItem {
  id: string;
  topic: string;
  category: 'scientific' | 'technical_spec';
  spanLabel: string;
  description: string;
}

export interface TimeMachineReport {
  topic: string;
  category?: 'scientific' | 'technical_spec' | 'general';
  entries: TimeMachineEntry[];
  totalUnfilteredEntries?: number;
  shifts: TimeMachineShift[];
  comparison?: TimeMachineComparison | null;
  historicalCount: number;
  transitionalCount?: number;
  currentCount: number;
  summary: string;
  generatedAt?: string;
}

const DEFAULT_CATALOG: TimeMachineCatalogItem[] = [
  { id: 'black-holes', topic: 'Black Holes', category: 'scientific', spanLabel: '1916 – 2022', description: 'Schwarzschild theory to Hawking radiation, LIGO & EHT imaging.' },
  { id: 'quantum-mechanics', topic: 'Quantum Mechanics', category: 'scientific', spanLabel: '1900 – 2025', description: 'Planck quanta & Solvay to Bell tests & error-corrected qubits.' },
  { id: 'crispr', topic: 'CRISPR & Gene Editing', category: 'scientific', spanLabel: '2012 – 2026', description: 'Cas9 cutting to base/prime editing & first approved therapies.' },
  { id: 'climate-science', topic: 'Climate Science', category: 'scientific', spanLabel: '1896 – 2023', description: 'Arrhenius estimates to Keeling Curve & IPCC AR6 attribution.' },
  { id: 'tls-https', topic: 'TLS / HTTPS', category: 'technical_spec', spanLabel: '1996 – 2025', description: 'SSL 3.0 & TLS 1.0 to TLS 1.3 & post-quantum ML-KEM.' },
  { id: 'http-protocol', topic: 'HTTP Protocol', category: 'technical_spec', spanLabel: '1996 – 2022', description: 'HTTP/1.0 to HTTP/1.1, multiplexed HTTP/2 & QUIC HTTP/3.' },
  { id: 'llms', topic: 'Large Language Models', category: 'technical_spec', spanLabel: '2017 – Present', description: 'Transformers to RLHF, retrieval grounding & verification.' },
  { id: 'sqlite', topic: 'SQLite', category: 'technical_spec', spanLabel: '2000 – 2025', description: 'Embedded v1 to v3 format, WAL mode, STRICT & JSONB.' },
  { id: 'ecmascript', topic: 'ECMAScript / JavaScript', category: 'technical_spec', spanLabel: '1999 – 2025', description: 'ES3 & ES5 to ES2015 modules & modern async/immutable APIs.' },
];

const SHIFT_BADGE_CLASS: Record<TimeMachineShift['kind'], string> = {
  contradiction: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  refinement: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  expansion: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
};

const ERA_BADGE_CLASS: Record<TimeMachineEntry['era'], string> = {
  historical: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  transitional: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  current: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
};

interface KnowledgeTimeMachinePanelProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  standalone?: boolean;
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
}

export function KnowledgeTimeMachinePanel({
  authFetch,
  standalone = false,
  onNotice,
  onError,
}: KnowledgeTimeMachinePanelProps) {
  const [topic, setTopic] = useState('Black Holes');
  const [catalogCategory, setCatalogCategory] = useState<'all' | 'scientific' | 'technical_spec'>('all');
  const [catalog, setCatalog] = useState<TimeMachineCatalogItem[]>(DEFAULT_CATALOG);
  const [includeWeb, setIncludeWeb] = useState(false);
  const [fromYear, setFromYear] = useState('');
  const [toYear, setToYear] = useState('');
  const [originFilter, setOriginFilter] = useState('all');
  const [eraFilter, setEraFilter] = useState('all');

  const [report, setReport] = useState<TimeMachineReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  // Side-by-side comparison state
  const [compareFromId, setCompareFromId] = useState('');
  const [compareToId, setCompareToId] = useState('');
  const [comparison, setComparison] = useState<TimeMachineComparison | null>(null);
  const [comparing, setComparing] = useState(false);

  // Save snapshot form state
  const [snapDate, setSnapDate] = useState('2027-01-01');
  const [snapPeriod, setSnapPeriod] = useState('');
  const [snapSummary, setSnapSummary] = useState('');
  const [snapSource, setSnapSource] = useState('');
  const [snapUrl, setSnapUrl] = useState('');
  const [snapOrigin, setSnapOrigin] = useState<ProvenanceOriginKind>('verified_information');
  const [snapCurrent, setSnapCurrent] = useState(true);
  const [savingSnap, setSavingSnap] = useState(false);

  const notify = useCallback(
    (msg: string) => {
      if (onNotice) onNotice(msg);
      else {
        setLocalNotice(msg);
        setTimeout(() => setLocalNotice((curr) => (curr === msg ? null : curr)), 3200);
      }
    },
    [onNotice],
  );

  const reportError = useCallback(
    (msg: string) => {
      if (onError) onError(msg);
      else setLocalError(msg);
    },
    [onError],
  );

  const fetchTimeline = useCallback(
    async (
      nextTopic: string,
      opts?: {
        web?: boolean;
        from?: string;
        to?: string;
        origin?: string;
        era?: string;
      },
    ) => {
      setLoading(true);
      setLocalError(null);
      try {
        const params = new URLSearchParams();
        params.set('topic', nextTopic.trim() || 'Black Holes');
        if (opts?.web ?? includeWeb) params.set('includeWeb', 'true');
        const fy = (opts?.from ?? fromYear).trim();
        const ty = (opts?.to ?? toYear).trim();
        if (fy) params.set('fromYear', fy);
        if (ty) params.set('toYear', ty);
        const orig = opts?.origin ?? originFilter;
        if (orig && orig !== 'all') params.set('origin', orig);
        const era = opts?.era ?? eraFilter;
        if (era && era !== 'all') params.set('era', era);

        const res = await authFetch(`/api/platform/time-machine?${params.toString()}`);
        const data = await safeParseJsonResponse<{
          report?: TimeMachineReport;
          catalog?: TimeMachineCatalogItem[];
          error?: string;
        }>(res, 'Failed to query Knowledge Time Machine.');
        if (!res.ok) throw new Error(data.error || 'Failed to query Knowledge Time Machine.');

        const nextReport = data.report ?? null;
        setReport(nextReport);
        if (data.catalog?.length) setCatalog(data.catalog);

        if (nextReport && nextReport.entries.length >= 2) {
          setCompareFromId(nextReport.entries[0].id);
          setCompareToId(nextReport.entries[nextReport.entries.length - 1].id);
          setComparison(nextReport.comparison ?? null);
        } else {
          setCompareFromId('');
          setCompareToId('');
          setComparison(null);
        }
      } catch (err) {
        reportError(err instanceof Error ? err.message : 'Unable to query Knowledge Time Machine.');
      } finally {
        setLoading(false);
      }
    },
    [authFetch, eraFilter, fromYear, includeWeb, originFilter, reportError, toYear],
  );

  useEffect(() => {
    void fetchTimeline('Black Holes', { web: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleCatalog = useMemo(
    () =>
      catalogCategory === 'all'
        ? catalog
        : catalog.filter((item) => item.category === catalogCategory),
    [catalog, catalogCategory],
  );

  const handleCompare = async () => {
    if (!report || !compareFromId || !compareToId || compareFromId === compareToId) return;
    // Compute immediately locally from current entries if both exist (supports live web entries too!)
    const entryA = report.entries.find((e) => e.id === compareFromId);
    const entryB = report.entries.find((e) => e.id === compareToId);
    if (!entryA || !entryB) return;

    setComparing(true);
    try {
      // Try server comparison first for persisted/builtin entries; fall back gracefully for ephemeral live web entries
      if (entryA.sourceKind !== 'live_web' && entryB.sourceKind !== 'live_web') {
        const res = await authFetch('/api/platform/time-machine/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: report.topic,
            fromEntryId: compareFromId,
            toEntryId: compareToId,
          }),
        });
        if (res.ok) {
          const data = await safeParseJsonResponse<{ comparison?: TimeMachineComparison }>(
            res,
            'Comparison failed',
          );
          if (data.comparison) {
            setComparison(data.comparison);
            return;
          }
        }
      }
      const [earlier, later] = entryA.effectiveDate <= entryB.effectiveDate ? [entryA, entryB] : [entryB, entryA];
      const yrs = Math.max(
        0,
        Number(((Date.parse(later.effectiveDate) - Date.parse(earlier.effectiveDate)) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1)),
      );
      setComparison({
        fromEntryId: earlier.id,
        toEntryId: later.id,
        fromPeriod: earlier.periodLabel,
        toPeriod: later.periodLabel,
        fromDate: earlier.effectiveDate,
        toDate: later.effectiveDate,
        yearsElapsed: Number.isFinite(yrs) ? yrs : 0,
        shiftKind: 'expansion',
        whatWasThen: earlier.conclusion || earlier.summary,
        whatChangedNow: later.conclusion || later.summary,
        sourceUpgrade: `${earlier.sourceTitle} (${earlier.effectiveDate.slice(0, 4)}) → ${later.sourceTitle} (${later.effectiveDate.slice(0, 4)})`,
        summary: `Compared ${earlier.periodLabel} (${earlier.effectiveDate}) with ${later.periodLabel} (${later.effectiveDate}) across ${Number.isFinite(yrs) ? yrs : 0} year(s).`,
      });
    } finally {
      setComparing(false);
    }
  };

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (topic.trim().length < 2 || snapSummary.trim().length < 8) return;
    setSavingSnap(true);
    try {
      const res = await authFetch('/api/platform/time-machine/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: report?.topic || topic.trim(),
          effectiveDate: snapDate,
          periodLabel: snapPeriod.trim() || snapDate,
          summary: snapSummary.trim(),
          conclusion: (() => {
            const raw = snapSummary.trim();
            if (raw.length <= 180) return raw;
            const cut = raw.slice(0, 180);
            const idx = cut.lastIndexOf(' ');
            return `${(idx > 60 ? cut.slice(0, idx) : cut).trimEnd()}…`;
          })(),
          sourceTitle: snapSource.trim() || 'Dated Reference Snapshot',
          sourceUrl: snapUrl.trim() || undefined,
          originKind: snapOrigin,
          isCurrent: snapCurrent,
          confidence: 'high',
        }),
      });
      const data = await safeParseJsonResponse<{ error?: string }>(res, 'Unable to save snapshot.');
      if (!res.ok) throw new Error(data.error || 'Unable to save snapshot.');
      setSnapPeriod('');
      setSnapSummary('');
      setSnapSource('');
      setSnapUrl('');
      notify('Dated snapshot saved to SQLite timeline.');
      await fetchTimeline(topic);
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Unable to save snapshot.');
    } finally {
      setSavingSnap(false);
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    const res = await authFetch(`/api/platform/time-machine/snapshot/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      notify('Saved snapshot removed.');
      await fetchTimeline(topic);
    } else {
      reportError('Unable to delete snapshot.');
    }
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    const lines = [
      `# Knowledge Time Machine: ${report.topic}`,
      '',
      report.summary,
      '',
      ...report.entries.flatMap((e) => [
        `## ${e.periodLabel}${e.specVersion ? ` (${e.specVersion})` : ''} — ${e.era.toUpperCase()}`,
        `- **Date:** ${e.effectiveDate}`,
        `- **Origin:** ${e.originKind.replace(/_/g, ' ')}`,
        `- **Source:** ${e.sourceUrl ? `[${e.sourceTitle}](${e.sourceUrl})` : e.sourceTitle}`,
        '',
        e.summary,
        '',
        `> Takeaway: ${e.conclusion}`,
        '',
      ]),
    ];
    if (comparison) {
      lines.push(
        '## Period Comparison',
        `- **${comparison.fromPeriod}** (${comparison.fromDate}) → **${comparison.toPeriod}** (${comparison.toDate})`,
        `- **Elapsed:** ${comparison.yearsElapsed} years · **Shift:** ${comparison.shiftKind}`,
        `- **Then:** ${comparison.whatWasThen}`,
        `- **Now:** ${comparison.whatChangedNow}`,
        '',
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vesper-timeline-${report.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Timeline exported as Markdown.');
  };

  return (
    <div className={standalone ? 'mx-auto h-full max-w-6xl overflow-y-auto px-4 py-6 sm:px-6 space-y-6' : 'space-y-6'}>
      {standalone && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-violet-500 dark:text-cyan-400">
            Vesper Knowledge Evolution
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Knowledge Time Machine
          </h1>
          <p className="mt-1 max-w-3xl text-xs text-slate-500 dark:text-slate-400">
            Explore how scientific understandings and technical specifications evolved across dated primary sources, compare any two periods side by side, and separate historical views from current consensus.
          </p>
        </div>
      )}

      {standalone && localError && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {localError}
        </div>
      )}
      {standalone && localNotice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {localNotice}
        </div>
      )}

      {/* Query + Filter Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#10131F]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchTimeline(topic);
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder='Ask e.g. "How has TLS evolved from 1999 to 2025?" or "Black Holes"'
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeWeb}
              onChange={(e) => setIncludeWeb(e.target.checked)}
              className="rounded border-slate-300"
            />
            Include live web
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clock className="h-3.5 w-3.5" />}
            Analyze Timeline
          </button>
        </form>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Filter className="h-3 w-3" />
            Filters:
          </span>
          <input
            type="number"
            min={1800}
            max={2100}
            value={fromYear}
            onChange={(e) => setFromYear(e.target.value)}
            placeholder="From year"
            className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
          <input
            type="number"
            min={1800}
            max={2100}
            value={toYear}
            onChange={(e) => setToYear(e.target.value)}
            placeholder="To year"
            className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
          <select
            value={eraFilter}
            onChange={(e) => {
              const v = e.target.value;
              setEraFilter(v);
              void fetchTimeline(topic, { era: v });
            }}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All eras</option>
            <option value="historical">Historical only</option>
            <option value="transitional">Transitional only</option>
            <option value="current">Current only</option>
          </select>
          <select
            value={originFilter}
            onChange={(e) => {
              const v = e.target.value;
              setOriginFilter(v);
              void fetchTimeline(topic, { origin: v });
            }}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All source origins</option>
            <option value="historical_record">Historical record</option>
            <option value="verified_information">Verified information</option>
            <option value="external_website">External web source</option>
            <option value="uploaded_document">Uploaded document</option>
          </select>
          {(fromYear || toYear || originFilter !== 'all' || eraFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFromYear('');
                setToYear('');
                setOriginFilter('all');
                setEraFilter('all');
                void fetchTimeline(topic, { from: '', to: '', origin: 'all', era: 'all' });
              }}
              className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Reset
            </button>
          )}
          {report && report.entries.length > 0 && (
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3 w-3" />
              Export .md
            </button>
          )}
        </div>

        {/* Curated Scientific & Technical Specification Catalog */}
        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', label: 'All Curated Topics' },
              { id: 'scientific', label: 'Scientific' },
              { id: 'technical_spec', label: 'Technical Specs' },
            ] as const).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCatalogCategory(cat.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  catalogCategory === cat.id
                    ? 'bg-violet-500/15 text-violet-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {visibleCatalog.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.description}
                onClick={() => {
                  setTopic(item.topic);
                  void fetchTimeline(item.topic);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                  report?.topic.toLowerCase() === item.topic.toLowerCase()
                    ? 'border-violet-500 bg-violet-500/10 font-medium text-violet-700 dark:border-cyan-400 dark:bg-cyan-500/10 dark:text-cyan-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{item.topic}</span>
                <span className="ml-1.5 text-[10px] opacity-65">{item.spanLabel}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Timeline + Comparison + Snapshot Editor */}
      {report && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {/* Side-by-Side Period Comparison */}
            {report.entries.length >= 2 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GitCompare className="h-4 w-4 text-cyan-500" />
                    Side-by-Side Period Comparison
                  </h2>
                  {comparison && (
                    <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${SHIFT_BADGE_CLASS[comparison.shiftKind]}`}>
                      {comparison.shiftKind} · {comparison.yearsElapsed} yrs
                    </span>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-center">
                  <select
                    value={compareFromId}
                    onChange={(e) => setCompareFromId(e.target.value)}
                    className="w-full min-w-0 truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {report.entries.map((entry) => (
                      <option key={`from_${entry.id}`} value={entry.id}>
                        {entry.effectiveDate.slice(0, 4)} — {entry.periodLabel}
                      </option>
                    ))}
                  </select>
                  <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
                  <select
                    value={compareToId}
                    onChange={(e) => setCompareToId(e.target.value)}
                    className="w-full min-w-0 truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {report.entries.map((entry) => (
                      <option key={`to_${entry.id}`} value={entry.id}>
                        {entry.effectiveDate.slice(0, 4)} — {entry.periodLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleCompare()}
                    disabled={comparing || compareFromId === compareToId}
                    className="shrink-0 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-50"
                  >
                    {comparing ? 'Comparing…' : 'Compare'}
                  </button>
                </div>
                {comparison && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                        Then · {comparison.fromPeriod} ({comparison.fromDate})
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {comparison.whatWasThen}
                      </p>
                    </div>
                    <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/5 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                        Later / Now · {comparison.toPeriod} ({comparison.toDate})
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {comparison.whatChangedNow}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 sm:col-span-2 dark:text-slate-400">
                      <strong className="text-slate-700 dark:text-slate-200">Provenance path:</strong>{' '}
                      {comparison.sourceUpgrade}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Chronological Timeline */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Timeline: {report.topic}
                </h2>
                {report.category && report.category !== 'general' && (
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {report.category === 'technical_spec' ? 'Technical Specification' : 'Scientific Understanding'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{report.summary}</p>
              {report.entries.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  No dated entries match this query yet. Try toggling <strong>Include live web</strong> or record a snapshot.
                </p>
              ) : (
                <div className="mt-5 space-y-5 border-l-2 border-violet-500/40 pl-5">
                  {report.entries.map((entry) => (
                    <div key={entry.id} className="relative">
                      <span
                        className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#10131F] ${
                          entry.era === 'current'
                            ? 'bg-cyan-500'
                            : entry.era === 'historical'
                              ? 'bg-violet-500'
                              : 'bg-amber-400'
                        }`}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {entry.periodLabel}
                        </span>
                        {entry.specVersion && (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {entry.specVersion}
                          </span>
                        )}
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${ERA_BADGE_CLASS[entry.era]}`}>
                          {entry.era}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {String(entry.originKind).replace(/_/g, ' ')} · {entry.effectiveDate}
                        </span>
                        {entry.sourceKind === 'snapshot' && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteSnapshot(entry.id)}
                            title="Delete your saved snapshot"
                            className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {entry.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-200">
                        <strong>Takeaway:</strong> {entry.conclusion}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Source:{' '}
                        {entry.sourceUrl ? (
                          <a
                            href={entry.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-violet-600 underline dark:text-cyan-400"
                          >
                            {entry.sourceTitle}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          entry.sourceTitle
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-4">
            {/* Shifts Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Detected Shifts ({report.shifts.length})
              </h3>
              <div className="mt-3 space-y-2">
                {report.shifts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No contradictions or major shifts detected across current entries.
                  </p>
                ) : (
                  report.shifts.map((s, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SHIFT_BADGE_CLASS[s.kind]}`}>
                          {s.kind}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {s.fromDate.slice(0, 4)} → {s.toDate.slice(0, 4)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">{s.description}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Record Snapshot Form */}
            <form
              onSubmit={(e) => void handleSaveSnapshot(e)}
              className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#10131F]"
            >
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                <Plus className="h-4 w-4 text-violet-500" />
                Record Dated Snapshot
              </h3>
              <input
                type="date"
                value={snapDate}
                onChange={(e) => setSnapDate(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                value={snapPeriod}
                onChange={(e) => setSnapPeriod(e.target.value)}
                placeholder="Period label (e.g. 2026 RFC Update)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <textarea
                value={snapSummary}
                onChange={(e) => setSnapSummary(e.target.value)}
                rows={3}
                required
                minLength={8}
                placeholder="What changed, was discovered, or was revised at this date?"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                value={snapSource}
                onChange={(e) => setSnapSource(e.target.value)}
                placeholder="Source title / RFC / journal reference"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                value={snapUrl}
                onChange={(e) => setSnapUrl(e.target.value)}
                placeholder="Source URL (optional, https://...)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <select
                value={snapOrigin}
                onChange={(e) => setSnapOrigin(e.target.value as ProvenanceOriginKind)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="verified_information">Verified information</option>
                <option value="historical_record">Historical record</option>
                <option value="external_website">External web source</option>
                <option value="uploaded_document">Uploaded document</option>
              </select>
              <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={snapCurrent}
                  onChange={(e) => setSnapCurrent(e.target.checked)}
                />
                Mark as current understanding
              </label>
              <button
                type="submit"
                disabled={savingSnap}
                className="w-full rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-60"
              >
                {savingSnap ? 'Saving…' : 'Save Snapshot'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
