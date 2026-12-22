import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KnowledgeLibraryDocument,
  KnowledgeSynthesisResponse,
} from '../../types/assistant';
import { safeParseJsonResponse } from '../../utils/kestrelApi';

interface KnowledgeReaderDrawerProps {
  documentId: string | null;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onSelectDocument: (id: string) => void;
  onLibraryChanged: () => void;
  onAskChat?: (prompt: string) => void;
}

export function KnowledgeReaderDrawer({
  documentId,
  authFetch,
  onClose,
  onSelectDocument,
  onLibraryChanged,
  onAskChat,
}: KnowledgeReaderDrawerProps) {
  const [doc, setDoc] = useState<KnowledgeLibraryDocument | null>(null);
  const [rawText, setRawText] = useState('');
  const [related, setRelated] = useState<Array<{ id: string; title: string; score: number }>>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<KnowledgeSynthesisResponse | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!documentId) {
      setDoc(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setEditing(false);
    setSummary(null);
    setNotice(null);
    setError(null);
    setConfirmDelete(false);

    (async () => {
      try {
        const res = await authFetch(`/api/knowledge/documents/${encodeURIComponent(documentId)}`);
        const data = await safeParseJsonResponse<{
          document?: KnowledgeLibraryDocument;
          rawText?: string;
          related?: Array<{ id: string; title: string; score: number }>;
          error?: string;
        }>(res, 'Failed to load document.');
        if (!res.ok || !data.document) {
          throw new Error(data.error || 'Document could not be loaded.');
        }
        if (!cancelled) {
          setDoc(data.document);
          setRawText(data.rawText || '');
          setDraftTitle(data.document.title);
          setDraftContent(data.rawText || '');
          setRelated(data.related || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load document.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentId, authFetch]);

  useEffect(() => {
    if (!documentId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [documentId, onClose]);

  if (!documentId) return null;

  const handleSave = async () => {
    if (!doc || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch(`/api/knowledge/documents/${encodeURIComponent(doc.id)}/reindex`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draftTitle.trim() || doc.title,
          content: draftContent,
        }),
      });
      const data = await safeParseJsonResponse<{ document?: KnowledgeLibraryDocument; error?: string }>(
        res,
        'Failed to save changes.',
      );
      if (!res.ok || !data.document) {
        throw new Error(data.error || 'Unable to save edits.');
      }
      setDoc({
        ...doc,
        ...data.document,
        excerpt: draftContent.slice(0, 220),
        wordCount: draftContent.trim().split(/\s+/).filter(Boolean).length,
        readingTimeMin: Math.max(1, Math.ceil(draftContent.trim().split(/\s+/).filter(Boolean).length / 220)),
      });
      setRawText(draftContent);
      setEditing(false);
      setNotice('Saved and re-indexed for semantic search.');
      onLibraryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSummarize = async () => {
    if (!doc || summarizing) return;
    setSummarizing(true);
    setError(null);
    try {
      const res = await authFetch('/api/knowledge/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'tldr', documentId: doc.id, query: doc.title }),
      });
      const data = await safeParseJsonResponse<KnowledgeSynthesisResponse & { error?: string }>(
        res,
        'Failed to summarize document.',
      );
      if (!res.ok) throw new Error(data.error || 'Summary generation failed.');
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Summary failed.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleReview = async (status: 'approved' | 'rejected') => {
    if (!doc) return;
    try {
      const res = await authFetch(`/api/knowledge/documents/${encodeURIComponent(doc.id)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await safeParseJsonResponse<{ document?: KnowledgeLibraryDocument; error?: string }>(
        res,
        'Failed to update review status.',
      );
      if (!res.ok || !data.document) throw new Error(data.error || 'Update failed.');
      setDoc({ ...doc, reviewStatus: data.document.reviewStatus, ingestionStatus: data.document.ingestionStatus });
      setNotice(`Document marked ${status}.`);
      onLibraryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review update failed.');
    }
  };

  const handleDelete = async () => {
    if (!doc) return;
    try {
      const res = await authFetch(`/api/knowledge/documents/${encodeURIComponent(doc.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Unable to delete document.');
      onLibraryChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleExportMarkdown = () => {
    if (!doc) return;
    const blob = new Blob([`# ${doc.title}\n\n${rawText}`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || 'note'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc?.title || 'Knowledge document reader'}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                aria-label="Document title"
                className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 font-display text-lg font-semibold text-zinc-950 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
            ) : (
              <h2 className="truncate font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {doc?.title || 'Loading document...'}
              </h2>
            )}
            {doc && (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {doc.sourceType.replace(/_/g, ' ')}
                {doc.publisher ? ` · ${doc.publisher}` : ''}
                {` · ${doc.wordCount} words · ${doc.readingTimeMin} min read · ${doc.chunkCount} chunks · ${doc.reviewStatus.replace(/_/g, ' ')}`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reader"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {doc && (
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-6 py-2.5 text-xs dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                if (editing) {
                  setEditing(false);
                  setDraftTitle(doc.title);
                  setDraftContent(rawText);
                } else {
                  setEditing(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{editing ? 'Cancel Edit' : 'Edit'}</span>
            </button>

            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save & Re-index'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={summarizing}
              onClick={() => void handleSummarize()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>{summarizing ? 'Summarizing...' : 'TL;DR & Takeaways'}</span>
            </button>

            {onAskChat && (
              <button
                type="button"
                onClick={() => {
                  onAskChat(`Based on my Knowledge Center document "${doc.title}", explain its main points and practical implications.`);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Ask Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export .md</span>
            </button>

            {doc.reviewStatus === 'awaiting_review' && (
              <button
                type="button"
                onClick={() => void handleReview('approved')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve</span>
              </button>
            )}

            <div className="ml-auto flex items-center gap-1.5">
              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="rounded-lg bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-700"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg px-2 py-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete document"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300">
              {notice}
            </div>
          )}

          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-zinc-500">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Loading content...</span>
            </div>
          ) : doc ? (
            <>
              {summary && (
                <section className="rounded-xl border border-teal-200/80 bg-teal-50/60 p-4 dark:border-teal-900/60 dark:bg-teal-950/25">
                  <div className="mb-2 flex items-center justify-between text-xs text-teal-800 dark:text-teal-300">
                    <span className="font-semibold">Quick Summary</span>
                    <span className="font-mono text-[11px] opacity-80">
                      {summary.providerUsed === 'gemini' ? 'AI Synthesis' : 'Extractive Summary'}
                    </span>
                  </div>
                  <div className="space-y-2 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 [&_h3]:text-sm [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1">
                    <Markdown remarkPlugins={[remarkGfm]}>{summary.answer}</Markdown>
                  </div>
                </section>
              )}

              {doc.qualityWarnings.length > 0 && (
                <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <div className="font-semibold mb-1">Ingestion Notices</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {doc.qualityWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </section>
              )}

              {editing ? (
                <textarea
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  rows={22}
                  aria-label="Document markdown editor"
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50 p-4 font-mono text-xs leading-relaxed text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              ) : (
                <article className="max-w-prose space-y-3 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 [&_h1]:mt-4 [&_h1]:font-display [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mt-5 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:font-display [&_h3]:text-base [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-300 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-600 dark:[&_blockquote]:border-zinc-700 dark:[&_blockquote]:text-zinc-400 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-950 [&_pre]:p-4 [&_pre]:text-xs [&_pre]:text-zinc-100 [&_code]:font-mono [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-zinc-100 [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs dark:[&_:not(pre)>code]:bg-zinc-800 [&_a]:text-teal-700 [&_a]:underline dark:[&_a]:text-teal-400 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-zinc-300 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left dark:[&_th]:border-zinc-700 [&_td]:border [&_td]:border-zinc-300 [&_td]:px-2.5 [&_td]:py-1.5 dark:[&_td]:border-zinc-700">
                  <Markdown remarkPlugins={[remarkGfm]}>{rawText}</Markdown>
                </article>
              )}

              {related.length > 0 && (
                <section className="border-t border-zinc-200 pt-5 dark:border-zinc-800">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                    Related in Your Library
                  </h3>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {related.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onSelectDocument(r.id)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 text-left text-xs transition-colors hover:border-teal-600/40 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-500/40"
                      >
                        <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {r.title}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                          {Math.round(r.score * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 space-y-1">
                <div className="font-semibold text-zinc-700 dark:text-zinc-300">Provenance &amp; Indexing</div>
                <div>
                  Version <span className="font-mono">{doc.version}</span> · License: {doc.licenseStatus.replace(/_/g, ' ')} · Scope: {doc.accessScope.replace(/_/g, ' ')}
                </div>
                {doc.sourceUrl && (
                  <a
                    href={doc.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-teal-700 hover:underline dark:text-teal-400"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span className="truncate max-w-md">{doc.sourceUrl}</span>
                  </a>
                )}
                <div className="font-mono text-[11px] opacity-75">
                  Updated {new Date(doc.updatedAt).toLocaleString()} · Hash {doc.contentHash.slice(0, 12)}
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
