import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowUpRight,
  Film,
  FlaskConical,
  FolderGit2,
  Globe,
  KeyRound,
  LogOut,
  MessageSquare,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radar,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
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
import {
  groupConversationsByDate,
  searchConversationsWithSnippets,
  splitHighlightSegments,
  type ConversationSearchMatch,
} from '../utils/conversationGroups';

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
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const SIDEBAR_COLLAPSE_KEY = 'vesper_sidebar_collapsed_v1';

/**
 * Geometric Vesper prism mark — precision V-nexus symbolizing intelligence,
 * connected knowledge, and calm clarity. Uses useId() so multiple visible/hidden
 * instances on the page never collide on SVG gradient IDs.
 */
export function VesperMark({
  className = 'h-7 w-7',
  primaryColor,
  highlightColor,
  secondaryColor,
}: {
  className?: string;
  primaryColor?: string;
  highlightColor?: string;
  secondaryColor?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `vesperMarkBg-${uid}`;
  const strokeId = `vesperMarkStroke-${uid}`;
  const stopHighlight = highlightColor ?? 'var(--vesper-highlight, #B9A2FF)';
  const stopPrimary = primaryColor ?? 'var(--vesper-accent, #8B5CF6)';
  const stopSecondary = secondaryColor ?? 'var(--vesper-accent-cyan, #22D3EE)';
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#171D33" />
          <stop offset="100%" stopColor="#090B12" />
        </linearGradient>
        <linearGradient id={strokeId} x1="7" y1="8" x2="29" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={stopHighlight} />
          <stop offset="52%" stopColor={stopPrimary} />
          <stop offset="100%" stopColor={stopSecondary} />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="9.25"
        stroke={`url(#${strokeId})`}
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path
        d="M9.5 11.5L18 26.5L26.5 11.5"
        stroke={`url(#${strokeId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 11.5L18 18.8L22 11.5"
        stroke="#F5F7FF"
        strokeOpacity="0.9"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="26.5" r="2" fill={stopSecondary} />
      <circle cx="18" cy="11" r="1.4" fill={stopHighlight} />
    </svg>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = splitHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, i) =>
        seg.highlight ? (
          <mark
            key={i}
            className="rounded-xs bg-[#8B5CF6]/25 px-0.5 text-[#5B21B6] dark:bg-[#8B5CF6]/35 dark:text-[#F5F7FF]"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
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
  adminCount,
  memoryNoteCount = 0,
  projectCount = 0,
  mobileOpen,
  onCloseMobile,
  collapsed: controlledCollapsed,
  onToggleCollapse,
}: SidebarProps) {
  const isAdmin = user.role === 'admin';
  const [signOutMenuOpen, setSignOutMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusSearchOnExpand, setFocusSearchOnExpand] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [internalCollapsed, setInternalCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const isCollapsed =
    typeof controlledCollapsed === 'boolean' ? controlledCollapsed : internalCollapsed;

  const handleToggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
      return;
    }
    setInternalCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isCollapsed && focusSearchOnExpand) {
      searchInputRef.current?.focus();
      setFocusSearchOnExpand(false);
    }
  }, [isCollapsed, focusSearchOnExpand]);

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
          { id: 'control' as WorkspaceView, label: 'Control Centre', icon: Radar },
          { id: 'lab' as WorkspaceView, label: 'Intelligence Lab', icon: FlaskConical },
          { id: 'greetings' as WorkspaceView, label: 'Training & Facts', icon: Sparkles },
          { id: 'audits' as WorkspaceView, label: 'Website Audits', icon: Globe },
          { id: 'backend' as WorkspaceView, label: 'Backend Console', icon: Terminal, meta: 'v1' },
        ]
      : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const trimmedQuery = searchQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  const searchMatches = useMemo(
    () => searchConversationsWithSnippets(conversations, searchQuery),
    [conversations, searchQuery],
  );

  const groupedConversations = useMemo(
    () => groupConversationsByDate(conversations),
    [conversations],
  );

  const renderConversationRow = (
    conv: Conversation,
    searchMeta?: ConversationSearchMatch,
  ) => {
    const isCurrent = activeView === 'chat' && conv.id === activeConversationId;
    return (
      <li
        key={conv.id}
        className={`group flex items-start justify-between rounded-xl transition-colors ${
          isCurrent
            ? 'bg-[#8B5CF6]/12 dark:bg-[#192035]'
            : 'hover:bg-[#D8E0EE]/55 dark:hover:bg-[#161C2E]'
        }`}
      >
        <NavLink
          to={pathForView('chat', conv.id)}
          onClick={() => {
            onSelectConversation(conv.id);
            onCloseMobile();
          }}
          className={`min-w-0 flex-1 px-2.5 py-2 text-left transition-colors ${
            isCurrent
              ? 'font-medium text-[#0F172A] dark:text-[#F5F7FF]'
              : 'text-[#526079] group-hover:text-[#0F172A] dark:text-[#929AAF] dark:group-hover:text-[#F5F7FF]'
          }`}
        >
          <div className="truncate text-[13px]">
            {isSearching ? (
              <HighlightedText text={conv.title} query={trimmedQuery} />
            ) : (
              conv.title
            )}
          </div>
          {searchMeta?.snippet && (
            <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#6B7A96] dark:text-[#929AAF]/80">
              {searchMeta.snippetRole === 'user' ? 'You: ' : 'Vesper: '}
              <HighlightedText text={searchMeta.snippet} query={trimmedQuery} />
            </div>
          )}
        </NavLink>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteConversation(conv.id);
          }}
          aria-label={`Delete conversation '${conv.title}'`}
          className="mt-1.5 mr-1 shrink-0 rounded-lg p-1.5 text-[#526079] opacity-0 transition-all hover:bg-red-500/10 hover:text-red-500 focus:opacity-100 group-hover:opacity-100 dark:text-[#929AAF] dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </li>
    );
  };

  const renderSidebarContent = (compact: boolean) => (
    <aside
      aria-label="Workspace navigation"
      className={`flex h-full flex-col border-r border-[#D8E0EE] bg-[#EEF2F9] transition-[width] duration-200 ease-out dark:border-[#252D40] dark:bg-[#111522] ${
        compact ? 'w-[72px]' : 'w-[272px]'
      }`}
    >
      {/* Brand header */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-[#D8E0EE] dark:border-[#252D40] ${
          compact ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <VesperMark className="h-8 w-8 shrink-0" />
          {!compact && (
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-[0.14em] text-[#0F172A] dark:text-[#F5F7FF] whitespace-nowrap">
                VESPER
              </div>
            </div>
          )}
        </div>

        {!compact && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden rounded-lg p-1.5 text-[#526079] transition-colors hover:bg-[#D8E0EE]/70 hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#1A2136] dark:hover:text-[#F5F7FF] md:inline-flex"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-[#526079] transition-colors hover:bg-[#D8E0EE]/70 hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#1A2136] dark:hover:text-[#F5F7FF] md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Expand & quick search triggers when collapsed */}
      {compact && (
        <div className="hidden flex-col items-center gap-1 pt-2.5 md:flex">
          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="rounded-lg p-2 text-[#526079] transition-colors hover:bg-[#D8E0EE]/70 hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#1A2136] dark:hover:text-[#F5F7FF]"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Gradient New Chat button */}
      <div className={compact ? 'px-2.5 pt-3 pb-2' : 'px-3 pt-3 pb-2'}>
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          title="New chat"
          aria-label="New chat"
          className={`vesper-gradient-btn flex w-full items-center justify-center rounded-xl text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] whitespace-nowrap ${
            compact ? 'h-10 px-0' : 'gap-2 px-4 py-2.5'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" />
          {!compact && <span>New chat</span>}
        </button>
      </div>

      {/* Collapsed quick search icon */}
      {compact && (
        <div className="hidden justify-center pb-2 md:flex">
          <button
            type="button"
            onClick={() => {
              setFocusSearchOnExpand(true);
              handleToggleCollapse();
            }}
            aria-label="Search chat history"
            title="Search chat history"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D8E0EE] bg-white/80 text-[#526079] transition-colors hover:border-[#8B5CF6]/50 hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#090B12]/70 dark:text-[#929AAF] dark:hover:text-[#B9A2FF]"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation items */}
      <nav
        className={`space-y-0.5 ${compact ? 'px-2.5 pt-1' : 'px-2.5 pt-1'}`}
        aria-label="Workspace sections"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <NavLink
              key={item.id}
              to={pathForView(item.id)}
              title={compact ? item.label : undefined}
              onClick={() => {
                onSelectView?.(item.id);
                onCloseMobile();
              }}
              className={`group flex w-full items-center rounded-xl transition-all duration-150 ${
                compact ? 'justify-center px-0 py-2.5' : 'justify-between px-3 py-2'
              } text-sm ${
                isActive
                  ? 'bg-[#8B5CF6]/14 font-medium text-[#6D28D9] dark:bg-[#8B5CF6]/18 dark:text-[#F5F7FF]'
                  : 'text-[#526079] hover:bg-[#D8E0EE]/60 hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#7C3AED] dark:text-[#B9A2FF]'
                      : 'text-[#526079] group-hover:text-[#0F172A] dark:text-[#929AAF] dark:group-hover:text-[#F5F7FF]'
                  }`}
                />
                {!compact && <span className="truncate">{item.label}</span>}
              </span>
              {!compact && item.meta && (
                <span className="font-mono text-[11px] text-[#526079] dark:text-[#929AAF] tabular-nums">
                  {item.meta}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Chat History section with keyword search filter anchored at top */}
      {!compact ? (
        <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-[#D8E0EE]/70 pt-3 dark:border-[#252D40]/70">
          <div className="px-3 pb-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
              <span className="text-[11px] font-semibold tracking-wide text-[#526079] dark:text-[#929AAF]">
                Chat History
              </span>
              {isSearching && (
                <span
                  aria-live="polite"
                  className="font-mono text-[10px] text-[#7C3AED] tabular-nums dark:text-[#B9A2FF]"
                >
                  {searchMatches.length} {searchMatches.length === 1 ? 'match' : 'matches'}
                </span>
              )}
            </div>
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#526079] dark:text-[#929AAF]"
                aria-hidden="true"
              />
              <input
                ref={!mobileOpen ? searchInputRef : undefined}
                type="text"
                role="searchbox"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    e.stopPropagation();
                    setSearchQuery('');
                  }
                }}
                placeholder="Filter messages & chats..."
                aria-label="Filter chat history by keyword"
                className="w-full rounded-xl border border-[#D8E0EE] bg-white/85 py-1.5 pr-8 pl-8 text-xs text-[#0F172A] placeholder-[#6B7A96] transition-all focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20 dark:border-[#252D40] dark:bg-[#090B12]/75 dark:text-[#F5F7FF] dark:placeholder-[#929AAF]/70"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear chat history filter"
                  className="absolute right-1.5 rounded-md p-1 text-[#526079] transition-colors hover:bg-[#D8E0EE]/60 hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#1A2136] dark:hover:text-[#F5F7FF]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 pb-3">
            {isSearching ? (
              searchMatches.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[#6B7A96] dark:text-[#929AAF]/80">
                  <p>No chats or messages matching &ldquo;{trimmedQuery}&rdquo;</p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-2 font-medium text-[#7C3AED] hover:underline dark:text-[#B9A2FF]"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <section aria-label="Search results">
                  <ul className="space-y-1">
                    {searchMatches.map((match) =>
                      renderConversationRow(match.conversation, match),
                    )}
                  </ul>
                </section>
              )
            ) : groupedConversations.length === 0 ? (
              <div className="px-2.5 py-6 text-center text-xs text-[#6B7A96] dark:text-[#929AAF]/75">
                No conversations yet
              </div>
            ) : (
              <div className="space-y-4">
                {groupedConversations.map((group) => (
                  <section key={group.label} aria-label={group.label}>
                    <h3 className="px-2.5 pb-1.5 text-[11px] font-medium text-[#6B7A96] dark:text-[#929AAF]/80">
                      {group.label}
                    </h3>
                    <ul className="space-y-0.5">
                      {group.items.map((conv) => renderConversationRow(conv))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Plan footer */}
      {!compact && (
        <div className="px-3 pb-2.5">
          <div className="rounded-xl border border-[#D8E0EE] bg-white/80 p-3 text-xs dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 truncate font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                {currentPlanName} Plan{' '}
                <span className="font-mono text-[11px] text-[#526079] dark:text-[#929AAF] tabular-nums">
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
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#8B5CF6]/15 px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#8B5CF6]/25 dark:bg-[#8B5CF6]/20 dark:text-[#B9A2FF] dark:hover:bg-[#8B5CF6]/30 whitespace-nowrap"
                >
                  <span>{currentPlanId === 'free' && !isAdmin ? 'Upgrade' : 'Plans'}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User profile & account menu */}
      <div className="relative border-t border-[#D8E0EE] px-3 py-3 dark:border-[#252D40]">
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
              className={`animate-vesper-in absolute bottom-full z-40 mb-2 overflow-hidden rounded-xl border border-[#D8E0EE] bg-white p-1.5 shadow-2xl dark:border-[#252D40] dark:bg-[#101525] ${
                compact ? 'left-2 w-56' : 'right-3 left-3'
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSignOutMenuOpen(false);
                  onCloseMobile();
                  onOpenAdminAccess(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#EEF2F9] dark:text-[#F5F7FF] dark:hover:bg-[#1A2136]"
              >
                <span className="flex items-center gap-2">
                  {isAdmin ? (
                    <Users className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  )}
                  <span>
                    {isAdmin
                      ? 'Grant Admin & Team'
                      : 'Request / Unlock Admin Access'}
                  </span>
                </span>
                {isAdmin && typeof adminCount === 'number' && (
                  <span className="font-mono text-[10px] font-semibold text-[#B9A2FF] tabular-nums">
                    {adminCount}
                  </span>
                )}
              </button>

              <div className="my-1 h-px bg-[#D8E0EE] dark:bg-[#252D40]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSignOutMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>
                  {user.isGuest ? 'Sign in / Exit Guest' : 'Confirm Sign Out'}
                </span>
              </button>
            </div>
          </>
        )}

        {compact ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setSignOutMenuOpen((open) => !open)}
              aria-label="Account and sign out options"
              title={`${user.name} — Account options`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D8E0EE] bg-white text-[#0F172A] transition-colors hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
            >
              {isAdmin ? (
                <ShieldCheck className="h-4 w-4 text-[#B9A2FF]" />
              ) : (
                <User className="h-4 w-4 text-[#22D3EE]" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D8E0EE] bg-white text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]">
                {isAdmin ? (
                  <ShieldCheck className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
                ) : (
                  <User className="h-4 w-4 text-[#0891B2] dark:text-[#22D3EE]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  {user.name}
                </div>
                <div className="truncate text-[11px] text-[#526079] dark:text-[#929AAF]">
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
              className="rounded-lg p-1.5 text-[#526079] transition-colors hover:bg-[#D8E0EE]/70 hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#1A2136] dark:hover:text-[#F5F7FF]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-full shrink-0 md:block">
        {renderSidebarContent(isCollapsed)}
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#090B12]/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderSidebarContent(false)}</div>
        </div>
      )}
    </>
  );
}
