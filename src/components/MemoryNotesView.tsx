import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  GitBranch,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  MemoryCategory,
  MemoryNote,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface MemoryGraphPayload {
  nodes: Array<KnowledgeGraphNode & { outdated?: boolean; supersededBy?: string }>;
  edges: KnowledgeGraphEdge[];
  activePreferences: Array<{ id: string; key: string; summary: string; updatedAt: string }>;
  supersededMemories: Array<{ id: string; summary: string; supersededBy: string }>;
}

interface MemoryNotesViewProps {
  notes: MemoryNote[];
  onCreateNote: (content: string, category: MemoryCategory) => Promise<void>;
  onUpdateNote: (
    id: string,
    content: string,
    category: MemoryCategory,
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

const CATEGORIES: { value: MemoryCategory; label: string }[] = [
  { value: 'identity', label: 'Identity' },
  { value: 'project', label: 'Project' },
  { value: 'preference', label: 'Preference' },
  { value: 'goal', label: 'Goal' },
  { value: 'note', label: 'General Note' },
];

const CATEGORY_STYLES: Record<MemoryCategory, string> = {
  identity:
    'border-[#8B5CF6]/30 bg-[#8B5CF6]/10 text-[#8B5CF6]',
  project:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300',
  preference:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300',
  goal:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300',
  note:
    'border-[#D8E0EE] bg-[#EEF2F9] text-[#0F172A] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#F5F7FF]',
};

export function MemoryNotesView({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  authFetch,
}: MemoryNotesViewProps) {
  const [viewMode, setViewMode] = useState<'notes' | 'graph'>('notes');
  const [graphData, setGraphData] = useState<MemoryGraphPayload | null>(null);
  const [graphLoading, setGraphLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | MemoryCategory>(
    'all',
  );
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('note');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('note');

  const loadMemoryGraph = useCallback(async () => {
    if (!authFetch) return;
    setGraphLoading(true);
    try {
      const res = await authFetch('/api/memory-graph');
      if (!res.ok) return;
      const data = await safeParseJsonResponse<MemoryGraphPayload>(res);
      setGraphData(data);
    } catch {
      // ignore transient error
    } finally {
      setGraphLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (viewMode === 'graph') {
      void loadMemoryGraph();
    }
  }, [viewMode, notes.length, loadMemoryGraph]);

  const handleDeleteGraphNode = async (nodeId: string) => {
    if (!authFetch) return;
    try {
      const res = await authFetch(`/api/memory-graph/nodes/${encodeURIComponent(nodeId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
      const payload = await safeParseJsonResponse<{ graph?: MemoryGraphPayload }>(res);
      if (payload.graph) {
        setGraphData(payload.graph);
      } else {
        await loadMemoryGraph();
      }
      if (nodeId.startsWith('memnode-')) {
        await onDeleteNote(nodeId.slice('memnode-'.length)).catch(() => undefined);
      }
    } catch {
      // ignore transient error
    }
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (filterCategory !== 'all' && n.category !== filterCategory) {
        return false;
      }
      if (q && !n.content.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [notes, searchQuery, filterCategory]);

  const memoryConflicts = useMemo(() => {
    const inferKey = (content: string): string | undefined => {
      const lower = content.trim().toLowerCase();
      if (lower.startsWith("user's name is ")) return 'identity:name';
      if (lower.startsWith('user is based in ')) return 'identity:location';
      const fav = lower.match(/^user's favorite\s+([a-z ]{2,24})\s+is\s+/);
      if (fav?.[1]) return `preference:favorite:${fav[1].trim()}`;
      return undefined;
    };
    const sorted = [...notes].sort(
      (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0),
    );
    const seen = new Map<string, MemoryNote>();
    const found: Array<{ key: string; newer: MemoryNote; older: MemoryNote }> = [];
    for (const note of sorted) {
      const key = inferKey(note.content);
      if (!key) continue;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, note);
      } else if (existing.content.trim().toLowerCase() !== note.content.trim().toLowerCase()) {
        found.push({ key, newer: existing, older: note });
      }
    }
    return found;
  }, [notes]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newContent.trim();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters for a memory note.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onCreateNote(trimmed, newCategory);
      setNewContent('');
      setNewCategory('note');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save memory note.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const startEdit = (note: MemoryNote) => {
    setEditingId(note.id);
    setEditContent(note.content);
    setEditCategory(note.category);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editContent.trim();
    if (trimmed.length < 2) {
      setError('Memory note cannot be empty.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onUpdateNote(id, trimmed, editCategory);
      setEditingId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update memory note.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-4xl space-y-6 animate-vesper-in">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8B5CF6]/12 text-[#8B5CF6]">
                <Brain className="h-4 w-4" />
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Memory &amp; Graph
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              Facts, preferences, and project relationships Vesper remembers across chats—view, edit, or delete anytime.
            </p>
          </div>
          {authFetch && (
            <div
              role="tablist"
              aria-label="Memory workspace mode"
              className="inline-flex rounded-xl border border-[#D8E0EE] bg-white p-1 dark:border-[#252D40] dark:bg-[#101525]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'notes'}
                onClick={() => setViewMode('notes')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'notes'
                    ? 'bg-[#8B5CF6] text-white'
                    : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                }`}
              >
                Memory Notes ({notes.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'graph'}
                onClick={() => setViewMode('graph')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'graph'
                    ? 'bg-[#8B5CF6] text-white'
                    : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Memory Graph</span>
              </button>
            </div>
          )}
        </div>

        {viewMode === 'graph' && authFetch ? (
          <section aria-label="Connected Memory Graph" className="space-y-4">
            {graphLoading && !graphData ? (
              <div className="rounded-2xl border border-[#D8E0EE] bg-white p-6 text-xs text-zinc-500 dark:border-[#252D40] dark:bg-[#101525]">
                Loading Memory Graph...
              </div>
            ) : (
              <>
                {graphData && graphData.activePreferences.length > 0 && (
                  <div className="rounded-2xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Active Resolved Preferences ({graphData.activePreferences.length})
                    </h2>
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                      {graphData.activePreferences.map((pref) => (
                        <div
                          key={pref.id}
                          className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 text-xs text-[#0F172A] dark:text-[#F5F7FF]"
                        >
                          <div className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {pref.key}
                          </div>
                          <div className="mt-0.5 text-zinc-700 dark:text-zinc-200">{pref.summary}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {graphData && graphData.supersededMemories.length > 0 && (
                  <div className="rounded-2xl border border-amber-400/40 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-950/30">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Outdated / Superseded Memories ({graphData.supersededMemories.length})
                    </h2>
                    <ul className="mt-2 space-y-1.5 text-xs text-amber-900 dark:text-amber-100">
                      {graphData.supersededMemories.map((sup) => (
                        <li key={sup.id}>
                          <span className="line-through opacity-75">{sup.summary}</span>{' '}
                          <span className="font-medium">→ Replaced by: {sup.supersededBy}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-2xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Connected Memory Nodes ({graphData?.nodes.length ?? 0}) &amp; Relationships ({graphData?.edges.length ?? 0})
                  </h2>
                  {(!graphData || graphData.nodes.length === 0) ? (
                    <p className="mt-3 text-xs text-zinc-500">
                      Save a memory note or project specification to populate your connected Memory Graph.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {graphData.nodes.map((node) => {
                        const outgoing = graphData.edges.filter((e) => e.source === node.id);
                        return (
                          <li
                            key={node.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 text-xs dark:border-[#252D40] dark:bg-[#090B12]"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-md border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#7C3AED] dark:text-[#B9A2FF]">
                                  {node.nodeType}
                                </span>
                                <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                                  {node.label}
                                </span>
                                {node.outdated && (
                                  <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                    Outdated
                                  </span>
                                )}
                              </div>
                              {node.summary && node.summary !== node.label && (
                                <p className="text-zinc-600 dark:text-zinc-400">{node.summary}</p>
                              )}
                              {outgoing.length > 0 && (
                                <div className="font-mono text-[11px] text-[#0891B2] dark:text-[#22D3EE]">
                                  {outgoing.slice(0, 4).map((e) => e.relation).join(' · ')}
                                </div>
                              )}
                            </div>
                            {node.nodeType !== 'user' && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteGraphNode(node.id)}
                                aria-label={`Delete graph node: ${node.label}`}
                                className="shrink-0 rounded-lg px-2 py-1 text-[11px] text-zinc-500 hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>
        ) : (
          <>

        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-[#D8E0EE] bg-white p-4 dark:border-[#252D40] dark:bg-[#101525]"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Add Memory Note
            </span>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
              {newContent.length}/300
            </span>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g., User's name is Alex, or User prefers concise TypeScript answers"
              aria-label="New memory note content"
              maxLength={300}
              className="flex-1 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-zinc-100"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              aria-label="New memory note category"
              className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 text-sm text-zinc-900 dark:border-[#252D40] dark:bg-[#090B12] dark:text-zinc-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isSaving || !newContent.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white transition-all hover:bg-[#7C3AED] disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Save Memory</span>
            </button>
          </div>
          {error && (
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </form>

        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search memory notes..."
              aria-label="Search memory notes"
              className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setFilterCategory('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                filterCategory === 'all'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              All ({notes.length})
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setFilterCategory(cat.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  filterCategory === cat.value
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {memoryConflicts.length > 0 && (
          <div
            role="status"
            data-testid="memory-conflicts-banner"
            className="rounded-2xl border border-amber-400/50 bg-amber-50/80 p-4 text-xs text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-100"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <span>Conflicting Memory Notes Detected ({memoryConflicts.length})</span>
            </div>
            <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-200">
              Vesper treats the most recently updated entry as active. Review or remove older superseded notes below:
            </p>
            <ul className="mt-2 space-y-1.5 text-[11px]">
              {memoryConflicts.map((c) => (
                <li key={c.older.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-zinc-900/60">
                  <span>
                    <span className="line-through opacity-75">{c.older.content}</span>{' '}
                    <span className="font-medium">→ Active: {c.newer.content}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void onDeleteNote(c.older.id)}
                    className="rounded-md bg-amber-600/15 px-2 py-0.5 font-medium text-amber-900 hover:bg-amber-600/25 dark:text-amber-200"
                  >
                    Remove Older
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {filteredNotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {notes.length === 0
                ? 'No memory notes saved yet.'
                : 'No memory notes match your filter.'}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Tell Vesper your name, preferences, or what you are working on in chat—or add one manually above.
            </p>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Saved memory notes">
            {filteredNotes.map((note) => {
              const isEditing = editingId === note.id;
              return (
                <li
                  key={note.id}
                  className="rounded-2xl border border-[#D8E0EE] bg-white p-4 transition-colors hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#101525]"
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        aria-label="Edit memory note content"
                        maxLength={300}
                        className="flex-1 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-zinc-100"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) =>
                          setEditCategory(e.target.value as MemoryCategory)
                        }
                        aria-label="Edit memory note category"
                        className="rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-2.5 py-1.5 text-xs text-zinc-900 dark:border-[#252D40] dark:bg-[#090B12] dark:text-zinc-100"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveEdit(note.id)}
                          aria-label="Save edited memory note"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#7C3AED]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel editing memory note"
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${
                              CATEGORY_STYLES[note.category]
                            }`}
                          >
                            {note.category}
                          </span>
                          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                            Updated {new Date(note.updatedAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-900 dark:text-zinc-100">
                          {note.content}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(note)}
                          aria-label={`Edit memory: ${note.content}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label={`Delete memory: ${note.content}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
          </>
        )}
      </div>
    </div>
  );
}
