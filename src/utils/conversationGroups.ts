import type { Conversation } from '../types/assistant.ts';

export type DateGroupLabel = 'Today' | 'Yesterday' | 'Previous 7 Days' | 'Earlier';

export interface GroupedConversations {
  label: DateGroupLabel;
  items: Conversation[];
}

export interface ConversationSearchMatch {
  conversation: Conversation;
  titleMatched: boolean;
  matchCount: number;
  snippet: string | null;
  snippetRole: 'user' | 'assistant' | null;
}

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

export function tokenizeSearchQuery(query: string): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of query.trim().toLowerCase().split(/\s+/)) {
    if (part && !seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

export function groupConversationsByDate(
  conversations: Conversation[],
  nowMs: number = Date.now(),
): GroupedConversations[] {
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDayMs = 24 * 60 * 60 * 1000;
  const startOfYesterday = startOfToday - oneDayMs;
  const startOfPrev7 = startOfToday - 6 * oneDayMs;

  const buckets: Record<DateGroupLabel, Conversation[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Earlier: [],
  };

  for (const conv of conversations) {
    const rawTs = conv.updatedAt || conv.messages?.[conv.messages.length - 1]?.createdAt || '';
    const parsed = Date.parse(rawTs);
    if (!Number.isFinite(parsed)) {
      buckets.Earlier.push(conv);
      continue;
    }
    if (parsed >= startOfToday) {
      buckets.Today.push(conv);
    } else if (parsed >= startOfYesterday) {
      buckets.Yesterday.push(conv);
    } else if (parsed >= startOfPrev7) {
      buckets['Previous 7 Days'].push(conv);
    } else {
      buckets.Earlier.push(conv);
    }
  }

  const order: DateGroupLabel[] = ['Today', 'Yesterday', 'Previous 7 Days', 'Earlier'];
  return order
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, items: buckets[label] }));
}

function buildSnippet(content: string, tokens: string[], maxLen = 78): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const lower = normalized.toLowerCase();

  let firstIdx = -1;
  for (const tok of tokens) {
    const idx = lower.indexOf(tok);
    if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) {
      firstIdx = idx;
    }
  }

  if (firstIdx === -1 || normalized.length <= maxLen) {
    return normalized.length <= maxLen
      ? normalized
      : `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
  }

  const start = Math.max(0, firstIdx - 22);
  const end = Math.min(normalized.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
}

export function searchConversationsWithSnippets(
  conversations: Conversation[],
  query: string,
): ConversationSearchMatch[] {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) {
    return conversations.map((conversation) => ({
      conversation,
      titleMatched: false,
      matchCount: 0,
      snippet: null,
      snippetRole: null,
    }));
  }

  const matches: ConversationSearchMatch[] = [];

  for (const conv of conversations) {
    const titleLower = (conv.title || '').toLowerCase();
    const matchedInTitle = new Set(tokens.filter((t) => titleLower.includes(t)));
    const allMatchedTokens = new Set<string>(matchedInTitle);
    let matchCount = matchedInTitle.size;
    let bestSnippet: string | null = null;
    let bestRole: 'user' | 'assistant' | null = null;

    const messages = conv.messages ?? [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      const content = msg.content || '';
      const lower = content.toLowerCase();
      let msgHits = 0;
      for (const tok of tokens) {
        if (lower.includes(tok)) {
          allMatchedTokens.add(tok);
          msgHits += 1;
        }
      }
      if (msgHits > 0) {
        matchCount += msgHits;
        if (!bestSnippet) {
          bestSnippet = buildSnippet(content, tokens);
          bestRole = msg.role;
        }
      }
    }

    if (allMatchedTokens.size === tokens.length) {
      matches.push({
        conversation: conv,
        titleMatched: matchedInTitle.size > 0,
        matchCount,
        snippet: bestSnippet,
        snippetRole: bestRole,
      });
    }
  }

  matches.sort((a, b) => {
    if (a.titleMatched !== b.titleMatched) {
      return a.titleMatched ? -1 : 1;
    }
    if (a.matchCount !== b.matchCount) {
      return b.matchCount - a.matchCount;
    }
    const ta = Date.parse(a.conversation.updatedAt || '') || 0;
    const tb = Date.parse(b.conversation.updatedAt || '') || 0;
    return tb - ta;
  });

  return matches;
}

export function filterConversations(
  conversations: Conversation[],
  query: string,
): Conversation[] {
  return searchConversationsWithSnippets(conversations, query).map(
    (m) => m.conversation,
  );
}

/**
 * Splits text into plain and matched segments for safe React <mark> rendering.
 * Never uses HTML injection.
 */
export function splitHighlightSegments(
  text: string,
  query: string,
): HighlightSegment[] {
  const tokens = tokenizeSearchQuery(query);
  if (!text || tokens.length === 0) {
    return [{ text, highlight: false }];
  }

  const escaped = tokens
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(pattern);

  const tokenSet = new Set(tokens);
  const segments: HighlightSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    segments.push({
      text: part,
      highlight: tokenSet.has(part.toLowerCase()),
    });
  }
  return segments.length > 0 ? segments : [{ text, highlight: false }];
}
