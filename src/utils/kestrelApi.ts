import { handleOfflineApiRequest } from '../offline/offlineRuntime.ts';

export function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Sends a Kestrel API request to the live server when online, and seamlessly
 * falls back to Kestrel's embedded local offline engine when the browser is
 * offline or the server host is unreachable.
 *
 * Never masks real HTTP validation/auth responses (400/401/403/404) returned
 * by a reachable server.
 */
export async function kestrelFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  if (isNavigatorOffline()) {
    return handleOfflineApiRequest(input, init);
  }

  try {
    return await fetch(input, init);
  } catch {
    return handleOfflineApiRequest(input, init);
  }
}
