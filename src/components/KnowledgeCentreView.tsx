import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  GraduationCap,
  LayoutGrid,
  List,
  Network,
  Pin,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  CategorizedMemoryRecord,
  KnowledgeGraphData,
  KnowledgeLibraryDocument,
  KnowledgeLibraryResponse,
  KnowledgeLibraryStats,
  VerifiedFact,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import { KnowledgeGraphPanel } from './knowledge/KnowledgeGraphPanel';
import { KnowledgeIngestView } from './knowledge/KnowledgeIngestView';
import { KnowledgeReaderDrawer } from './knowledge/KnowledgeReaderDrawer';
import { KnowledgeStudyView } from './knowledge/KnowledgeStudyView';
import { KnowledgeSynthesizeView } from './knowledge/KnowledgeSynthesizeView';

type KnowledgeTab = 'library' | 'add' | 'synthesize' | 'graph' | 'study';
type EntryFilter = 'all' | 'documents' | 'facts' | 'memories' | 'pinned' | 'review';

const PINNED_KEY = 'kestrel_pinned_knowledge_v1';

interface KnowledgeCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onAskChat?: (prompt: string) => void;
}

interface UnifiedEntry {
  key: string;
  id: string;
  kind: 'document' | 'fact' | 'memory';
  title: string;
  excerpt: string;
  meta: string;
  categoryLabel: string;
  updatedAt: string;
  needsReview?: boolean;
  sourceUrl?: string;
}

export function KnowledgeCentreView({
  authFetch,
  onAskChat,
}: KnowledgeCentreViewProps) {
  const [tab, setTab] = useState<KnowledgeTab>('library');
  const [documents, setDocuments] = useState<KnowledgeLibraryDocument[]>([]);
  const [facts, setFacts] = useState<VerifiedFact[]>([]);
  const [memories, setMemories] = useState<CategorizedMemoryRecord[]>([]);
  const [stats, setStats] = useState<KnowledgeLibraryStats>({
    totalEntries: 0,
    totalDocuments: 0,
    totalChunks: 0,
    verifiedFactsCount: 0,
    memoryNotesCount: 0,
    awaitingReviewCount: 0,
  });
  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [semanticHits, setSemanticHits] = useState<Array<{
    id: string;
    documentId?: string;
    title: string;
    content: string;
    score: number;
    sourceType: string;
  }> | null>(null);
  const [searchingSemantic, setSearchingSemantic] = useState(false);

  const [filter, setFilter] = useState<EntryFilter>('all');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [openDocId, setOpenDocId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(PINNED_KEY) || '[]') as string[];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_KEY, JSON.stringify(pinnedIds));
    } catch {
      // Ignore storage errors
    }
  }, [pinnedIds]);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/knowledge/library');
      const data = await safeParseJsonResponse<KnowledgeLibraryResponse & { error?: string }>(
        res,
        'Failed to load Knowledge Center.',
      );
      if (!res.ok) throw new Error(data.error || 'Could not load Knowledge Center.');
      setDocuments(data.documents || []);
      setFacts(data.verifiedFacts || []);
      setMemories(data.memoryNotes || []);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load library.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  const loadGraph = useCallback(async () => {
    try {
      const res = await authFetch('/api/knowledge/graph');
      const data = await safeParseJsonResponse<{ graph?: KnowledgeGraphData }>(
        res,
        'Failed to load knowledge graph.',
      );
      if (res.ok && data.graph) {
        setGraph(data.graph);
      }
    } catch {
      // Silent graph load fallback
    }
  }, [authFetch]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    if (tab === 'graph') {
      void loadGraph();
    }
  }, [tab, loadGraph]);

  const togglePin = (docId: string) => {
    setPinnedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [docId, ...prev],
    );
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setSemanticHits(null);
      return;
    }
    setSearchingSemantic(true);
    try {
      const res = await authFetch(`/api/knowledge/search?q=${encodeURIComponent(q)}`);
      const data = await safeParseJsonResponse<{
        chunks?: Array<{
          id: string;
          documentId?: string;
          title: string;
          content: string;
          score: number;
          sourceType: string;
        }>;
      }>(res, 'Search failed.');
      if (res.ok) {
        setSemanticHits(data.chunks || []);
      }
    } finally {
      setSearchingSemantic(false);
    }
  };

  const unifiedEntries: UnifiedEntry[] = useMemo(() => {
    const docItems: UnifiedEntry[] = documents.map((d) => ({
      key: `doc:${d.id}`,
      id: d.id,
      kind: 'document',
      title: d.title,
      excerpt: d.excerpt,
      meta: `${d.readingTimeMin} min read · ${d.chunkCount} chunks`,
      categoryLabel: d.publisher || d.sourceType.replace(/_/g, ' '),
      updatedAt: d.updatedAt,
      needsReview: d.reviewStatus === 'awaiting_review',
      sourceUrl: d.sourceUrl,
    }));

    const factItems: UnifiedEntry[] = facts.map((f) => ({
      key: `fact:${f.id}`,
      id: f.id,
      kind: 'fact',
      title: f.topic,
      excerpt: f.summary,
      meta: `${Math.round((f.confidence || 0.9) * 100)}% verified`,
      categoryLabel: f.category || 'Verified Fact',
      updatedAt: f.updatedAt || f.verifiedAt,
      sourceUrl: f.sourceUrls?.[0],
    }));

    const memItems: UnifiedEntry[] = memories.map((m) => ({
      key: `mem:${m.id}`,
      id: m.id,
      kind: 'memory',
      title: m.content.slice(0, 68) + (m.content.length > 68 ? '…' : ''),
      excerpt: m.content,
      meta: m.tags.length > 0 ? m.tags.join(', ') : m.memoryType,
      categoryLabel: `${m.memoryType.replace(/_/g, ' ')} memory`,
      updatedAt: m.updatedAt,
    }));

    let combined = [...docItems, ...factItems, ...memItems];

    if (filter === 'documents') combined = docItems;
    else if (filter === 'facts') combined = factItems;
    else if (filter === 'memories') combined = memItems;
    else if (filter === 'pinned') combined = docItems.filter((d) => pinnedIds.includes(d.id));
    else if (filter === 'review') combined = docItems.filter((d) => d.needsReview);

    const needle = query.trim().toLowerCase();
    if (needle) {
      combined = combined.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) ||
          item.excerpt.toLowerCase().includes(needle) ||
          item.categoryLabel.toLowerCase().includes(needle),
      );
    }

    combined.sort((a, b) => {
      const aPinned = a.kind === 'document' && pinnedIds.includes(a.id) ? 1 : 0;
      const bPinned = b.kind === 'document' && pinnedIds.includes(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return combined;
  }, [documents, facts, memories, filter, pinnedIds, query]);

  const navTabs: Array<{ id: KnowledgeTab; label: string; icon: typeof BookOpen }> = [
    { id: 'library', label: 'Library', icon: BookOpen },
    { id: 'add', label: 'Add & Import', icon: Plus },
    { id: 'synthesize', label: 'Synthesize', icon: Sparkles },
    { id: 'graph', label: 'Graph', icon: Network },
    { id: 'study', label: 'Study', icon: GraduationCap },
  ];

  const filterChips: Array<{ id: EntryFilter; label: string; count?: number }> = [
    { id: 'all', label: 'All', count: stats.totalEntries },
    { id: 'documents', label: 'Documents', count: stats.totalDocuments },
    { id: 'facts', label: 'Verified Facts', count: stats.verifiedFactsCount },
    { id: 'memories', label: 'Memories', count: stats.memoryNotesCount },
    { id: 'pinned', label: 'Pinned', count: pinnedIds.filter((id) => documents.some((d) => d.id === id)).length },
    ...(stats.awaitingReviewCount > 0
      ? [{ id: 'review' as EntryFilter, label: 'Needs Review', count: stats.awaitingReviewCount }]
      : []),
  ];

  return (
    <div className="h-full overflow-y-auto bg-zinc-50 px-4 py-6 dark:bg-zinc-950 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Knowledge Center
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Your structured library of notes, clipped web articles, verified facts, cited syntheses, and study decks.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('add')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Knowledge</span>
            </button>
          </div>
        </header>

        <section
          aria-label="Knowledge library overview"
          className="grid grid-cols-2 gap-6 border-b border-zinc-200 pb-5 sm:grid-cols-4 dark:border-zinc-800"
        >
          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Entries</div>
            <div className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
              {stats.totalEntries}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Indexed Chunks</div>
            <div className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
              {stats.totalChunks}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Verified Facts</div>
            <div className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
              {stats.verifiedFactsCount}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Needs Review</div>
            <div className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
              {stats.awaitingReviewCount}
            </div>
          </div>
        </section>

        <div
          role="tablist"
          aria-label="Knowledge Center sections"
          className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800"
        >
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-teal-700 text-zinc-950 dark:border-teal-400 dark:text-zinc-50'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-teal-700 dark:text-teal-400' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'library' && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <form onSubmit={(e) => void handleSemanticSearch(e)} className="relative flex-1 max-w-xl flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (!e.target.value.trim()) setSemanticHits(null);
                    }}
                    placeholder="Filter library or press Enter for semantic search..."
                    className="w-full rounded-xl border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchingSemantic || !query.trim()}
                  className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
                >
                  {searchingSemantic ? 'Searching...' : 'Deep Search'}
                </button>
              </form>

              <div className="flex items-center gap-1 self-start rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setLayout('grid')}
                  aria-label="Grid view"
                  className={`rounded-md p-1.5 ${
                    layout === 'grid'
                      ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('list')}
                  aria-label="List view"
                  className={`rounded-md p-1.5 ${
                    layout === 'list'
                      ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {filterChips.map((chip) => {
                const active = filter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter(chip.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                      active
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {chip.label}
                    {typeof chip.count === 'number' ? ` (${chip.count})` : ''}
                  </button>
                );
              })}
            </div>

            {semanticHits && (
              <section className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-2.5 dark:border-teal-900/50 dark:bg-teal-950/20">
                <div className="flex items-center justify-between text-xs text-teal-800 dark:text-teal-300">
                  <span className="font-semibold">
                    Semantic Retrieval Matches ({semanticHits.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSemanticHits(null)}
                    className="hover:underline"
                  >
                    Clear
                  </button>
                </div>
                {semanticHits.length === 0 ? (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    No high-confidence chunk matches for &ldquo;{query}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {semanticHits.map((hit) => (
                      <button
                        key={hit.id}
                        type="button"
                        onClick={() => {
                          if (hit.documentId) setOpenDocId(hit.documentId);
                        }}
                        className="rounded-xl border border-zinc-200 bg-white p-3 text-left text-xs transition-colors hover:border-teal-600/40 dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {hit.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-teal-700 tabular-nums dark:text-teal-400">
                            {Math.round(hit.score * 100)}%
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                          {hit.content}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {loading ? (
              <div className="py-10 text-sm text-zinc-500">Loading your knowledge library...</div>
            ) : unifiedEntries.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
                <FileText className="mx-auto h-7 w-7 text-zinc-400" />
                <h2 className="mt-3 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {query.trim() ? 'No entries match your filter' : 'Your knowledge library is ready'}
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Write a structured Markdown note, upload a file, clip a web article, or generate a sourced Research Brief.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add First Entry</span>
                </button>
              </div>
            ) : (
              <div
                className={
                  layout === 'grid'
                    ? 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'
                    : 'divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900'
                }
              >
                {unifiedEntries.map((entry) => {
                  const isDoc = entry.kind === 'document';
                  const isPinned = isDoc && pinnedIds.includes(entry.id);
                  return (
                    <article
                      key={entry.key}
                      onClick={() => {
                        if (isDoc) setOpenDocId(entry.id);
                      }}
                      className={`group flex flex-col justify-between transition-colors ${
                        layout === 'grid'
                          ? `rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 ${
                              isDoc ? 'cursor-pointer hover:border-teal-600/50' : ''
                            }`
                          : `p-4 ${isDoc ? 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50' : ''}`
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="truncate font-medium text-teal-700 dark:text-teal-400">
                            {entry.categoryLabel}
                            {entry.needsReview ? ' · Review needed' : ''}
                          </span>
                          {isDoc && (
                            <button
                              type="button"
                              aria-label={isPinned ? 'Unpin document' : 'Pin document'}
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePin(entry.id);
                              }}
                              className={`rounded p-1 transition-opacity ${
                                isPinned
                                  ? 'text-teal-700 dark:text-teal-400'
                                  : 'text-zinc-400 opacity-0 hover:text-zinc-700 group-hover:opacity-100 dark:hover:text-zinc-200'
                              }`}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <h2 className="font-display text-base font-semibold leading-snug text-zinc-950 line-clamp-2 dark:text-zinc-50">
                          {entry.title}
                        </h2>
                        <p className="text-xs leading-relaxed text-zinc-600 line-clamp-3 dark:text-zinc-400">
                          {entry.excerpt}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        <span className="truncate">{entry.meta}</span>
                        <span className="shrink-0">
                          {new Date(entry.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'add' && (
          <KnowledgeIngestView
            authFetch={authFetch}
            onDocumentCreated={(doc) => {
              void loadLibrary();
              setOpenDocId(doc.id);
              setTab('library');
            }}
          />
        )}

        {tab === 'synthesize' && (
          <KnowledgeSynthesizeView
            authFetch={authFetch}
            onOpenDocument={(id) => setOpenDocId(id)}
            onSavedToLibrary={() => void loadLibrary()}
          />
        )}

        {tab === 'graph' && (
          <KnowledgeGraphPanel
            graph={graph}
            onOpenDocument={(id) => setOpenDocId(id)}
          />
        )}

        {tab === 'study' && (
          <KnowledgeStudyView
            documents={documents}
            authFetch={authFetch}
          />
        )}
      </div>

      <KnowledgeReaderDrawer
        documentId={openDocId}
        authFetch={authFetch}
        onClose={() => setOpenDocId(null)}
        onSelectDocument={(id) => setOpenDocId(id)}
        onLibraryChanged={() => void loadLibrary()}
        onAskChat={onAskChat}
      />
    </div>
  );
}
