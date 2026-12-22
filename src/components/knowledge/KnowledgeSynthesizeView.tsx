import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  BookmarkPlus,
  ExternalLink,
  GitCompare,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  KnowledgeSynthesisMode,
  KnowledgeSynthesisResponse,
} from '../../types/assistant';
import { safeParseJsonResponse } from '../../utils/kestrelApi';

interface KnowledgeSynthesizeViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onOpenDocument: (id: string) => void;
  onSavedToLibrary: () => void;
}

export function KnowledgeSynthesizeView({
  authFetch,
  onOpenDocument,
  onSavedToLibrary,
}: KnowledgeSynthesizeViewProps) {
  const [mode, setMode] = useState<Exclude<KnowledgeSynthesisMode, 'tldr'>>('answer');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<KnowledgeSynthesisResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e?: React.FormEvent, presetQuery?: string) => {
    if (e) e.preventDefault();
    const q = (presetQuery ?? query).trim();
    if (q.length < 2 || loading) return;
    if (presetQuery) setQuery(presetQuery);
    setLoading(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await authFetch('/api/knowledge/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, query: q }),
      });
      const data = await safeParseJsonResponse<KnowledgeSynthesisResponse & { error?: string }>(
        res,
        'Synthesis failed.',
      );
      if (!res.ok) throw new Error(data.error || 'Could not synthesize answer.');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query library.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSynthesis = async () => {
    if (!result || saving) return;
    setSaving(true);
    setError(null);
    try {
      const sourcesBlock =
        result.citations.length > 0
          ? `\n\n## Sources\n${result.citations.map((c) => `- [${c.index}] ${c.title}${c.sourceUrl ? ` (${c.sourceUrl})` : ''}`).join('\n')}`
          : '';
      const res = await authFetch('/api/knowledge/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Synthesis: ${result.query}`.slice(0, 140),
          content: `${result.answer}${sourcesBlock}`,
          sourceType: 'manual_note',
          publisher: 'Knowledge Synthesis',
        }),
      });
      if (!res.ok) throw new Error('Failed to save synthesis note.');
      setSavedNotice('Saved synthesis note into your Knowledge Library.');
      onSavedToLibrary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const modeTabs: Array<{
    id: Exclude<KnowledgeSynthesisMode, 'tldr'>;
    label: string;
    icon: typeof Sparkles;
    placeholder: string;
  }> = [
    {
      id: 'answer',
      label: 'Synthesize Answer',
      icon: Sparkles,
      placeholder: 'Ask a question across your documents and verified facts...',
    },
    {
      id: 'gaps',
      label: 'Find Knowledge Gaps',
      icon: Target,
      placeholder: 'Topic to audit for missing evidence or uncovered subtopics...',
    },
    {
      id: 'compare',
      label: 'Compare Sources',
      icon: GitCompare,
      placeholder: 'Concept or subject to compare across matching sources...',
    },
  ];

  const activeTab = modeTabs.find((m) => m.id === mode)!;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap gap-1.5">
          {modeTabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === mode;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleRun(e)} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={activeTab.placeholder}
              className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-3 pl-9 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{loading ? 'Synthesizing...' : 'Run Research'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>Try:</span>
          {[
            'How do modern AI systems retrieve grounded facts?',
            'Database indexing and performance',
            'Quantum computing fundamentals',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void handleRun(undefined, prompt)}
              className="text-left text-teal-700 hover:underline dark:text-teal-400"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300">
          {savedNotice}
        </div>
      )}

      {result && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <article className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {result.providerUsed === 'gemini' ? 'Grounded AI Synthesis' : 'Cited Extractive Synthesis'} · {result.citations.length} source(s)
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveSynthesis()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <BookmarkPlus className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span>{saving ? 'Saving...' : 'Save to Library'}</span>
              </button>
            </div>

            <div className="space-y-2.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 [&_h3]:font-display [&_h3]:text-base [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-zinc-300 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs dark:[&_th]:border-zinc-700 [&_td]:border [&_td]:border-zinc-300 [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs dark:[&_td]:border-zinc-700">
              <Markdown remarkPlugins={[remarkGfm]}>{result.answer}</Markdown>
            </div>
          </article>

          <aside className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Citations ({result.citations.length})
            </h3>
            {result.citations.length === 0 ? (
              <p className="rounded-xl border border-zinc-200 bg-white p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                No matching records found for this query.
              </p>
            ) : (
              result.citations.map((c) => (
                <div
                  key={`${c.sourceKind}-${c.id}-${c.index}`}
                  className="rounded-xl border border-zinc-200 bg-white p-3.5 text-xs space-y-1.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                      [{c.index}]
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                      {Math.round(c.score * 100)}% match
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (c.sourceKind === 'document') {
                        onOpenDocument(c.id);
                      }
                    }}
                    className={`block text-left font-semibold text-zinc-900 dark:text-zinc-100 ${
                      c.sourceKind === 'document' ? 'hover:text-teal-700 hover:underline dark:hover:text-teal-400' : ''
                    }`}
                  >
                    {c.title}
                  </button>
                  <p className="text-[11px] leading-relaxed text-zinc-600 line-clamp-3 dark:text-zinc-400">
                    {c.excerpt}
                  </p>
                  <div className="flex items-center justify-between pt-0.5 text-[11px] text-zinc-500">
                    <span>{c.sourceKind === 'verified_fact' ? 'Verified Fact' : 'Library Document'}</span>
                    {c.sourceUrl && (
                      <a
                        href={c.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-teal-700 hover:underline dark:text-teal-400"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Source</span>
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
