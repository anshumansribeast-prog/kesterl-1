import { CreditCard, Menu, Moon, Plus, Sun } from 'lucide-react';
import type { WorkspaceView } from './Sidebar';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  isAdmin: boolean;
  activeView: WorkspaceView;
  activeConversationTitle: string;
  currentPlanName?: string;
  currentPlanPriceUsd?: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenMobileMenu: () => void;
  onPrimaryAction: () => void;
  onOpenPlansModal?: () => void;
}

export function TopBar({
  isAdmin,
  activeView,
  activeConversationTitle,
  currentPlanName = 'Free',
  currentPlanPriceUsd = 0,
  darkMode,
  onToggleDarkMode,
  onOpenMobileMenu,
  onPrimaryAction,
  onOpenPlansModal,
}: TopBarProps) {
  const viewBreadcrumbs: Record<WorkspaceView, string> = {
    chat: `Chat / ${activeConversationTitle}`,
    agents: 'Agent Centre · 28+ Specialists',
    tasks: 'Task Centre · Execution DAG',
    knowledge: 'Knowledge Graph & Memory',
    models: 'Model Intelligence Router',
    projects: 'Projects & Technical Specs',
    activity: 'Activity & Approval Gate',
    memory: 'Memory Notes',
    audits: 'Website Audits',
    greetings: 'Training & Facts',
    settings: 'Settings & Subscription Plans',
  };

  const adminOnly = activeView === 'audits' || activeView === 'greetings';
  const effectiveView: WorkspaceView = adminOnly && !isAdmin ? 'chat' : activeView;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-900 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="truncate font-display text-sm font-semibold tracking-tight text-zinc-800 dark:text-zinc-100">
          {viewBreadcrumbs[effectiveView]}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onOpenPlansModal && (
          <button
            type="button"
            onClick={onOpenPlansModal}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:border-teal-600/50 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-teal-500/50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <CreditCard className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>
              {currentPlanName} · ${currentPlanPriceUsd}/mo
            </span>
          </button>
        )}

        <PWAInstallButton />

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          className="rounded-lg border border-zinc-200 p-2 text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {darkMode ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onPrimaryAction}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-all hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Chat</span>
        </button>
      </div>
    </header>
  );
}
