export const PRIMARY_MODEL = 'gemini-helium';
export const FAST_LITE_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_COOLDOWN_MS = 45_000;
export const DAILY_QUOTA_COOLDOWN_MS = 60 * 60 * 1000;

export function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return String(parsed.error.message);
    }
  } catch {
    // Plain-text error
  }
  return raw;
}

export function isTransientError(err: unknown): boolean {
  const msg = extractReadableError(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('abort') ||
    msg.includes('econnreset')
  );
}

export function isDailyQuotaError(err: unknown): boolean {
  const msg = extractReadableError(err).toLowerCase();
  return (
    msg.includes('per day') ||
    msg.includes('free_tier_requests') ||
    (msg.includes('quota exceeded') && msg.includes('retry in'))
  );
}

export function isQuotaError(err: unknown): boolean {
  const msg = extractReadableError(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota')
  );
}

export function isTransientOrQuotaError(err: unknown): boolean {
  return isTransientError(err) || isQuotaError(err);
}

export function isModelCoolingDown(
  cooldownMap: ReadonlyMap<string, number>,
  model: string,
  nowMs: number = Date.now(),
): boolean {
  const until = cooldownMap.get(model);
  return typeof until === 'number' && until > nowMs;
}

export function recordModelCooldown(
  cooldownMap: Map<string, number>,
  model: string,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_COOLDOWN_MS,
): void {
  cooldownMap.set(model, nowMs + Math.max(1000, ttlMs));
}

export function clearModelCooldown(
  cooldownMap: Map<string, number>,
  model: string,
): void {
  cooldownMap.delete(model);
}

export function isAllModelsCoolingDown(
  cooldownMap: ReadonlyMap<string, number>,
  models: readonly string[],
  nowMs: number = Date.now(),
): boolean {
  if (models.length === 0) return false;
  return models.every((m) => isModelCoolingDown(cooldownMap, m, nowMs));
}

export function pickModelOrder(options: {
  preferredModel: string;
  secondaryModel?: string;
  cooldownMap: ReadonlyMap<string, number>;
  nowMs?: number;
}): string[] {
  const nowMs = options.nowMs ?? Date.now();
  const secondary =
    options.secondaryModel ??
    (options.preferredModel === PRIMARY_MODEL ? FAST_LITE_MODEL : PRIMARY_MODEL);

  const uniqueCandidates = Array.from(
    new Set([options.preferredModel, secondary].filter(Boolean)),
  );

  const healthy = uniqueCandidates.filter(
    (m) => !isModelCoolingDown(options.cooldownMap, m, nowMs),
  );
  const cooling = uniqueCandidates.filter((m) =>
    isModelCoolingDown(options.cooldownMap, m, nowMs),
  );

  return [...healthy, ...cooling];
}

export function buildRetrySchedule(options: {
  preferredModel: string;
  secondaryModel?: string;
  cooldownMap: ReadonlyMap<string, number>;
  nowMs?: number;
}): { model: string; delayMs: number }[] {
  const nowMs = options.nowMs ?? Date.now();
  const ordered = pickModelOrder({ ...options, nowMs });
  const healthy = ordered.filter(
    (m) => !isModelCoolingDown(options.cooldownMap, m, nowMs),
  );

  if (healthy.length === 0) {
    // Fast single recovery check when all known models are already cooling down
    return [{ model: ordered[0] ?? FAST_LITE_MODEL, delayMs: 0 }];
  }

  // If only one model is out of cooldown (e.g. primary hit daily quota), focus retries on the healthy one
  if (healthy.length === 1) {
    const active = healthy[0];
    return [
      { model: active, delayMs: 0 },
      { model: active, delayMs: 400 },
    ];
  }

  const first = ordered[0] ?? PRIMARY_MODEL;
  const second = ordered[1] ?? FAST_LITE_MODEL;
  return [
    { model: first, delayMs: 0 },
    { model: second, delayMs: 0 },
    { model: second === FAST_LITE_MODEL ? second : first, delayMs: 450 },
  ];
}

export function buildModelConfigForTarget(
  model: string,
  baseConfig?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!baseConfig) {
    return undefined;
  }
  const cloned = { ...baseConfig };
  if (model === FAST_LITE_MODEL && 'thinkingConfig' in cloned) {
    delete cloned.thinkingConfig;
  }
  return cloned;
}

export function formatFriendlyModelError(err: unknown): {
  message: string;
  statusCode: number;
  retryable: boolean;
} {
  const raw = extractReadableError(err);
  if (isDailyQuotaError(err) || isQuotaError(err)) {
    return {
      message:
        'Primary model reached its rate or quota limit. Vesper switched to its backup engine to answer your query.',
      statusCode: 200,
      retryable: false,
    };
  }
  if (isTransientError(err)) {
    return {
      message:
        'Primary model is temporarily busy. Vesper switched to its backup engine to answer your query.',
      statusCode: 200,
      retryable: false,
    };
  }
  return {
    message: raw || 'Unable to generate a response right now.',
    statusCode: 500,
    retryable: false,
  };
}
