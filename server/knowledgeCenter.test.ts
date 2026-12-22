import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDeterministicFlashcards,
  buildDeterministicSynthesis,
  clipPublicWebUrl,
  computeRelatedDocuments,
  estimateReadingMetrics,
  extractDeterministicKeyTakeaways,
  extractReadableTextFromHtml,
} from './knowledgeCenterService.ts';

test('estimateReadingMetrics calculates word count, reading time, and clean excerpt', () => {
  const sample = '# Heading\n\n' + 'knowledge '.repeat(440);
  const res = estimateReadingMetrics(sample);
  assert.equal(res.wordCount, 441);
  assert.ok(res.readingTimeMin >= 2);
  assert.ok(!res.excerpt.includes('#'));
});

test('extractReadableTextFromHtml strips scripts/styles/nav and extracts title + clean prose', () => {
  const html = `
    <html>
      <head>
        <title>Vector Databases Guide | Docs</title>
        <meta property="og:site_name" content="Example Docs" />
        <style>body { color: red; }</style>
      </head>
      <body>
        <nav>Menu Home About</nav>
        <article>
          <h1>Vector Databases</h1>
          <p>Vector databases store high-dimensional embeddings for fast semantic similarity search.</p>
          <script>alert('bad')</script>
          <h2>Key Benefits</h2>
          <ul><li>Sub-50ms retrieval across millions of chunks.</li></ul>
        </article>
        <footer>Copyright 2026</footer>
      </body>
    </html>
  `;
  const extracted = extractReadableTextFromHtml(html);
  assert.equal(extracted.title, 'Vector Databases Guide | Docs');
  assert.equal(extracted.publisher, 'Example Docs');
  assert.match(extracted.text, /Vector databases store high-dimensional embeddings/);
  assert.match(extracted.text, /Sub-50ms retrieval/);
  assert.ok(!extracted.text.includes("alert('bad')"));
  assert.ok(!extracted.text.includes('Copyright 2026'));
});

test('clipPublicWebUrl blocks private, loopback, and non-http protocols (SSRF guard)', async () => {
  const local = await clipPublicWebUrl('http://127.0.0.1:3000/secret');
  assert.equal(local.ok, false);
  const meta = await clipPublicWebUrl('http://169.254.169.254/latest/meta-data/');
  assert.equal(meta.ok, false);
  const fileUrl = await clipPublicWebUrl('file:///etc/passwd');
  assert.equal(fileUrl.ok, false);
});

test('computeRelatedDocuments ranks entries by shared substantive terms', () => {
  const target = {
    id: 'doc-1',
    title: 'Retrieval Augmented Generation',
    text: 'RAG combines vector embeddings, chunking, semantic retrieval, and citation grounding for LLMs.',
  };
  const related = computeRelatedDocuments(target, [
    target,
    {
      id: 'doc-2',
      title: 'Semantic Vector Retrieval',
      text: 'Hybrid embeddings and semantic retrieval improve citation accuracy in RAG pipelines.',
    },
    {
      id: 'doc-3',
      title: 'Sourdough Baking',
      text: 'Flour hydration, wild yeast fermentation, shaping loaves, and Dutch oven crust steam.',
    },
  ]);
  assert.equal(related[0]?.id, 'doc-2');
  assert.ok(!related.some((r) => r.id === 'doc-3'));
});

test('extractDeterministicKeyTakeaways and buildDeterministicFlashcards produce useful grounded outputs', () => {
  const md = [
    '# SQLite Indexing',
    '',
    'B-tree indexes reduce lookup time from O(n) to O(log n) for exact and range queries.',
    '',
    '## Write Trade-off',
    '- **Write overhead**: Every additional index increases insert and update latency by updating extra B-tree pages.',
    '- **Covering index**: Includes all queried columns inside the index to avoid table lookups.',
  ].join('\n');

  const takeaways = extractDeterministicKeyTakeaways(md, 3);
  assert.ok(takeaways.length >= 2);

  const cards = buildDeterministicFlashcards({
    topic: 'SQLite Indexing',
    sourceTitle: 'SQLite Indexing Guide',
    text: md,
    maxCards: 5,
  });
  assert.ok(cards.length >= 2);
  assert.ok(cards.every((c) => c.question.length > 10 && c.answer.length > 15));
});

test('buildDeterministicSynthesis supports answer, gaps, compare, and tldr modes with citations', () => {
  const citations = [
    {
      index: 1,
      id: 'd1',
      sourceKind: 'document' as const,
      title: 'PostgreSQL Tuning',
      excerpt: 'Tune shared_buffers to 25% of system RAM and use EXPLAIN ANALYZE on slow queries.',
      score: 0.88,
    },
    {
      index: 2,
      id: 'd2',
      sourceKind: 'verified_fact' as const,
      title: 'Vacuum Autotuning',
      excerpt: 'Autovacuum reclaims dead tuples and prevents transaction ID wraparound.',
      score: 0.72,
    },
  ];

  const ans = buildDeterministicSynthesis({ mode: 'answer', query: 'PostgreSQL performance', citations });
  assert.match(ans.answer, /\[1\]/);
  assert.match(ans.answer, /\[2\]/);

  const gaps = buildDeterministicSynthesis({ mode: 'gaps', query: 'PostgreSQL replication failover', citations });
  assert.match(gaps.answer, /replication|failover/i);

  const cmp = buildDeterministicSynthesis({ mode: 'compare', query: 'PostgreSQL tuning', citations });
  assert.match(cmp.answer, /\| Source \| Type \| Relevance \| Key Excerpt \|/);

  const tldr = buildDeterministicSynthesis({
    mode: 'tldr',
    query: 'Summary',
    citations,
    singleDocTitle: 'PostgreSQL Tuning',
    singleDocText: 'PostgreSQL performs best when shared_buffers is sized to roughly 25% of RAM.\n\n- **Connection pooling**: Use PgBouncer to limit backend process memory overhead.',
  });
  assert.match(tldr.answer, /Executive Summary/);
  assert.ok(tldr.keyTakeaways.length >= 1);
});
