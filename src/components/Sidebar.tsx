import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowUpRight,
  Film,
  FolderGit2,
  Globe,
  KeyRound,
  LogOut,
  MessageSquare,
  NotebookPen,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  Conversation,
  SubscriptionTierId,
  UsageQuotaStatus,
  WorkspaceView,
} from '../types/assistant';
import { pathForView } from '../utils/routes';

export type { WorkspaceView };

interface SidebarProps {
  user: AuthUser;
  activeView: WorkspaceView;
  onSelectView?: (view: WorkspaceView) => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onSignOut: () => void;
  onOpenAdminAccess: (openedFromSignOut?: boolean) => void;
  onOpenPlansModal?: () => void;
  currentPlanId?: SubscriptionTierId;
  currentPlanName?: string;
  currentPlanPriceUsd?: number;
  usage?: UsageQuotaStatus;
  adminCount?: number;
  memoryNoteCount?: number;
  projectCount?: number;
  greetingCount?: number;
  factCount?: number;
  isTrainingRunning?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function VesperMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#D97757" />
      <path
        d="M18 7.5v21M9 12.75l18 10.5M27 12.75L9 23.25"
        stroke="#FAF9F5"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.2" fill="#D97757" stroke="#FAF9F5" strokeWidth="1.6" />
    </svg>
  );
}

export function Sidebar({
  user,
  activeView,
  onSelectView,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onSignOut,
  onOpenAdminAccess,
  onOpenPlansModal,
  currentPlanId = 'free',
  currentPlanName = 'Free',
  currentPlanPriceUsd = 0,
  usage,
  adminCount,
  memoryNoteCount = 0,
  projectCount = 0,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const isAdmin = user.role === 'admin';
  const [signOutMenuOpen, setSignOutMenuOpen] = useState(false);

  useEffect(() => {
    if (!signOutMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSignOutMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [signOutMenuOpen]);

  const navItems: {
    id: WorkspaceView;
    label: string;
    icon: typeof MessageSquare;
    meta?: string;
  }[] = [
    { id: 'chat', label: 'Assistant Chat', icon: MessageSquare },
    {
      id: 'memory',
      label: 'Memory Notes',
      icon: NotebookPen,
      meta: memoryNoteCount > 0 ? String(memoryNoteCount) : undefined,
    },
    {
      id: 'projects',
      label: 'Projects',
      icon: FolderGit2,
      meta: projectCount > 0 ? String(projectCount) : undefined,
    },
    { id: 'studio', label: 'Video Studio', icon: Film },
    ...(isAdmin
      ? [
          { id: 'greetings' as WorkspaceView, label: 'Training & Facts', icon: Sparkles },
          { id: 'audits' as WorkspaceView, label: 'Website Audits', icon: Globe },
        ]
      : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const isUnlimited = Boolean(usage?.unlimited || currentPlanId === 'max' || isAdmin);
  const messagesLimit = usage?.messagesLimit ?? (currentPlanId === 'pro' ? 250 : 15);
  const remainingMsgs = usage?.remainingMessages ?? messagesLimit;
  const imagesLimit = usage?.imagesLimit ?? (currentPlanId === 'pro' ? 40 : 2);
  const remainingImgs = usage?.remainingImages ?? imagesLimit;
  const msgFillPct =
    messagesLimit && messagesLimit > 0
      ? Math.max(4, Math.min(100, Math.round(((usage?.messagesUsed ?? 0) / messagesLimit) * 100)))
      : 0;

  const content = (
    <aside
      aria-label="Workspace navigation"
      className="flex h-full w-64 flex-col border-r border-[#E6E3DA] bg-[#F3F1EA] dark:border-[#3A3832] dark:bg-[#21201D]"
    >
      <div className="flex items-center justify-between border-b border-[#E6E3DA] px-4 py-4 dark:border-[#3A3832]">
        <div className="flex items-center gap-2.5">
          <VesperMark className="h-7 w-7 shrink-0" />
          <span className="font-display text-lg font-semibold tracking-tight text-[#1A1918] dark:text-[#F0EEE6] whitespace-nowrap">
            Vesper
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-[#6E6B63] hover:bg-[#EAE7DD] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6] md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D97757] px-4 py-2.5 text-sm font-medium text-white shadow-2xs transition-colors hover:bg-[#C66242] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757] whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>
      </div>

      <nav
        className="space-y-0.5 overflow-y-auto px-2.5"
        aria-label="Workspace sections"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <NavLink
              key={item.id}
              to={pathForView(item.id)}
              onClick={() => {
                onSelectView?.(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-sm transition-colors ${
                isActive
                  ? 'bg-[#EAE7DD] font-medium text-[#1A1918] dark:bg-[#292824] dark:text-[#F0EEE6]'
                  : 'text-[#6E6B63] hover:bg-[#EAE7DD]/60 hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824]/70 dark:hover:text-[#F0EEE6]'
              }`}
            >
              <span className="flex items-center gap-2.5 whitespace-nowrap">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#D97757]' : ''
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {item.meta && (
                <span className="font-mono text-xs text-[#6E6B63] dark:text-[#A39F95] tabular-nums">
                  {item.meta}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-3">
        <div className="px-1.5 pb-2 text-xs font-medium text-[#6E6B63] dark:text-[#A39F95]">
          Recents
        </div>
        <ul className="space-y-0.5">
          {conversations.map((conv) => {
            const isCurrent =
              activeView === 'chat' && conv.id === activeConversationId;
            return (
              <li
                key={conv.id}
                className={`group flex items-center justify-between rounded-xl transition-colors ${
                  isCurrent
                    ? 'bg-[#EAE7DD] dark:bg-[#292824]'
                    : 'hover:bg-[#EAE7DD]/55 dark:hover:bg-[#292824]/60'
                }`}
              >
                <NavLink
                  to={pathForView('chat', conv.id)}
                  onClick={() => {
                    onSelectConversation(conv.id);
                    onCloseMobile();
                  }}
                  className={`flex-1 truncate px-2.5 py-2 text-left text-sm ${
                    isCurrent
                      ? 'font-medium text-[#1A1918] dark:text-[#F0EEE6]'
                      : 'text-[#6E6B63] dark:text-[#A39F95]'
                  }`}
                >
                  {conv.title}
                </NavLink>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(conv.id);
                  }}
                  aria-label={`Delete conversation '${conv.title}'`}
                  className="mr-1.5 rounded-lg p-1.5 text-[#6E6B63] opacity-0 transition-opacity hover:text-red-600 focus:opacity-100 group-hover:opacity-100 dark:text-[#A39F95] dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Plan & Daily Quota Meter */}
      <div className="px-3 pb-2">
        <div className="rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3 text-xs dark:border-[#3A3832] dark:bg-[#292824]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 truncate font-medium text-[#1A1918] dark:text-[#F0EEE6]">
              {currentPlanName} Plan{' '}
              <span className="font-mono text-[11px] text-[#6E6B63] dark:text-[#A39F95] tabular-nums">
                {currentPlanPriceUsd > 0 ? `$${currentPlanPriceUsd}/mo` : '$0'}
              </span>
            </div>
            {onOpenPlansModal && (
              <button
                type="button"
                onClick={() => {
                  onOpenPlansModal();
                  onCloseMobile();
                }}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#D97757] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#C66242] whitespace-nowrap"
              >
                <span>{currentPlanId === 'free' && !isAdmin ? 'Upgrade' : 'Plans'}</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="mt-1.5 font-mono text-[11px] text-[#6E6B63] dark:text-[#A39F95] tabular-nums whitespace-nowrap">
            {isUnlimited
              ? 'Unlimited messages & images'
              : `${remainingMsgs}/${messagesLimit} msgs · ${remainingImgs}/${imagesLimit} imgs`}
          </div>
          {!isUnlimited && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E6E3DA] dark:bg-[#3A3832]">
              <div
                className="h-full rounded-full bg-[#D97757] transition-all duration-300"
                style={{ width: `${msgFillPct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="relative border-t border-[#E6E3DA] px-3 py-3 dark:border-[#3A3832]">
        {signOutMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setSignOutMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              role="menu"
              aria-label="Account and sign out options"
              className="animate-kestrel-in absolute right-3 bottom-full left-3 z-40 mb-2 overflow-hidden rounded-xl border border-[#E6E3DA] bg-[#FFFFFF] p-1.5 shadow-xl dark:border-[#3A3832] dark:bg-[#292824]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSignOutMenuOpen(false);
                  onCloseMobile();
                  onOpenAdminAccess(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F3F1EA] dark:text-[#F0EEE6] dark:hover:bg-[#3A3832]"
              >
                <span className="flex items-center gap-2">
                  {isAdmin ? (
                    <Users className="h-3.5 w-3.5 text-[#D97757]" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5 text-[#D97757]" />
                  )}
                  <span>
                    {isAdmin
                      ? 'Grant Admin & Team'
                      : 'Request / Unlock Admin Access'}
                  </span>
                </span>
                {isAdmin && typeof adminCount === 'number' && (
                  <span className="font-mono text-[10px] font-semibold text-[#D97757] tabular-nums">
                    {adminCount}
                  </span>
                )}
              </button>

              <div className="my-1 h-px bg-[#E6E3DA] dark:bg-[#3A3832]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSignOutMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>
                  {user.isGuest ? 'Sign in / Exit Guest' : 'Confirm Sign Out'}
                </span>
              </button>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAE7DD] text-[#1A1918] dark:bg-[#292824] dark:text-[#F0EEE6]">
              {isAdmin ? (
                <ShieldCheck className="h-4 w-4 text-[#D97757]" />
              ) : (
                <User className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                {user.name}
              </div>
              <div className="truncate text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                {isAdmin
                  ? `${user.isHeadAdmin ? 'Head Admin' : 'Granted Admin'}${
                      typeof adminCount === 'number' ? ` · ${adminCount} Admins` : ''
                    }`
                  : user.isGuest
                    ? 'Guest Workspace'
                    : user.email}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSignOutMenuOpen((open) => !open)}
            aria-label="Sign out"
            aria-expanded={signOutMenuOpen}
            aria-haspopup="menu"
            title="Sign out & Admin access options"
            className="rounded-lg p-1.5 text-[#6E6B63] transition-colors hover:bg-[#EAE7DD] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-full shrink-0 md:block">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
