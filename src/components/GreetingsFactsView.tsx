import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircleHeart,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GreetingCategory,
  GreetingQuote,
  TrainingLoopState,
  VerifiedFact,
} from '../types/assistant';

interface GreetingsFactsViewProps {
  userName: string;
  greetingQuotes: GreetingQuote[];
  verifiedFacts: VerifiedFact[];
  trainingState?: TrainingLoopState;
  onStartTraining?: (input: {
    intervalSeconds: number;
    customTopics: string[];
  }) => Promise<void>;
  onStopTraining?: () => Promise<void>;
  onRunTrainingCycle?: (topic?: string) => Promise<void>;
  onRunMaxTraining?: () => Promise<{
    totalVerifiedFacts: number;
    totalRagDocuments: number;
    addedFacts: number;
    indexedDocuments: number;
    liveCyclesSaved: number;
  }>;
  onCreateGreetingQuote: (input: {
    category: GreetingCategory;
    triggers: string[];
    quoteText: string;
    replyTemplate: string;
  }) => Promise<void>;
  onDeleteGreetingQuote: (id: string) => Promise<void>;
  onCreateVerifiedFact: (input: {
    topic: string;
    category: string;
    summary: string;
    sourceUrls: string[];
  }) => Promise<void>;
  onDeleteVerifiedFact: (id: string) => Promise<void>;
}

const GREETING_CATEGORIES: { value: 'all' | GreetingCategory; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'how_are_you', label: 'How Are You' },
  { value: 'greeting', label: 'Greetings' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
  { value: 'night', label: 'Night' },
  { value: 'thanks', label: 'Thanks' },
  { value: 'farewell', label: 'Farewell' },
];

const INTERVAL_OPTIONS = [
  { value: 20, label: 'Every 20 seconds (Fast)' },
  { value: 45, label: 'Every 45 seconds (Balanced)' },
  { value: 90, label: 'Every 90 seconds' },
  { value: 180, label: 'Every 3 minutes' },
];

export function GreetingsFactsView({
  userName,
  greetingQuotes,
  verifiedFacts,
  trainingState,
  onStartTraining,
  onStopTraining,
  onRunTrainingCycle,
  onRunMaxTraining,
  onCreateGreetingQuote,
  onDeleteGreetingQuote,
  onCreateVerifiedFact,
  onDeleteVerifiedFact,
}: GreetingsFactsViewProps) {
  const [activeTab, setActiveTab] = useState<'training' | 'verified' | 'greetings'>('training');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GreetingCategory>('all');

  const [intervalSeconds, setIntervalSeconds] = useState<number>(
    trainingState?.intervalSeconds || 45,
  );
  const [topicsInput, setTopicsInput] = useState<string>(
    trainingState?.customTopics?.join(', ') || '',
  );
  const [singleTopicInput, setSingleTopicInput] = useState('');
  const [trainingBusy, setTrainingBusy] = useState(false);
  const [trainingNotice, setTrainingNotice] = useState<string | null>(null);

  const [greetingFormOpen, setGreetingFormOpen] = useState(false);
  const [greetCategory, setGreetCategory] = useState<GreetingCategory>('how_are_you');
  const [greetTriggers, setGreetTriggers] = useState("how are you, how's it going");
  const [greetQuote, setGreetQuote] = useState('');
  const [greetTemplate, setGreetTemplate] = useState(
    'I am doing great, {name}! "{quote}" How is your day going?',
  );
  const [greetError, setGreetError] = useState<string | null>(null);
  const [greetSubmitting, setGreetSubmitting] = useState(false);

  const [factFormOpen, setFactFormOpen] = useState(false);
  const [factTopic, setFactTopic] = useState('');
  const [factCategory, setFactCategory] = useState('Confirmed News');
  const [factSummary, setFactSummary] = useState('');
  const [factUrlsInput, setFactUrlsInput] = useState('');
  const [factError, setFactError] = useState<string | null>(null);
  const [factSubmitting, setFactSubmitting] = useState(false);

  const firstName =
    userName.trim().toLowerCase() === 'head admin'
      ? 'Admin'
      : userName.trim().split(/\s+/)[0] || 'Friend';

  const isLoopRunning = trainingState?.status === 'running';

  const liveGreetingPreview = useMemo(() => {
    const sampleQuote =
      greetQuote.trim() || 'Every bright day begins with one honest step forward.';
    return greetTemplate
      .replace(/\{name\}/g, firstName)
      .replace(/\{quote\}/g, sampleQuote);
  }, [greetQuote, greetTemplate, firstName]);

  const filteredGreetings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return greetingQuotes.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        g.quoteText.toLowerCase().includes(q) ||
        g.replyTemplate.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.triggers.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [greetingQuotes, search, categoryFilter]);

  const filteredFacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return verifiedFacts;
    return verifiedFacts.filter(
      (f) =>
        f.topic.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q),
    );
  }, [verifiedFacts, search]);

  const handleToggleLoop = async () => {
    setTrainingNotice(null);
    setTrainingBusy(true);
    try {
      if (isLoopRunning && onStopTraining) {
        await onStopTraining();
      } else if (onStartTraining) {
        const parsedTopics = topicsInput
          .split(/[,;\n]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2);
        await onStartTraining({
          intervalSeconds,
          customTopics: parsedTopics,
        });
      }
    } catch (err) {
      setTrainingNotice(
        err instanceof Error ? err.message : 'Could not update training loop.',
      );
    } finally {
      setTrainingBusy(false);
    }
  };

  const handleManualCycle = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!onRunTrainingCycle) return;
    setTrainingNotice(null);
    setTrainingBusy(true);
    try {
      await onRunTrainingCycle(singleTopicInput.trim() || undefined);
      setSingleTopicInput('');
    } catch (err) {
      setTrainingNotice(
        err instanceof Error ? err.message : 'Research cycle failed.',
      );
    } finally {
      setTrainingBusy(false);
    }
  };

  const handleMaxKnowledgeTraining = async () => {
    if (!onRunMaxTraining) return;
    setTrainingNotice(null);
    setTrainingBusy(true);
    try {
      const result = await onRunMaxTraining();
      setTrainingNotice(
        `Max Knowledge training complete: ${result.totalVerifiedFacts} verified records & ${result.totalRagDocuments} RAG documents ready (+${result.addedFacts} records, +${result.indexedDocuments} docs, +${result.liveCyclesSaved} live web cycles).`,
      );
    } catch (err) {
      setTrainingNotice(
        err instanceof Error ? err.message : 'Max-knowledge training failed.',
      );
    } finally {
      setTrainingBusy(false);
    }
  };

  const handleSaveGreeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const triggers = greetTriggers
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (
      triggers.length === 0 ||
      greetQuote.trim().length < 4 ||
      greetTemplate.trim().length < 4
    ) {
      setGreetError(
        'Enter at least one trigger phrase, a quote (4+ chars), and a reply template.',
      );
      return;
    }
    setGreetSubmitting(true);
    setGreetError(null);
    try {
      await onCreateGreetingQuote({
        category: greetCategory,
        triggers,
        quoteText: greetQuote.trim(),
        replyTemplate: greetTemplate.trim(),
      });
      setGreetQuote('');
      setGreetingFormOpen(false);
    } catch (err) {
      setGreetError(
        err instanceof Error ? err.message : 'Failed to save greeting quote.',
      );
    } finally {
      setGreetSubmitting(false);
    }
  };

  const handleSaveFact = async (e: React.FormEvent) => {
    e.preventDefault();
    const sourceUrls = factUrlsInput
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!factTopic.trim() || !factSummary.trim() || sourceUrls.length === 0) {
      setFactError(
        'Topic, verified summary, and at least one confirmed http(s) source URL are required.',
      );
      return;
    }
    setFactSubmitting(true);
    setFactError(null);
    try {
      await onCreateVerifiedFact({
        topic: factTopic.trim(),
        category: factCategory.trim() || 'Confirmed News',
        summary: factSummary.trim(),
        sourceUrls,
      });
      setFactTopic('');
      setFactSummary('');
      setFactUrlsInput('');
      setFactFormOpen(false);
    } catch (err) {
      setFactError(
        err instanceof Error ? err.message : 'Failed to save verified fact.',
      );
    } finally {
      setFactSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-5xl space-y-6 animate-kestrel-in">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Training, Greetings &amp; Verified Facts
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              Train Kestrel continuously from Google Search and verified datasets until you say stop, manage source-checked knowledge, and customize casual greetings.
            </p>
          </div>

          {activeTab === 'training' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={trainingBusy}
                onClick={handleToggleLoop}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-all hover:-translate-y-0.5 disabled:opacity-50 whitespace-nowrap ${
                  isLoopRunning
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {trainingBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isLoopRunning ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                <span>{isLoopRunning ? 'Stop Training' : 'Start Training Loop'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'greetings') {
                  setGreetError(null);
                  setGreetingFormOpen((v) => !v);
                } else {
                  setFactError(null);
                  setFactFormOpen((v) => !v);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-all hover:-translate-y-0.5 hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {activeTab === 'greetings' ? 'Add Greeting Quote' : 'Add Verified Fact'}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Training, dataset, and greeting sections"
            className="inline-flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'training'}
              onClick={() => setActiveTab('training')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                activeTab === 'training'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>Continuous Training</span>
              {isLoopRunning && (
                <span
                  aria-label="Running"
                  className="ml-0.5 h-2 w-2 rounded-full bg-emerald-500"
                />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'verified'}
              onClick={() => setActiveTab('verified')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                activeTab === 'verified'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Database className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>Verified Dataset ({verifiedFacts.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'greetings'}
              onClick={() => setActiveTab('greetings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                activeTab === 'greetings'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <MessageCircleHeart className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>Greetings ({greetingQuotes.length})</span>
            </button>
          </div>

          {activeTab !== 'training' && (
            <div className="relative min-w-[240px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search greetings or verified facts"
                placeholder={
                  activeTab === 'greetings'
                    ? 'Search triggers, quotes, or templates...'
                    : 'Search verified facts or confirmed sources...'
                }
                className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          )}
        </div>

        {activeTab === 'training' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Loop State
                </div>
                <div className="mt-1.5 flex items-center gap-2 font-display text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isLoopRunning
                        ? 'bg-emerald-500 animate-pulse'
                        : trainingState?.status === 'paused_quota'
                          ? 'bg-amber-500'
                          : 'bg-zinc-400'
                    }`}
                  />
                  <span>
                    {isLoopRunning
                      ? 'Training in Loop'
                      : trainingState?.status === 'paused_quota'
                        ? 'Cooling Down'
                        : trainingState?.status === 'stopped'
                          ? 'Stopped'
                          : 'Standby'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {trainingState?.currentTopic
                    ? `Verifying: ${trainingState.currentTopic}`
                    : isLoopRunning
                      ? `Cycle every ${trainingState?.intervalSeconds || intervalSeconds}s until you stop`
                      : 'Click Start Training Loop or type "start training" in chat'}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Verified Dataset Records
                </div>
                <div className="mt-1.5 font-display text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {verifiedFacts.length}
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Every saved record passes Google Search + ≥85% accuracy check
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Training Cycles Completed
                </div>
                <div className="mt-1.5 font-display text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {trainingState?.cyclesCompleted ?? 0}
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {trainingState?.factsAddedCount ?? 0} new ·{' '}
                  {trainingState?.factsUpdatedCount ?? 0} refreshed
                </p>
              </div>
            </div>

            {trainingNotice && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs ${
                  trainingNotice.startsWith('Max Knowledge training complete')
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {trainingNotice}
              </div>
            )}

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Continuous Google Research Settings
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Kestrel searches Google for authoritative sources, verifies facts across multi-stage checks, indexes embeddings, and loops continuously until you stop it.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onRunMaxTraining && (
                    <button
                      type="button"
                      disabled={trainingBusy}
                      onClick={handleMaxKnowledgeTraining}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/40 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 disabled:opacity-50 dark:border-teal-500/40 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Train to Max Knowledge</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={trainingBusy}
                    onClick={() => handleManualCycle()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${trainingBusy ? 'animate-spin' : ''}`} />
                    <span>Train 1 Topic Now</span>
                  </button>

                  <button
                    type="button"
                    disabled={trainingBusy}
                    onClick={handleToggleLoop}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-colors disabled:opacity-50 whitespace-nowrap ${
                      isLoopRunning
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-teal-700 hover:bg-teal-800'
                    }`}
                  >
                    {isLoopRunning ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop Loop</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Start Loop</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="training-interval"
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Cycle Interval
                  </label>
                  <select
                    id="training-interval"
                    value={intervalSeconds}
                    onChange={(e) => setIntervalSeconds(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {INTERVAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="training-topics"
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Priority Focus Topics (comma-separated, optional)
                  </label>
                  <input
                    id="training-topics"
                    type="text"
                    value={topicsInput}
                    onChange={(e) => setTopicsInput(e.target.value)}
                    placeholder="e.g., Python asyncio, AI agents, PostgreSQL tuning"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              <form onSubmit={handleManualCycle} className="mt-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={singleTopicInput}
                  onChange={(e) => setSingleTopicInput(e.target.value)}
                  aria-label="Train specific topic right now"
                  placeholder="Optional: type a specific topic to verify from Google right now..."
                  className="min-w-[240px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  disabled={trainingBusy || !singleTopicInput.trim()}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white whitespace-nowrap"
                >
                  Research &amp; Verify Topic
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
                <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Recent Training Activity
                </h2>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Latest {trainingState?.recentLogs?.length ?? 0} cycle updates
                </span>
              </div>

              {!trainingState?.recentLogs?.length ? (
                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No training cycles logged yet. Click <strong>Start Training Loop</strong> or <strong>Train 1 Topic Now</strong> to begin verifying facts from Google.
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {trainingState.recentLogs.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-5 py-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              entry.status === 'added' || entry.status === 'updated'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : entry.status === 'rejected'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : entry.status === 'error'
                                    ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                                    : 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            {entry.status}
                          </span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {entry.topic}
                          </span>
                          <span className="text-zinc-400">· {entry.category}</span>
                        </div>
                        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                          {entry.detail}
                        </p>
                      </div>
                      <time className="shrink-0 font-mono text-[11px] text-zinc-400 tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === 'greetings' && greetingFormOpen && (
          <form
            onSubmit={handleSaveGreeting}
            className="animate-kestrel-in rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Create Casual Greeting or &ldquo;How Are You&rdquo; Quote
              </h2>
              <button
                type="button"
                onClick={() => setGreetingFormOpen(false)}
                aria-label="Close greeting quote form"
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {greetError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {greetError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="greet-category"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Greeting Category
                </label>
                <select
                  id="greet-category"
                  value={greetCategory}
                  onChange={(e) => setGreetCategory(e.target.value as GreetingCategory)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  <option value="how_are_you">How Are You / Well-being</option>
                  <option value="greeting">Casual Greeting (Hi / Hey / Hello)</option>
                  <option value="morning">Good Morning</option>
                  <option value="afternoon">Good Afternoon</option>
                  <option value="evening">Good Evening</option>
                  <option value="night">Good Night</option>
                  <option value="thanks">Thanks / Appreciation</option>
                  <option value="farewell">Goodbye / See You Soon</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="greet-triggers"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Trigger Phrases (comma-separated)
                </label>
                <input
                  id="greet-triggers"
                  type="text"
                  value={greetTriggers}
                  onChange={(e) => setGreetTriggers(e.target.value)}
                  placeholder="how are you, how's it going, what's up"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="greet-quote"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Quote Text
              </label>
              <input
                id="greet-quote"
                type="text"
                maxLength={400}
                value={greetQuote}
                onChange={(e) => setGreetQuote(e.target.value)}
                placeholder="e.g., Every bright day begins with one honest step forward."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="greet-template"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Reply Template (supports {'{name}'} and {'{quote}'})
              </label>
              <textarea
                id="greet-template"
                rows={3}
                maxLength={600}
                value={greetTemplate}
                onChange={(e) => setGreetTemplate(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Live Preview for {firstName}
              </div>
              <p className="mt-1 text-sm text-zinc-800 dark:text-zinc-200">
                {liveGreetingPreview}
              </p>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGreetingFormOpen(false)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={greetSubmitting}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {greetSubmitting ? 'Saving...' : 'Save Greeting Quote'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'verified' && factFormOpen && (
          <form
            onSubmit={handleSaveFact}
            className="animate-kestrel-in rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Add Source-Verified Fact or Confirmed Record
              </h2>
              <button
                type="button"
                onClick={() => setFactFormOpen(false)}
                aria-label="Close verified fact form"
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {factError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {factError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="fact-topic"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Topic / Headline
                </label>
                <input
                  id="fact-topic"
                  type="text"
                  value={factTopic}
                  onChange={(e) => setFactTopic(e.target.value)}
                  placeholder="Confirmed release, policy, or benchmark"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="fact-category"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Category
                </label>
                <input
                  id="fact-category"
                  type="text"
                  value={factCategory}
                  onChange={(e) => setFactCategory(e.target.value)}
                  placeholder="Confirmed News, Science, Release..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="fact-urls"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Confirmed Source URLs (one per line or comma-separated)
              </label>
              <input
                id="fact-urls"
                type="text"
                value={factUrlsInput}
                onChange={(e) => setFactUrlsInput(e.target.value)}
                placeholder="https://example.com/announcement"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="fact-summary"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Verified Summary
              </label>
              <textarea
                id="fact-summary"
                rows={4}
                value={factSummary}
                onChange={(e) => setFactSummary(e.target.value)}
                placeholder="Write only verified facts, dates, and figures supported by the sources above..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFactFormOpen(false)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={factSubmitting}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {factSubmitting ? 'Saving...' : 'Save Verified Fact'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'greetings' && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {GREETING_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategoryFilter(cat.value)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    categoryFilter === cat.value
                      ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500/60 dark:bg-teal-950/40 dark:text-teal-300'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {filteredGreetings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  No greeting quotes match your filter.
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Add a custom &ldquo;how are you&rdquo; quote or greeting template synced with Firebase.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredGreetings.map((item) => (
                  <article
                    key={item.id}
                    className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 transition-all hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium capitalize text-teal-700 dark:text-teal-400">
                          {item.category.replace(/_/g, ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteGreetingQuote(item.id)}
                          aria-label={`Delete greeting '${item.quoteText}'`}
                          className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="font-display text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                        &ldquo;{item.quoteText}&rdquo;
                      </p>

                      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {item.replyTemplate
                          .replace(/\{name\}/g, firstName)
                          .replace(/\{quote\}/g, item.quoteText)}
                      </p>
                    </div>

                    <div className="mt-3 border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      Triggers: {item.triggers.join(', ')}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'verified' &&
          (filteredFacts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                No verified facts or confirmed records saved yet.
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Start the Continuous Training Loop or add confirmed facts manually above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
              {filteredFacts.map((fact) => (
                <div
                  key={fact.id}
                  className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{fact.category}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {Math.round((fact.confidence ?? 0.95) * 100)}% verified
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(fact.verifiedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <h3 className="mt-1 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {fact.topic}
                    </h3>

                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {fact.summary}
                    </p>

                    {fact.sourceUrls.length > 0 && (
                      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                        {fact.sourceUrls.map((uri, i) => (
                          <li key={`${uri}-${i}`}>
                            <a
                              href={uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-teal-700 hover:underline dark:text-teal-400"
                            >
                              <span className="max-w-[260px] truncate">
                                {fact.sourceTitles[i] || uri}
                              </span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteVerifiedFact(fact.id)}
                    aria-label={`Delete verified fact '${fact.topic}'`}
                    className="shrink-0 rounded-lg border border-zinc-200 p-2 text-zinc-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ))}
      </div>
    </div>
  );
}
