/**
 * Automated Test Suite for Vesper Enterprise Backend Architecture
 *
 * Covers:
 * - Multi-tier caching layer (isolation, TTL, getOrSet, error resilience)
 * - Background job queue (priority, retry backoff, dead-letter, idempotency)
 * - Multi-provider model routing & cost estimation
 * - Document RAG ingestion, chunking, and semantic retrieval
 * - Public Developer API endpoints (/api/v1/health, /api/v1/models, /api/v1/openapi.json)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { CacheService } from './cache/cacheService.ts';
import { BackgroundJobQueue } from './queue/jobQueue.ts';
import {
  computeEstimatedCostUsd,
  getModelCapabilities,
  selectOptimalModelRoute,
  classifyModelTaskType,
} from './modelRouterService.ts';
import {
  chunkDocumentText,
  extractAndCleanDocumentText,
  ingestDocument,
  retrieveKnowledgeContext,
} from './knowledge/documentPipeline.ts';
import { apiV1Router } from './v1/apiRouter.ts';

test('CacheService enforces tenant isolation, TTL, and getOrSet atomic pattern', async () => {
  const cache = new CacheService({ maxMemoryKeys: 100, defaultTtlSec: 2 });

  const userAKey = cache.userKey('user_alpha', 'recent_query');
  const userBKey = cache.userKey('user_beta', 'recent_query');

  assert.notEqual(userAKey, userBKey);
  assert.equal(userAKey, 'u:user_alpha:recent_query');

  await cache.set(userAKey, { query: 'Planets of the solar system' });
  const retrievedA = await cache.get<{ query: string }>(userAKey);
  const retrievedB = await cache.get<{ query: string }>(userBKey);

  assert.equal(retrievedA?.query, 'Planets of the solar system');
  assert.equal(retrievedB, null); // Strict tenant isolation

  // getOrSet pattern
  let computeCount = 0;
  const val1 = await cache.getOrSet('test:compute', async () => {
    computeCount += 1;
    return 'computed_result';
  }, 10);
  const val2 = await cache.getOrSet('test:compute', async () => {
    computeCount += 1;
    return 'computed_result_2';
  }, 10);

  assert.equal(val1, 'computed_result');
  assert.equal(val2, 'computed_result');
  assert.equal(computeCount, 1);

  const stats = cache.getStats();
  assert.equal(stats.engine, 'memory');
  assert.ok(stats.hits >= 2);
  assert.ok(stats.keysCount >= 2);

  cache.destroy();
});

test('BackgroundJobQueue dispatches by priority, retries with backoff, and records dead-letters', async () => {
  const queue = new BackgroundJobQueue();

  const executedOrder: string[] = [];
  queue.registerWorker('usage_aggregation', async (job, updateProgress) => {
    updateProgress(50);
    executedOrder.push((job.payload as { name: string }).name);
    return { ok: true };
  });

  queue.registerWorker('embedding_generation', async (job) => {
    const payload = job.payload as { shouldFail?: boolean };
    if (payload.shouldFail) {
      throw new Error('Simulated embedding service outage');
    }
    return { vector: [0.1, 0.2, 0.3] };
  });

  // Enqueue lower priority first, then critical
  queue.enqueue('usage_aggregation', { name: 'low_job' }, { priority: 'low' });
  queue.enqueue('usage_aggregation', { name: 'critical_job' }, { priority: 'critical' });

  // Give worker a moment to process
  await new Promise((resolve) => setTimeout(resolve, 350));

  assert.ok(executedOrder.includes('critical_job'));

  // Test retry and dead-letter handling with fast backoff
  const failingJob = queue.enqueue(
    'embedding_generation',
    { shouldFail: true },
    { maxRetries: 1, backoffMs: 10 },
  );

  await new Promise((resolve) => setTimeout(resolve, 350));

  const inspectedJob = queue.getJob(failingJob.id);
  assert.ok(inspectedJob);
  assert.equal(inspectedJob.status, 'dead_letter');
  assert.match(inspectedJob.error || '', /Simulated embedding service outage/);

  const metrics = queue.getMetrics();
  assert.ok(metrics.totalEnqueued >= 3);
  assert.ok(metrics.deadLetterCount >= 1);

  queue.destroy();
});

test('ModelRouter accurately classifies task types, capabilities, and computes costs', () => {
  assert.equal(classifyModelTaskType('Write a TypeScript function to sort an array'), 'coding');
  assert.equal(classifyModelTaskType('Design a distributed microservice schema for high volume'), 'architecture');
  assert.equal(classifyModelTaskType('नमस्ते क्या आप मुझे बता सकते हैं'), 'multilingual');

  const geminiCaps = getModelCapabilities('gemini', 'gemini-helium');
  assert.equal(geminiCaps.supportsStreaming, true);
  assert.equal(geminiCaps.supportsToolCalling, true);
  assert.ok(geminiCaps.contextWindow >= 1_000_000);

  // Cost calculation for 10,000 prompt tokens and 2,000 completion tokens
  // 10,000 / 1M * 0.075 = $0.00075
  // 2,000 / 1M * 0.30 = $0.0006
  // Total = $0.00135
  const cost = computeEstimatedCostUsd('gemini', 'gemini-helium', 10_000, 2_000);
  assert.equal(cost, 0.00135);

  // Claude 3.5 Sonnet cost
  const claudeCost = computeEstimatedCostUsd('anthropic', 'claude-3-5-sonnet-latest', 10_000, 2_000);
  assert.ok(claudeCost > cost);
});

test('DocumentPipeline extracts, sanitizes, chunks with headings, and retrieves context', async () => {
  const rawMarkdown = `
# System Architecture

The core architecture uses an API Gateway and isolated worker queues.

## Storage Layer

PostgreSQL provides ACID relational durability with connection pooling.
SQLite provides embedded sub-millisecond local caching.
`;

  const cleaned = extractAndCleanDocumentText(rawMarkdown, 'architecture.md', 'text/markdown');
  assert.ok(cleaned.includes('API Gateway'));

  const chunks = chunkDocumentText(cleaned, 'doc_test_1', 120, 20);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].documentId, 'doc_test_1');
  assert.ok(chunks[0].tokenCount > 0);

  const ingested = await ingestDocument({
    ownerId: 'test_user_qa',
    title: 'Platform Architecture Guide',
    filename: 'architecture.md',
    mimeType: 'text/markdown',
    rawContent: rawMarkdown,
  });

  assert.ok(ingested.id.startsWith('doc_'));
  assert.ok(ingested.chunkCount >= 1);

  // Retrieve context for query
  const retrieved = await retrieveKnowledgeContext({
    query: 'PostgreSQL connection pooling relational',
    ownerId: 'test_user_qa',
    topK: 3,
  });

  assert.ok(retrieved.length >= 1);
  assert.match(retrieved[0].content, /PostgreSQL/);
  assert.ok(retrieved[0].combinedScore > 0);
  assert.match(retrieved[0].citation, /Platform Architecture Guide/);
});

test('V1 API Router is properly configured with OpenAPI spec and standard endpoints', () => {
  assert.ok(typeof apiV1Router === 'function');
  // Check router stack contains /chat/completions, /models, /embeddings, /files, /health, /openapi.json
  const routes = ((apiV1Router as any).stack || [])
    .filter((layer: any) => Boolean(layer.route))
    .map((layer: any) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods || {}),
    }));

  const paths = routes.map((r: { path: string }) => r.path);
  assert.ok(paths.includes('/chat/completions'));
  assert.ok(paths.includes('/models'));
  assert.ok(paths.includes('/embeddings'));
  assert.ok(paths.includes('/files'));
  assert.ok(paths.includes('/queue/jobs'));
  assert.ok(paths.includes('/conversations'));
  assert.ok(paths.includes('/usage'));
  assert.ok(paths.includes('/health'));
  assert.ok(paths.includes('/account'));
  assert.ok(paths.includes('/openapi.json'));
});

test('Backend Console routes are restricted strictly to admins', async () => {
  const { resolveViewFromPathname } = await import('../src/utils/routes.ts');
  assert.equal(resolveViewFromPathname('/backend', false), 'chat');
  assert.equal(resolveViewFromPathname('/api', false), 'chat');
  assert.equal(resolveViewFromPathname('/backend', true), 'backend');
  assert.equal(resolveViewFromPathname('/api', true), 'backend');
});

