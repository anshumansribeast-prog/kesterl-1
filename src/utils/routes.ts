import type { WorkspaceView } from '../types/assistant';

export const VIEW_PATHS: Record<WorkspaceView, string> = {
  chat: '/chat',
  projects: '/projects',
  memory: '/memory',
  audits: '/audits',
  greetings: '/greetings',
  lab: '/lab',
  studio: '/studio',
  settings: '/settings',
  backend: '/backend',
  control: '/control',
  timeMachine: '/time-machine',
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
  if (normalized === '/' || normalized === '/chat' || normalized.startsWith('/chat/')) {
    return 'chat';
  }
  if (normalized === '/backend' || normalized === '/api') return isAdmin ? 'backend' : 'chat';
  if (normalized === '/projects') return 'projects';
  if (normalized === '/memory') return 'memory';
  if (normalized === '/settings') return 'settings';
  if (normalized === '/control' || normalized === '/control-centre') return isAdmin ? 'control' : 'chat';
  if (normalized === '/time-machine' || normalized === '/timeline') return 'timeMachine';
  if (normalized === '/studio' || normalized === '/video') return 'studio';
  if (normalized === '/audits') return isAdmin ? 'audits' : 'chat';
  if (normalized === '/greetings') return isAdmin ? 'greetings' : 'chat';
  if (normalized === '/lab') return isAdmin ? 'lab' : 'chat';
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
    trimmed === '/projects' ||
    trimmed === '/memory' ||
    trimmed === '/audits' ||
    trimmed === '/greetings' ||
    trimmed === '/lab' ||
    trimmed === '/studio' ||
    trimmed === '/settings' ||
    trimmed === '/control' ||
    trimmed === '/control-centre' ||
    trimmed === '/time-machine' ||
    trimmed === '/timeline' ||
    trimmed === '/backend' ||
    trimmed === '/api' ||
    trimmed === '/auth' ||
    trimmed === '/login'
  ) {
    return `/#${trimmed === '/login' ? '/auth' : trimmed}`;
  }
  return null;
}
