export interface SseStreamStats {
  eventCount: number;
  commentCount: number;
  deltaCount: number;
  droppedParseCount: number;
  sawDone: boolean;
  sawError: boolean;
}

export interface SseRawEvent {
  event?: string;
  data: string;
}

export interface SseChatEvent<TPayload = unknown> {
  type?: string;
  text?: string;
  error?: string;
  code?: string;
  payload?: TPayload;
}

export interface SseStreamError extends Error {
  code?: string;
}

/**
 * Splits a string into chunks of up to `maxChunkSize` UTF-16 code units without
 * ever tearing a surrogate pair (e.g., emoji or astral-plane scripts) across
 * two SSE delta packets.
 */
export function splitTextPreservingSurrogates(
  text: string,
  maxChunkSize: number,
): string[] {
  if (!text) return [];
  const limit = Math.max(2, Math.floor(maxChunkSize));
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(text.length, start + limit);
    if (end < text.length) {
      const lastCodeUnit = text.charCodeAt(end - 1);
      const nextCodeUnit = text.charCodeAt(end);
      // Avoid splitting between a high surrogate (0xD800–0xDBFF) and low surrogate (0xDC00–0xDFFF)
      if (
        lastCodeUnit >= 0xd800 &&
        lastCodeUnit <= 0xdbff &&
        nextCodeUnit >= 0xdc00 &&
        nextCodeUnit <= 0xdfff
      ) {
        end -= 1;
        if (end <= start) {
          end = Math.min(text.length, start + 2);
        }
      }
    }
    chunks.push(text.slice(start, end));
    start = end;
  }

  return chunks;
}

/**
 * Determines whether the standalone streaming cursor span should render below
 * the markdown container (for trailing elements where CSS `::after` inside
 * `.vesper-streaming-md` does not attach: unclosed/closed fenced code blocks,
 * tables, and horizontal rules).
 */
export function shouldShowTrailingStreamCursor(markdownText: string): boolean {
  const trimmed = markdownText.trimEnd();
  if (!trimmed) return false;

  // Count fenced code markers at line starts (supports ``` and ~~~)
  const fenceMatches = trimmed.match(/^(?:```|~~~)/gm);
  if ((fenceMatches?.length ?? 0) % 2 === 1) {
    return true;
  }

  const lines = trimmed.split('\n');
  const lastLine = lines[lines.length - 1] ?? '';

  // Closing code fence line
  if (/^(?:```|~~~)\s*$/.test(lastLine)) {
    return true;
  }

  // Trailing markdown table row
  if (/^\s*\|.*\|\s*$/.test(lastLine)) {
    return true;
  }

  // Trailing horizontal rule
  if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(lastLine)) {
    return true;
  }

  return false;
}

function parseEventBlock(rawBlock: string): {
  kind: 'event' | 'comment' | 'empty';
  event?: SseRawEvent;
  commentLines: number;
} {
  if (!rawBlock) {
    return { kind: 'empty', commentLines: 0 };
  }

  const lines = rawBlock.split('\n');
  let eventName: string | undefined;
  const dataLines: string[] = [];
  let commentLines = 0;

  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith(':')) {
      commentLines += 1;
      continue;
    }
    const colonIdx = line.indexOf(':');
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    let value = colonIdx === -1 ? '' : line.slice(colonIdx + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }

    if (field === 'data') {
      dataLines.push(value);
    } else if (field === 'event') {
      eventName = value;
    }
  }

  if (dataLines.length === 0) {
    return {
      kind: commentLines > 0 ? 'comment' : 'empty',
      commentLines,
    };
  }

  return {
    kind: 'event',
    event: {
      event: eventName,
      data: dataLines.join('\n'),
    },
    commentLines,
  };
}

/**
 * Incremental, spec-compliant SSE parser safe across arbitrary byte splits
 * (including 1-byte UTF-8 chunks), CRLF/LF line endings, coalesced events,
 * heartbeat comments, and final EOF blocks missing a trailing blank line.
 */
export function createSseEventParser() {
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let commentCount = 0;
  let eventCount = 0;

  const drainBlocks = (isFinal: boolean): SseRawEvent[] => {
    const events: SseRawEvent[] = [];
    const blocks = buffer.split('\n\n');
    if (isFinal) {
      buffer = '';
    } else {
      buffer = blocks.pop() ?? '';
    }

    for (const block of blocks) {
      const parsed = parseEventBlock(block);
      commentCount += parsed.commentLines;
      if (parsed.kind === 'event' && parsed.event) {
        eventCount += 1;
        events.push(parsed.event);
      }
    }

    return events;
  };

  const pushTextInternal = (chunk: string, isFinal: boolean): SseRawEvent[] => {
    if (chunk) {
      const normalized = chunk
        .replace(/\r\n/g, '\n')
        .replace(/\r(?!$)/g, '\n');

      if (buffer.endsWith('\r') && normalized.startsWith('\n')) {
        buffer = buffer.slice(0, -1) + normalized;
      } else {
        buffer += normalized;
      }
    }

    if (isFinal) {
      buffer = buffer.replace(/\r/g, '\n');
      return drainBlocks(true);
    }

    if (buffer.endsWith('\r')) {
      // Hold back trailing '\r' until the next chunk clarifies CRLF vs lone CR
      const splitReady = buffer.slice(0, -1);
      const blocks = splitReady.split('\n\n');
      const remainder = blocks.pop() ?? '';
      buffer = `${remainder}\r`;
      const events: SseRawEvent[] = [];
      for (const block of blocks) {
        const parsed = parseEventBlock(block);
        commentCount += parsed.commentLines;
        if (parsed.kind === 'event' && parsed.event) {
          eventCount += 1;
          events.push(parsed.event);
        }
      }
      return events;
    }

    return drainBlocks(false);
  };

  return {
    pushText(chunk: string): SseRawEvent[] {
      if (!chunk) return [];
      return pushTextInternal(chunk, false);
    },
    pushBytes(chunk: Uint8Array): SseRawEvent[] {
      const decoded = decoder.decode(chunk, { stream: true });
      if (!decoded) return [];
      return pushTextInternal(decoded, false);
    },
    flush(): SseRawEvent[] {
      const tail = decoder.decode();
      return pushTextInternal(tail, true);
    },
    getCounts() {
      return { eventCount, commentCount };
    },
  };
}

export interface ConsumeSseChatOptions<TPayload> {
  onDelta?: (delta: string, accumulated: string) => void;
  onStats?: (stats: SseStreamStats) => void;
  onErrorCode?: (code: string) => void;
  signal?: AbortSignal;
}

export async function consumeSseChatStream<TPayload = unknown>(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  options: ConsumeSseChatOptions<TPayload> = {},
): Promise<{
  finalPayload: TPayload | null;
  accumulatedText: string;
  stats: SseStreamStats;
}> {
  const parser = createSseEventParser();
  let accumulatedText = '';
  let finalPayload: TPayload | null = null;
  const stats: SseStreamStats = {
    eventCount: 0,
    commentCount: 0,
    deltaCount: 0,
    droppedParseCount: 0,
    sawDone: false,
    sawError: false,
  };

  const processEvents = (events: SseRawEvent[]) => {
    for (const raw of events) {
      let parsed: SseChatEvent<TPayload> | null = null;
      try {
        parsed = JSON.parse(raw.data) as SseChatEvent<TPayload>;
      } catch {
        stats.droppedParseCount += 1;
        continue;
      }
      if (!parsed || typeof parsed !== 'object') continue;

      if (parsed.type === 'delta' && typeof parsed.text === 'string') {
        stats.deltaCount += 1;
        accumulatedText += parsed.text;
        options.onDelta?.(parsed.text, accumulatedText);
      } else if (parsed.type === 'done' && parsed.payload !== undefined) {
        stats.sawDone = true;
        finalPayload = parsed.payload;
      } else if (parsed.type === 'error') {
        stats.sawError = true;
        if (parsed.code) {
          options.onErrorCode?.(parsed.code);
        }
        const err = new Error(parsed.error || 'Chat generation failed.') as SseStreamError;
        if (parsed.code) err.code = parsed.code;
        throw err;
      }
    }
  };

  try {
    while (true) {
      if (options.signal?.aborted) {
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      const { value, done } = await reader.read();
      if (done) {
        processEvents(parser.flush());
        break;
      }
      if (value && value.byteLength > 0) {
        processEvents(parser.pushBytes(value));
      }
    }
  } finally {
    const counts = parser.getCounts();
    stats.eventCount = counts.eventCount;
    stats.commentCount = counts.commentCount;
    options.onStats?.({ ...stats });
  }

  return { finalPayload, accumulatedText, stats };
}
