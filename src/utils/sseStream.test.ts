import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeSseChatStream,
  createSseEventParser,
  shouldShowTrailingStreamCursor,
  splitTextPreservingSurrogates,
} from './sseStream.ts';

function makeChunkedReader(
  bytes: Uint8Array,
  splitSizes: number[],
): ReadableStreamDefaultReader<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let offset = 0;
  let sizeIdx = 0;
  while (offset < bytes.byteLength) {
    const size = Math.max(1, splitSizes[sizeIdx % splitSizes.length] ?? 1);
    chunks.push(bytes.slice(offset, offset + size));
    offset += size;
    sizeIdx += 1;
  }

  let idx = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (idx >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(chunks[idx]);
      idx += 1;
    },
  });
  return stream.getReader();
}

test('splitTextPreservingSurrogates never tears emoji surrogate pairs across packets', () => {
  const text = 'Hi 🚀🔥✨ Vesper 🎯 नमस्ते end';
  const chunks = splitTextPreservingSurrogates(text, 4);
  assert.equal(chunks.join(''), text);
  for (const chunk of chunks) {
    // No chunk may end with a lone high surrogate or start with a lone low surrogate
    const last = chunk.charCodeAt(chunk.length - 1);
    const first = chunk.charCodeAt(0);
    assert.ok(!(last >= 0xd800 && last <= 0xdbff), `Lone high surrogate at end of ${JSON.stringify(chunk)}`);
    assert.ok(!(first >= 0xdc00 && first <= 0xdfff), `Lone low surrogate at start of ${JSON.stringify(chunk)}`);
  }
});

test('1-byte UTF-8 splits reconstruct multi-byte Hindi & emoji text with zero dropped packets', async () => {
  const fullText = 'नमस्ते Vesper! 🚀 Reliability check: αβγ ∑∫ ≠ ✅';
  const parts = splitTextPreservingSurrogates(fullText, 5);
  const sseBody = [
    ': keep-alive\n\n',
    ...parts.map((part) => `data: ${JSON.stringify({ type: 'delta', text: part })}\n\n`),
    ': mid-stream heartbeat\n\n',
    `data: ${JSON.stringify({ type: 'done', payload: { ok: true, length: fullText.length } })}\n\n`,
  ].join('');

  const encoded = new TextEncoder().encode(sseBody);
  const reader = makeChunkedReader(encoded, [1]);

  const seenDeltas: string[] = [];
  const result = await consumeSseChatStream<{ ok: boolean; length: number }>(reader, {
    onDelta: (delta) => seenDeltas.push(delta),
  });

  assert.equal(result.accumulatedText, fullText);
  assert.equal(seenDeltas.join(''), fullText);
  assert.equal(result.stats.deltaCount, parts.length);
  assert.equal(result.stats.commentCount, 2);
  assert.equal(result.stats.droppedParseCount, 0);
  assert.equal(result.stats.sawDone, true);
  assert.deepEqual(result.finalPayload, { ok: true, length: fullText.length });
});

test('EOF frame without trailing blank line is flushed instead of dropped', async () => {
  const sseBody =
    `data: ${JSON.stringify({ type: 'delta', text: 'Hello ' })}\n\n` +
    `data: ${JSON.stringify({ type: 'delta', text: 'world!' })}\n\n` +
    `data: ${JSON.stringify({ type: 'done', payload: { complete: true } })}`;

  const encoded = new TextEncoder().encode(sseBody);
  const reader = makeChunkedReader(encoded, [7, 3, 11]);
  const result = await consumeSseChatStream<{ complete: boolean }>(reader);

  assert.equal(result.accumulatedText, 'Hello world!');
  assert.equal(result.stats.deltaCount, 2);
  assert.equal(result.stats.sawDone, true);
  assert.deepEqual(result.finalPayload, { complete: true });
});

test('CRLF line endings split across chunk boundaries parse cleanly', () => {
  const parser = createSseEventParser();
  const raw =
    ': heartbeat\r\n\r\n' +
    'data: {"type":"delta","text":"A"}\r\n\r\n' +
    'data:{"type":"delta",\r\n' +
    'data:"text":"B"}\r\n\r\n';

  // Split directly inside `\r\n\r\n` boundaries
  const collected = [
    ...parser.pushText(raw.slice(0, 12)), // ends on `\r`
    ...parser.pushText(raw.slice(12, 14)),
    ...parser.pushText(raw.slice(14, 52)),
    ...parser.pushText(raw.slice(52)),
    ...parser.flush(),
  ];

  assert.equal(collected.length, 2);
  assert.deepEqual(JSON.parse(collected[0].data), { type: 'delta', text: 'A' });
  assert.equal(collected[1].data, '{"type":"delta",\n"text":"B"}');
  assert.equal(parser.getCounts().commentCount, 1);
});

test('coalesced multi-event chunk and malformed frame track stats without losing subsequent deltas', async () => {
  const sseBody =
    `data: {"type":"delta","text":"One "}\n\n` +
    `data: {corrupted json\n\n` +
    `data: {"type":"delta","text":"Two"}\n\n` +
    `data: {"type":"done","payload":{"ok":true}}\n\n`;

  const encoded = new TextEncoder().encode(sseBody);
  const reader = makeChunkedReader(encoded, [encoded.byteLength]);
  const result = await consumeSseChatStream<{ ok: boolean }>(reader);

  assert.equal(result.accumulatedText, 'One Two');
  assert.equal(result.stats.deltaCount, 2);
  assert.equal(result.stats.droppedParseCount, 1);
  assert.equal(result.stats.sawDone, true);
});

test('error event propagates message and code immediately', async () => {
  const sseBody =
    `data: {"type":"delta","text":"Partial"}\n\n` +
    `data: {"type":"error","error":"Rate limit hit","code":"RATE_LIMITED"}\n\n`;
  const reader = makeChunkedReader(new TextEncoder().encode(sseBody), [9]);

  let capturedCode: string | undefined;
  await assert.rejects(
    () =>
      consumeSseChatStream(reader, {
        onErrorCode: (code) => {
          capturedCode = code;
        },
      }),
    /Rate limit hit/,
  );
  assert.equal(capturedCode, 'RATE_LIMITED');
});

test('shouldShowTrailingStreamCursor avoids double cursor on paragraphs after code blocks and covers multiline tables', () => {
  assert.equal(shouldShowTrailingStreamCursor('Hello world'), false);
  assert.equal(shouldShowTrailingStreamCursor('```ts\nconst x = 1;'), true);
  assert.equal(shouldShowTrailingStreamCursor('```ts\nconst x = 1;\n```'), true);
  assert.equal(
    shouldShowTrailingStreamCursor('```ts\nconst x = 1;\n```\n\nNow continuing prose'),
    false,
  );
  assert.equal(
    shouldShowTrailingStreamCursor('Summary\n| Col A | Col B |\n| --- | --- |\n| 1 | 2 |'),
    true,
  );
  assert.equal(shouldShowTrailingStreamCursor('Section 1\n\n---'), true);
});
