import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  GitMerge,
  HardDrive,
  Layers,
  Loader2,
  Network,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface KnowledgeAuditPayload {
  audit: {
    totals: {
      verifiedFacts: number;
      withEmbeddings: number;
      withSourceUrls: number;
      embeddingCoveragePct: number;
      provenanceCoveragePct: number;
      embeddingDimensions: number;
      estimatedEmbeddingJsonBytes: number;
    };
    domains: Record<
      string,
      {
        label: string;
        count: number;
        coveredSubcategories: number;
        totalSubcategories: number;
      }
    >;
    reliabilityBreakdown: Record<string, number>;
    nearDuplicates: Array<unknown>;
    missingSubcategories: Array<{
      domainId: string;
      subcategoryId: string;
      label: string;
    }>;
  };
  embeddingStorage: {
    inlineFactCount: number;
    sqliteEmbeddingCount: number;
    dimensions: number;
    estimatedInlineJsonBytes: number;
    sqliteBlobBytes: number;
    savingsBytes: number;
    compressionRatio: number;
  };
  curationSummary: {
    clusterCount: number;
    openClusters: number;
    reviewedCount: number;
  };
  refreshStatus: {
    enabled: boolean;
    intervalMinutes: number;
  };
  sqliteTables: Record<string, number>;
}

interface DuplicateClusterItem {
  clusterId: string;
  recommendedPrimaryId: string;
  maxSimilarity: number;
  mergedSourceCount: number;
  status: string;
  members: Array<{
    id: string;
    topic: string;
    reliabilityTier: string;
    sourceCount: number;
  }>;
}

interface BenchmarkSummary {
  ranAt: string;
  factCorpusSize: number;
  baseline: {
    recallAtK: number;
    precisionAtK: number;
    meanReciprocalRank: number;
    avgLatencyMs: number;
  };
  enhanced: {
    recallAtK: number;
    precisionAtK: number;
    meanReciprocalRank: number;
    avgLatencyMs: number;
  };
  hardSuite?: {
    baseline: {
      recallAtK: number;
      precisionAtK: number;
      meanReciprocalRank: number;
      abstentionAccuracy: number;
      avgLatencyMs: number;
    };
    enhanced: {
      recallAtK: number;
      precisionAtK: number;
      meanReciprocalRank: number;
      abstentionAccuracy: number;
      avgLatencyMs: number;
    };
  };
}

interface KnowledgeHealthPanelProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  isAdmin: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const KnowledgeHealthPanel: React.FC<KnowledgeHealthPanelProps> = ({
  authFetch,
  isAdmin,
}) => {
  const [data, setData] = useState<KnowledgeAuditPayload | null>(null);
  const [clusters, setClusters] = useState<DuplicateClusterItem[]>([]);
  const [benchmark, setBenchmark] = useState<BenchmarkSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/knowledge/audit');
      if (!res.ok) throw new Error('Could not load knowledge audit.');
      const payload = (await res.json()) as KnowledgeAuditPayload;
      setData(payload);

      if (isAdmin) {
        const curRes = await authFetch('/api/knowledge/curation');
        if (curRes.ok) {
          const curData = (await curRes.json()) as {
            clusters?: DuplicateClusterItem[];
          };
          setClusters(curData.clusters ?? []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load knowledge metrics.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, isAdmin]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const runAction = async (
    key: string,
    url: string,
    options?: RequestInit,
    onSuccessMsg?: (json: Record<string, unknown>) => string,
  ) => {
    setBusyAction(key);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch(url, {
        method: options?.method ?? 'POST',
        headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
        body: options?.body,
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof json.error === 'string' ? json.error : 'Operation failed.');
      }
      if (onSuccessMsg) setFeedback(onSuccessMsg(json));
      await loadAudit();
      return json;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunBenchmark = async () => {
    setBusyAction('benchmark');
    setError(null);
    try {
      const res = await authFetch('/api/knowledge/benchmark?topK=5');
      const json = (await res.json()) as { benchmark?: BenchmarkSummary; error?: string };
      if (!res.ok || !json.benchmark) {
        throw new Error(json.error || 'Benchmark failed.');
      }
      setBenchmark(json.benchmark);
      setFeedback(`Benchmark finished on ${json.benchmark.factCorpusSize} verified facts.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const domainEntries = data ? Object.entries(data.audit.domains) : [];
  const totalSubcategories = domainEntries.reduce((s, [, d]) => s + d.totalSubcategories, 0);
  const coveredSubcategories = domainEntries.reduce(
    (s, [, d]) => s + d.coveredSubcategories,
    0,
  );
  const openClusters = clusters.filter((c) => c.status === 'open');

  return (
    <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
          <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
            Universal Knowledge Architecture &amp; Health
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadAudit()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2.5 py-1 text-xs font-medium text-[#0F172A] transition hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B5CF6]" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 text-[#22D3EE]" />
          )}
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-3 py-2 text-xs text-[#0891B2] dark:text-[#22D3EE]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                Taxonomy Coverage
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                {coveredSubcategories}/{totalSubcategories}
              </div>
              <div className="text-[10px] text-[#0891B2] dark:text-[#22D3EE]">
                {data.audit.totals.verifiedFacts} verified facts
              </div>
            </div>

            <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                Binary Embeddings
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                {data.embeddingStorage.sqliteEmbeddingCount}
              </div>
              <div className="text-[10px] text-[#8B5CF6] dark:text-[#B9A2FF]">
                {formatBytes(data.embeddingStorage.sqliteBlobBytes)}
                {data.embeddingStorage.compressionRatio > 0
                  ? ` (${data.embeddingStorage.compressionRatio}× smaller)`
                  : ''}
              </div>
            </div>

            <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                Knowledge Graph
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                {data.sqliteTables.knowledge_nodes ?? 0} nodes
              </div>
              <div className="text-[10px] text-[#526079] dark:text-[#929AAF]">
                {data.sqliteTables.knowledge_edges ?? 0} edges ·{' '}
                {data.sqliteTables.knowledge_chunks ?? 0} chunks
              </div>
            </div>

            <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                Source Integrity
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                {data.audit.reliabilityBreakdown.tier_4_unverified ?? 0} unverified
              </div>
              <div className="text-[10px] text-[#526079] dark:text-[#929AAF]">
                {data.curationSummary.openClusters} open duplicate clusters
              </div>
            </div>
          </div>

          {/* Domain Coverage Bars */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {domainEntries.map(([id, d]) => {
              const pct =
                d.totalSubcategories > 0
                  ? Math.round((d.coveredSubcategories / d.totalSubcategories) * 100)
                  : 0;
              return (
                <div
                  key={id}
                  className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC]/70 px-3 py-2 dark:border-[#252D40] dark:bg-[#090B12]/70"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                      {d.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                      {d.coveredSubcategories}/{d.totalSubcategories} ({d.count})
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRunBenchmark()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-3 py-1.5 text-xs font-medium text-[#8B5CF6] transition hover:bg-[#8B5CF6]/20 dark:text-[#B9A2FF]"
            >
              {busyAction === 'benchmark' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Activity className="h-3.5 w-3.5" />
              )}
              Run Benchmark
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      'graph',
                      '/api/knowledge/graph/sync',
                      { method: 'POST' },
                      (j) => `Synced ${j.nodesSynced} nodes and ${j.edgesSynced} edges to SQLite.`,
                    )
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#22D3EE]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  <Network className="h-3.5 w-3.5 text-[#22D3EE]" />
                  Sync Graph
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      'docs',
                      '/api/knowledge/documents/sync',
                      { method: 'POST' },
                      (j) =>
                        `Indexed ${j.documentsSynced} docs (${j.chunksWritten} chunks; ${j.documentsSkippedUnchanged} unchanged).`,
                    )
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#22D3EE]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  <Database className="h-3.5 w-3.5 text-[#22D3EE]" />
                  Index Chunks
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      'embed',
                      '/api/knowledge/embeddings/migrate',
                      {
                        method: 'POST',
                        body: JSON.stringify({ stripInlineFromJson: false }),
                      },
                      (j) =>
                        `Synced ${j.synced} binary Float32 embeddings (${formatBytes(Number(j.sqliteBlobBytes ?? 0))}).`,
                    )
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  <HardDrive className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  Sync Binary Vectors
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      'refresh',
                      '/api/knowledge/refresh/run',
                      {
                        method: 'POST',
                        body: JSON.stringify({ onlyMissingSubcategories: true, maxNewFacts: 28 }),
                      },
                      (j) => {
                        const r = (j.result ?? {}) as Record<string, unknown>;
                        return `Backfilled ${r.addedCount ?? 0} facts (${r.missingSubcategoriesAfter ?? 0} subcategories still uncovered).`;
                      },
                    )
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#22D3EE]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" />
                  Backfill Gaps
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      'sched',
                      '/api/knowledge/refresh/schedule',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          enabled: !data.refreshStatus.enabled,
                          intervalMinutes: 360,
                        }),
                      },
                      (j) => {
                        const rs = (j.refreshStatus ?? {}) as { enabled?: boolean; intervalMinutes?: number };
                        return rs.enabled
                          ? `Scheduled refresh every ${rs.intervalMinutes} min.`
                          : 'Scheduled refresh paused.';
                      },
                    )
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  {data.refreshStatus.enabled ? 'Pause Scheduler' : 'Enable Scheduler'}
                </button>
              </>
            )}
          </div>

          {/* Benchmark Comparison */}
          {benchmark && (
            <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 text-xs dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                Comparative Retrieval Benchmark ({benchmark.factCorpusSize} facts)
              </div>
              <div className="mt-2 grid gap-2 font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF] sm:grid-cols-2">
                <div>
                  Standard: Recall {(benchmark.enhanced.recallAtK * 100).toFixed(1)}% · MRR{' '}
                  {benchmark.enhanced.meanReciprocalRank.toFixed(3)} ·{' '}
                  {benchmark.enhanced.avgLatencyMs}ms (base {benchmark.baseline.avgLatencyMs}ms)
                </div>
                {benchmark.hardSuite && (
                  <div>
                    Hard Multi-Hop: Recall {(benchmark.hardSuite.enhanced.recallAtK * 100).toFixed(1)}%
                    {' '}(base {(benchmark.hardSuite.baseline.recallAtK * 100).toFixed(1)}%) · MRR{' '}
                    {benchmark.hardSuite.enhanced.meanReciprocalRank.toFixed(3)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Open Duplicate Clusters Review (Admin) */}
          {isAdmin && openClusters.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 dark:border-[#252D40] dark:bg-[#090B12]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                  Near-Duplicate Clusters ({openClusters.length} open)
                </span>
                <span className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                  All merges archive originals &amp; keep unique sources
                </span>
              </div>
              <div className="space-y-2">
                {openClusters.slice(0, 4).map((cluster) => (
                  <div
                    key={cluster.clusterId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8E0EE] bg-white px-3 py-2 text-xs dark:border-[#252D40] dark:bg-[#101525]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                        {cluster.members[0]?.topic}
                      </div>
                      <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                        {cluster.members.length} entries · max sim{' '}
                        {cluster.maxSimilarity.toFixed(2)} · {cluster.mergedSourceCount} unique sources
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `keep-${cluster.clusterId}`,
                            '/api/knowledge/curation/review',
                            {
                              method: 'POST',
                              body: JSON.stringify({
                                clusterId: cluster.clusterId,
                                primaryId: cluster.recommendedPrimaryId,
                                relatedIds: cluster.members.map((m) => m.id),
                                status: 'keep_separate',
                              }),
                            },
                            () => 'Cluster marked keep separate.',
                          )
                        }
                        disabled={busyAction !== null}
                        className="rounded-md border border-[#D8E0EE] px-2 py-1 text-[11px] text-[#526079] hover:text-[#0F172A] dark:border-[#252D40] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
                      >
                        Keep Separate
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `merge-${cluster.clusterId}`,
                            '/api/knowledge/curation/merge',
                            {
                              method: 'POST',
                              body: JSON.stringify({
                                clusterId: cluster.clusterId,
                                primaryId: cluster.recommendedPrimaryId,
                              }),
                            },
                            (j) =>
                              `Merged cleanly; archived ${Array.isArray(j.archivedIds) ? j.archivedIds.length : 0} duplicates.`,
                          )
                        }
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-1 rounded-md border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-2 py-1 text-[11px] font-medium text-[#8B5CF6] hover:bg-[#8B5CF6]/20 dark:text-[#B9A2FF]"
                      >
                        <GitMerge className="h-3 w-3" />
                        Merge
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
