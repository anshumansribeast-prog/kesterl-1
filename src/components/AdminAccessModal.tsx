import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAccessOverview,
  AdminAccessRequest,
  AdminInviteSummary,
  AuthUser,
} from '../types/assistant';

interface AdminAccessModalProps {
  isOpen: boolean;
  openedFromSignOut: boolean;
  user: AuthUser;
  headAdminEmail: string;
  overview: AdminAccessOverview | null;
  userAccessRequest?: AdminAccessRequest;
  loadingOverview?: boolean;
  onClose: () => void;
  onSignOut: () => void;
  onSubmitAccessRequest: (reason: string) => Promise<void>;
  onRedeemAdminCode: (input: {
    email: string;
    specialCode: string;
    password: string;
  }) => Promise<void>;
  onGrantAdminInvite: (input: {
    email: string;
    name?: string;
    requestId?: string;
  }) => Promise<{ invite: AdminInviteSummary; specialCode: string }>;
  onRevokeAdmin: (input: { inviteId?: string; userId?: string }) => Promise<void>;
  onRefreshOverview: () => Promise<void>;
}

function buildRequestMailtoUrl(input: {
  headAdminEmail: string;
  requesterName: string;
  requesterEmail: string;
  reason: string;
}): string {
  const to = encodeURIComponent(input.headAdminEmail);
  const subject = encodeURIComponent(
    `Kestrel Admin Access Request - ${input.requesterName || input.requesterEmail}`,
  );
  const body = encodeURIComponent(
    [
      'Hello Head Admin,',
      '',
      'I would like to request Admin Workspace access on Kestrel AI.',
      `Name: ${input.requesterName || 'N/A'}`,
      `Email: ${input.requesterEmail}`,
      input.reason.trim() ? `Reason: ${input.reason.trim()}` : '',
      '',
      'Please send my Special Access Code once approved.',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

function buildSendCodeMailtoUrl(input: {
  targetEmail: string;
  targetName?: string;
  specialCode: string;
  headAdminEmail: string;
}): string {
  const to = encodeURIComponent(input.targetEmail);
  const subject = encodeURIComponent('Your Kestrel Admin Access Special Code');
  const body = encodeURIComponent(
    [
      `Hello${input.targetName ? ` ${input.targetName}` : ''},`,
      '',
      `You have been granted Admin Workspace access on Kestrel AI by ${input.headAdminEmail}.`,
      '',
      `Special Access Code: ${input.specialCode}`,
      '',
      'Steps to enter the Admin Workspace:',
      '1. Sign in to Kestrel -> open Sign out -> Request / Unlock Admin Access (or Auth -> Admin Access -> Special Code).',
      '2. Enter your email, this Special Code, and your account password.',
      '3. Your account will be counted in the Admin Workspace team.',
    ].join('\n'),
  );
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

export function AdminAccessModal({
  isOpen,
  openedFromSignOut,
  user,
  headAdminEmail,
  overview,
  userAccessRequest,
  loadingOverview = false,
  onClose,
  onSignOut,
  onSubmitAccessRequest,
  onRedeemAdminCode,
  onGrantAdminInvite,
  onRevokeAdmin,
  onRefreshOverview,
}: AdminAccessModalProps) {
  const isAdmin = user.role === 'admin';
  const isHeadAdmin = Boolean(user.isHeadAdmin);

  const [userTab, setUserTab] = useState<'request' | 'redeem'>('request');
  const [reason, setReason] = useState(
    userAccessRequest?.reason || 'Helping manage Kestrel workspace and data.',
  );
  const [requestSaved, setRequestSaved] = useState(false);

  const [redeemEmail, setRedeemEmail] = useState(user.email);
  const [specialCode, setSpecialCode] = useState('');
  const [password, setPassword] = useState('');

  const [grantEmail, setGrantEmail] = useState('');
  const [grantName, setGrantName] = useState('');
  const [issuedCodeBanner, setIssuedCodeBanner] = useState<{
    targetEmail: string;
    targetName?: string;
    specialCode: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRedeemEmail(user.email);
    setError(null);
    setRequestSaved(false);
  }, [isOpen, user.email]);

  useEffect(() => {
    if (isOpen && userAccessRequest?.reason) {
      setReason(userAccessRequest.reason);
    }
  }, [isOpen, userAccessRequest?.reason]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitAccessRequest(reason);
      setRequestSaved(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to send admin access request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onRedeemAdminCode({
        email: redeemEmail.trim(),
        specialCode: specialCode.trim(),
        password,
      });
      setSpecialCode('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not verify Special Access Code.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadAdmin) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await onGrantAdminInvite({
        email: grantEmail.trim(),
        name: grantName.trim() || undefined,
      });
      setIssuedCodeBanner({
        targetEmail: result.invite.targetEmail,
        targetName: result.invite.targetName,
        specialCode: result.specialCode,
      });
      setGrantEmail('');
      setGrantName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to grant access.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveRequest = async (reqItem: AdminAccessRequest) => {
    if (!isHeadAdmin) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await onGrantAdminInvite({
        email: reqItem.requesterEmail,
        name: reqItem.requesterName,
        requestId: reqItem.id,
      });
      setIssuedCodeBanner({
        targetEmail: result.invite.targetEmail,
        targetName: result.invite.targetName,
        specialCode: result.specialCode,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to approve access request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleRevoke = async (input: { inviteId?: string; userId?: string }) => {
    if (!isHeadAdmin) return;
    setError(null);
    setSubmitting(true);
    try {
      await onRevokeAdmin(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke access.');
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoTeamHref = buildRequestMailtoUrl({
    headAdminEmail,
    requesterName: user.name,
    requesterEmail: user.email,
    reason,
  });

  const pendingRequests =
    overview?.requests.filter((r) => r.status === 'pending') ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-access-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="admin-access-modal-title"
                className="font-display text-base font-semibold tracking-tight"
              >
                {isAdmin ? 'Admin Access & Team Roster' : 'Admin Workspace Access'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {isAdmin
                  ? isHeadAdmin
                    ? `Head Admin (${headAdminEmail})`
                    : `Granted Admin · Managed by ${headAdminEmail}`
                  : `Head Admin: ${headAdminEmail}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {!isAdmin ? (
            <>
              <div
                role="tablist"
                aria-label="Admin access options"
                className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={userTab === 'request'}
                  onClick={() => {
                    setUserTab('request');
                    setError(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    userTab === 'request'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  Request & Mail Team
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={userTab === 'redeem'}
                  onClick={() => {
                    setUserTab('redeem');
                    setError(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    userTab === 'redeem'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  Enter Special Code
                </button>
              </div>

              {userTab === 'request' ? (
                <form onSubmit={handleRequestSubmit} className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                    Request access from the Head Admin team (
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {headAdminEmail}
                    </span>
                    ). When approved, you will receive a one-time Special Code to unlock
                    the Admin Workspace with your password and be counted in the admin
                    team.
                  </div>

                  {userAccessRequest && (
                    <div className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800">
                      <span className="text-zinc-600 dark:text-zinc-300">
                        Current request status
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 font-medium capitalize ${
                          userAccessRequest.status === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : userAccessRequest.status === 'revoked'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {userAccessRequest.status}
                      </span>
                    </div>
                  )}

                  {requestSaved && (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                      Request sent to the Head Admin queue. You can also email the team
                      directly below.
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="modal-request-reason"
                      className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Access note for the Head Admin
                    </label>
                    <textarea
                      id="modal-request-reason"
                      rows={3}
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain why you need Admin Workspace access..."
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>
                        {submitting
                          ? 'Sending...'
                          : userAccessRequest
                            ? 'Update Request'
                            : 'Request Admin Access'}
                      </span>
                    </button>

                    <a
                      href={mailtoTeamHref}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Mail className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      <span>Mail Team</span>
                    </a>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRedeemSubmit} className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                    Already received your Special Code from{' '}
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {headAdminEmail}
                    </span>
                    ? Enter the Special Code and your password to activate Admin access
                    immediately.
                  </div>

                  <div>
                    <label
                      htmlFor="modal-redeem-email"
                      className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Account email
                    </label>
                    <input
                      id="modal-redeem-email"
                      type="email"
                      required
                      value={redeemEmail}
                      onChange={(e) => setRedeemEmail(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="modal-special-code"
                      className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Special Access Code
                    </label>
                    <input
                      id="modal-special-code"
                      type="text"
                      required
                      value={specialCode}
                      onChange={(e) => setSpecialCode(e.target.value.toUpperCase())}
                      placeholder="KST-XXXXX-XXXXX"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm tracking-wider text-zinc-900 uppercase placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="modal-redeem-password"
                      className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Account password
                    </label>
                    <input
                      id="modal-redeem-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password (min 8 chars)"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {submitting ? 'Verifying...' : 'Verify & Open Admin Workspace'}
                    </span>
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <Users className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Counted Admins</span>
                  </div>
                  <div
                    data-testid="counted-admins-value"
                    className="mt-1 text-lg font-semibold tabular-nums"
                  >
                    {overview?.totalAdminsCount ?? 1}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Pending Requests
                  </div>
                  <div className="mt-1 text-lg font-semibold tabular-nums">
                    {pendingRequests.length}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Active Tier
                  </div>
                  <div className="mt-1 text-sm font-semibold text-teal-700 dark:text-teal-400">
                    {isHeadAdmin ? 'Head Admin' : 'Granted'}
                  </div>
                </div>
              </div>

              {issuedCodeBanner && (
                <div className="rounded-xl border border-teal-600/40 bg-teal-500/10 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                        Special Code Issued for {issuedCodeBanner.targetEmail}
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                        Send this one-time Special Code to the user so they can enter it
                        with their password.
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <code
                      data-testid="issued-special-code"
                      className="rounded-md border border-teal-600/30 bg-white px-2.5 py-1.5 font-mono text-sm font-semibold tracking-wider text-zinc-900 dark:bg-zinc-950 dark:text-teal-300"
                    >
                      {issuedCodeBanner.specialCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(issuedCodeBanner.specialCode)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <a
                      href={buildSendCodeMailtoUrl({
                        targetEmail: issuedCodeBanner.targetEmail,
                        targetName: issuedCodeBanner.targetName,
                        specialCode: issuedCodeBanner.specialCode,
                        headAdminEmail,
                      })}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Email Code to User</span>
                    </a>
                  </div>
                </div>
              )}

              {isHeadAdmin ? (
                <form
                  onSubmit={handleGrantSubmit}
                  className="space-y-3 rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800"
                >
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Grant Admin Access by Email (Head Admin)
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      type="email"
                      required
                      value={grantEmail}
                      onChange={(e) => setGrantEmail(e.target.value)}
                      placeholder="teammate@example.com"
                      aria-label="Grant admin email"
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <input
                      type="text"
                      value={grantName}
                      onChange={(e) => setGrantName(e.target.value)}
                      placeholder="Full name (optional)"
                      aria-label="Grant admin name"
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Issue Special Access Code</span>
                  </button>
                </form>
              ) : (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  Only the Head Admin ({headAdminEmail}) can approve access requests or
                  issue/revoke Special Access Codes.
                </div>
              )}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Access Requests ({overview?.requests.length ?? 0})
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshOverview}
                    disabled={loadingOverview}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingOverview ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {!overview?.requests.length ? (
                  <p className="rounded-lg border border-zinc-200 px-3 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    No user requests submitted yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {overview.requests.map((reqItem) => (
                      <li
                        key={reqItem.id}
                        className="rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {reqItem.requesterName}
                            </span>{' '}
                            <span className="text-zinc-500 dark:text-zinc-400">
                              ({reqItem.requesterEmail})
                            </span>
                          </div>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                              reqItem.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : reqItem.status === 'revoked'
                                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {reqItem.status}
                          </span>
                        </div>
                        <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                          {reqItem.reason}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <a
                            href={`mailto:${encodeURIComponent(reqItem.requesterEmail)}?subject=${encodeURIComponent('Kestrel Admin Access Update')}`}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            <Mail className="h-3 w-3" />
                            <span>Mail User</span>
                          </a>
                          {isHeadAdmin && reqItem.status === 'pending' && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleApproveRequest(reqItem)}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>Approve & Issue Code</span>
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Counted Admin Team ({overview?.admins.length ?? 1})
                </div>
                <ul className="space-y-1.5">
                  {(overview?.admins ?? []).map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {entry.name}{' '}
                          <span className="font-normal text-zinc-500 dark:text-zinc-400">
                            · {entry.email}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {entry.tier === 'head'
                            ? 'Head Admin (Owner)'
                            : `Granted by ${entry.grantedByEmail || headAdminEmail}`}
                        </div>
                      </div>
                      {isHeadAdmin && entry.tier !== 'head' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleRevoke({ userId: entry.id })}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {(overview?.invites.filter((i) => i.status === 'pending').length ?? 0) >
                0 && (
                <div>
                  <div className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Pending Special Codes
                  </div>
                  <ul className="space-y-1.5">
                    {overview!.invites
                      .filter((inv) => inv.status === 'pending')
                      .map((inv) => (
                        <li
                          key={inv.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                        >
                          <div className="min-w-0">
                            <span className="font-medium">{inv.targetEmail}</span>{' '}
                            <code className="ml-1 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-zinc-800">
                              {inv.codePreview}
                            </code>
                          </div>
                          {isHeadAdmin && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleRevoke({ inviteId: inv.id })}
                              className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                            >
                              Revoke
                            </button>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-950">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {openedFromSignOut ? 'Back to Kestrel' : 'Close'}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out of Kestrel</span>
          </button>
        </div>
      </div>
    </div>
  );
}
