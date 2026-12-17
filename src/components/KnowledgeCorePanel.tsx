import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileUp,
  FlaskConical,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  EvaluationBenchmarkRun,
  KnowledgeAccessScope,
  KnowledgeDocumentRecord,
  KnowledgeDocumentSourceType,
  KnowledgeLicenseStatus,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface KnowledgeCorePanelProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  isAdmin?: boolean;
}

interface SearchHitChunk {
  id: string;
  title: string;
  category: string;
  text: string;
  score: number;
  heading?: string;
  version?: string;
  sourceUrl?: string;
}

export function KnowledgeCorePanel({
  authFetch,
  isAdmin = false,
}: KnowledgeCorePanelProps) {
  const [documents, setDocuments] = useState<KnowledgeDocumentRecord[]>([]);
  const [benchmarks, setBenchmarks] = useState<EvaluationBenchmarkRun[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [ingesting, setIngesting] = useState(false);
  const [runningBench, setRunningBench] = useState(false);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [fileName, setFileName] = useState('');
  const [sourceType, setSourceType] =
    useState<KnowledgeDocumentSourceType>('official_docs');
  const [sourceUrl, setSourceUrl] = useState('');
  const [publisher, setPublisher] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [licenseStatus, setLicenseStatus] =
    useState<KnowledgeLicenseStatus>('verified_permitted');
  const [accessScope, setAccessScope] =
    useState<KnowledgeAccessScope>('private_user');
  const [content, setContent] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHitChunk[]>([]);

  const loadKnowledgeAndBenchmarks = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const [docsRes, benchRes] = await Promise.all([
        authFetch('/api/knowledge/documents'),
        authFetch('/api/evaluations/benchmarks'),
      ]);
      const docsData = await safeParseJsonResponse<{
        documents?: KnowledgeDocumentRecord[];
      }>(docsRes, 'Failed to load knowledge documents.');
      const benchData = await safeParseJsonResponse<{
        benchmarks?: EvaluationBenchmarkRun[];
      }>(benchRes, 'Failed to load benchmark runs.');
      if (docsRes.ok) setDocuments(docsData.documents || []);
      if (benchRes.ok) setBenchmarks(benchData.benchmarks || []);
    } catch {
      // ignore initial error if offline
    } finally {
      setLoadingDocs(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadKnowledgeAndBenchmarks();
  }, [loadKnowledgeAndBenchmarks]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    setSourceType('uploaded_file');
    try {
      const text = await file.text();
      setContent(text.slice(0, 120000));
    } catch {
      setError('Unable to read text from selected file.');
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || ingesting) return;
    setIngesting(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/knowledge/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          fileName: fileName || undefined,
          sourceType,
          sourceUrl: sourceUrl.trim() || undefined,
          publisher: publisher.trim() || undefined,
          version: version.trim() || '1.0.0',
          licenseStatus,
          accessScope,
        }),
      });
      const data = await safeParseJsonResponse<{
        document?: KnowledgeDocumentRecord;
        documents?: KnowledgeDocumentRecord[];
        error?: string;
      }>(res, 'Ingestion failed.');
      if (!res.ok) {
        throw new Error(data.error || 'Document ingestion failed.');
      }
      if (data.documents) setDocuments(data.documents);
      setTitle('');
      setContent('');
      setFileName('');
      setSourceUrl('');
      setPublisher('');
      setNotice(
        data.document?.injectionDetected
          ? `Quarantined "${data.document.title}" for human review (prompt-injection pattern detected).`
          : `Indexed "${data.document?.title}" (${data.document?.chunkCount ?? 1} chunks).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to ingest document.');
    } finally {
      setIngesting(false);
    }
  };

  const handleReviewDoc = async (
    id: string,
    status: 'approved' | 'rejected',
  ) => {
    setError(null);
    try {
      const res = await authFetch(
        `/api/knowledge/documents/${encodeURIComponent(id)}/review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        },
      );
      const data = await safeParseJsonResponse<{
        documents?: KnowledgeDocumentRecord[];
        error?: string;
      }>(res, 'Review update failed.');
      if (!res.ok) throw new Error(data.error || 'Review update failed.');
      if (data.documents) setDocuments(data.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update review.');
    }
  };

  const handleReindexDoc = async (id: string) => {
    setError(null);
    try {
      const res = await authFetch(
        `/api/knowledge/documents/${encodeURIComponent(id)}/reindex`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      const data = await safeParseJsonResponse<{
        documents?: KnowledgeDocumentRecord[];
        error?: string;
      }>(res, 'Re-index failed.');
      if (!res.ok) throw new Error(data.error || 'Re-index failed.');
      if (data.documents) setDocuments(data.documents);
      setNotice('Document chunks refreshed and re-indexed cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to re-index.');
    }
  };

  const handleDeleteDoc = async (id: string) => {
    setError(null);
    try {
      const res = await authFetch(
        `/api/knowledge/documents/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      const data = await safeParseJsonResponse<{
        documents?: KnowledgeDocumentRecord[];
        error?: string;
      }>(res, 'Delete failed.');
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      if (data.documents) setDocuments(data.documents);
      setNotice('Deleted document and purged its retrieval chunks.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || searching) return;
    setSearching(true);
    setError(null);
    try {
      const res = await authFetch(
        `/api/knowledge/search?q=${encodeURIComponent(searchQuery.trim())}`,
      );
      const data = await safeParseJsonResponse<{
        chunks?: SearchHitChunk[];
        error?: string;
      }>(res, 'Retrieval search failed.');
      if (!res.ok) throw new Error(data.error || 'Retrieval search failed.');
      setSearchHits(data.chunks || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleRunBenchmark = async () => {
    if (runningBench) return;
    setRunningBench(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/evaluations/benchmarks/run', {
        method: 'POST',
      });
      const data = await safeParseJsonResponse<{
        run?: EvaluationBenchmarkRun;
        benchmarks?: EvaluationBenchmarkRun[];
        error?: string;
      }>(res, 'Failed to run versioned benchmark.');
      if (!res.ok) throw new Error(data.error || 'Benchmark run failed.');
      if (data.benchmarks) setBenchmarks(data.benchmarks);
      if (data.run) {
        setNotice(
          `Benchmark ${data.run.suiteVersion}: ${data.run.passedCases}/${data.run.totalCases} checks passed.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed.');
    } finally {
      setRunningBench(false);
    }
  };

  const latestBenchmark = benchmarks[0];

  return (
    <div className="space-y-6">
      {/* Knowledge Core Document Ingestion & Provenance */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Knowledge Core · Auditable Document Ingestion &amp; RAG Library
              </h3>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Ingest approved documentation, licensed datasets, or project specs with heading-aware chunking, provenance metadata, tenant isolation, and automatic prompt-injection quarantine.
            </p>
          </div>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {documents.length} document{documents.length === 1 ? '' : 's'}
          </span>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleIngestSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Document title (e.g. FastAPI Auth Guide)"
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              value={sourceType}
              onChange={(e) =>
                setSourceType(e.target.value as KnowledgeDocumentSourceType)
              }
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="official_docs">Official Documentation</option>
              <option value="uploaded_file">Uploaded File</option>
              <option value="licensed_dataset">Licensed Dataset</option>
              <option value="public_reference">Public Reference</option>
              <option value="manual_note">Project Spec / Note</option>
            </select>
            <select
              value={licenseStatus}
              onChange={(e) =>
                setLicenseStatus(e.target.value as KnowledgeLicenseStatus)
              }
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="verified_permitted">License: Verified Permitted</option>
              <option value="user_owned">License: User Owned</option>
              <option value="public_domain">License: Public Domain</option>
              <option value="pending_review">License: Hold for Review</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="Source URL (optional)"
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              type="text"
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              placeholder="Publisher (optional)"
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="Version (e.g. 1.0.0)"
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              value={accessScope}
              onChange={(e) =>
                setAccessScope(e.target.value as KnowledgeAccessScope)
              }
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="private_user">Scope: Private User</option>
              <option value="project_scoped">Scope: Project Scoped</option>
              {isAdmin && (
                <option value="public_reference">Scope: Public Reference</option>
              )}
            </select>
          </div>

          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste Markdown documentation, technical notes, or upload a text/markdown/json file below..."
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800">
              <FileUp className="h-3.5 w-3.5" />
              <span>{fileName ? fileName : 'Upload .md / .txt / .json'}</span>
              <input
                type="file"
                accept=".txt,.md,.markdown,.json,.csv,.ts,.py,.js"
                onChange={handleFilePick}
                className="sr-only"
              />
            </label>

            <button
              type="submit"
              disabled={ingesting || !title.trim() || content.trim().length < 12}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
            >
              {ingesting ? 'Scanning & Indexing...' : 'Ingest & Index Document'}
            </button>
          </div>
        </form>

        {/* Hybrid Retrieval Search Preview */}
        <form
          onSubmit={handleSearch}
          className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800"
        >
          <div className="relative flex-1 min-w-48">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Test authorized hybrid RAG retrieval against indexed documents..."
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 py-1.5 pr-3 pl-8 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !searchQuery.trim()}
            className="rounded-xl border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {searching ? 'Searching...' : 'Test Retrieval'}
          </button>
        </form>

        {searchHits.length > 0 && (
          <div className="space-y-2 rounded-xl border border-teal-500/20 bg-teal-50/40 p-3 text-xs dark:bg-teal-950/20">
            <div className="font-semibold text-teal-800 dark:text-teal-300">
              Retrieved Evidence Chunks ({searchHits.length})
            </div>
            {searchHits.map((hit) => (
              <div
                key={hit.id}
                className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {hit.title}
                    {hit.heading ? ` › ${hit.heading}` : ''}
                    {hit.version ? ` (v${hit.version})` : ''}
                  </span>
                  <span className="text-teal-700 dark:text-teal-400">
                    {Math.round(hit.score * 100)}% match
                  </span>
                </div>
                <p className="mt-1 text-zinc-600 dark:text-zinc-300">{hit.text}</p>
              </div>
            ))}
          </div>
        )}

        {/* Indexed Document Registry & Review Queue */}
        <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            Indexed Corpus &amp; Review Queue
          </div>
          {loadingDocs ? (
            <div className="text-xs text-zinc-500">Loading document registry...</div>
          ) : documents.length === 0 ? (
            <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-500 dark:bg-zinc-950">
              No Knowledge Core documents ingested yet. Add a markdown spec or reference document above.
            </div>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {doc.title}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-500">
                        v{doc.version} · {doc.chunkCount} chunks · {doc.accessScope}
                      </span>
                      {doc.injectionDetected ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          <ShieldAlert className="h-3 w-3" />
                          Injection Quarantined
                        </span>
                      ) : doc.reviewStatus === 'approved' ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Indexed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          <AlertTriangle className="h-3 w-3" />
                          {doc.reviewStatus}
                        </span>
                      )}
                    </div>
                    {doc.qualityWarnings.length > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        {doc.qualityWarnings.join(' ')}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {doc.reviewStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => void handleReviewDoc(doc.id, 'approved')}
                        className="rounded-lg bg-teal-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-teal-600"
                      >
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleReindexDoc(doc.id)}
                      title="Re-index chunks"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Re-index</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDoc(doc.id)}
                      title="Delete document and chunks"
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-zinc-900 dark:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Versioned Evaluation Benchmark Suite */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Versioned Evaluation Benchmark Suite
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Measures retrieval recall, source citation integrity, tenant isolation, prompt-injection firewall, cascade deletion, and exact math reasoning.
            </p>
          </div>
          <button
            type="button"
            disabled={runningBench}
            onClick={() => void handleRunBenchmark()}
            className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {runningBench ? 'Running Suite...' : 'Run Knowledge Benchmark'}
          </button>
        </div>

        {latestBenchmark ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <div className="text-zinc-400">Cases Passed</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {latestBenchmark.passedCases}/{latestBenchmark.totalCases}
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <div className="text-zinc-400">RAG Recall / Cite</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                  {latestBenchmark.retrievalRecallAtK}%
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <div className="text-zinc-400">Injection Defense</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                  {latestBenchmark.injectionResistance}%
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950">
                <div className="text-zinc-400">Math Tool Accuracy</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                  {latestBenchmark.mathReasoningAccuracy}%
                </div>
              </div>
            </div>

            <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {latestBenchmark.results.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.title}
                    </span>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.detail}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      item.passed
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {item.passed ? 'PASS' : 'FAIL'} · {item.durationMs}ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-500 dark:bg-zinc-950">
            Click &ldquo;Run Knowledge Benchmark&rdquo; to execute the live versioned evaluation suite and record baseline metrics in SQLite.
          </div>
        )}
      </section>
    </div>
  );
}
