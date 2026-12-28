import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage } from '../types/assistant';
import { formatPinnedPreview, getPinnedMessages } from './pinnedMessages';

function makeMsg(overrides: Partial<ChatMessage> & { id: string }): ChatMessage {
  return {
    role: 'assistant',
    content: 'Default answer',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('getPinnedMessages returns empty array for empty or unpinned messages', () => {
  assert.deepEqual(getPinnedMessages([]), []);
  assert.deepEqual(
    getPinnedMessages([
      makeMsg({ id: 'm1', pinned: false }),
      makeMsg({ id: 'm2' }),
    ]),
    [],
  );
});

test('getPinnedMessages filters and orders by pinnedAt descending', () => {
  const result = getPinnedMessages([
    makeMsg({ id: 'm1', pinned: true, pinnedAt: '2026-12-01T10:00:00.000Z' }),
    makeMsg({ id: 'm2', pinned: false }),
    makeMsg({ id: 'm3', pinned: true, pinnedAt: '2026-12-01T12:00:00.000Z' }),
    makeMsg({ id: 'm4', pinned: true, pinnedAt: '2026-12-01T11:00:00.000Z' }),
  ]);

  assert.deepEqual(
    result.map((m) => m.id),
    ['m3', 'm4', 'm1'],
  );
});

test('getPinnedMessages falls back to reverse message order when pinnedAt is missing', () => {
  const result = getPinnedMessages([
    makeMsg({ id: 'first', pinned: true }),
    makeMsg({ id: 'second', pinned: true }),
    makeMsg({ id: 'dated', pinned: true, pinnedAt: '2026-12-01T09:00:00.000Z' }),
  ]);

  assert.deepEqual(
    result.map((m) => m.id),
    ['dated', 'second', 'first'],
  );
});

test('formatPinnedPreview strips markdown syntax and code fences cleanly', () => {
  const raw = `## Overview\n\nUse **TLS 1.3** with \`ECDHE\` keys — see [RFC 8446](https://example.com).\n\n\`\`\`ts\nconst x = 1;\n\`\`\`\nDone.`;
  assert.equal(
    formatPinnedPreview(raw, 200),
    'Overview Use TLS 1.3 with ECDHE keys — see RFC 8446. [code] Done.',
  );
});

test('formatPinnedPreview truncates cleanly at a word boundary', () => {
  const raw = 'Microorganisms include bacteria, archaea, fungi, algae, protozoa, and viruses inhabiting diverse ecosystems.';
  const preview = formatPinnedPreview(raw, 48);
  assert.ok(preview.endsWith('…'));
  assert.ok(preview.length <= 49);
  assert.equal(preview, 'Microorganisms include bacteria, archaea,…');
});
