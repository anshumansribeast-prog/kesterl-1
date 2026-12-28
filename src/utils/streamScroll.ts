export const AUTO_SCROLL_NEAR_BOTTOM_PX = 84;
export const AUTO_SCROLL_STORAGE_KEY = 'vesper_auto_scroll_lock_v1';

export interface ScrollViewportMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export interface AutoScrollDecision {
  nearBottom: boolean;
  userDetached: boolean;
  shouldFollow: boolean;
}

/**
 * Returns the remaining distance in pixels between the current viewport bottom
 * and the scrollable container's bottom edge.
 */
export function distanceFromBottom(metrics: ScrollViewportMetrics): number {
  const raw = metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight;
  return Number.isFinite(raw) ? Math.max(0, raw) : 0;
}

export function isNearBottom(
  metrics: ScrollViewportMetrics,
  thresholdPx = AUTO_SCROLL_NEAR_BOTTOM_PX,
): boolean {
  return distanceFromBottom(metrics) <= thresholdPx;
}

/**
 * Computes whether auto-scroll should remain attached after a user scroll event.
 * Scrolling up past the threshold detaches auto-scroll cleanly so reading is
 * never interrupted; returning near the bottom re-attaches automatically.
 */
export function resolveAutoScrollOnScroll(
  metrics: ScrollViewportMetrics,
  autoScrollLocked: boolean,
  thresholdPx = AUTO_SCROLL_NEAR_BOTTOM_PX,
): AutoScrollDecision {
  const nearBottom = isNearBottom(metrics, thresholdPx);
  const userDetached = !nearBottom;
  return {
    nearBottom,
    userDetached,
    shouldFollow: autoScrollLocked && nearBottom,
  };
}

export function shouldAutoFollowStream(params: {
  autoScrollLocked: boolean;
  userDetached: boolean;
}): boolean {
  return params.autoScrollLocked && !params.userDetached;
}

export function readAutoScrollLockPref(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(AUTO_SCROLL_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function writeAutoScrollLockPref(locked: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(AUTO_SCROLL_STORAGE_KEY, locked ? '1' : '0');
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}
