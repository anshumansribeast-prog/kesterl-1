import { handleOfflineApiRequest } from '../offline/offlineRuntime.ts';

export function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isApiRequestUrl(input: string): boolean {
  try {
    const parsed = new URL(input, 'https://kestrel.local');
    return parsed.pathname.startsWith('/api/');
  } catch {
    return input.startsWith('/api/');
  }
}

async function isHtmlResponse(res: Response): Promise<boolean> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (
    contentType.includes('application/json') ||
    contentType.includes('text/event-stream')
  ) {
    return false;
  }
  if (
    contentType.includes('text/html') ||
    contentType.includes('application/xhtml')
  ) {
    return true;
  }
  try {
    const sample = (await res.clone().text()).trimStart();
    return (
      sample.startsWith('<!') ||
      /^<html\b/i.test(sample) ||
      sample.startsWith('<')
    );
  } catch {
    return false;
  }
}

/**
 * Sends a Kestrel API request to the live server when online, and seamlessly
 * falls back to Kestrel's embedded local offline engine when the browser is
 * offline, the server host is unreachable, or a static/SPA host returns an
 * HTML page (e.g. `<!DOCTYPE html>`) for `/api/*` endpoints.
 *
 * Never masks real JSON validation/auth responses (400/401/403/404) returned
 * by a reachable Kestrel server.
 */
export async function kestrelFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  if (isNavigatorOffline()) {
    return handleOfflineApiRequest(input, init);
  }

  let res: Response;
  try {
    let fetchInit: RequestInit = init;
    if (isApiRequestUrl(input)) {
      const headers = new Headers(init.headers || {});
      if (!headers.has('X-Requested-With')) {
        headers.set('X-Requested-With', 'XMLHttpRequest');
      }
      fetchInit = {
        ...init,
        headers,
        credentials: init.credentials ?? 'include',
      };
    }
    res = await fetch(input, fetchInit);
  } catch {
    return handleOfflineApiRequest(input, init);
  }

  if (isApiRequestUrl(input) && (await isHtmlResponse(res))) {
    // Static hosts / SPA fallbacks (e.g., GitHub Pages, Jekyll, vite preview)
    // serve index.html or an HTML 404/405 page for /api/* routes.
    if (res.status === 200 || res.status === 404 || res.status === 405) {
      return handleOfflineApiRequest(input, init);
    }

    return new Response(
      JSON.stringify({
        error: `Kestrel backend returned an unexpected HTML response (HTTP ${res.status}). Please refresh or check that the server is running.`,
      }),
      {
        status: res.status >= 400 ? res.status : 502,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  return res;
}

export async function safeParseJsonResponse<
  T = Record<string, unknown>,
>(
  res: Response,
  fallbackError = 'Unexpected response format from Kestrel server.',
): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(fallbackError);
    }
    return {} as T;
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (trimmed.startsWith('<')) {
      throw new Error(
        `Server returned an HTML page instead of JSON (HTTP ${res.status}). Please ensure the Kestrel backend is running.`,
      );
    }
    throw new Error(fallbackError);
  }
}
