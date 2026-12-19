import type { WorkspaceView } from '../types/assistant';

export const VIEW_PATHS: Record<WorkspaceView, string> = {
  chat: '/chat',
  agents: '/agents',
  tasks: '/tasks',
  knowledge: '/knowledge',
  models: '/models',
  projects: '/projects',
  activity: '/activity',
  memory: '/memory',
  audits: '/audits',
  greetings: '/greetings',
  studio: '/studio',
  settings: '/settings',
};

export const AUTH_PATH = '/auth';

export function pathForView(
  view: WorkspaceView,
  conversationId?: string,
): string {
  if (view === 'chat' && conversationId && conversationId.trim()) {
    return `/chat/${encodeURIComponent(conversationId.trim())}`;
  }
  return VIEW_PATHS[view];
}

export function resolveViewFromPathname(
  pathname: string,
  isAdmin: boolean,
): WorkspaceView {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/agents') return 'agents';
  if (normalized === '/tasks') return 'tasks';
  if (normalized === '/knowledge') return 'knowledge';
  if (normalized === '/models') return 'models';
  if (normalized === '/projects') return 'projects';
  if (normalized === '/activity') return 'activity';
  if (normalized === '/memory') return 'memory';
  if (normalized === '/settings') return 'settings';
  if (normalized === '/studio' || normalized === '/video') return 'studio';
  if (normalized === '/audits') return isAdmin ? 'audits' : 'chat';
  if (normalized === '/greetings') return isAdmin ? 'greetings' : 'chat';
  return 'chat';
}

export function extractConversationIdFromPathname(
  pathname: string,
): string | null {
  const match = pathname.match(/^\/chat\/([^/]+)\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function normalizeLegacyPathnameToHash(
  pathname: string,
  hash: string,
): string | null {
  if (hash && hash.length > 1) return null;
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  if (
    trimmed === '/chat' ||
    /^\/chat\/[^/]+$/i.test(trimmed) ||
    trimmed === '/agents' ||
    trimmed === '/tasks' ||
    trimmed === '/knowledge' ||
    trimmed === '/models' ||
    trimmed === '/projects' ||
    trimmed === '/activity' ||
    trimmed === '/memory' ||
    trimmed === '/audits' ||
    trimmed === '/greetings' ||
    trimmed === '/settings' ||
    trimmed === '/auth' ||
    trimmed === '/login'
  ) {
    return `/#${trimmed === '/login' ? '/auth' : trimmed}`;
  }
  return null;
}
