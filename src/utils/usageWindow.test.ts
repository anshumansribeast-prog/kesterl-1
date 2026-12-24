import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeWindowResetAt,
  formatHumanRemainingWindow,
  formatRemainingCountdown,
  isWindowExpired,
  USAGE_WINDOW_HOURS,
  USAGE_WINDOW_MS,
} from './usageWindow.ts';

test('5-hour window constants and expiration checks work accurately', () => {
  assert.equal(USAGE_WINDOW_HOURS, 5);
  assert.equal(USAGE_WINDOW_MS, 18_000_000);

  const start = Date.parse('2026-12-24T10:00:00.000Z');
  assert.equal(computeWindowResetAt(start), '2026-12-24T15:00:00.000Z');
  assert.equal(isWindowExpired(start, start + USAGE_WINDOW_MS - 1), false);
  assert.equal(isWindowExpired(start, start + USAGE_WINDOW_MS), true);
  assert.equal(isWindowExpired(Number.NaN, start), true);
});

test('countdown and human remaining formatters handle active and expired windows', () => {
  const now = Date.parse('2026-12-24T10:00:00.000Z');
  const reset = Date.parse('2026-12-24T14:32:15.000Z');
  assert.equal(formatRemainingCountdown(new Date(reset).toISOString(), now), '04:32:15');
  assert.equal(formatHumanRemainingWindow(new Date(reset).toISOString(), now), '4h 33m remaining');

  assert.equal(formatRemainingCountdown(new Date(now - 5000).toISOString(), now), '00:00:00');
  assert.equal(formatHumanRemainingWindow(new Date(now - 5000).toISOString(), now), 'Resetting now');
  assert.equal(formatRemainingCountdown(null, now), '05:00:00');
});
