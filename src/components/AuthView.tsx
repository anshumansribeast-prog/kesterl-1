import { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { AuthStatusResponse } from '../types/assistant';
import { PWAInstallButton } from './PWAInstallButton';

type AuthMode = 'login' | 'register' | 'admin';
type AdminAuthTab = 'passcode' | 'code' | 'request';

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
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [confirmAdminPasscode, setConfirmAdminPasscode] = useState('');
  const [specialCode, setSpecialCode] = useState('');
  const [accessReason, setAccessReason] = useState('');
  const [requestConfirmation, setRequestConfirmation] = useState<string | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const headAdminEmail =
    authStatus?.headAdminEmail || 'anshumansribeast@gmail.com';

  const needsAdminClaim =
    authStatus !== null &&
    !authStatus.adminConfiguredViaEnv &&
    !authStatus.adminClaimed;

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
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="flex h-14 items-center justify-between border-b border-zinc-200 bg-white px-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-700 text-xs font-bold text-white shadow-xs">
            K
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
            Kestrel
          </span>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="rounded-lg border border-zinc-200 p-2 text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="animate-kestrel-in w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 [text-wrap:balance]">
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
                  : 'Welcome to Kestrel'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {mode === 'register'
                ? 'Start a private workspace with saved conversations and persistent memory notes.'
                : mode === 'admin'
                  ? adminTab === 'code'
                    ? 'Enter your email, Special Code issued by the Head Admin, and password to open Admin Workspace.'
                    : adminTab === 'request'
                      ? `Submit a request and mail the Head Admin (${headAdminEmail}) for a Special Access Code.`
                      : needsAdminClaim
                        ? 'Create the owner passcode to unlock website project audits, greeting quotes, verified facts, and team controls.'
                        : 'Enter the Head Admin owner passcode or redeem an issued Special Code.'
                  : 'Sign in to continue your private conversations, or create a new account.'}
            </p>
          </div>

          {mode !== 'admin' && (onFreeChat || (authStatus?.firebaseEnabled && onGoogleSignIn)) && (
            <div className="mb-5 space-y-2.5">
              {onFreeChat && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleFreeChatClick}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-600/30 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-800 transition-colors hover:bg-teal-100 disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/60"
                >
                  <MessageSquare className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  <span>Start Free Chat (No Sign-In)</span>
                </button>
              )}

              {authStatus?.firebaseEnabled && onGoogleSignIn && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleClick}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
              className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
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
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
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
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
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
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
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
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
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
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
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
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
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
                      className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-teal-800 disabled:opacity-50"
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
                  Private per-account workspace
                </span>
                <button
                  type="button"
                  onClick={() => switchMode('admin')}
                  className="inline-flex items-center gap-1 font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Admin Access</span>
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
