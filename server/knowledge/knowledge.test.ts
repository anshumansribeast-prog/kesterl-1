import test from 'node:test';
import assert from 'node:assert/strict';
import type { VerifiedFact } from '../../src/types/assistant.ts';
import { retrieveContextChunks, formatContextBlock } from '../contextRetrieval.ts';
import { classifyKnowledgeTaxonomy } from './universalTaxonomy.ts';
import {
  buildKnowledgeGraphFromFacts,
  expandQueryWithConceptGraph,
  formatConceptGraphBlock,
} from './knowledgeGraph.ts';
import {
  assessSourceReliability,
  auditKnowledgeBase,
} from './verificationEngine.ts';
import { runComparativeKnowledgeBenchmark } from './knowledgeBenchmark.ts';

function sampleFact(overrides: Partial<VerifiedFact> & { id: string; topic: string; summary: string }): VerifiedFact {
  return {
    category: 'General',
    sourceUrls: ['https://en.wikipedia.org/wiki/Test'],
    sourceTitles: ['Test Source'],
    confidence: 0.92,
    verifiedAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
    ...overrides,
  };
}

test('universalTaxonomy maps legacy flat categories into 4-layer hierarchical taxonomy', () => {
  const bio = classifyKnowledgeTaxonomy({
    title: 'Microorganisms and Bacterial Cell Structure',
    summary: 'Bacteria, archaea, fungi, and viruses across ecosystems.',
    rawCategory: 'Biology & Microbiology',
  });
  assert.equal(bio.layer, 'core_knowledge');
  assert.equal(bio.domainId, 'science_research');
  assert.equal(bio.subcategoryId, 'biology');

  const sec = classifyKnowledgeTaxonomy({
    title: 'OAuth 2.0 and TLS 1.3 Security',
    summary: 'RFC standards for PKI certificates and token authorization.',
    rawCategory: 'Cybersecurity',
  });
  assert.equal(sec.layer, 'technical_knowledge');
  assert.equal(sec.domainId, 'technology_cs');
  assert.equal(sec.subcategoryId, 'cybersecurity');
  assert.equal(sec.fastMoving, true);

  const econ = classifyKnowledgeTaxonomy({
    title: 'Inflation and Monetary Policy',
    summary: 'How central banks target inflation and GDP stability.',
    rawCategory: 'Economics & Finance',
  });
  assert.equal(econ.domainId, 'business_economics');
  assert.equal(econ.subcategoryId, 'economics');
});

test('knowledgeGraph expands queries along canonical concept chains and links facts cleanly', () => {
  const expanded = expandQueryWithConceptGraph('How do Transformers power LLMs?');
  assert.ok(expanded.matchedConcepts.includes('Transformers'));
  assert.ok(expanded.relatedConcepts.includes('Deep Learning'));
  assert.ok(expanded.relatedConcepts.includes('Large Language Models'));

  const block = formatConceptGraphBlock(expanded);
  assert.ok(block.includes('Deep Learning → Transformers → Large Language Models'));

  const graph = buildKnowledgeGraphFromFacts([
    sampleFact({
      id: 'f1',
      topic: 'TLS 1.3 and HTTPS Handshake',
      summary: 'TLS 1.3 secures HTTPS using X.509 Certificates and Cryptography.',
      category: 'Cybersecurity',
    }),
  ]);
  assert.ok(graph.nodes.some((n) => n.id === 'fact:f1'));
  assert.ok(graph.edges.some((e) => e.source === 'fact:f1' && e.relation === 'classified_in'));
  assert.ok(graph.edges.some((e) => e.source === 'fact:f1' && e.target === 'concept:tls-1-3'));
});

test('verificationEngine ranks primary/official domains ahead of unverified sources and flags duplicates/staleness', () => {
  assert.equal(
    assessSourceReliability(['https://datatracker.ietf.org/doc/html/rfc8446']).tier,
    'tier_1_primary',
  );
  assert.equal(
    assessSourceReliability(['https://developer.mozilla.org/en-US/docs/Web/HTTP']).tier,
    'tier_2_official_docs',
  );
  assert.equal(
    assessSourceReliability(['https://stackoverflow.com/questions/123']).tier,
    'tier_3_community',
  );
  assert.equal(assessSourceReliability([]).tier, 'tier_4_unverified');

  const report = auditKnowledgeBase(
    [
      sampleFact({
        id: 'dup-1',
        topic: 'OAuth 2.0 Security Best Practices',
        summary: 'OAuth 2.0 uses PKCE and short-lived access tokens for secure delegation.',
        category: 'Cybersecurity',
        verifiedAt: '2025-01-01T00:00:00.000Z',
      }),
      sampleFact({
        id: 'dup-2',
        topic: 'OAuth 2.0 Security Best Practices Guide',
        summary: 'OAuth 2.0 uses PKCE and short-lived access tokens for secure delegation. Older implicit flow is deprecated.',
        category: 'Cybersecurity',
        verifiedAt: '2026-12-01T00:00:00.000Z',
      }),
    ],
    { nowMs: Date.parse('2026-12-28T00:00:00.000Z') },
  );

  assert.equal(report.totals.verifiedFacts, 2);
  assert.ok(report.nearDuplicates.length >= 1);
  assert.equal(report.staleFacts.length, 1);
  assert.equal(report.staleFacts[0].id, 'dup-1');
  assert.ok(report.potentialConflicts.length >= 1);
  assert.ok(report.missingSubcategories.length > 0);
});

test('contextRetrieval enriches chunks with taxonomy/reliability metadata and favors Tier 1 on close ties', () => {
  const facts: VerifiedFact[] = [
    sampleFact({
      id: 'community',
      topic: 'TLS 1.3 Handshake Protocol',
      summary: 'TLS 1.3 handshake uses ECDHE key exchange and encrypts server certificates.',
      category: 'Cybersecurity',
      sourceUrls: ['https://stackoverflow.com/questions/999'],
    }),
    sampleFact({
      id: 'primary',
      topic: 'TLS 1.3 Handshake Protocol',
      summary: 'TLS 1.3 handshake uses ECDHE key exchange and encrypts server certificates for HTTPS.',
      category: 'Cybersecurity',
      sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc8446'],
    }),
  ];

  const hits = retrieveContextChunks({
    query: 'TLS 1.3 handshake ECDHE certificates',
    verifiedFacts: facts,
    enableReliabilityBoost: true,
    topK: 2,
  });

  assert.ok(hits.length >= 1);
  assert.equal(hits[0].sourceId, 'primary');
  assert.equal(hits[0].reliabilityTier, 'tier_1_primary');
  assert.equal(hits[0].domainId, 'technology_cs');
  assert.equal(hits[0].layer, 'technical_knowledge');

  const xml = formatContextBlock(hits);
  assert.ok(xml.includes('domain="technology_cs"'));
  assert.ok(xml.includes('layer="technical_knowledge"'));
  assert.ok(xml.includes('reliability="tier_1_primary"'));
});

test('comparative benchmark executes cleanly and verifies abstention guard', () => {
  const facts: VerifiedFact[] = [
    sampleFact({
      id: 'b1',
      topic: 'Microorganisms (Bacteria and Viruses)',
      summary: 'Bacteria are single-celled prokaryotes; viruses require host cells to replicate.',
      category: 'Biology',
      sourceUrls: ['https://nih.gov/microbiology'],
    }),
    sampleFact({
      id: 'b2',
      topic: 'OAuth 2.0 and OpenID Connect',
      summary: 'OAuth 2.0 delegates authorization while OpenID Connect adds identity tokens.',
      category: 'Cybersecurity',
      sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc6749'],
    }),
  ];
  const bench = runComparativeKnowledgeBenchmark(facts, 5);
  assert.equal(bench.baseline.totalCases, 12);
  assert.equal(bench.enhanced.totalCases, 12);
  assert.equal(bench.enhanced.abstentionAccuracy, 1);
  assert.ok(bench.hardSuite, 'hardSuite should be included in comparative benchmark');
  assert.equal(bench.hardSuite.baseline.totalCases, 10);
  assert.equal(bench.hardSuite.enhanced.totalCases, 10);
});

test('embeddingStore packs and decodes Float32 vectors with >2.5x savings and <1e-6 error', async () => {
  const { encodeFloat32Blob, decodeFloat32Blob } = await import('./embeddingStore.ts');
  const dims = 3072;
  const original = Array.from({ length: dims }, (_, i) => Math.sin(i * 0.013) * 0.5);
  const jsonBytes = JSON.stringify(original).length;
  const blob = encodeFloat32Blob(original);
  const decoded = decodeFloat32Blob(blob);

  assert.equal(blob.byteLength, dims * 4);
  assert.ok(jsonBytes / blob.byteLength > 2.5, 'Float32 BLOB should be >2.5x smaller than JSON');
  assert.equal(decoded.length, dims);

  let maxErr = 0;
  for (let i = 0; i < dims; i += 1) {
    maxErr = Math.max(maxErr, Math.abs(decoded[i] - original[i]));
  }
  assert.ok(maxErr < 1e-6, `Expected float error < 1e-6, got ${maxErr}`);
});

test('verificationEngine classifies official technical spec domains as Tier 1/2 instead of Tier 4', () => {
  assert.equal(assessSourceReliability(['https://raft.github.io/raft.pdf']).tier, 'tier_1_primary');
  assert.equal(
    assessSourceReliability(['https://webassembly.org/docs/high-level-goals/']).tier,
    'tier_2_official_docs',
  );
  assert.equal(
    assessSourceReliability(['https://opentelemetry.io/docs/concepts/']).tier,
    'tier_2_official_docs',
  );
  assert.equal(
    assessSourceReliability(['https://www.kernel.org/doc/html/latest/']).tier,
    'tier_2_official_docs',
  );
  assert.equal(
    assessSourceReliability(['https://ai.google.dev/gemini-api/docs/']).tier,
    'tier_2_official_docs',
  );
});

test('curationEngine builds duplicate clusters and safely merges preserving unique sources', async () => {
  const { initSqliteDb, resetSqliteDbForTests } = await import('../sqliteDb.ts');
  const { buildDuplicateClusters, mergeClusterPreserveProvenance } = await import(
    './curationEngine.ts'
  );
  initSqliteDb(':memory:');
  try {
    let facts: VerifiedFact[] = [
      sampleFact({
        id: 'dup-a',
        topic: 'OAuth 2.0 Security Best Practices',
        summary: 'OAuth 2.0 provides delegated authorization using access tokens, PKCE, and short-lived refresh tokens for web APIs.',
        category: 'Cybersecurity',
        sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc6749'],
        sourceTitles: ['RFC 6749'],
      }),
      sampleFact({
        id: 'dup-b',
        topic: 'OAuth 2.0 Security Best Practices and Delegation',
        summary: 'OAuth 2.0 enables delegated authorization using access tokens, PKCE, and short-lived refresh tokens across APIs.',
        category: 'Cybersecurity',
        sourceUrls: ['https://en.wikipedia.org/wiki/OAuth'],
        sourceTitles: ['Wikipedia OAuth'],
      }),
    ];

    const clusters = buildDuplicateClusters(facts);
    assert.equal(clusters.length, 1);
    assert.equal(clusters[0].recommendedPrimaryId, 'dup-a');
    assert.equal(clusters[0].mergedSourceCount, 2);

    const res = mergeClusterPreserveProvenance({
      facts,
      clusterId: clusters[0].clusterId,
      onSaveFact: (updated) => {
        facts = facts.map((f) => (f.id === updated.id ? updated : f));
      },
      onRemoveFact: (id) => {
        facts = facts.filter((f) => f.id !== id);
      },
    });

    assert.equal(facts.length, 1);
    assert.deepEqual(res.archivedIds, ['dup-b']);
    assert.equal(res.totalProvenanceUrls, 2);
    assert.equal(facts[0].sourceUrls.length, 2);
  } finally {
    resetSqliteDbForTests();
  }
});
