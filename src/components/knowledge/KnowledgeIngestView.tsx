import { useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FileText,
  Globe,
  Link2,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  KnowledgeAccessScope,
  KnowledgeDocumentSourceType,
  KnowledgeLibraryDocument,
} from '../../types/assistant';
import { safeParseJsonResponse } from '../../utils/kestrelApi';

interface KnowledgeIngestViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onDocumentCreated: (doc: KnowledgeLibraryDocument) => void;
}

type IngestMode = 'note' | 'upload' | 'url' | 'brief';

export function KnowledgeIngestView({
  authFetch,
  onDocumentCreated,
}: KnowledgeIngestViewProps) {
  const [mode, setMode] = useState<IngestMode>('note');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [publisher, setPublisher] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceType, setSourceType] = useState<KnowledgeDocumentSourceType>('manual_note');
  const [accessScope, setAccessScope] = useState<KnowledgeAccessScope>('private_user');
  const [showPreview, setShowPreview] = useState(false);

  const [clipUrl, setClipUrl] = useState('');
  const [briefTopic, setBriefTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const resetMessages = () => {
    setError(null);
    setSuccess(null);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || busy) return;
    setBusy(true);
    resetMessages();
    try {
      const res = await authFetch('/api/knowledge/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          content,
          sourceType,
          publisher: publisher.trim() || undefined,
          sourceUrl: sourceUrl.trim() || undefined,
          accessScope,
        }),
      });
      const data = await safeParseJsonResponse<{ document?: KnowledgeLibraryDocument; error?: string }>(
        res,
        'Failed to save note.',
      );
      if (!res.ok || !data.document) throw new Error(data.error || 'Could not save document.');
      setTitle('');
      setContent('');
      setPublisher('');
      setSourceUrl('');
      setSuccess(`Saved "${data.document.title}" and indexed ${data.document.chunkCount} chunks.`);
      onDocumentCreated(data.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    resetMessages();
    try {
      const text = await file.text();
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      const res = await authFetch('/api/knowledge/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: baseTitle || file.name,
          content: text,
          fileName: file.name,
          sourceType: 'uploaded_file',
          publisher: 'Local Upload',
          accessScope,
        }),
      });
      const data = await safeParseJsonResponse<{ document?: KnowledgeLibraryDocument; error?: string }>(
        res,
        'Failed to upload file.',
      );
      if (!res.ok || !data.document) throw new Error(data.error || 'Upload rejected.');
      setSuccess(
        data.document.reviewStatus === 'awaiting_review'
          ? `Uploaded "${data.document.title}" — quarantined for review due to safety checks.`
          : `Uploaded and indexed "${data.document.title}" (${data.document.chunkCount} chunks).`,
      );
      onDocumentCreated(data.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleClipUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clipUrl.trim() || busy) return;
    setBusy(true);
    resetMessages();
    try {
      const res = await authFetch('/api/knowledge/clip-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clipUrl.trim(), accessScope }),
      });
      const data = await safeParseJsonResponse<{ document?: KnowledgeLibraryDocument; error?: string }>(
        res,
        'Failed to clip URL.',
      );
      if (!res.ok || !data.document) throw new Error(data.error || 'Could not clip web page.');
      setClipUrl('');
      setSuccess(`Clipped "${data.document.title}" into your library.`);
      onDocumentCreated(data.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clip failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!briefTopic.trim() || busy) return;
    setBusy(true);
    resetMessages();
    try {
      const res = await authFetch('/api/knowledge/generate-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: briefTopic.trim() }),
      });
      const data = await safeParseJsonResponse<{
        document?: KnowledgeLibraryDocument;
        sourceCount?: number;
        error?: string;
      }>(res, 'Failed to generate research brief.');
      if (!res.ok || !data.document) throw new Error(data.error || 'Could not generate brief.');
      setBriefTopic('');
      setSuccess(
        `Created "${data.document.title}" from ${data.sourceCount ?? 0} live source(s).`,
      );
      onDocumentCreated(data.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research brief failed.');
    } finally {
      setBusy(false);
    }
  };

  const modes: Array<{ id: IngestMode; label: string; icon: typeof FileText }> = [
    { id: 'note', label: 'Write Note', icon: FileText },
    { id: 'upload', label: 'Upload File', icon: Upload },
    { id: 'url', label: 'Clip Web URL', icon: Link2 },
    { id: 'brief', label: 'Research Brief', icon: Sparkles },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        {modes.map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                resetMessages();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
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
      {success && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300">
          {success}
        </div>
      )}

      {mode === 'note' && (
        <form
          onSubmit={handleSaveNote}
          className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Distributed Consensus Patterns"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Source Type
                </label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as KnowledgeDocumentSourceType)}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  <option value="manual_note">Personal Note</option>
                  <option value="official_docs">Official Docs</option>
                  <option value="public_reference">Reference</option>
                  <option value="licensed_dataset">Dataset</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Visibility
                </label>
                <select
                  value={accessScope}
                  onChange={(e) => setAccessScope(e.target.value as KnowledgeAccessScope)}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  <option value="private_user">Private</option>
                  <option value="project_scoped">Project Scoped</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Collection / Publisher (optional)
              </label>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="e.g. Systems Engineering"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Source URL (optional)
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Content (Markdown supported)
              </label>
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
              >
                {showPreview ? 'Back to Editor' : 'Preview Markdown'}
              </button>
            </div>
            {showPreview ? (
              <div className="min-h-[200px] rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 [&_h1]:font-bold [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
                {content.trim() ? (
                  <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
                ) : (
                  <p className="text-xs text-zinc-400">Nothing to preview yet.</p>
                )}
              </div>
            ) : (
              <textarea
                required
                rows={9}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="# Overview&#10;Write structured notes with headings, bullet points, or code blocks..."
                className="w-full rounded-xl border border-zinc-300 bg-white p-3.5 font-mono text-xs leading-relaxed text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !title.trim() || !content.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{busy ? 'Indexing...' : 'Save & Index Note'}</span>
            </button>
          </div>
        </form>
      )}

      {mode === 'upload' && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFileUpload(e.dataTransfer.files?.[0]);
          }}
          className="rounded-2xl border-2 border-dashed border-zinc-300 bg-white p-10 text-center transition-colors hover:border-teal-600/60 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <Upload className="mx-auto h-8 w-8 text-zinc-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Drop a document to index it
          </h3>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Supports Markdown, plain text, JSON, CSV, and source code files (`.md`, `.txt`, `.json`, `.csv`, `.ts`, `.js`, `.py`). Executable files are blocked and scanned for prompt injection.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".md,.txt,.json,.csv,.ts,.tsx,.js,.jsx,.py,.sql,.yml,.yaml"
            className="hidden"
            onChange={(e) => void handleFileUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{busy ? 'Indexing...' : 'Choose File'}</span>
          </button>
        </div>
      )}

      {mode === 'url' && (
        <form
          onSubmit={handleClipUrl}
          className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Clip a Public Web Article
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Extracts clean readable Markdown directly from public web pages, docs, or plain-text links and stores it with full provenance. Internal/private network addresses are automatically blocked.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Globe className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="url"
                required
                value={clipUrl}
                onChange={(e) => setClipUrl(e.target.value)}
                placeholder="https://en.wikipedia.org/wiki/Retrieval-augmented_generation"
                className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-3 pl-9 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !clipUrl.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>{busy ? 'Clipping...' : 'Clip & Index'}</span>
            </button>
          </div>
        </form>
      )}

      {mode === 'brief' && (
        <form
          onSubmit={handleGenerateBrief}
          className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Generate a Sourced Research Brief
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Fetches live reference evidence for any topic, synthesizes a structured Markdown brief with citations, and indexes it straight into your library.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              required
              value={briefTopic}
              onChange={(e) => setBriefTopic(e.target.value)}
              placeholder="e.g. Transformer attention mechanisms, CRISPR gene editing, HTTP/3..."
              className="flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={busy || !briefTopic.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{busy ? 'Researching...' : 'Generate Brief'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
