import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthUser, VerifiedFact } from '../src/types/assistant.ts';
import { executeKestrelChatTurn } from './chatOrchestrator.ts';

const TEST_USER: AuthUser = {
  id: 'guest-test-user',
  name: 'Guest Explorer',
  email: 'guest@kestrel.local',
  role: 'user',
  isGuest: true,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const DB_FACTS: VerifiedFact[] = [
  {
    id: 'fact-kestrel-engine-test',
    topic: 'Quantum Telemetry Protocol Spec',
    summary:
      'Kestrel Quantum Telemetry verifies every packet checksum at 60Hz before persisting to the local verified database.',
    category: 'Systems',
    sourceUrls: ['https://example.com/telemetry-spec'],
    sourceTitles: ['Telemetry Spec v2'],
    confidence: 0.97,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const HIGH_DEMAND_ERR = () =>
  Promise.reject(
    new Error(
      '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}',
    ),
  );

test('chatOrchestrator falls back cleanly to Kestrel verified database on Gemini 503 high demand', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-db-${Date.now()}`,
    userText: 'Explain the Quantum Telemetry Protocol Spec.',
    extraVerifiedFacts: DB_FACTS,
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.doesNotMatch(res.assistantMessage.content, /high demand|try again later/i);
  assert.match(res.assistantMessage.content, /60Hz/);
});

test('chatOrchestrator generates real multi-line code autonomously when Gemini hits 503', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-code-${Date.now()}`,
    userText: 'Write quicksort in Python',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.match(res.assistantMessage.content, /```python/);
  assert.match(res.assistantMessage.content, /def quicksort/);
  assert.doesNotMatch(res.assistantMessage.content, /high demand|try again/i);
});

test('chatOrchestrator builds prompt-tailored multi-line website artifact on Gemini 503', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-site-${Date.now()}`,
    userText: 'Build a coffee shop website called Ember Roast',
    forceRoute: 'website_builder',
    deps: {
      hasGeminiKey: () => true,
      generateWebsiteHtml: HIGH_DEMAND_ERR,
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(res.assistantMessage.verificationStatus, 'website_artifact');
  assert.ok(res.assistantMessage.artifact);
  assert.match(res.assistantMessage.artifact!.title, /Ember Roast/i);
  assert.match(res.assistantMessage.artifact!.html, /<!DOCTYPE html>/i);
  assert.ok(res.assistantMessage.artifact!.html.split('\n').length > 40);
  assert.match(res.assistantMessage.artifact!.html, /#d97706/i);
});

test('chatOrchestrator falls back to Wikipedia/News evidence when topic is not in local DB and Gemini spikes', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-wiki-${Date.now()}`,
    userText: 'Tell me about the XJ9 Robotic Protocol and Wakeman labs',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => ({
        contextText:
          'Wikipedia (Atacama Cosmology Telescope): Located on Cerro Toco in Chile, ACT measured cosmic microwave background polarization.',
        sources: [
          {
            title: 'Wikipedia — Atacama Cosmology Telescope',
            uri: 'https://en.wikipedia.org/wiki/Atacama_Cosmology_Telescope',
          },
        ],
      }),
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(res.assistantMessage.verificationStatus, 'verified_web');
  assert.match(res.assistantMessage.content, /XJ9 Robotic Protocol|Wakeman/i);
  assert.equal(res.assistantMessage.sources?.length, 1);
});

test('matchCasualGreeting never hijacks real Hindi questions containing partial substrings', async () => {
  const { matchCasualGreeting } = await import('../src/utils/greetingsCatalog.ts');
  const { cleanEvidenceSearchQuery } = await import('./newsSync.ts');

  assert.equal(matchCasualGreeting('कंप्यूटर कैसे चलता है?', []), null);
  assert.equal(matchCasualGreeting('कंप्यूटर साइंस क्या है?', []), null);
  assert.equal(matchCasualGreeting('धन्यवाद पत्र कैसे लिखें?', []), null);

  const realGreeting = matchCasualGreeting('आप कैसे हैं?', []);
  assert.ok(realGreeting);
  assert.equal(realGreeting?.category, 'how_are_you');

  const cleanedHindi = cleanEvidenceSearchQuery('कंप्यूटर साइंस क्या है?');
  assert.match(cleanedHindi, /कंप्यूटर साइंस/);
});

test('chatOrchestrator answers general Computer Science questions in English & Hindi without deflection', async () => {
  const csEn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-cs-en-${Date.now()}`,
    userText: 'what is computer science',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => ({ contextText: '', sources: [] }),
    },
  });

  assert.match(csEn.assistantMessage.content, /computer science|algorithms|computation/i);
  assert.doesNotMatch(csEn.assistantMessage.content, /how can i help you|here is how we can approach/i);

  const csHi = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-cs-hi-${Date.now()}`,
    userText: 'कंप्यूटर साइंस क्या है और यह कैसे काम करता है?',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => ({ contextText: '', sources: [] }),
    },
  });

  assert.match(csHi.assistantMessage.content, /कंप्यूटर|एल्गोरिदम|प्रोग्रामिंग/);
  assert.doesNotMatch(csHi.assistantMessage.content, /how can i help you/i);
});

test('chatOrchestrator routes out-of-database queries independently with live web lookup and 0 Gemini chat calls', async () => {
  let generateReplyCalls = 0;
  let fetchEvidenceCalls = 0;

  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-internet-lookup-${Date.now()}`,
    userText: 'What are the latest developments in operating system architecture today?',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: async () => {
        generateReplyCalls += 1;
        return { text: 'should not be called' };
      },
      fetchEvidence: async () => {
        fetchEvidenceCalls += 1;
        return {
          contextText:
            'Wikipedia (Operating system): An operating system manages CPU, memory, storage, and hardware devices so applications can run safely.',
          sources: [
            {
              title: 'Operating System Overview',
              uri: 'https://en.wikipedia.org/wiki/Operating_system',
            },
          ],
        };
      },
    },
  });

  assert.equal(generateReplyCalls, 0);
  assert.ok(fetchEvidenceCalls >= 1);
  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(res.assistantMessage.verificationStatus, 'verified_web');
  assert.match(res.assistantMessage.content, /operating system/i);
});

test('retrieveContextChunks bridges Hindi queries to English RAG chunks and enforces per-source diversity', async () => {
  const { retrieveContextChunks } = await import('./contextRetrieval.ts');

  const sampleFacts: VerifiedFact[] = [
    {
      id: 'fact-net-http',
      topic: 'HTTP Request Methods and TCP Networking',
      summary:
        'HTTP runs over TCP/QUIC networking and defines idempotent GET requests alongside POST, caching, and status codes.',
      category: 'Networking',
      sourceUrls: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview'],
      sourceTitles: ['MDN HTTP Overview'],
      confidence: 0.99,
      verifiedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'fact-bio-cell',
      topic: 'Mitochondria and Cellular Respiration',
      summary:
        'Mitochondria generate ATP energy molecules inside eukaryotic biological cells.',
      category: 'Biology',
      sourceUrls: ['https://example.com/bio'],
      sourceTitles: ['Cell Biology'],
      confidence: 0.95,
      verifiedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const multiChunksFromSameDoc = [1, 2, 3, 4].map((idx) => ({
    id: `chunk-pg-${idx}`,
    documentId: 'doc-postgres-guide',
    ownerId: 'admin-owner',
    projectId: null,
    accessScope: 'public_reference' as const,
    chunkIndex: idx,
    heading: `PostgreSQL Index Section ${idx}`,
    content: `PostgreSQL SQL database B-Tree index tuning and Python psycopg query optimization part ${idx}.`,
    tokenCount: 16,
    createdAt: '2026-12-01T00:00:00.000Z',
    documentTitle: 'PostgreSQL and Python SQL Guide',
    sourceType: 'public_reference' as const,
    sourceUrl: 'https://www.postgresql.org/docs/current/indexes.html',
  }));

  const hindiNetworkingHits = retrieveContextChunks({
    query: 'कंप्यूटर नेटवर्किंग और HTTP कैसे काम करता है?',
    verifiedFacts: sampleFacts,
    topK: 3,
    minScore: 0.24,
  });

  assert.ok(hindiNetworkingHits.length >= 1);
  assert.equal(hindiNetworkingHits[0].sourceId, 'fact-net-http');
  assert.ok(!hindiNetworkingHits.some((h) => h.sourceId === 'fact-bio-cell'));

  const diversityHits = retrieveContextChunks({
    query: 'पायथन डेटाबेस SQL इंडेक्स',
    verifiedFacts: sampleFacts,
    knowledgeChunks: multiChunksFromSameDoc,
    topK: 5,
    minScore: 0.24,
  });

  const pgDocCount = diversityHits.filter((h) => h.sourceId === 'doc-postgres-guide').length;
  assert.ok(pgDocCount >= 1 && pgDocCount <= 2, `Expected max 2 chunks per sourceId, got ${pgDocCount}`);
});

test('buildBilingualSearchQueries normalizes Hindi+English coding and localized news intents cleanly', async () => {
  const { buildBilingualSearchQueries } = await import('./newsSync.ts');
  const { detectCodingQueryIntent } = await import('../src/utils/knowledgeEngine.ts');

  const hindiCoding = buildBilingualSearchQueries(
    'पायथन में binary search का कोड लिखें और time complexity समझाएं',
  );
  assert.equal(hindiCoding.hasHindiScript, true);
  assert.equal(hindiCoding.isCodingQuery, true);
  assert.match(hindiCoding.englishTechnicalQuery, /python/i);
  assert.match(hindiCoding.englishTechnicalQuery, /binary/i);

  const hindiNews = buildBilingualSearchQueries(
    'भारत के अंतरिक्ष मिशन चंद्रयान और आज की ताज़ा ख़बर बताओ',
  );
  assert.equal(hindiNews.wantsNewsOrCurrentEvents, true);
  assert.equal(hindiNews.wantsIndiaRegionalNews, true);
  assert.equal(detectCodingQueryIntent('Write a TypeScript debounce function with generics'), true);
  assert.equal(detectCodingQueryIntent('What is the capital of France?'), false);
});

test('chatOrchestrator triggers independent live web lookup when RAG score is weak on unknown technical queries', async () => {
  let generateReplyCalls = 0;
  let fetchEvidenceCalls = 0;

  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-web-enrich-${Date.now()}`,
    userText: 'Explain Raft distributed consensus leader election edge cases cleanly',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: async () => {
        generateReplyCalls += 1;
        return { text: 'should not be called' };
      },
      fetchEvidence: async () => {
        fetchEvidenceCalls += 1;
        return {
          contextText:
            'Wikipedia (Raft (algorithm)): Raft elects a single leader per term using randomized election timeouts.',
          sources: [
            {
              title: 'Wikipedia — Raft (algorithm)',
              uri: 'https://en.wikipedia.org/wiki/Raft_(algorithm)',
            },
          ],
        };
      },
    },
  });

  assert.equal(generateReplyCalls, 0);
  assert.ok(fetchEvidenceCalls >= 1);
  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(res.assistantMessage.verificationStatus, 'verified_web');
  assert.equal(res.assistantMessage.sources?.[0]?.title, 'Wikipedia — Raft (algorithm)');
});

test('retrieveContextChunks rejects baseline cosine noise with zero lexical overlap', async () => {
  const { retrieveContextChunks } = await import('./contextRetrieval.ts');

  // Vector [1, 0] vs [0.72, 0.694] -> cosine ~ 0.72 (typical unrelated CS/tech baseline cosine)
  const unrelatedFact: VerifiedFact = {
    id: 'fact-wasm-noise',
    topic: 'WebAssembly Browser Sandbox',
    summary: 'WebAssembly executes portable binary modules inside modern browser engines.',
    category: 'Web Engineering',
    sourceUrls: ['https://en.wikipedia.org/wiki/WebAssembly'],
    sourceTitles: ['Wikipedia — WebAssembly'],
    embedding: [0.72, 0.694],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  // High semantic alignment [0.91, 0.41] (~0.91 cosine) without exact words still retrieves
  const strongSemanticFact: VerifiedFact = {
    id: 'fact-binary-search-semantic',
    topic: 'Divide and Conquer Sorted Array Lookup',
    summary: 'Repeatedly halving the interval locates items in logarithmic time.',
    category: 'Algorithms',
    sourceUrls: ['https://en.wikipedia.org/wiki/Binary_search'],
    sourceTitles: ['Wikipedia — Binary Search'],
    embedding: [0.91, 0.414],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const results = retrieveContextChunks({
    query: 'Write a binary search function in Python',
    queryEmbedding: [1, 0],
    verifiedFacts: [unrelatedFact, strongSemanticFact],
    topK: 5,
    minScore: 0.24,
  });

  assert.ok(!results.some((r) => r.sourceId === 'fact-wasm-noise'));
  assert.ok(results.some((r) => r.sourceId === 'fact-binary-search-semantic'));
});

test('retrieveContextChunks deduplicates near-identical facts and honors scopedDocumentIds', async () => {
  const { retrieveContextChunks } = await import('./contextRetrieval.ts');

  const dupFacts: VerifiedFact[] = [
    {
      id: 'fact-oauth-1',
      topic: 'OAuth 2.0 Authorization Framework',
      summary: 'OAuth 2.0 defines authorization flows with access tokens, refresh tokens, and PKCE for public clients.',
      category: 'Security',
      sourceUrls: ['https://oauth.net/2/'],
      sourceTitles: ['OAuth 2.0 Spec'],
      confidence: 0.99,
      verifiedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'fact-oauth-2',
      topic: 'OAuth 2.0 Authorization Framework Refresh',
      summary: 'OAuth 2.0 defines authorization flows with access tokens, refresh tokens, and PKCE for public clients and SPAs.',
      category: 'Security',
      sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc6749'],
      sourceTitles: ['RFC 6749'],
      confidence: 0.98,
      verifiedAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'fact-oauth-pkce',
      topic: 'PKCE Security Extension',
      summary: 'Proof Key for Code Exchange prevents authorization code interception attacks in native and browser apps.',
      category: 'Security',
      sourceUrls: ['https://oauth.net/2/pkce/'],
      sourceTitles: ['OAuth PKCE'],
      confidence: 0.97,
      verifiedAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ];

  const deduped = retrieveContextChunks({
    query: 'OAuth 2.0 access tokens authorization PKCE',
    verifiedFacts: dupFacts,
    topK: 3,
    minScore: 0.24,
  });

  const oauthMainCount = deduped.filter((r) => r.sourceId.startsWith('fact-oauth-')).length;
  assert.ok(oauthMainCount <= 2, `Expected near-duplicate OAuth facts deduplicated, got ${oauthMainCount}`);
  assert.ok(deduped.some((r) => r.sourceId === 'fact-oauth-pkce'));

  const chunks = [
    {
      id: 'chunk-a1',
      documentId: 'kdoc-pinned-a',
      ownerId: 'user-1',
      projectId: null,
      accessScope: 'private_user' as const,
      chunkIndex: 0,
      heading: 'Overview',
      content: 'Custom internal runbook for zero-downtime blue-green database migrations.',
      tokenCount: 10,
      createdAt: '2026-12-01T00:00:00.000Z',
      documentTitle: 'Migration Runbook',
      sourceType: 'manual_note' as const,
    },
    {
      id: 'chunk-b1',
      documentId: 'kdoc-other-b',
      ownerId: 'user-1',
      projectId: null,
      accessScope: 'private_user' as const,
      chunkIndex: 0,
      heading: 'Unrelated',
      content: 'Gardening tips for growing tomatoes.',
      tokenCount: 6,
      createdAt: '2026-12-01T00:00:00.000Z',
      documentTitle: 'Garden Notes',
      sourceType: 'manual_note' as const,
    },
  ];

  const scoped = retrieveContextChunks({
    query: 'Summarize the key takeaways',
    verifiedFacts: dupFacts,
    knowledgeChunks: chunks,
    scopedDocumentIds: ['kdoc-pinned-a'],
    topK: 4,
    minScore: 0.24,
  });
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].sourceId, 'kdoc-pinned-a');
});

test('parseImageDataUrlPart validates safe raster images and independent workspace handles attachments + onDelta streaming', async () => {
  const { parseImageDataUrlPart } = await import('./gemini.ts');
  const { rewindConversationMessages } = await import('./store.ts');

  const pngPart = parseImageDataUrlPart('data:image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(pngPart, {
    inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' },
  });
  assert.equal(parseImageDataUrlPart('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(parseImageDataUrlPart('https://example.com/img.png'), null);

  const streamedDeltas: string[] = [];
  let generateReplyCalls = 0;
  const convId = `conv-test-vision-${Date.now()}`;

  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: convId,
    userText: 'Describe this screenshot please.',
    attachments: [
      {
        id: 'att-img-1',
        name: 'screen.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
        kind: 'image',
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ],
    onDelta: (delta) => streamedDeltas.push(delta),
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: async () => {
        generateReplyCalls += 1;
        return { text: 'should not be called' };
      },
    },
  });

  assert.equal(generateReplyCalls, 0);
  assert.equal(turn.assistantMessage.providerUsed, 'kestrel-native');
  assert.match(turn.assistantMessage.content, /screen\.png/);
  assert.ok(streamedDeltas.length >= 1);
  assert.equal(turn.conversation.messages.length, 2);

  const rewound = rewindConversationMessages(TEST_USER.id, convId, 0);
  assert.ok(rewound);
  assert.equal(rewound?.messages.length, 0);
});

test('chatOrchestrator answers microorganism and human organ questions thoroughly even offline and never hijacks with casual chat', async () => {
  const { cleanEvidenceSearchQuery } = await import('./newsSync.ts');
  assert.equal(cleanEvidenceSearchQuery('what does my organs do?'), 'organs');
  assert.equal(cleanEvidenceSearchQuery('what is a microorganism?'), 'microorganism');

  const microTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-micro-${Date.now()}`,
    userText: 'what is microorganism',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => ({
        contextText:
          'Wikipedia (Microorganism): A microorganism, or microbe, is an organism of microscopic size, which may exist in its single-celled form or as a colony of cells.',
        sources: [
          {
            title: 'Wikipedia — Microorganism',
            uri: 'https://en.wikipedia.org/wiki/Microorganism',
          },
        ],
      }),
    },
  });

  assert.match(microTurn.assistantMessage.content, /bacteria|archaea|microscopic|microbe/i);
  assert.doesNotMatch(microTurn.assistantMessage.content, /couldn't fetch|tell me a little more/i);

  const organTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-organs-${Date.now()}`,
    userText: 'what does human organs do in our life?',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => ({
        contextText:
          'Wikipedia (Organ (biology)): In a multicellular organism, an organ is a collection of tissues joined in a structural unit to serve a common function.',
        sources: [
          {
            title: 'Wikipedia — Organ (biology)',
            uri: 'https://en.wikipedia.org/wiki/Organ_(biology)',
          },
        ],
      }),
    },
  });

  assert.match(organTurn.assistantMessage.content, /heart|lungs|brain|kidneys|liver|tissues/i);
  assert.doesNotMatch(organTurn.assistantMessage.content, /day going so far|chat about that/i);
});

test('chatOrchestrator synthesizes live web evidence autonomously without Gemini and falls back cleanly on weak RAG matches', async () => {
  let generateReplyCalls = 0;
  const liveTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-live-inject-${Date.now()}`,
    userText: 'what is the JADES-GS-z14-0 galaxy discovery?',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      fetchEvidence: async () => ({
        contextText:
          'Wikipedia (JADES-GS-z14-0): JADES-GS-z14-0 is a high-redshift Lyman-break galaxy in Fornax observed by the James Webb Space Telescope.',
        sources: [
          {
            title: 'Wikipedia — JADES-GS-z14-0',
            uri: 'https://en.wikipedia.org/wiki/JADES-GS-z14-0',
          },
        ],
      }),
      generateReply: async () => {
        generateReplyCalls += 1;
        return { text: 'should not be called' };
      },
    },
  });

  assert.equal(generateReplyCalls, 0);
  assert.equal(liveTurn.assistantMessage.providerUsed, 'kestrel-native');
  assert.match(liveTurn.assistantMessage.content, /high-redshift Lyman-break galaxy/);
  assert.equal(liveTurn.assistantMessage.verificationStatus, 'verified_web');
  assert.equal(liveTurn.assistantMessage.sources?.[0]?.uri, 'https://en.wikipedia.org/wiki/JADES-GS-z14-0');

  // Even when a weak partial fact exists (score < 0.56), live web lookup runs independently
  const weakPartialFact: VerifiedFact = {
    id: 'fact-weak-partial',
    topic: 'General Cellular Enzyme Overview',
    summary: 'Cells utilize specialized biological catalysts across tissues.',
    category: 'Biology',
    sourceUrls: ['https://example.com/cell'],
    sourceTitles: ['General Biology'],
    confidence: 0.7,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  let fallbackWebFetched = false;
  const weakRagTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-weak-rag-${Date.now()}`,
    userText: 'Explain mitochondrial enzymes in cellular respiration',
    extraVerifiedFacts: [weakPartialFact],
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => {
        fallbackWebFetched = true;
        return {
          contextText:
            'Wikipedia (Mitochondrion): Mitochondria generate most of the chemical energy via oxidative phosphorylation and electron transport enzymes.',
          sources: [
            {
              title: 'Wikipedia — Mitochondrion',
              uri: 'https://en.wikipedia.org/wiki/Mitochondrion',
            },
          ],
        };
      },
    },
  });

  assert.equal(fallbackWebFetched, true);
  assert.equal(weakRagTurn.assistantMessage.verificationStatus, 'verified_web');
  assert.match(weakRagTurn.assistantMessage.content, /oxidative phosphorylation/i);
});

test('Independent Adaptive Workspace solves compound math + comparison without Gemini or Elo noise and keeps Gemini for Website Builder', async () => {
  const { splitComparisonEntities } = await import('./newsSync.ts');
  const entities = splitComparisonEntities(
    'Calculate 18% of 2400 and compare SQLite vs PostgreSQL briefly',
    'Calculate 18% of 2400 and compare SQLite vs PostgreSQL briefly',
  );
  assert.deepEqual(entities, ['SQLite', 'PostgreSQL']);

  let generateReplyCalls = 0;
  const compoundTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-compound-${Date.now()}`,
    userText: 'Calculate 18% of 2400 and compare SQLite vs PostgreSQL briefly',
    deps: {
      hasGeminiKey: () => true,
      generateReply: async () => {
        generateReplyCalls += 1;
        return { text: 'should not run' };
      },
      fetchEvidence: async () => ({
        contextText:
          'Wikipedia (SQLite): SQLite is an embedded serverless SQL database engine stored in a single cross-platform file.\n\nWikipedia (PostgreSQL): PostgreSQL is a client-server open-source object-relational database system built for concurrent ACID workloads.',
        sources: [
          { title: 'Wikipedia — SQLite', uri: 'https://en.wikipedia.org/wiki/SQLite' },
          { title: 'Wikipedia — PostgreSQL', uri: 'https://en.wikipedia.org/wiki/PostgreSQL' },
        ],
      }),
    },
  });

  assert.equal(generateReplyCalls, 0);
  assert.equal(compoundTurn.assistantMessage.providerUsed, 'kestrel-native');
  assert.match(compoundTurn.assistantMessage.content, /432/);
  assert.match(compoundTurn.assistantMessage.content, /SQLite/);
  assert.match(compoundTurn.assistantMessage.content, /PostgreSQL/);
  assert.doesNotMatch(compoundTurn.assistantMessage.content, /Elo rating/i);

  let siteGeminiCalled = false;
  const siteConvId = `conv-test-site-indep-${Date.now()}`;
  const siteTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: siteConvId,
    userText: 'Build a coffee shop website called Cedar Beans',
    forceRoute: 'website_builder',
    deps: {
      hasGeminiKey: () => true,
      generateWebsiteHtml: async () => {
        siteGeminiCalled = true;
        return {
          title: 'Should Not Run',
          replyText: 'Should not run.',
          modelUsed: 'gemini-helium',
          html: '<!DOCTYPE html><html><body>Should not run</body></html>',
        };
      },
    },
  });

  assert.equal(siteGeminiCalled, false);
  assert.equal(siteTurn.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(siteTurn.assistantMessage.modelUsed, 'vesper-independent-coder-v2');
  assert.equal(siteTurn.assistantMessage.verificationStatus, 'website_artifact');
  assert.ok(siteTurn.assistantMessage.artifact);

  const followUpEditTurn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: siteConvId,
    userText: 'Add an interactive FAQ section and switch to a dark theme',
  });
  assert.equal(followUpEditTurn.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(followUpEditTurn.assistantMessage.modelUsed, 'vesper-independent-coder-v2');
  assert.ok(followUpEditTurn.assistantMessage.artifact);
  assert.match(followUpEditTurn.assistantMessage.artifact!.html, /id="faq"/);
  assert.match(followUpEditTurn.assistantMessage.artifact!.html, /vesper-theme-override/);
  assert.match(followUpEditTurn.assistantMessage.artifact!.html, /Cedar Beans/i);
  assert.match(followUpEditTurn.assistantMessage.content, /iteratively/i);
});

test('Always-On Live Internet Pipeline fetches live evidence even when a strong local fact exists', async () => {
  let liveWebCalled = 0;
  const turn = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-always-web-${Date.now()}`,
    userText: 'What is HTTPS encryption?',
    extraVerifiedFacts: [
      {
        id: 'fact-https-local',
        topic: 'HTTPS encryption',
        summary: 'HTTPS encrypts HTTP traffic over TLS to protect confidentiality and integrity.',
        category: 'Security',
        sourceUrls: ['https://example.org/https-local'],
        sourceTitles: ['Local HTTPS Reference'],
        confidence: 0.99,
        verifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    deps: {
      fetchEvidence: async () => {
        liveWebCalled += 1;
        return {
          contextText:
            'Wikipedia (HTTPS): Hypertext Transfer Protocol Secure (HTTPS) is an extension of HTTP encrypted using Transport Layer Security (TLS).',
          sources: [
            {
              title: 'Wikipedia — HTTPS',
              uri: 'https://en.wikipedia.org/wiki/HTTPS',
              fetchedAt: new Date().toISOString(),
            },
          ],
        };
      },
    },
  });

  assert.equal(liveWebCalled, 1);
  assert.equal(turn.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(turn.assistantMessage.verificationStatus, 'verified_web');
  assert.ok(
    turn.assistantMessage.sources?.some((s) => s.uri === 'https://en.wikipedia.org/wiki/HTTPS'),
  );
});
