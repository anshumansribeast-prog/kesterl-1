export const USAGE_WINDOW_HOURS = 5;
export const USAGE_WINDOW_MS = USAGE_WINDOW_HOURS * 60 * 60 * 1000;

export function computeWindowResetAt(windowStart: string | number): string {
  const startMs = typeof windowStart === 'string' ? Date.parse(windowStart) : windowStart;
  const safeStart = Number.isFinite(startMs) ? startMs : Date.now();
  return new Date(safeStart + USAGE_WINDOW_MS).toISOString();
}

export function isWindowExpired(windowStart: string | number, nowMs: number = Date.now()): boolean {
  const startMs = typeof windowStart === 'string' ? Date.parse(windowStart) : windowStart;
  if (!Number.isFinite(startMs) || startMs <= 0) return true;
  return nowMs - startMs >= USAGE_WINDOW_MS;
}

export function formatRemainingCountdown(
  resetAtIso?: string | null,
  nowMs: number = Date.now(),
): string {
  if (!resetAtIso) {
    return `${String(USAGE_WINDOW_HOURS).padStart(2, '0')}:00:00`;
  }
  const targetMs = Date.parse(resetAtIso);
  if (!Number.isFinite(targetMs)) {
    return `${String(USAGE_WINDOW_HOURS).padStart(2, '0')}:00:00`;
  }
  const remainingMs = Math.max(0, targetMs - nowMs);
  if (remainingMs <= 0) {
    return '00:00:00';
  }
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}

export function formatHumanRemainingWindow(
  resetAtIso?: string | null,
  nowMs: number = Date.now(),
): string {
  if (!resetAtIso) return '5h 00m remaining';
  const targetMs = Date.parse(resetAtIso);
  if (!Number.isFinite(targetMs)) return '5h 00m remaining';
  const remainingMs = targetMs - nowMs;
  if (remainingMs <= 0) return 'Resetting now';
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m remaining`;
  return `${hours}h ${String(minutes).padStart(2, '0')}m remaining`;
}
