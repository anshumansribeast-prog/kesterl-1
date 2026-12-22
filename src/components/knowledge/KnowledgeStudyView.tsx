import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import type {
  KnowledgeFlashcardDeck,
  KnowledgeLibraryDocument,
} from '../../types/assistant';
import { safeParseJsonResponse } from '../../utils/kestrelApi';

interface KnowledgeStudyViewProps {
  documents: KnowledgeLibraryDocument[];
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const MASTERY_KEY = 'kestrel_flashcard_mastery_v1';

export function KnowledgeStudyView({
  documents,
  authFetch,
}: KnowledgeStudyViewProps) {
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [topic, setTopic] = useState('');
  const [deck, setDeck] = useState<KnowledgeFlashcardDeck | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mastered, setMastered] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(MASTERY_KEY) || '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(MASTERY_KEY, JSON.stringify(mastered));
    } catch {
      // Ignore storage quota errors
    }
  }, [mastered]);

  const currentCard = deck?.cards[index];
  const masteredCount = useMemo(() => {
    if (!deck) return 0;
    return deck.cards.filter((c) => mastered[c.id]).length;
  }, [deck, mastered]);

  useEffect(() => {
    if (!deck || deck.cards.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        setFlipped(false);
        setIndex((i) => Math.min(deck.cards.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setFlipped(false);
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deck]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setFlipped(false);
    setIndex(0);
    try {
      const res = await authFetch('/api/knowledge/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDocId || undefined,
          topic: !selectedDocId ? topic.trim() || undefined : undefined,
          maxCards: 6,
        }),
      });
      const data = await safeParseJsonResponse<KnowledgeFlashcardDeck & { error?: string }>(
        res,
        'Failed to generate flashcards.',
      );
      if (!res.ok) throw new Error(data.error || 'Could not generate flashcards.');
      if (!data.cards || data.cards.length === 0) {
        throw new Error('Not enough structured facts found to build flashcards from that selection.');
      }
      setDeck(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate deck.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200 bg-white p-5 md:grid-cols-[1fr_1fr_auto] md:items-end dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Source Document
          </label>
          <select
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">Entire Library &amp; Verified Facts</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Focus Topic (optional)
          </label>
          <input
            type="text"
            disabled={Boolean(selectedDocId)}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={selectedDocId ? 'Using selected document' : 'e.g. Databases, Physics, History'}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{loading ? 'Generating...' : 'Build Deck'}</span>
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {!deck ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Turn your knowledge into active recall
          </p>
          <p className="mt-1">
            Generate a flashcard deck from any saved note or across your verified facts. Use <span className="font-mono">Space</span> to flip and arrow keys to move through cards.
          </p>
        </div>
      ) : currentCard ? (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>
              Card {index + 1} of {deck.cards.length} · {deck.topic}
            </span>
            <span>
              {masteredCount} of {deck.cards.length} mastered
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flex min-h-[250px] w-full flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-7 text-left shadow-xs transition-colors hover:border-teal-600/50 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="font-mono uppercase tracking-wider">
                {flipped ? 'Answer' : 'Question'}
              </span>
              <span className="inline-flex items-center gap-1">
                <RotateCw className="h-3 w-3" />
                <span>Click or press Space</span>
              </span>
            </div>

            <div className="my-6">
              {flipped ? (
                <p className="text-base leading-relaxed text-zinc-800 dark:text-zinc-100">
                  {currentCard.answer}
                </p>
              ) : (
                <p className="font-display text-xl font-semibold leading-snug text-zinc-950 dark:text-zinc-50">
                  {currentCard.question}
                </p>
              )}
              {!flipped && currentCard.hint && (
                <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                  Hint: {currentCard.hint}
                </p>
              )}
            </div>

            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Source: {currentCard.sourceTitle}
            </div>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  setFlipped(false);
                  setIndex((i) => Math.max(0, i - 1));
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={index >= deck.cards.length - 1}
                onClick={() => {
                  setFlipped(false);
                  setIndex((i) => Math.min(deck.cards.length - 1, i + 1));
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setMastered((prev) => ({
                  ...prev,
                  [currentCard.id]: !prev[currentCard.id],
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                mastered[currentCard.id]
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>{mastered[currentCard.id] ? 'Mastered' : 'Mark Mastered'}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
