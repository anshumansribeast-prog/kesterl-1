import type { ChatMessage } from '../types/assistant';

/**
 * Returns all pinned messages sorted with the most recently pinned first.
 * Messages lacking a valid `pinnedAt` timestamp fall back to reverse message order.
 */
export function getPinnedMessages(messages: ChatMessage[]): ChatMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const indexed = messages
    .map((message, index) => ({ message, index }))
    .filter(({ message }) => Boolean(message?.pinned));

  indexed.sort((a, b) => {
    const timeA = a.message.pinnedAt ? Date.parse(a.message.pinnedAt) : NaN;
    const timeB = b.message.pinnedAt ? Date.parse(b.message.pinnedAt) : NaN;
    const hasA = Number.isFinite(timeA);
    const hasB = Number.isFinite(timeB);
    if (hasA && hasB && timeA !== timeB) {
      return timeB - timeA;
    }
    if (hasA !== hasB) {
      return hasA ? -1 : 1;
    }
    return b.index - a.index;
  });

  return indexed.map(({ message }) => message);
}

/**
 * Formats markdown message content into a clean, single-line plain-text preview
 * suitable for the sticky Pinned Answers bar.
 */
export function formatPinnedPreview(content: string, maxLen = 140): string {
  if (!content || typeof content !== 'string') return '';
  const limit = Math.max(16, Math.floor(maxLen));

  let text = content
    // Replace fenced code blocks with a concise marker
    .replace(/```[\s\S]*?```/g, ' [code] ')
    // Strip markdown images ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Strip markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Strip inline code backticks while preserving content
    .replace(/`([^`]*)`/g, '$1')
    // Strip heading hashes, blockquotes, list markers, and emphasis markers
    .replace(/^\s{0,3}(?:#{1,6}|>+|-|\*|\d+\.)\s+/gm, '')
    .replace(/[*_~]+/g, '')
    // Collapse whitespace/newlines into single spaces
    .replace(/\s+/g, ' ')
    .trim();

  if (text.length <= limit) return text;
  const sliced = text.slice(0, limit);
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > Math.floor(limit * 0.6) ? lastSpace : limit;
  return `${sliced.slice(0, cutoff).trimEnd()}…`;
}
