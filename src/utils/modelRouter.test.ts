import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildModelConfigForTarget,
  buildRetrySchedule,
  clearModelCooldown,
  DAILY_QUOTA_COOLDOWN_MS,
  extractReadableError,
  FAST_LITE_MODEL,
  formatFriendlyModelError,
  isDailyQuotaError,
  isModelCoolingDown,
  isQuotaError,
  isTransientError,
  pickModelOrder,
  PRIMARY_MODEL,
  recordModelCooldown,
} from './modelRouter.ts';

describe('modelRouter', () => {
  it('extracts JSON error messages and classifies transient 503 high-demand errors', () => {
    const jsonErr = new Error(
      JSON.stringify({
        error: {
          code: 503,
          message:
            'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
          status: 'UNAVAILABLE',
        },
      }),
    );

    assert.equal(
      extractReadableError(jsonErr),
      'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
    );
    assert.equal(isTransientError(jsonErr), true);
    assert.equal(isQuotaError(jsonErr), false);
    assert.equal(isDailyQuotaError(jsonErr), false);
  });

  it('detects daily free-tier quota errors and routes retries away from exhausted model', () => {
    const quotaErr = new Error(
      'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-4-hydrogen, description: Generate content requests per day limit exceeded on Free Tier. Please retry in 17h29m.',
    );
    assert.equal(isQuotaError(quotaErr), true);
    assert.equal(isDailyQuotaError(quotaErr), true);

    const map = new Map<string, number>();
    const now = 1_000_000;
    recordModelCooldown(map, PRIMARY_MODEL, now, DAILY_QUOTA_COOLDOWN_MS);

    const schedule = buildRetrySchedule({
      preferredModel: PRIMARY_MODEL,
      cooldownMap: map,
      nowMs: now + 60_000,
    });
    assert.deepEqual(
      schedule.map((s) => s.model),
      [FAST_LITE_MODEL, FAST_LITE_MODEL, FAST_LITE_MODEL],
    );
  });

  it('tracks model cooldowns and skips spiking primary model immediately', () => {
    const map = new Map<string, number>();
    const now = 1_000_000;

    assert.deepEqual(
      pickModelOrder({
        preferredModel: PRIMARY_MODEL,
        cooldownMap: map,
        nowMs: now,
      }),
      [PRIMARY_MODEL, FAST_LITE_MODEL],
    );

    recordModelCooldown(map, PRIMARY_MODEL, now, 30_000);
    assert.equal(isModelCoolingDown(map, PRIMARY_MODEL, now + 5_000), true);
    assert.equal(isModelCoolingDown(map, PRIMARY_MODEL, now + 35_000), false);

    assert.deepEqual(
      pickModelOrder({
        preferredModel: PRIMARY_MODEL,
        cooldownMap: map,
        nowMs: now + 5_000,
      }),
      [FAST_LITE_MODEL, PRIMARY_MODEL],
    );

    clearModelCooldown(map, PRIMARY_MODEL);
    assert.equal(isModelCoolingDown(map, PRIMARY_MODEL, now + 5_000), false);
  });

  it('strips thinkingConfig when adapting config for gemini-3.5-flash-lite while preserving tools', () => {
    const tools = [{ googleSearch: {} }];
    const adapted = buildModelConfigForTarget(FAST_LITE_MODEL, {
      systemInstruction: 'Be concise.',
      tools,
      thinkingConfig: { thinkingLevel: 'LOW' },
    });

    assert.ok(adapted);
    assert.equal('thinkingConfig' in adapted, false);
    assert.deepEqual(adapted.tools, tools);
    assert.equal(adapted.systemInstruction, 'Be concise.');
  });

  it('returns clear user-facing retryable metadata for transient demand spikes', () => {
    const formatted = formatFriendlyModelError(
      new Error('503 UNAVAILABLE: high demand'),
    );
    assert.equal(formatted.statusCode, 200);
    assert.equal(formatted.retryable, false);
    assert.match(formatted.message, /backup engine/i);
  });
});
