import { Menu, Moon, PanelLeftOpen, Plus, Sun } from 'lucide-react';
import { VesperMark, type WorkspaceView } from './Sidebar';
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
  sidebarCollapsed?: boolean;
  onExpandSidebar?: () => void;
}

export function TopBar({
  isAdmin,
  activeView,
  activeConversationTitle,
  darkMode,
  onToggleDarkMode,
  onOpenMobileMenu,
  onPrimaryAction,
  sidebarCollapsed,
  onExpandSidebar,
}: TopBarProps) {
  const viewBreadcrumbs: Record<WorkspaceView, string> = {
    chat: activeConversationTitle || 'New Chat',
    projects: 'Projects & Technical Specs',
    memory: 'Memory Notes',
    audits: 'Website Audits',
    greetings: 'Training & Facts',
    lab: 'Vesper Intelligence Lab',
    studio: 'Video Studio',
    settings: 'Settings',
    backend: 'Backend & Developer API Console',
    control: 'Vesper Control Centre',
    timeMachine: 'Knowledge Time Machine',
  };

  const adminOnly =
    activeView === 'audits' ||
    activeView === 'greetings' ||
    activeView === 'lab' ||
    activeView === 'backend' ||
    activeView === 'control';
  const effectiveView: WorkspaceView = adminOnly && !isAdmin ? 'chat' : activeView;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#D8E0EE] bg-[#F6F8FC]/96 px-4 lg:bg-[#F6F8FC]/88 lg:backdrop-blur-md dark:border-[#252D40] dark:bg-[#090B12]/96 dark:lg:bg-[#090B12]/82 md:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-[#526079] transition-colors hover:bg-[#E2E8F4] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        {sidebarCollapsed && onExpandSidebar && (
          <button
            type="button"
            onClick={onExpandSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="hidden rounded-lg p-2 text-[#526079] transition-colors hover:bg-[#E2E8F4] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#171E30] dark:hover:text-[#F5F7FF] md:inline-flex"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        <div className="flex items-center gap-2 md:hidden">
          <VesperMark className="h-6 w-6 shrink-0" />
        </div>

        <h1 className="truncate font-display text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F5F7FF]">
          {viewBreadcrumbs[effectiveView]}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <PWAInstallButton />

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          className="rounded-xl border border-[#D8E0EE] bg-white p-2 text-[#526079] transition-colors hover:border-[#8B5CF6]/40 hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:border-[#8B5CF6]/50 dark:hover:text-[#F5F7FF]"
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
          className="vesper-gradient-btn hidden shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-all whitespace-nowrap sm:inline-flex"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New chat</span>
        </button>
      </div>
    </header>
  );
}
