import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterConversations,
  groupConversationsByDate,
  searchConversationsWithSnippets,
  splitHighlightSegments,
} from './conversationGroups.ts';
import type { Conversation } from '../types/assistant.ts';

function makeConv(
  id: string,
  title: string,
  updatedAt: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }> = [],
): Conversation {
  return {
    id,
    ownerId: 'user-test',
    title,
    updatedAt,
    messages: messages.map((m, idx) => ({
      id: `${id}-m${idx + 1}`,
      role: m.role,
      content: m.content,
      createdAt: updatedAt,
    })),
  };
}

describe('conversationGroups', () => {
  it('groups conversations into Today, Yesterday, Previous 7 Days, and Earlier', () => {
    const now = new Date(2026, 11, 27, 15, 0, 0).getTime();
    const todayIso = new Date(2026, 11, 27, 9, 30, 0).toISOString();
    const yesterdayIso = new Date(2026, 11, 26, 18, 0, 0).toISOString();
    const prevWeekIso = new Date(2026, 11, 23, 12, 0, 0).toISOString();
    const earlierIso = new Date(2026, 10, 10, 8, 0, 0).toISOString();

    const groups = groupConversationsByDate(
      [
        makeConv('e1', 'Old Architecture', earlierIso),
        makeConv('t1', 'Microorganisms', todayIso),
        makeConv('w1', 'SQL Indexing', prevWeekIso),
        makeConv('y1', 'Hinglish Draft', yesterdayIso),
      ],
      now,
    );

    assert.deepEqual(
      groups.map((g) => [g.label, g.items.map((i) => i.id)]),
      [
        ['Today', ['t1']],
        ['Yesterday', ['y1']],
        ['Previous 7 Days', ['w1']],
        ['Earlier', ['e1']],
      ],
    );
  });

  it('handles missing or invalid dates by placing them in Earlier', () => {
    const groups = groupConversationsByDate(
      [makeConv('bad', 'Legacy chat', 'not-a-date')],
      Date.now(),
    );
    assert.equal(groups.length, 1);
    assert.equal(groups[0].label, 'Earlier');
    assert.equal(groups[0].items[0].id, 'bad');
  });

  it('filters conversations by title and message content case-insensitively', () => {
    const convs = [
      makeConv('1', 'React Performance', '2026-12-27T10:00:00Z', [
        { role: 'user', content: 'Use memo carefully' },
      ]),
      makeConv('2', 'Biology Notes', '2026-12-27T09:00:00Z', [
        { role: 'user', content: 'What is a microorganism?' },
      ]),
      makeConv('3', 'Dinner Plans', '2026-12-27T08:00:00Z', [
        { role: 'user', content: 'Make paneer tikka' },
      ]),
    ];
    assert.deepEqual(
      filterConversations(convs, 'MICRO').map((c) => c.id),
      ['2'],
    );
    assert.deepEqual(
      filterConversations(convs, 'react').map((c) => c.id),
      ['1'],
    );
    assert.equal(filterConversations(convs, '   ').length, 3);
  });

  it('supports multi-keyword AND matching across title and messages with snippets and ranking', () => {
    const convs = [
      makeConv('msg-only', 'General Study', '2026-12-27T11:00:00Z', [
        {
          role: 'assistant',
          content:
            'In PostgreSQL, a B-tree index speeds up range queries significantly on large tables.',
        },
      ]),
      makeConv('title-match', 'Postgres Index Guide', '2026-12-27T09:00:00Z', [
        {
          role: 'user',
          content: 'Explain postgres index trade-offs please.',
        },
      ]),
      makeConv('partial', 'Postgres Backups', '2026-12-27T12:00:00Z', [
        { role: 'user', content: 'How do pg_dump snapshots work?' },
      ]),
    ];

    const results = searchConversationsWithSnippets(convs, 'postgres index');
    assert.deepEqual(
      results.map((r) => r.conversation.id),
      ['title-match', 'msg-only'],
    );
    assert.equal(results[0].titleMatched, true);
    assert.equal(results[1].titleMatched, false);
    assert.equal(results[1].snippetRole, 'assistant');
    assert.ok(results[1].snippet?.toLowerCase().includes('index'));
  });

  it('splits text into safe highlighted segments without losing characters', () => {
    const segs = splitHighlightSegments('React memo with React hooks', 'react hooks');
    assert.equal(segs.map((s) => s.text).join(''), 'React memo with React hooks');
    assert.deepEqual(
      segs.filter((s) => s.highlight).map((s) => s.text),
      ['React', 'React', 'hooks'],
    );
  });
});
