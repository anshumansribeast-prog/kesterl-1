import { useState } from 'react';
import {
  ArrowRight,
  Brain,
  Check,
  Code2,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Languages,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { AuthStatusResponse } from '../types/assistant';
import { VESPER_VISIBLE_PLANS } from '../utils/subscriptionPlans';
import { PWAInstallButton } from './PWAInstallButton';
import { VesperMark } from './Sidebar';

type AuthMode = 'login' | 'register' | 'admin';
type AdminAuthTab = 'passcode' | 'code' | 'request';
type ShowcaseTab = 'image' | 'reasoning' | 'hindi' | 'code' | 'website';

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
    id: 'image',
    label: 'Vector Studio',
    caption:
      'Compose bespoke vector posters, geometric illustrations, architectural scenes, and SVG/PNG exports directly in chat.',
    prompt:
      '/imagine Futuristic obsidian observatory beneath an electric violet aurora sky, minimal geometric style',
    replyTitle: 'Vesper Vector Studio',
    replyBody:
      'Composes layered vector SVG artwork locally across 1:1, 16:9, 9:16, 4:3, and 3:4 ratios with instant zoom lightbox, SVG download, and 2K HD PNG export.',
    meta: 'Image Mode & /imagine · Vector SVG · 5 aspect ratios · 1K & 2K PNG',
  },
  {
    id: 'reasoning',
    label: 'Deep Think',
    caption:
      'Choose Fast, Balanced, or Deep Think reasoning effort tuned for debugging, mathematics, and system architecture.',
    prompt:
      'Compare optimistic locking vs serializable transactions for high-contention inventory checkouts.',
    replyTitle: 'Deep Reasoning Engine',
    replyBody:
      'Allocates extended reasoning budget on Pro with 24 turns of conversation memory, step-by-step trade-off tables, and production SQL/TypeScript fixes.',
    meta: 'Fast · Balanced · Deep Think · Up to 32-turn memory',
  },
  {
    id: 'hindi',
    label: 'Hindi & Bilingual',
    caption:
      'Fluent Devanagari Hindi, Hinglish, and English with persistent Memory Notes and live internet lookup.',
    prompt:
      'नमस्ते वेस्पर! मेरा नाम राहुल है और मैं React और TypeScript सीख रहा हूँ।',
    replyTitle: 'Vesper Bilingual Engine',
    replyBody:
      'नमस्ते राहुल! बहुत अच्छा लगा आपसे बात करके। मैंने आपके Memory Notes में सहेज लिया है कि आप React और TypeScript सीख रहे हैं — आगे आप हिंदी, Hinglish या English में कभी भी पूछ सकते हैं।',
    meta: 'Auto-detected: Hindi (hi) · Memory saved',
  },
  {
    id: 'code',
    label: 'Code Studio',
    caption:
      'Structured, multi-line TypeScript, Python, SQL, and React implementations ready to copy and run.',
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
    caption:
      'Turns natural prompts into self-contained HTML5, CSS Grid, and JavaScript inside a split live preview.',
    prompt:
      'Build a coffee shop website called Ember Roast with interactive reservation form.',
    replyTitle: 'Interactive Website Preview',
    replyBody:
      'Generates a full responsive landing page with semantic HTML5 sections, dark/light styling, menu grid, and interactive client-side reservation validation.',
    codeBlock: `<section class="hero-grid">
  <h1>Ember Roast</h1>
  <p>Single-origin pour-overs roasted daily in small batches.</p>
  <form id="reserve-form">...</form>
</section>`,
    meta: 'Split-Pane Live Preview · Exportable HTML/CSS/JS',
  },
];

const CORE_BENEFITS = [
  {
    num: '01.',
    title: 'Vector Image & Motion Studios',
    description:
      'Compose crisp vector SVG/PNG artwork via /imagine and build interactive animated motion storyboards with .webm export — no external API keys required.',
    icon: ImageIcon,
  },
  {
    num: '02.',
    title: 'Deep Think Reasoning',
    description:
      'Switch between Fast, Balanced, and Deep Think effort levels with up to 24 turns of persistent context on Pro for architecture and code reviews.',
    icon: Brain,
  },
  {
    num: '03.',
    title: 'Hindi, Hinglish & English',
    description:
      'Detects Devanagari Hindi, Hinglish, and English naturally across text chat, Memory Notes, and live web-grounded answers.',
    icon: Languages,
  },
  {
    num: '04.',
    title: 'Code & Live Site Previews',
    description:
      'Clean syntax-highlighted blocks with Markdown chat export alongside interactive HTML5 website previews directly in the workspace.',
    icon: Code2,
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
  const [activeShowcase, setActiveShowcase] = useState<ShowcaseTab>('image');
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
            accessReason.trim() || 'Requesting Vesper Admin Workspace access.',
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
        err instanceof Error ? err.message : 'Could not start Guest Workspace.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoTeamHref = `mailto:${encodeURIComponent(
    headAdminEmail,
  )}?subject=${encodeURIComponent(
    `Vesper Admin Access Request - ${name.trim() || email.trim() || 'User'}`,
  )}&body=${encodeURIComponent(
    [
      'Hello Head Admin,',
      '',
      'I would like to request Admin Workspace access on Vesper AI.',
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
    <div className="flex min-h-dvh flex-col bg-[#F6F8FC] text-[#0F172A] dark:bg-[#090B12] dark:text-[#F5F7FF]">
      <header className="sticky top-0 z-30 border-b border-[#D8E0EE] bg-[#F6F8FC]/96 lg:bg-[#F6F8FC]/90 lg:backdrop-blur-md dark:border-[#252D40] dark:bg-[#090B12]/96 dark:lg:bg-[#090B12]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <VesperMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-sm font-bold tracking-[0.2em] text-[#0F172A] dark:text-[#F5F7FF] whitespace-nowrap">
              VESPER
            </span>
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#526079] dark:text-[#929AAF]"
          >
            <a
              href="#showcase"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] dark:hover:text-[#F5F7FF]"
            >
              Studio
            </a>
            <a
              href="#benefits"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] dark:hover:text-[#F5F7FF]"
            >
              Capabilities
            </a>
            <a
              href="#pricing"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] dark:hover:text-[#F5F7FF]"
            >
              Plans
            </a>
            <a
              href="#architecture"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A] dark:hover:text-[#F5F7FF]"
            >
              Workflow
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="shrink-0 rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] p-2 text-[#526079] transition-colors hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:bg-[#252D40] dark:hover:text-[#F5F7FF]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {onFreeChat && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFreeChatClick}
                className="vesper-gradient-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold text-white transition-all disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Try Free Workspace</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="vesper-hero-canvas border-b border-[#D8E0EE] dark:border-[#252D40]">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-stretch lg:gap-10 lg:px-8 lg:py-14">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-7">
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-[0.14em] text-[#7C3AED] uppercase dark:text-[#22D3EE]">
                  VESPER AI · English, Hindi &amp; Hinglish · Offline Ready
                </p>
                <h1 className="vesper-gradient-text font-display text-3xl leading-[1.08] font-bold tracking-tight sm:text-5xl [text-wrap:balance]">
                  Think, write, code, and generate artwork in one intelligent workspace.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-[#526079] sm:text-lg dark:text-[#929AAF]">
                  Built independently with zero external LLM API keys. Converse in Hindi or English,
                  fetch live web answers with automatic failover, compose vector visuals, and ship
                  interactive HTML5 websites cleanly.
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#526079] dark:text-[#929AAF]">
                  <span>01. Free starter workspace ($0)</span>
                  <span aria-hidden="true">·</span>
                  <span>02. Live Web &amp; Vector Studio (/imagine)</span>
                  <span aria-hidden="true">·</span>
                  <span>03. Pro ($9/mo) with higher quotas &amp; HD exports</span>
                </div>
              </div>

              {/* Interactive Capability Switcher */}
              <div
                id="showcase"
                className="flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] shadow-sm transition-all dark:border-[#252D40] dark:bg-[#101525]"
              >
                <div className="border-b border-[#D8E0EE] bg-[#EEF2F9] px-4 py-3 dark:border-[#252D40] dark:bg-[#111522]">
                  <div
                    role="tablist"
                    aria-label="Vesper studio capabilities"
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
                              ? 'bg-[#8B5CF6] text-white shadow-xs'
                              : 'text-[#526079] hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#252D40] dark:hover:text-[#F5F7FF]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex-1 space-y-4 p-5">
                  <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                    {currentShowcase.caption}
                  </p>

                  <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 text-xs dark:border-[#252D40] dark:bg-[#111522]">
                    <div className="font-medium text-[#526079] dark:text-[#929AAF]">
                      Prompt
                    </div>
                    <p className="mt-1 font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                      {currentShowcase.prompt}
                    </p>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="font-semibold text-[#8B5CF6]">
                      {currentShowcase.replyTitle}
                    </div>
                    <p className="leading-relaxed text-[#0F172A] dark:text-[#F5F7FF]">
                      {currentShowcase.replyBody}
                    </p>
                    {currentShowcase.codeBlock && (
                      <pre className="overflow-x-auto rounded-xl border border-[#252D40] bg-[#0C101C] p-3.5 font-mono text-[11px] leading-relaxed text-[#F5F7FF]">
                        <code>{currentShowcase.codeBlock}</code>
                      </pre>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E0EE] bg-[#EEF2F9]/70 px-4 py-2.5 font-mono text-[11px] text-[#526079] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#929AAF]">
                  <span>{currentShowcase.meta}</span>
                  <a
                    href="#pricing"
                    className="font-sans font-semibold text-[#8B5CF6] hover:underline"
                  >
                    Compare Free &amp; Pro Plans →
                  </a>
                </div>
              </div>
            </div>

            {/* Right 5 cols: Auth Panel */}
            <div id="auth-card" className="lg:col-span-5 flex">
              <div className="animate-vesper-in flex w-full flex-col justify-between rounded-3xl border border-[#D8E0EE] bg-[#FFFFFF] p-6 shadow-[0_24px_60px_-28px_rgba(139,92,246,0.35)] transition-all dark:border-[#252D40] dark:bg-[#101525] sm:p-7">
                <div>
                  <div className="mb-5">
                    <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F5F7FF] [text-wrap:balance]">
                      {mode === 'register'
                        ? 'Create your Vesper account'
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
                    <p className="mt-1.5 text-sm leading-relaxed text-[#526079] dark:text-[#929AAF]">
                      {mode === 'register'
                        ? 'Save Memory Notes, project workspaces, subscription preferences, and conversation threads.'
                        : mode === 'admin'
                          ? adminTab === 'code'
                            ? 'Enter your email, Special Code issued by the Head Admin, and password.'
                            : adminTab === 'request'
                              ? `Submit a request and mail the Head Admin (${headAdminEmail}) for a Special Access Code.`
                              : needsAdminClaim
                                ? 'Create the owner passcode to unlock project audits, training controls, and team invites.'
                                : 'Enter the Head Admin owner passcode or redeem an issued Special Code.'
                          : 'Access your private history or launch a free Guest workspace with zero sign-in.'}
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
                            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-4 py-2.5 text-sm font-semibold text-[#8B5CF6] transition-all hover:-translate-y-0.5 hover:bg-[#8B5CF6]/18 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Sparkles className="h-4 w-4" />
                            <span>Continue as Guest (Free Tier)</span>
                          </button>
                        )}

                        {authStatus?.firebaseEnabled && onGoogleSignIn && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleGoogleClick}
                            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-4 py-2.5 text-sm font-medium text-[#0F172A] transition-all hover:-translate-y-0.5 hover:bg-[#EEF2F9] disabled:opacity-50 dark:border-[#252D40] dark:bg-[#111522] dark:text-[#F5F7FF] dark:hover:bg-[#252D40] whitespace-nowrap"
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

                        <div className="my-4 flex items-center gap-3 text-xs text-[#526079] dark:text-[#929AAF]">
                          <span className="h-px flex-1 bg-[#D8E0EE] dark:bg-[#252D40]" />
                          <span>or with email</span>
                          <span className="h-px flex-1 bg-[#D8E0EE] dark:bg-[#252D40]" />
                        </div>
                      </div>
                    )}

                  {mode !== 'admin' ? (
                    <div
                      role="tablist"
                      aria-label="Account access"
                      className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[#EEF2F9] p-1 dark:bg-[#111522]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'login'}
                        onClick={() => switchMode('login')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                          mode === 'login'
                            ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                            : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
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
                            ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                            : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
                        }`}
                      >
                        Create Account
                      </button>
                    </div>
                  ) : (
                    <div
                      role="tablist"
                      aria-label="Admin access method"
                      className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-[#EEF2F9] p-1 dark:bg-[#111522]"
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
                            ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                            : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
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
                            ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                            : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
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
                            ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                            : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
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
                          className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                          className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#526079]/60 focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                        />
                      </div>
                    )}

                    {mode !== 'admin' ? (
                      <>
                        <div>
                          <label
                            htmlFor="auth-email"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#526079]/60 focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="auth-password"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                              className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] py-2.5 pr-10 pl-3.5 text-sm text-[#0F172A] placeholder:text-[#526079]/60 focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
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
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="admin-special-code"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 font-mono text-sm tracking-wider text-[#0F172A] uppercase focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="admin-code-password"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>
                      </>
                    ) : adminTab === 'request' ? (
                      <>
                        <div>
                          <label
                            htmlFor="admin-request-email"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="admin-request-reason"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
                          >
                            Reason for Admin access
                          </label>
                          <textarea
                            id="admin-request-reason"
                            rows={3}
                            maxLength={500}
                            value={accessReason}
                            onChange={(e) => setAccessReason(e.target.value)}
                            placeholder="Share why you need Vesper Admin Workspace access..."
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="admin-passcode"
                            className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                            className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                          />
                        </div>

                        {needsAdminClaim && (
                          <div>
                            <label
                              htmlFor="admin-passcode-confirm"
                              className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]"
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
                              className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                            />
                          </div>
                        )}
                      </>
                    )}

                    {error && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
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
                      className="vesper-gradient-btn flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 disabled:opacity-50"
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
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-4 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#F5F7FF]"
                      >
                        <Mail className="h-3.5 w-3.5 text-[#8B5CF6]" />
                        <span>Mail Team ({headAdminEmail})</span>
                      </a>
                    )}
                  </form>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#D8E0EE] pt-4 text-xs dark:border-[#252D40]">
                  {mode === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-medium text-[#8B5CF6] hover:underline"
                    >
                      Back to user sign in
                    </button>
                  ) : (
                    <>
                      <span className="text-[#526079] dark:text-[#929AAF]">
                        Private per-account encrypted storage
                      </span>
                      <button
                        type="button"
                        onClick={() => switchMode('admin')}
                        className="inline-flex items-center gap-1 font-medium text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF] whitespace-nowrap"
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

        {/* Core Capabilities */}
        <section
          id="benefits"
          className="border-b border-[#D8E0EE] bg-[#EEF2F9]/65 py-14 dark:border-[#252D40] dark:bg-[#111522]/60"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium tracking-wide text-[#8B5CF6]">
                Core Capabilities
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F5F7FF] [text-wrap:balance]">
                One quiet studio for answers, imagery, code, and live previews.
              </h2>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {CORE_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <article
                    key={benefit.num}
                    className="flex flex-col justify-between rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-6 transition-colors hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#101525]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-[#8B5CF6] tabular-nums">
                          {benefit.num}
                        </span>
                        <Icon className="h-4 w-4 text-[#526079] dark:text-[#929AAF]" />
                      </div>
                      <h3 className="mt-4 font-display text-lg font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                        {benefit.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#526079] dark:text-[#929AAF]">
                        {benefit.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Subscription Tiers */}
        <section
          id="pricing"
          className="border-b border-[#D8E0EE] py-14 dark:border-[#252D40]"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium tracking-wide text-[#8B5CF6]">
                Transparent Plans
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F5F7FF] [text-wrap:balance]">
                Start free ($0) or unlock Pro ($9/mo).
              </h2>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-2">
              {VESPER_VISIBLE_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                    plan.recommended
                      ? 'border-[#8B5CF6] bg-[#FFFFFF] shadow-sm dark:bg-[#101525]'
                      : 'border-[#D8E0EE] bg-[#FFFFFF] dark:border-[#252D40] dark:bg-[#101525]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                        {plan.name}
                      </span>
                      <span className="font-mono text-[#526079] tabular-nums dark:text-[#929AAF]">
                        {plan.recommended
                          ? 'Recommended'
                          : plan.maxDailyMessages === null
                            ? 'Unlimited quota'
                            : `${plan.maxDailyMessages} msgs / 5h`}
                      </span>
                    </div>

                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-bold tracking-tight text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                        ${plan.priceMonthlyUsd}
                      </span>
                      <span className="text-xs text-[#526079] dark:text-[#929AAF]">
                        / month
                      </span>
                      {plan.priceAnnualUsd > 0 && (
                        <span className="ml-auto font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                          ${plan.priceAnnualUsd}/yr annual
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-xs font-medium text-[#8B5CF6]">
                      {plan.tagline}
                    </p>

                    <ul className="mt-5 space-y-2.5 border-t border-[#D8E0EE] pt-4 text-xs text-[#526079] dark:border-[#252D40] dark:text-[#929AAF]">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                          <span className="text-[#0F172A] dark:text-[#F5F7FF]">
                            {feat}
                          </span>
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
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#F5F7FF] dark:hover:bg-[#252D40]"
                      >
                        <span>Start Free Plan ($0)</span>
                      </button>
                    ) : (
                      <a
                        href="#auth-card"
                        onClick={() => switchMode('register')}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                          plan.id === 'pro'
                            ? 'bg-[#8B5CF6] text-white hover:bg-[#7C3AED]'
                            : 'bg-[#0F172A] text-[#F6F8FC] hover:bg-[#1A2136] dark:bg-[#F5F7FF] dark:text-[#090B12]'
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

        {/* Workflow Band */}
        <section id="architecture" className="py-14">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-medium tracking-wide text-[#8B5CF6]">
                Thoughtful Workflow
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F5F7FF] [text-wrap:balance]">
                Designed for clarity, sustained reasoning, and creative output.
              </h2>
              <p className="text-sm leading-relaxed text-[#526079] dark:text-[#929AAF]">
                Every session connects persistent Memory Notes, deep context windows, inline Image
                Studio generation, and secure billing inside one focused environment.
              </p>
              <div className="pt-2">
                <a
                  href="#auth-card"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#8B5CF6] hover:underline"
                >
                  <span>Sign in or launch Guest Workspace</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-5 dark:border-[#252D40] dark:bg-[#101525]">
                <Brain className="h-5 w-5 text-[#8B5CF6]" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  01. Memory &amp; Language
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#526079] dark:text-[#929AAF]">
                  Detects Hindi, Hinglish, and English automatically and recalls your personal notes across threads.
                </p>
              </div>
              <div className="rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-5 dark:border-[#252D40] dark:bg-[#101525]">
                <ImageIcon className="h-5 w-5 text-[#8B5CF6]" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  02. Image &amp; Site Studio
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#526079] dark:text-[#929AAF]">
                  Creates multi-ratio SVG/PNG visuals inline and compiles live HTML5 site previews side-by-side.
                </p>
              </div>
              <div className="rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-5 dark:border-[#252D40] dark:bg-[#101525]">
                <ShieldCheck className="h-5 w-5 text-[#8B5CF6]" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  03. Billing &amp; Offline Ready
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#526079] dark:text-[#929AAF]">
                  Tokenized Card, UPI &amp; Wallet billing with full offline fallback runtime for chat and artwork.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D8E0EE] bg-[#EEF2F9] py-6 dark:border-[#252D40] dark:bg-[#111522]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#526079] sm:flex-row sm:px-6 lg:px-8 dark:text-[#929AAF]">
          <span>Vesper Personal AI — Bilingual Reasoning, Image Studio &amp; Website Builder</span>
          <div className="flex items-center gap-4">
            <a href="#top" className="hover:text-[#0F172A] dark:hover:text-[#F5F7FF]">
              Top
            </a>
            <a href="#pricing" className="hover:text-[#0F172A] dark:hover:text-[#F5F7FF]">
              Plans
            </a>
            <a
              href="#auth-card"
              onClick={() => switchMode('admin')}
              className="hover:text-[#0F172A] dark:hover:text-[#F5F7FF]"
            >
              Admin Access
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
