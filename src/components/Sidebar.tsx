import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bot,
  Brain,
  Cpu,
  CreditCard,
  FolderGit2,
  Globe,
  KeyRound,
  ListTodo,
  LogOut,
  MessageSquare,
  Network,
  Plus,
  Settings,
  ShieldAlert,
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
  adminCount?: number;
  memoryNoteCount?: number;
  projectCount?: number;
  greetingCount?: number;
  factCount?: number;
  pendingApprovalsCount?: number;
  activeAgentsCount?: number;
  isTrainingRunning?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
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
  adminCount,
  memoryNoteCount = 0,
  projectCount = 0,
  greetingCount = 0,
  factCount = 0,
  pendingApprovalsCount = 0,
  activeAgentsCount = 0,
  isTrainingRunning = false,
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
    runningDot?: boolean;
  }[] = [
    { id: 'chat', label: 'Assistant Chat', icon: MessageSquare },
    {
      id: 'agents',
      label: 'Agent Centre',
      icon: Bot,
      meta: activeAgentsCount > 0 ? String(activeAgentsCount) : '28+',
    },
    { id: 'tasks', label: 'Task Centre', icon: ListTodo },
    { id: 'knowledge', label: 'Knowledge Graph', icon: Network },
    { id: 'models', label: 'Model Centre', icon: Cpu },
    { id: 'projects', label: 'Projects', icon: FolderGit2 },
    {
      id: 'activity',
      label: 'Activity',
      icon: ShieldAlert,
      meta:
        pendingApprovalsCount > 0 ? String(pendingApprovalsCount) : undefined,
    },
    {
      id: 'memory',
      label: 'Memory Notes',
      icon: Brain,
      meta: String(memoryNoteCount),
    },
    ...(isAdmin
      ? [
          {
            id: 'audits' as const,
            label: 'Website Audits',
            icon: Globe,
            meta: String(projectCount),
          },
          {
            id: 'greetings' as const,
            label: 'Training & Facts',
            icon: Sparkles,
            meta: String(factCount > 0 ? factCount : greetingCount),
            runningDot: isTrainingRunning,
          },
        ]
      : []),
    { id: 'settings', label: 'Settings & Plans', icon: Settings },
  ];

  const content = (
    <aside
      aria-label="Workspace navigation"
      className="flex h-full w-64 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-4 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-700 text-xs font-bold text-white shadow-xs">
            K
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
            Kestrel
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-all hover:-translate-y-0.5 hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New Chat</span>
        </button>

        {onOpenPlansModal && (
          <button
            type="button"
            onClick={() => {
              onOpenPlansModal();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs transition-colors hover:border-teal-600/50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-teal-500/50 dark:hover:bg-zinc-800/70"
          >
            <span className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
              <CreditCard className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              <span>{currentPlanName} Plan</span>
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                ${currentPlanPriceUsd}/mo
              </span>
            </span>
            <span className="font-semibold text-teal-700 dark:text-teal-400">
              {currentPlanId === 'max' ? 'Active' : 'Upgrade'}
            </span>
          </button>
        )}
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
              className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-sm transition-all ${
                isActive
                  ? 'bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100'
              }`}
            >
              <span className="flex items-center gap-2.5 whitespace-nowrap">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-teal-700 dark:text-teal-400' : ''
                  }`}
                />
                <span>{item.label}</span>
                {item.runningDot && (
                  <span
                    aria-label="Training active"
                    className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"
                  />
                )}
              </span>
              {item.meta && (
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {item.meta}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-3">
        <div className="px-1.5 pb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Conversations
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
                    ? 'bg-zinc-100 dark:bg-zinc-800'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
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
                      ? 'font-medium text-zinc-900 dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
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
                  className="mr-1.5 rounded-lg p-1.5 text-zinc-400 opacity-0 transition-opacity hover:text-red-600 focus:opacity-100 group-hover:opacity-100 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="relative border-t border-zinc-200 px-3 py-3 dark:border-zinc-800">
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
              className="animate-kestrel-in absolute right-3 bottom-full left-3 z-40 mb-2 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSignOutMenuOpen(false);
                  onCloseMobile();
                  onOpenAdminAccess(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              >
                <span className="flex items-center gap-2">
                  {isAdmin ? (
                    <Users className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  )}
                  <span>
                    {isAdmin
                      ? 'Grant Admin & Team'
                      : 'Request / Unlock Admin Access'}
                  </span>
                </span>
                {isAdmin && typeof adminCount === 'number' && (
                  <span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 tabular-nums dark:text-teal-300">
                    {adminCount}
                  </span>
                )}
              </button>

              <div className="my-1 h-px bg-zinc-200 dark:bg-zinc-800" />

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
                  {user.isGuest ? 'Sign in / Exit Free Chat' : 'Confirm Sign Out'}
                </span>
              </button>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
              {isAdmin ? (
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              ) : (
                <User className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {user.name}
              </div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {isAdmin
                  ? `${user.isHeadAdmin ? 'Head Admin' : 'Granted Admin'}${
                      typeof adminCount === 'number' ? ` · ${adminCount} Admins` : ''
                    }`
                  : user.isGuest
                    ? 'Unlimited · No time limit'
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
            className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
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
            className="fixed inset-0 bg-zinc-950/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
