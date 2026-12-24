import { Menu, Moon, Plus, Sun } from 'lucide-react';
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
    chat: activeConversationTitle || 'New Chat',
    projects: 'Projects & Technical Specs',
    memory: 'Memory Notes',
    audits: 'Website Audits',
    greetings: 'Training & Facts',
    studio: 'Video Studio',
    settings: 'Settings',
  };

  const adminOnly = activeView === 'audits' || activeView === 'greetings';
  const effectiveView: WorkspaceView = adminOnly && !isAdmin ? 'chat' : activeView;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E6E3DA] bg-[#FAF9F5]/95 px-4 backdrop-blur-sm dark:border-[#3A3832] dark:bg-[#1A1917]/95 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-[#6E6B63] hover:bg-[#EAE7DD] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:bg-[#292824] dark:hover:text-[#F0EEE6] md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="truncate font-display text-sm font-medium tracking-tight text-[#1A1918] dark:text-[#F0EEE6]">
          {viewBreadcrumbs[effectiveView]}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <PWAInstallButton />

        {onOpenPlansModal && (
          <button
            type="button"
            onClick={onOpenPlansModal}
            aria-label={`Open Vesper plans (${currentPlanName} plan)`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#1A1918] transition-colors hover:border-[#D97757]/50 hover:text-[#D97757] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#F0EEE6] dark:hover:border-[#D97757]/60 whitespace-nowrap shrink-0"
          >
            <span>{currentPlanName}</span>
            <span className="text-[#6E6B63] dark:text-[#A39F95]" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-[#D97757] tabular-nums">
              {currentPlanPriceUsd > 0 ? `$${currentPlanPriceUsd}/mo` : '$0'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          className="rounded-lg border border-[#E6E3DA] bg-[#FFFFFF] p-2 text-[#6E6B63] transition-colors hover:bg-[#F3F1EA] hover:text-[#1A1918] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#A39F95] dark:hover:bg-[#3A3832] dark:hover:text-[#F0EEE6]"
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
          className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#C66242] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New chat</span>
        </button>
      </div>
    </header>
  );
}
