import { useState } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  Check,
  Code2,
  Database,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Languages,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Network,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { AuthStatusResponse } from '../types/assistant';
import { KESTREL_SUBSCRIPTION_PLANS } from '../utils/subscriptionPlans';
import { PWAInstallButton } from './PWAInstallButton';

type AuthMode = 'login' | 'register' | 'admin';
type AdminAuthTab = 'passcode' | 'code' | 'request';
type ShowcaseTab = 'knowledge' | 'hindi' | 'code' | 'website' | 'synthesis';

interface AuthViewProps {
  authStatus: AuthStatusResponse | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onRegister: (name: string, email: string, password: string) => Promise<void>;
  onGoogleSignIn?: () => Promise<void>;
  onFreeChat?: () => Promise<void>;
  onAdminLogin: (passcode: string) => Promise<void>;
  onAdminClaim: (passcode: string) => Promise<void>;
  onRedeemAdminCode?: (input: {
    name?: string;
    email: string;
    specialCode: string;
    password: string;
  }) => Promise<void>;
  onRequestAdminAccess?: (input: {
    name: string;
    email: string;
    reason: string;
  }) => Promise<{ headAdminEmail: string }>;
}

const SHOWCASE_TABS: Array<{
  id: ShowcaseTab;
  label: string;
  caption: string;
  prompt: string;
  replyTitle: string;
  replyBody: string;
  codeBlock?: string;
  meta: string;
}> = [
  {
    id: 'knowledge',
    label: 'Knowledge Graph',
    caption: 'Unified library for notes, uploaded files, web clippings, verified facts, and connected concepts.',
    prompt: 'Synthesize everything in my library about RAG chunking strategies and highlight open gaps.',
    replyTitle: 'Grounded Knowledge Center',
    replyBody:
      'Combines lexical and semantic search across your notes, research briefs, and verified facts to return cited answers, gap analyses, and study flashcards.',
    meta: 'Unified Library · Cited Synthesis · Active-recall study decks',
  },
  {
    id: 'hindi',
    label: 'Hindi & Bilingual',
    caption: 'Fluent Devanagari Hindi, Hinglish, and English with persistent Memory Notes.',
    prompt: 'नमस्ते केस्टरल! मेरा नाम राहुल है और मैं React और PostgreSQL सीख रहा हूँ।',
    replyTitle: 'Kestrel Bilingual Engine',
    replyBody:
      'नमस्ते राहुल! बहुत अच्छा लगा आपसे बात करके। मैंने याद रख लिया है कि आप React और PostgreSQL सीख रहे हैं — आगे आप कोड, वेबसाइट या डेटाबेस डिज़ाइन के बारे में हिंदी या इंग्लिश में कभी भी पूछ सकते हैं।',
    meta: 'Auto-detected: Hindi (hi) · Memory saved · Knowledge synced',
  },
  {
    id: 'code',
    label: 'Code Studio',
    caption: 'Structured, multi-line TypeScript, Python, SQL, and React output ready to run.',
    prompt: 'Write quicksort in Python with clean indentation and type hints.',
    replyTitle: 'Multi-Line Code Output',
    replyBody:
      'Clean recursive implementation with type annotations and balanced pivot partitioning:',
    codeBlock: `def quicksort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items
    pivot = items[len(items) // 2]
    left = [x for x in items if x < pivot]
    middle = [x for x in items if x == pivot]
    right = [x for x in items if x > pivot]
    return quicksort(left) + middle + quicksort(right)`,
    meta: 'Offline & Cloud Ready · Formatted code block · Copy-ready',
  },
  {
    id: 'website',
    label: 'Site Builder',
    caption: 'Turns natural requests into self-contained HTML5, CSS Grid, and JS live previews.',
    prompt: 'Build a coffee shop website called Ember Roast with interactive reservation form.',
    replyTitle: 'Standalone Website Architect',
    replyBody:
      'Compiles a full responsive landing page with semantic HTML5 sections, dark/light styling, menu grid, and client-side table reservation validation — previewable side-by-side inside Chat.',
    codeBlock: `<section class="hero-grid">
  <h1>Ember Roast</h1>
  <p>Single-origin pour-overs roasted daily in small batches.</p>
  <form id="reserve-form">...</form>
</section>`,
    meta: 'Live Preview Pane · Exportable HTML/CSS/JS · Zero external lock-in',
  },
  {
    id: 'synthesis',
    label: 'Study & Synthesis',
    caption: 'Turn long notes and clipped articles into cited research answers and flip-card decks.',
    prompt: 'Compare our PostgreSQL indexing notes against our SQLite WAL note with citations.',
    replyTitle: 'Cited Synthesis & Study Decks',
    replyBody:
      'Generates numbered source citations that open straight to the original document drawer, flags uncovered knowledge gaps, and builds active-recall flashcards.',
    meta: 'Source citations · Gap detection · Flashcard mastery tracking',
  },
];

const CORE_BENEFITS = [
  {
    num: '01.',
    title: 'Own Verified Knowledge Base',
    description:
      'Searches your library documents, research briefs, and verified factual records first so answers stay grounded and traceable to real sources.',
    icon: Database,
  },
  {
    num: '02.',
    title: 'Fluent Hindi, Hinglish & English',
    description:
      'Automatically detects Devanagari Hindi, Hinglish, and English in chat and memory notes—recalling your name, projects, and preferences naturally.',
    icon: Languages,
  },
  {
    num: '03.',
    title: 'Multi-Line Code & Website Studio',
    description:
      'Formats multi-line Python, TypeScript, SQL, and React implementations cleanly and renders interactive HTML5 websites right inside the live preview pane.',
    icon: Code2,
  },
  {
    num: '04.',
    title: 'Save, Synthesize & Study',
    description:
      'Save any assistant reply to your Knowledge Center in one click, compare sources side by side, and turn notes into active-recall flashcards.',
    icon: Network,
  },
];

export function AuthView({
  authStatus,
  darkMode,
  onToggleDarkMode,
  onSignIn,
  onRegister,
  onGoogleSignIn,
  onFreeChat,
  onAdminLogin,
  onAdminClaim,
  onRedeemAdminCode,
  onRequestAdminAccess,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [adminTab, setAdminTab] = useState<AdminAuthTab>('passcode');
  const [activeShowcase, setActiveShowcase] = useState<ShowcaseTab>('knowledge');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [confirmAdminPasscode, setConfirmAdminPasscode] = useState('');
  const [specialCode, setSpecialCode] = useState('');
  const [accessReason, setAccessReason] = useState('');
  const [requestConfirmation, setRequestConfirmation] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const headAdminEmail =
    authStatus?.headAdminEmail || 'anshumansribeast@gmail.com';

  const needsAdminClaim =
    authStatus !== null &&
    !authStatus.adminConfiguredViaEnv &&
    !authStatus.adminClaimed;

  const currentShowcase =
    SHOWCASE_TABS.find((t) => t.id === activeShowcase) ?? SHOWCASE_TABS[0];

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setRequestConfirmation(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRequestConfirmation(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onSignIn(email, password);
      } else if (mode === 'register') {
        await onRegister(name, email, password);
      } else if (adminTab === 'code') {
        if (!onRedeemAdminCode) {
          throw new Error('Special Code login is unavailable.');
        }
        await onRedeemAdminCode({
          name: name.trim() || undefined,
          email: email.trim(),
          specialCode: specialCode.trim(),
          password,
        });
      } else if (adminTab === 'request') {
        if (!onRequestAdminAccess) {
          throw new Error('Admin access request service is unavailable.');
        }
        const result = await onRequestAdminAccess({
          name: name.trim() || email.trim().split('@')[0] || 'User',
          email: email.trim(),
          reason:
            accessReason.trim() || 'Requesting Kestrel Admin Workspace access.',
        });
        setRequestConfirmation(
          `Request submitted to Head Admin (${result.headAdminEmail}). Use the Mail Team button below to send your email notification.`,
        );
      } else if (needsAdminClaim) {
        if (adminPasscode !== confirmAdminPasscode) {
          throw new Error('Admin passcodes do not match.');
        }
        await onAdminClaim(adminPasscode);
      } else {
        await onAdminLogin(adminPasscode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (!onGoogleSignIn) return;
    setError(null);
    setSubmitting(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign in was cancelled or failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFreeChatClick = async () => {
    if (!onFreeChat) return;
    setError(null);
    setSubmitting(true);
    try {
      await onFreeChat();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start Free Chat.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoTeamHref = `mailto:${encodeURIComponent(
    headAdminEmail,
  )}?subject=${encodeURIComponent(
    `Kestrel Admin Access Request - ${name.trim() || email.trim() || 'User'}`,
  )}&body=${encodeURIComponent(
    [
      'Hello Head Admin,',
      '',
      'I would like to request Admin Workspace access on Kestrel AI.',
      name.trim() ? `Name: ${name.trim()}` : '',
      email.trim() ? `Email: ${email.trim()}` : '',
      accessReason.trim() ? `Reason: ${accessReason.trim()}` : '',
      '',
      'Please reply with my Special Access Code once approved.',
    ]
      .filter(Boolean)
      .join('\n'),
  )}`;

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-zinc-900 dark:bg-[#080c0d] dark:text-zinc-100">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-stone-50/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#080c0d]/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <svg
              className="h-7 w-7 shrink-0"
              viewBox="0 0 36 36"
              fill="none"
              aria-hidden="true"
            >
              <rect
                width="36"
                height="36"
                rx="8"
                className="fill-teal-700 dark:fill-teal-600"
              />
              <path
                d="M11 9.5v17M25 9.5L15 18l10 8.5"
                stroke="#ffffff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
              Kestrel
            </span>
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400"
          >
            <a
              href="#showcase"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4 dark:hover:text-zinc-100"
            >
              Showcase
            </a>
            <a
              href="#benefits"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4 dark:hover:text-zinc-100"
            >
              Benefits
            </a>
            <a
              href="#pricing"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4 dark:hover:text-zinc-100"
            >
              Plans
            </a>
            <a
              href="#architecture"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4 dark:hover:text-zinc-100"
            >
              Architecture
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="shrink-0 rounded-lg border border-zinc-200 bg-white p-2 text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {onFreeChat && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFreeChatClick}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-600 disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Start Free Chat</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Asymmetric Hero Split with Interactive Capability Showcase + Elevated Auth Panel */}
        <section className="kestrel-hero-canvas border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-stretch lg:gap-10 lg:px-8 lg:py-14">
            {/* Left 7 cols: Value proposition + Live Interactive Showcase */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-7">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-600/25 bg-teal-500/10 px-3.5 py-1 text-xs font-medium text-teal-800 shadow-2xs backdrop-blur-xs dark:border-teal-400/25 dark:bg-teal-400/10 dark:text-teal-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-600 dark:bg-teal-400" />
                  <span>Self-Reliant Personal AI · Hindi &amp; English · Works Offline</span>
                </div>
                <h1 className="font-display text-3xl leading-[1.08] font-bold tracking-tight text-zinc-950 sm:text-5xl dark:text-zinc-50 [text-wrap:balance]">
                  Code, live websites, and bilingual answers on your own terms.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
                  Powered by Kestrel’s verified knowledge store, multi-line coding engine, and
                  interactive HTML5 Website Architect. Chat right away with no five-hour cutoff,
                  or sign in to keep personal Memory Notes and Knowledge Graph history.
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>01. Zero 5-hour timer</span>
                  <span aria-hidden="true">·</span>
                  <span>02. Hindi &amp; Hinglish fluency</span>
                  <span aria-hidden="true">·</span>
                  <span>03. Plans at $0, $1, and $4</span>
                </div>
              </div>

              {/* Interactive Capability Switcher */}
              <div
                id="showcase"
                className="flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/90 shadow-md backdrop-blur-md transition-all dark:border-zinc-800/90 dark:bg-[#0e1416]/90"
              >
                <div className="border-b border-zinc-200/80 bg-zinc-50/75 px-4 py-3 backdrop-blur-xs dark:border-zinc-800/80 dark:bg-zinc-950/70">
                  <div
                    role="tablist"
                    aria-label="Kestrel studio capabilities"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {SHOWCASE_TABS.map((tab) => {
                      const active = activeShowcase === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveShowcase(tab.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                            active
                              ? 'bg-teal-700 text-white shadow-xs'
                              : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeShowcase === 'knowledge' ? (
                  <div className="space-y-3 p-5 text-xs text-zinc-600 dark:text-zinc-300">
                    <div className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      Unified Knowledge Center
                    </div>
                    <p className="leading-relaxed">
                      Organize Markdown notes, uploaded files, clipped web articles, and live-sourced research briefs inside one searchable library with inline citations and active-recall flashcards.
                    </p>
                    <div className="grid grid-cols-3 gap-3 border-t border-zinc-200 pt-3 tabular-nums dark:border-zinc-800">
                      <div>
                        <div className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
                          {authStatus?.verifiedFactsCount ?? 0}
                        </div>
                        <div className="text-[11px] text-zinc-500">Verified Facts</div>
                      </div>
                      <div>
                        <div className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
                          {authStatus?.totalRagDocs ?? 0}
                        </div>
                        <div className="text-[11px] text-zinc-500">Library Docs</div>
                      </div>
                      <div>
                        <div className="font-display text-lg font-bold text-teal-700 dark:text-teal-400">
                          {authStatus?.trainingActive ? 'Active' : 'Ready'}
                        </div>
                        <div className="text-[11px] text-zinc-500">Research Index</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 space-y-4 p-5">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {currentShowcase.caption}
                    </p>

                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
                      <div className="font-medium text-zinc-500 dark:text-zinc-400">
                        Prompt
                      </div>
                      <p className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                        {currentShowcase.prompt}
                      </p>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="font-semibold text-teal-700 dark:text-teal-400">
                        {currentShowcase.replyTitle}
                      </div>
                      <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {currentShowcase.replyBody}
                      </p>
                      {currentShowcase.codeBlock && (
                        <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 font-mono text-[11px] leading-relaxed text-zinc-100 dark:border-zinc-800">
                          <code>{currentShowcase.codeBlock}</code>
                        </pre>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/70 px-4 py-2.5 font-mono text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                  <span>{currentShowcase.meta}</span>
                  <a
                    href="#pricing"
                    className="font-sans font-semibold text-teal-700 hover:underline dark:text-teal-400"
                  >
                    Compare $0 / $1 / $4 Plans →
                  </a>
                </div>
              </div>
            </div>

            {/* Right 5 cols: Sign In / Register / Google / Free Chat / Admin Panel */}
            <div id="auth-card" className="lg:col-span-5 flex">
              <div className="animate-kestrel-in flex w-full flex-col justify-between rounded-3xl border border-zinc-200/90 bg-white/95 p-6 shadow-xl ring-1 ring-zinc-950/5 backdrop-blur-md transition-all dark:border-zinc-800/90 dark:bg-[#0d1315]/95 dark:ring-white/5 sm:p-7">
                <div>
                  <div className="mb-5">
                    <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 [text-wrap:balance]">
                      {mode === 'register'
                        ? 'Create your Kestrel account'
                        : mode === 'admin'
                          ? adminTab === 'code'
                            ? 'Enter Admin Special Code'
                            : adminTab === 'request'
                              ? 'Request Admin Access'
                              : needsAdminClaim
                                ? 'Set your Admin passcode'
                                : 'Administrator sign in'
                          : 'Sign in to your workspace'}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {mode === 'register'
                        ? 'Keep personal Memory Notes, Knowledge Graph entities, and saved chats synced across sessions.'
                        : mode === 'admin'
                          ? adminTab === 'code'
                            ? 'Enter your email, Special Code issued by the Head Admin, and password.'
                            : adminTab === 'request'
                              ? `Submit a request and mail the Head Admin (${headAdminEmail}) for a Special Access Code.`
                              : needsAdminClaim
                                ? 'Create the owner passcode to unlock project audits, training controls, and team invites.'
                                : 'Enter the Head Admin owner passcode or redeem an issued Special Code.'
                          : 'Access your private history or start talking immediately with zero login.'}
                    </p>
                  </div>

                  {mode !== 'admin' &&
                    (onFreeChat || (authStatus?.firebaseEnabled && onGoogleSignIn)) && (
                      <div className="mb-5 space-y-2.5">
                        {onFreeChat && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleFreeChatClick}
                            className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-700/30 bg-teal-50/90 px-4 py-2.5 text-sm font-semibold text-teal-900 shadow-2xs transition-all hover:-translate-y-0.5 hover:bg-teal-100 hover:shadow-xs disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/60 whitespace-nowrap"
                          >
                            <MessageSquare className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                            <span>Continue as Guest (No Sign-In)</span>
                          </button>
                        )}

                        {authStatus?.firebaseEnabled && onGoogleSignIn && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleGoogleClick}
                            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-300/80 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 shadow-2xs transition-all hover:-translate-y-0.5 hover:bg-zinc-50 hover:shadow-xs disabled:opacity-50 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                          >
                            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                fill="#4285F4"
                                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                              />
                              <path
                                fill="#34A853"
                                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                              />
                              <path
                                fill="#EA4335"
                                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                              />
                            </svg>
                            <span>Continue with Google</span>
                          </button>
                        )}

                        <div className="my-4 flex items-center gap-3 text-xs text-zinc-400">
                          <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                          <span>or with email</span>
                          <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                        </div>
                      </div>
                    )}

                  {mode !== 'admin' ? (
                    <div
                      role="tablist"
                      aria-label="Account access"
                      className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-zinc-100/90 p-1 dark:bg-zinc-800/90"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'login'}
                        onClick={() => switchMode('login')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                          mode === 'login'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'register'}
                        onClick={() => switchMode('register')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                          mode === 'register'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        Create Account
                      </button>
                    </div>
                  ) : (
                    <div
                      role="tablist"
                      aria-label="Admin access method"
                      className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={adminTab === 'passcode'}
                        onClick={() => {
                          setAdminTab('passcode');
                          setError(null);
                          setRequestConfirmation(null);
                        }}
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          adminTab === 'passcode'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        Head Passcode
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={adminTab === 'code'}
                        onClick={() => {
                          setAdminTab('code');
                          setError(null);
                          setRequestConfirmation(null);
                        }}
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          adminTab === 'code'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        Special Code
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={adminTab === 'request'}
                        onClick={() => {
                          setAdminTab('request');
                          setError(null);
                          setRequestConfirmation(null);
                        }}
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          adminTab === 'request'
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        Request Access
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-4">
                    {(mode === 'register' ||
                      (mode === 'admin' && adminTab === 'request')) && (
                      <div>
                        <label
                          htmlFor="auth-name"
                          className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Full name
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          required
                          autoComplete="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full rounded-xl border border-zinc-300/90 bg-white px-3.5 py-2.5 text-sm text-zinc-900 shadow-2xs placeholder:text-zinc-400 transition-all focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-teal-400 dark:focus:ring-teal-400/20"
                        />
                      </div>
                    )}

                    {mode !== 'admin' ? (
                      <>
                        <div>
                          <label
                            htmlFor="auth-email"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Email address
                          </label>
                          <input
                            id="auth-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full rounded-xl border border-zinc-300/90 bg-white px-3.5 py-2.5 text-sm text-zinc-900 shadow-2xs placeholder:text-zinc-400 transition-all focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-teal-400 dark:focus:ring-teal-400/20"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="auth-password"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Password
                          </label>
                          <div className="relative">
                            <input
                              id="auth-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete={
                                mode === 'register' ? 'new-password' : 'current-password'
                              }
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="At least 8 characters"
                              className="w-full rounded-xl border border-zinc-300/90 bg-white py-2.5 pr-10 pl-3.5 text-sm text-zinc-900 shadow-2xs placeholder:text-zinc-400 transition-all focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-teal-400 dark:focus:ring-teal-400/20"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </>
                    ) : adminTab === 'code' ? (
                      <>
                        <div>
                          <label
                            htmlFor="admin-code-email"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Approved user email
                          </label>
                          <input
                            id="admin-code-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="admin-special-code"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Special Access Code
                          </label>
                          <input
                            id="admin-special-code"
                            type="text"
                            required
                            value={specialCode}
                            onChange={(e) => setSpecialCode(e.target.value.toUpperCase())}
                            placeholder="KST-XXXXX-XXXXX"
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm tracking-wider text-zinc-900 uppercase placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="admin-code-password"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Your password
                          </label>
                          <input
                            id="admin-code-password"
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Account password (min 8 characters)"
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>
                      </>
                    ) : adminTab === 'request' ? (
                      <>
                        <div>
                          <label
                            htmlFor="admin-request-email"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Email address
                          </label>
                          <input
                            id="admin-request-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="admin-request-reason"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            Reason for Admin access
                          </label>
                          <textarea
                            id="admin-request-reason"
                            rows={3}
                            maxLength={500}
                            value={accessReason}
                            onChange={(e) => setAccessReason(e.target.value)}
                            placeholder="Share why you need Kestrel Admin Workspace access..."
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="admin-passcode"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                          >
                            {needsAdminClaim ? 'Choose admin passcode' : 'Head Admin passcode'}
                          </label>
                          <input
                            id="admin-passcode"
                            type="password"
                            required
                            minLength={8}
                            value={adminPasscode}
                            onChange={(e) => setAdminPasscode(e.target.value)}
                            placeholder="At least 8 characters"
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </div>

                        {needsAdminClaim && (
                          <div>
                            <label
                              htmlFor="admin-passcode-confirm"
                              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                              Confirm admin passcode
                            </label>
                            <input
                              id="admin-passcode-confirm"
                              type="password"
                              required
                              minLength={8}
                              value={confirmAdminPasscode}
                              onChange={(e) => setConfirmAdminPasscode(e.target.value)}
                              placeholder="Repeat passcode"
                              className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                            />
                          </div>
                        )}
                      </>
                    )}

                    {error && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                      >
                        {error}
                      </div>
                    )}

                    {requestConfirmation && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                        {requestConfirmation}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:-translate-y-0.5 hover:bg-teal-600 hover:shadow-md disabled:opacity-50 disabled:hover:translate-y-0"
                    >
                      {mode === 'register' ? (
                        <>
                          <UserPlus className="h-4 w-4" />
                          <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
                        </>
                      ) : mode === 'admin' ? (
                        adminTab === 'code' ? (
                          <>
                            <KeyRound className="h-4 w-4" />
                            <span>
                              {submitting
                                ? 'Verifying Code...'
                                : 'Verify Code & Open Admin Workspace'}
                            </span>
                          </>
                        ) : adminTab === 'request' ? (
                          <>
                            <ShieldCheck className="h-4 w-4" />
                            <span>
                              {submitting ? 'Sending Request...' : 'Submit Access Request'}
                            </span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4" />
                            <span>
                              {submitting
                                ? 'Verifying...'
                                : needsAdminClaim
                                  ? 'Save Passcode & Open Admin'
                                  : 'Open Admin Workspace'}
                            </span>
                          </>
                        )
                      ) : (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                        </>
                      )}
                    </button>

                    {mode === 'admin' && adminTab === 'request' && (
                      <a
                        href={mailtoTeamHref}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Mail className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Mail Team ({headAdminEmail})</span>
                      </a>
                    )}
                  </form>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs dark:border-zinc-800">
                  {mode === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-medium text-teal-700 hover:underline dark:text-teal-400"
                    >
                      Back to user sign in
                    </button>
                  ) : (
                    <>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Private per-account SQLite &amp; cloud store
                      </span>
                      <button
                        type="button"
                        onClick={() => switchMode('admin')}
                        className="inline-flex items-center gap-1 font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 whitespace-nowrap"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Admin Access</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Numbered Core Benefits */}
        <section
          id="benefits"
          className="border-b border-zinc-200/80 bg-white py-14 dark:border-zinc-800/80 dark:bg-zinc-900/35"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium tracking-wide text-teal-700 dark:text-teal-400">
                Core Capabilities
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50 [text-wrap:balance]">
                One self-reliant studio for answers, code, websites, and specialists.
              </h2>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {CORE_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <article
                    key={benefit.num}
                    className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-stone-50/70 p-6 transition-colors hover:border-teal-600/40 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-500/40"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums dark:text-teal-400">
                          {benefit.num}
                        </span>
                        <Icon className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                      </div>
                      <h3 className="mt-4 font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                        {benefit.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {benefit.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Transparent Subscription Tiers ($0 / $1 / $4) */}
        <section
          id="pricing"
          className="border-b border-zinc-200/80 py-14 dark:border-zinc-800/80"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium tracking-wide text-teal-700 dark:text-teal-400">
                Transparent Plans
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50 [text-wrap:balance]">
                Free unlimited chat ($0), Pro ($1/mo), or Max ($4/mo).
              </h2>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-3">
              {KESTREL_SUBSCRIPTION_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                    plan.recommended
                      ? 'border-teal-600 bg-white dark:border-teal-500 dark:bg-zinc-900'
                      : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                        {plan.name}
                      </span>
                      <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                        {plan.recommended
                          ? 'Recommended'
                          : `${plan.maxDailyTasks} briefs / day`}
                      </span>
                    </div>

                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
                        ${plan.priceMonthlyUsd}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        / month
                      </span>
                    </div>

                    <p className="mt-2 text-xs font-medium text-teal-700 dark:text-teal-400">
                      {plan.tagline}
                    </p>

                    <ul className="mt-5 space-y-2.5 border-t border-zinc-200 pt-4 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-2">
                    {plan.id === 'free' && onFreeChat ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleFreeChatClick}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <span>Open Free Plan ($0)</span>
                      </button>
                    ) : (
                      <a
                        href="#auth-card"
                        onClick={() => switchMode('register')}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                          plan.id === 'pro'
                            ? 'bg-teal-700 text-white hover:bg-teal-600'
                            : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
                        }`}
                      >
                        <span>
                          Choose {plan.name} (${plan.priceMonthlyUsd}/mo)
                        </span>
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture Band */}
        <section id="architecture" className="py-14">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-medium tracking-wide text-teal-700 dark:text-teal-400">
                Pipeline Design
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 [text-wrap:balance]">
                Built for deep reading, synthesis, and lasting memory.
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Every workspace centers on your personal Knowledge Library, pulling verified facts,
                clipped articles, and Memory Notes directly into Assistant Chat and Study Decks.
              </p>
              <div className="pt-2">
                <a
                  href="#auth-card"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  <span>Sign in or launch Guest Workspace</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <BrainCircuit className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h3 className="mt-3 font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  01. Memory &amp; Language
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Detects Hindi, Hinglish, and English automatically and recalls your saved facts across threads.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <Globe className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h3 className="mt-3 font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  02. Code &amp; Site Builder
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Routes website prompts into interactive HTML5 previews and formats code cleanly across lines.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h3 className="mt-3 font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  03. Offline &amp; Safety Gate
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Full offline runtime mirrors workspace endpoints while gating destructive operations for approval.
                </p>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-10 max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-zinc-200 bg-white p-6 sm:grid-cols-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">Library &amp; Reader</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Markdown notes, file uploads, SSRF-safe web clipping, and automatic re-indexing inside a comfortable reading drawer.
                </p>
              </div>
              <div>
                <div className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">Cited Synthesis &amp; Gaps</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Ask across every saved document and verified fact with numbered citations, source comparisons, and gap audits.
                </p>
              </div>
              <div>
                <div className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">Graph &amp; Active Recall</div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Explore topic connections visually and turn any note into interactive flip flashcards with mastery tracking.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-white py-6 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6 lg:px-8 dark:text-zinc-400">
          <span>Kestrel Personal AI — Bilingual Assistant, Code Studio &amp; Website Builder</span>
          <div className="flex items-center gap-4">
            <a href="#top" className="hover:text-zinc-900 dark:hover:text-zinc-100">
              Top
            </a>
            <a href="#pricing" className="hover:text-zinc-900 dark:hover:text-zinc-100">
              Plans
            </a>
            <a
              href="#auth-card"
              onClick={() => switchMode('admin')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Admin Access
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
