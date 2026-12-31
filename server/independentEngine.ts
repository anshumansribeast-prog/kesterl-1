import type {
  AuthUser,
  ChatMessage,
  DetectedLanguageResult,
  GroundingSource,
  LanguageCode,
  MemoryNote,
  MultimodalAttachment,
  PipelineStep,
  ProjectWebsiteProfile,
  ReasoningEffort,
  RouteDecision,
  VerificationStatus,
  VerifiedFact,
} from '../src/types/assistant.ts';
import { retrieveContextChunks, type KnowledgeChunk } from './contextRetrieval.ts';
import { expandQueryWithConceptGraph } from './knowledge/knowledgeGraph.ts';
import { synthesizeAcrossDocuments } from './knowledge/documentSynthesis.ts';
import { classifyKnowledgeTaxonomy } from './knowledge/universalTaxonomy.ts';
import {
  detectExactMathQuery,
  safeEvaluateMathExpression,
} from './knowledgeIngestion.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';
import {
  cleanEvidenceSearchQuery,
  fetchWikipediaAndGoogleEvidence,
  splitComparisonEntities,
} from './newsSync.ts';
import { loadCombinedDatasetSplits } from './training/datasetPipeline.ts';
import { getActiveModelVersionRecord } from './sqliteDb.ts';
import {
  detectNewsOrTimeSensitiveIntent,
  needsLiveWebEvidenceQuery,
} from '../src/utils/knowledgeEngine.ts';
import { formatMarkdownCodeBlocks } from '../src/utils/codeFormatter.ts';
import type {
  LearningModePlan,
  ReasoningPlan,
  VesperIntentResult,
} from './core/index.ts';

export interface IndependentAdaptiveTurnInput {
  authUser: AuthUser;
  userText: string;
  history: ChatMessage[];
  reasoningMode: ReasoningEffort;
  detectedLanguage: DetectedLanguageResult;
  preferredLanguage?: LanguageCode;
  verifiedFacts: VerifiedFact[];
  authorizedDocChunks: ReturnType<typeof import('./sqliteDb.ts').listAuthorizedKnowledgeChunks>;
  activeProjects: ProjectWebsiteProfile[];
  greetingQuotes: import('../src/types/assistant.ts').GreetingQuote[];
  memoryNotes: MemoryNote[];
  memoryNotesUsed: MemoryNote[];
  pastTurnSummaryBlock?: string;
  projectContinuityBlock?: string;
  attachments?: MultimodalAttachment[];
  scopedDocumentIds?: string[];
  internetLookupEnabled: boolean;
  vesperIntent: VesperIntentResult;
  reasoningPlan: ReasoningPlan;
  learningPlan: LearningModePlan;
  fetchEvidence?: typeof fetchWikipediaAndGoogleEvidence;
  onDelta?: (delta: string) => void;
}

export interface IndependentAdaptiveTurnResult {
  replyText: string;
  route: RouteDecision;
  verificationStatus: VerificationStatus;
  modelUsed: string;
  retrievedFromInternet: boolean;
  sources: GroundingSource[];
  contextChunksUsed: KnowledgeChunk[];
  steps: PipelineStep[];
  activeAdapterVersion: string | null;
}

let cachedTrainedCorpus: { expiresAt: number; facts: VerifiedFact[] } | null = null;

function loadTrainedCorpusFacts(): VerifiedFact[] {
  const now = Date.now();
  if (cachedTrainedCorpus && now < cachedTrainedCorpus.expiresAt) {
    return cachedTrainedCorpus.facts;
  }
  try {
    const splits = loadCombinedDatasetSplits(15);
    const facts: VerifiedFact[] = splits.train.slice(0, 120).map((s) => ({
      id: `corpus-${s.id}`,
      topic: s.prompt.replace(/^(?:Explain|What is|Define|Summarize)\s+/i, '').slice(0, 120),
      summary: s.completion,
      category: s.domain,
      sourceUrls: s.sourceUrl ? [s.sourceUrl] : ['https://vesper.local/open-corpus'],
      sourceTitles: [`Vesper Open Corpus (${s.domain})`],
      confidence: Math.max(0.85, Math.min(0.98, s.qualityScore)),
      verifiedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    cachedTrainedCorpus = { expiresAt: now + 30_000, facts };
    return facts;
  } catch {
    return [];
  }
}

function extractEmbeddedMathSubclause(userText: string): {
  expression: string;
  formattedResult: string;
  remainderQuery: string;
} | null {
  const pctMatch = userText.match(
    /(?:calculate|compute|find|what(?:'s| is))\s+([0-9]+(?:\.[0-9]+)?)\s*%\s*(?:of|ka)\s+([0-9(),.]+)/i,
  );
  if (pctMatch) {
    const cleanTarget = pctMatch[2].replace(/,/g, '');
    const expr = `(${pctMatch[1]} / 100) * (${cleanTarget})`;
    const evalRes = safeEvaluateMathExpression(expr);
    if (evalRes.ok && evalRes.formatted !== undefined) {
      const remainder = userText
        .replace(pctMatch[0], '')
        .replace(/^\s*(?:and|also|,|then)\s+/i, '')
        .trim();
      if (remainder.length >= 4) {
        return {
          expression: `${pctMatch[1]}% of ${pctMatch[2]}`,
          formattedResult: evalRes.formatted,
          remainderQuery: remainder,
        };
      }
    }
  }

  const arithMatch = userText.match(
    /(?:calculate|compute|evaluate|solve)\s+([0-9(),.\s+\-*/^]+)\s+(?:and|then)\s+(.{6,})/i,
  );
  if (arithMatch) {
    const expr = arithMatch[1].trim();
    if (/[+\-*/^]/.test(expr)) {
      const evalRes = safeEvaluateMathExpression(expr);
      if (evalRes.ok && evalRes.formatted !== undefined) {
        return {
          expression: expr,
          formattedResult: evalRes.formatted,
          remainderQuery: arithMatch[2].trim(),
        };
      }
    }
  }

  return null;
}

function trimSentenceBoundary(text: string, maxLen: number): string {
  const clean = text.replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastPeriod = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('। '),
  );
  if (lastPeriod >= Math.floor(maxLen * 0.45)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  return lastSpace >= Math.floor(maxLen * 0.5)
    ? `${slice.slice(0, lastSpace).trim()}...`
    : `${slice.trim()}...`;
}

function cleanEvidenceBlocks(contextText: string): Array<{ label: string; text: string }> {
  return contextText
    .replace(/<[^>]+>/g, ' ')
    .split(/\n{2,}/)
    .map((block) => {
      const labelMatch = block.match(
        /^(Wikipedia\s*\([^)]+\)|DuckDuckGo[^:]*|MDN Web Docs[^:]*|StackOverflow[^:]*|Live News[^:]*):\s*([\s\S]+)$/i,
      );
      const rawBody = labelMatch ? labelMatch[2] : block;
      const cleanedBody = rawBody
        .replace(/={2,}\s*[^=]+\s*={2,}/g, ' ')
        .replace(/\[\d+\]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        label: (labelMatch?.[1] || 'Reference').replace(/\s*,?\s*retrieved\s+\d{4}-\d{2}-\d{2}/i, '').trim(),
        text: cleanedBody,
      };
    })
    .filter((b) => b.text.length >= 30);
}

function formatComparisonReply(input: {
  entities: string[];
  query: string;
  evidenceText: string;
  localChunks: KnowledgeChunk[];
  reasoningMode: ReasoningEffort;
  langCode: DetectedLanguageResult['code'];
}): string {
  const [entityA, entityB] = input.entities;
  const blocks = cleanEvidenceBlocks(input.evidenceText);

  const findSummaryForEntity = (entity: string): string => {
    const entLower = entity.toLowerCase();
    const labelMatch = blocks.find((b) => b.label.toLowerCase().includes(entLower));
    if (labelMatch) {
      return trimSentenceBoundary(labelMatch.text, input.reasoningMode === 'deep' ? 560 : 380);
    }
    const startsWithMatch = blocks.find((b) => b.text.toLowerCase().startsWith(entLower));
    if (startsWithMatch) {
      return trimSentenceBoundary(startsWithMatch.text, input.reasoningMode === 'deep' ? 560 : 380);
    }
    const chunkLabelMatch = input.localChunks.find((c) => c.title.toLowerCase().includes(entLower));
    if (chunkLabelMatch) {
      return trimSentenceBoundary(chunkLabelMatch.text, input.reasoningMode === 'deep' ? 560 : 380);
    }
    const blockMatch = blocks.find((b) => b.text.toLowerCase().includes(entLower));
    if (blockMatch) {
      return trimSentenceBoundary(blockMatch.text, input.reasoningMode === 'deep' ? 560 : 380);
    }
    const chunkMatch = input.localChunks.find((c) => c.text.toLowerCase().includes(entLower));
    if (chunkMatch) {
      return trimSentenceBoundary(chunkMatch.text, input.reasoningMode === 'deep' ? 560 : 380);
    }
    return '';
  };

  const summaryA = findSummaryForEntity(entityA);
  const summaryB = findSummaryForEntity(entityB);

  const extractFirstSentence = (txt: string) => {
    const m = txt.match(/[^.!?।]+[.!?।]+/);
    return m ? m[0].trim() : trimSentenceBoundary(txt, 170);
  };

  const headingCompare =
    input.langCode === 'hi'
      ? `**${entityA} बनाम ${entityB} — तुलना**`
      : `**${entityA} vs ${entityB} — Structured Comparison**`;

  const lines: string[] = [headingCompare, ''];
  if (summaryA) {
    lines.push(`- **${entityA}:** ${summaryA}`);
  }
  if (summaryB && summaryB !== summaryA) {
    lines.push(`- **${entityB}:** ${summaryB}`);
  }

  if (summaryA && summaryB && summaryA !== summaryB) {
    lines.push('');
    lines.push('| Dimension | ' + entityA + ' | ' + entityB + ' |');
    lines.push('| --- | --- | --- |');
    lines.push(
      `| Core Profile | ${extractFirstSentence(summaryA).replace(/\|/g, '/')} | ${extractFirstSentence(summaryB).replace(/\|/g, '/')} |`,
    );

    const remainingA = summaryA.replace(extractFirstSentence(summaryA), '').trim();
    const remainingB = summaryB.replace(extractFirstSentence(summaryB), '').trim();
    if (remainingA || remainingB) {
      lines.push(
        `| Key Characteristics | ${trimSentenceBoundary(remainingA || summaryA, 160).replace(/\|/g, '/')} | ${trimSentenceBoundary(remainingB || summaryB, 160).replace(/\|/g, '/')} |`,
      );
    }
  }

  const extraBlocks = blocks
    .filter(
      (b) =>
        !summaryA.includes(b.text.slice(0, 40)) &&
        !summaryB.includes(b.text.slice(0, 40)),
    )
    .slice(0, input.reasoningMode === 'fast' ? 1 : 2);

  if (extraBlocks.length > 0 && input.reasoningMode !== 'fast') {
    lines.push('');
    lines.push('### Additional Context');
    for (const blk of extraBlocks) {
      lines.push(`- **${blk.label}:** ${trimSentenceBoundary(blk.text, 280)}`);
    }
  }

  if (lines.length <= 2) return '';
  return lines.join('\n');
}

function buildAdaptiveAttachmentReply(
  query: string,
  attachments: MultimodalAttachment[],
  langCode: DetectedLanguageResult['code'],
): string | null {
  const withText = attachments.filter((a) => a.extractedText && a.extractedText.trim().length > 0);
  const imageOnly = attachments.filter(
    (a) => a.kind === 'image' && (!a.extractedText || a.extractedText.trim().length === 0),
  );
  if (withText.length === 0 && imageOnly.length === 0) return null;

  const queryWords = cleanEvidenceSearchQuery(query)
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const sections = withText.slice(0, 3).map((att) => {
    const text = att.extractedText!.trim();
    const paragraphs = text
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 15);
    const ranked = [...paragraphs].sort((a, b) => {
      const aLower = a.toLowerCase();
      const bLower = b.toLowerCase();
      const scoreA = queryWords.reduce((acc, w) => acc + (aLower.includes(w) ? 1 : 0), 0);
      const scoreB = queryWords.reduce((acc, w) => acc + (bLower.includes(w) ? 1 : 0), 0);
      return scoreB - scoreA;
    });
    const excerpts = ranked.slice(0, 3).map((p) => `- ${trimSentenceBoundary(p, 260)}`);
    return `**${att.name}** (${att.kind})\n${excerpts.join('\n') || `- ${trimSentenceBoundary(text, 360)}`}`;
  });

  for (const img of imageOnly.slice(0, 3)) {
    const sizeKb = Math.max(1, Math.round((img.sizeBytes || 0) / 1024));
    sections.push(
      langCode === 'hi'
        ? `**${img.name}** (${img.mimeType}, ~${sizeKb} KB) — फ़ाइल मेटाडेटा स्वतंत्र एडैप्टिव वर्कस्पेस में प्राप्त हुआ। सामान्य चैट में बाहरी Gemini विज़न API अलग रखे जाने के कारण बिना टेक्स्ट/OCR के पिक्सेल-स्तरीय विश्लेषण ऑफ़लाइन है।`
        : `**${img.name}** (${img.mimeType}, ~${sizeKb} KB) — Image file received in Vesper Adaptive Workspace. Pixel-level visual inspection requires an OCR text extract or caption because external Gemini vision API calls are decoupled from normal chat.`,
    );
  }

  const intro =
    langCode === 'hi'
      ? 'आपके अपलोड किए गए दस्तावेज़/फ़ाइल का विश्लेषण:'
      : 'Based on your attached file(s) analyzed in Vesper Adaptive Workspace:';
  return `${intro}\n\n${sections.join('\n\n')}`;
}

function formatAdaptiveStructuredBody(input: {
  baseReply: string;
  query: string;
  reasoningMode: ReasoningEffort;
  learningPlan: LearningModePlan;
  vesperIntent: VesperIntentResult;
  docSynthesisSummary?: string;
  projectContinuityBlock?: string;
  langCode: DetectedLanguageResult['code'];
}): string {
  let out = input.baseReply.trim();

  if (input.docSynthesisSummary && !out.includes('Synthesis')) {
    if (input.reasoningMode !== 'fast') {
      out += `\n\n### Cross-Referenced Local Sources\n${input.docSynthesisSummary}`;
    }
  }

  if (input.reasoningMode === 'deep' && input.projectContinuityBlock) {
    out += `\n\n### Workspace & Project Alignment\n- Connected to active workspace continuity context for this project.`;
  }

  if (
    input.learningPlan.isLearningMode &&
    input.learningPlan.wantsQuizOrPractice &&
    !/practice|question|try this/i.test(out)
  ) {
    out +=
      input.langCode === 'hi'
        ? `\n\n**अभ्यास जाँच (${input.learningPlan.level}):** क्या आप चाहेंगे कि मैं **${input.learningPlan.topic}** पर एक छोटा व्यावहारिक उदाहरण या क्विज़ दूँ?`
        : `\n\n**Practice Check (${input.learningPlan.level}):** Would you like a quick hands-on example or 2-question check on **${input.learningPlan.topic}** next?`;
  }

  return formatMarkdownCodeBlocks(out);
}

function emitStreamChunks(text: string, onDelta?: (delta: string) => void): void {
  if (!onDelta || !text) return;
  const words = text.split(/(\s+)/);
  let buffer = '';
  for (const part of words) {
    buffer += part;
    if (buffer.length >= 28) {
      onDelta(buffer);
      buffer = '';
    }
  }
  if (buffer) {
    onDelta(buffer);
  }
}

export async function runIndependentAdaptiveTurn(
  input: IndependentAdaptiveTurnInput,
): Promise<IndependentAdaptiveTurnResult> {
  const isAdmin = input.authUser.role === 'admin';
  const activeVersion = (() => {
    try {
      return getActiveModelVersionRecord()?.version ?? null;
    } catch {
      return null;
    }
  })();

  const adaptiveModelId = activeVersion
    ? `vesper-adaptive-${activeVersion.replace(/^vesper-adapter-?/i, '')}`
    : 'vesper-adaptive-v1';

  const steps: PipelineStep[] = [
    {
      label: 'Vesper Adaptive Intent & Reasoning Plan',
      detail: `${input.vesperIntent.summary} · ${input.reasoningPlan.taskKind} (${input.reasoningMode} mode)`,
      status: 'done',
    },
    {
      label: 'Independent Execution Engine',
      detail: `Running autonomously without external Gemini chat API dependency${
        activeVersion ? ` (active checkpoint: ${activeVersion})` : ''
      }.`,
      status: 'done',
    },
  ];

  // 1. Check compound prompt with an embedded math expression (e.g. "Calculate 18% of 2400 and compare SQLite vs PostgreSQL briefly")
  const embeddedMath = extractEmbeddedMathSubclause(input.userText);
  const effectiveQuery = embeddedMath ? embeddedMath.remainderQuery : input.userText;

  // Check pure math if not already handled upstream
  const pureMath = !embeddedMath ? detectExactMathQuery(effectiveQuery) : null;
  if (pureMath) {
    const calc = safeEvaluateMathExpression(pureMath);
    if (calc.ok && calc.formatted !== undefined) {
      const replyText = `**Exact Calculation Result:** \`${pureMath}\` = **${calc.formatted}**\n\nComputed via Vesper's deterministic arithmetic engine.`;
      emitStreamChunks(replyText, input.onDelta);
      return {
        replyText,
        route: 'verified_database',
        verificationStatus: 'verified_database',
        modelUsed: 'vesper-math-v1',
        retrievedFromInternet: false,
        sources: [],
        contextChunksUsed: [],
        activeAdapterVersion: activeVersion,
        steps: [
          ...steps,
          {
            label: 'Deterministic Math Tool',
            detail: `Evaluated "${pureMath}" -> ${calc.formatted}.`,
            status: 'done',
          },
        ],
      };
    }
  }

  // 2. Check uploaded text/document attachments first if user specifically attached files
  if (input.attachments && input.attachments.length > 0) {
    const docAnswer = buildAdaptiveAttachmentReply(
      effectiveQuery,
      input.attachments,
      input.detectedLanguage.code,
    );
    if (docAnswer) {
      const combined = embeddedMath
        ? `**Calculation Check:** \`${embeddedMath.expression}\` = **${embeddedMath.formattedResult}**\n\n${docAnswer}`
        : docAnswer;
      emitStreamChunks(combined, input.onDelta);
      return {
        replyText: combined,
        route: 'verified_database',
        verificationStatus: 'verified_database',
        modelUsed: adaptiveModelId,
        retrievedFromInternet: false,
        sources: [],
        contextChunksUsed: [],
        activeAdapterVersion: activeVersion,
        steps: [
          ...steps,
          {
            label: 'Document Attachment Analysis',
            detail: `Analyzed ${input.attachments.length} uploaded file(s) locally.`,
            status: 'done',
          },
        ],
      };
    }
  }

  // 3. Merge curated verifiedFacts + Continuous 18-domain open corpus for hybrid local RAG
  const corpusFacts = loadTrainedCorpusFacts();
  const mergedFactMap = new Map<string, VerifiedFact>();
  for (const f of [...input.verifiedFacts, ...corpusFacts]) {
    if (!mergedFactMap.has(f.id)) mergedFactMap.set(f.id, f);
  }
  const combinedFacts = Array.from(mergedFactMap.values());

  const graphExpansion = expandQueryWithConceptGraph(effectiveQuery, 6);
  const taxonomy = classifyKnowledgeTaxonomy({ title: effectiveQuery });
  const retrievedChunks = retrieveContextChunks({
    query: effectiveQuery,
    verifiedFacts: combinedFacts,
    knowledgeChunks: input.authorizedDocChunks,
    projectProfiles: input.activeProjects,
    scopedDocumentIds: input.scopedDocumentIds,
    expandedTerms: graphExpansion.relatedConcepts,
    preferredDomainId: taxonomy.confidence >= 0.6 ? taxonomy.domainId : undefined,
    topK: 6,
    minScore: 0.24,
  });

  const docSynthesis = synthesizeAcrossDocuments({
    query: effectiveQuery,
    chunks: retrievedChunks,
  });

  const datasetSources: GroundingSource[] = [];
  const seenUris = new Set<string>();
  for (const chunk of retrievedChunks.slice(0, 5)) {
    if (chunk.sourceType === 'verified_fact' && chunk.score >= 0.45) {
      const matched = combinedFacts.find((f) => f.id === chunk.sourceId);
      const uri = matched?.sourceUrls?.[0];
      if (matched && uri && !seenUris.has(uri)) {
        seenUris.add(uri);
        datasetSources.push({
          title: matched.sourceTitles?.[0] || matched.topic || chunk.title,
          uri,
          sourceType: 'verified_fact',
        });
      }
    } else if (chunk.sourceType === 'knowledge_document' && chunk.score >= 0.35) {
      const uri = chunk.sourceUrl || `kestrel://knowledge/${chunk.sourceId}`;
      if (!seenUris.has(uri)) {
        seenUris.add(uri);
        datasetSources.push({
          title: `${chunk.title}${chunk.version ? ` (v${chunk.version})` : ''}`,
          uri,
          documentId: chunk.sourceId,
          sourceType: 'knowledge_document',
        });
      }
    }
  }

  // 4. Run deterministic native reasoning/coding/corpus/memory engine on the semantic query
  const nativeResult = runKestrelNativeEngine({
    ownerId: input.authUser.id,
    isAdmin,
    userName: input.authUser.name,
    userText: effectiveQuery,
    history: input.history,
    verifiedFacts: combinedFacts,
    greetingQuotes: input.greetingQuotes,
    memoryNotes: input.memoryNotes,
    projectProfiles: input.activeProjects,
    preferredLanguage: input.preferredLanguage,
  });

  const cleanCompQuery = cleanEvidenceSearchQuery(effectiveQuery);
  const comparisonEntities = splitComparisonEntities(cleanCompQuery, effectiveQuery);
  const isComparisonRequest = comparisonEntities.length >= 2;
  const effectiveChunks =
    nativeResult.contextChunksUsed.length > 0 ? nativeResult.contextChunksUsed : retrievedChunks;
  const topScore = effectiveChunks[0]?.score ?? 0;

  const isGenericFallback =
    Boolean(nativeResult.usedFallback) ||
    /not sure about that specific topic yet|couldn't fetch a live answer/i.test(
      nativeResult.replyText,
    );
  const isCodeAnswer = nativeResult.replyText.includes('```');

  // Check if query targets a specific alphanumeric identifier or multi-word proper entity not actually present in local context
  const specificTokens =
    effectiveQuery.match(/\b(?:[A-Za-z0-9]{2,}-[A-Za-z0-9-]+|[A-Z][a-z]{3,}\s+[A-Z][a-z]{3,})\b/g) ?? [];
  const localHaystack = `${nativeResult.replyText}\n${effectiveChunks
    .slice(0, 3)
    .map((c) => `${c.title} ${c.text}`)
    .join('\n')}`.toLowerCase();
  const missingSpecificEntity =
    specificTokens.length > 0 &&
    specificTokens.some((tok) => !localHaystack.includes(tok.toLowerCase()));

  // If strong code or strong non-comparison verified local answer exists and no live news or missing entity requested
  const wantsNews = detectNewsOrTimeSensitiveIntent(effectiveQuery);
  const hasStrongLocalCoverage =
    !isComparisonRequest &&
    !wantsNews &&
    !missingSpecificEntity &&
    (isCodeAnswer || (!isGenericFallback && (topScore >= 0.56 || effectiveChunks.length === 0)));

  if (hasStrongLocalCoverage && !isGenericFallback) {
    const mathPrefix = embeddedMath
      ? `**Calculated:** \`${embeddedMath.expression}\` = **${embeddedMath.formattedResult}**\n\n`
      : '';
    const uniqueLocalTitles = Array.from(
      new Set(effectiveChunks.map((c) => c.title.replace(/\s*accurately with key principles\.?/gi, '').trim()).filter(Boolean)),
    ).slice(0, 4);
    const localSynthText =
      docSynthesis && uniqueLocalTitles.length >= 2
        ? `Cross-referenced ${uniqueLocalTitles.length} local sources: ${uniqueLocalTitles.join(' · ')}.`
        : undefined;
    const formatted = formatAdaptiveStructuredBody({
      baseReply: `${mathPrefix}${nativeResult.replyText}`,
      query: input.userText,
      reasoningMode: input.reasoningMode,
      learningPlan: input.learningPlan,
      vesperIntent: input.vesperIntent,
      docSynthesisSummary: localSynthText,
      projectContinuityBlock: input.projectContinuityBlock,
      langCode: input.detectedLanguage.code,
    });

    steps.push({
      label: 'Adaptive Local Knowledge & Memory',
      detail:
        effectiveChunks.length > 0
          ? `Matched ${effectiveChunks.length} verified record(s); injected ${input.memoryNotesUsed.length} memory note(s).`
          : `Answered directly via Vesper reasoning & memory (${input.memoryNotesUsed.length} note(s)).`,
      status: 'done',
    });

    emitStreamChunks(formatted, input.onDelta);
    return {
      replyText: formatted,
      route: effectiveChunks.length > 0 ? 'verified_database' : 'conversational',
      verificationStatus:
        effectiveChunks.length > 0
          ? 'verified_database'
          : nativeResult.verificationStatus,
      modelUsed: isCodeAnswer ? 'vesper-coding-adaptive-v1' : adaptiveModelId,
      retrievedFromInternet: false,
      sources: datasetSources,
      contextChunksUsed: effectiveChunks,
      activeAdapterVersion: activeVersion,
      steps,
    };
  }

  // 5. Authoritative live web/Wikipedia/MDN/StackOverflow enrichment when enabled and helpful
  const shouldLookupWeb =
    input.internetLookupEnabled &&
    (isComparisonRequest ||
      wantsNews ||
      missingSpecificEntity ||
      isGenericFallback ||
      topScore < 0.56 ||
      needsLiveWebEvidenceQuery(effectiveQuery, topScore, { shouldSearchLiveWeb: wantsNews }));

  const fetchEvidence = input.fetchEvidence ?? fetchWikipediaAndGoogleEvidence;
  const evidence = shouldLookupWeb
    ? await Promise.race([
        fetchEvidence(effectiveQuery).catch(() => ({
          contextText: '',
          sources: [] as GroundingSource[],
        })),
        new Promise<{ contextText: string; sources: GroundingSource[] }>((resolve) =>
          setTimeout(() => resolve({ contextText: '', sources: [] }), 5500),
        ),
      ])
    : { contextText: '', sources: [] as GroundingSource[] };

  let webSynthesized = '';
  if (isComparisonRequest) {
    webSynthesized = formatComparisonReply({
      entities: comparisonEntities,
      query: effectiveQuery,
      evidenceText: evidence.contextText,
      localChunks: effectiveChunks,
      reasoningMode: input.reasoningMode,
      langCode: input.detectedLanguage.code,
    });
  }

  if (!webSynthesized && evidence.contextText.trim()) {
    const blocks = cleanEvidenceBlocks(evidence.contextText);
    if (blocks.length > 0) {
      const lead = trimSentenceBoundary(
        blocks[0].text,
        input.reasoningMode === 'fast' ? 420 : 650,
      );
      const bulletCount = input.reasoningMode === 'fast' ? 2 : input.reasoningMode === 'deep' ? 4 : 3;
      const details = blocks
        .slice(1, 1 + bulletCount)
        .map((b) => `- **${b.label}:** ${trimSentenceBoundary(b.text, 420)}`);
      const titleTopic = cleanEvidenceSearchQuery(effectiveQuery);
      webSynthesized = `**${titleTopic}** — ${lead}${
        details.length > 0
          ? `\n\n### ${
              input.detectedLanguage.code === 'hi' ? 'मुख्य तथ्य और विवरण' : 'Key Details & Breakdown'
            }\n${details.join('\n')}`
          : ''
      }`;
    }
  }

  const hasWebEvidence = Boolean(webSynthesized && (evidence.sources.length > 0 || isComparisonRequest));
  let combinedBody = '';
  if (hasWebEvidence) {
    if (!isGenericFallback && effectiveChunks.length > 0 && topScore >= 0.48 && !isComparisonRequest) {
      combinedBody = `${webSynthesized}\n\n### Verified Local Knowledge (${effectiveChunks[0].title})\n${trimSentenceBoundary(effectiveChunks[0].text, 460)}`;
    } else {
      combinedBody = webSynthesized;
    }
  } else if (!isGenericFallback && nativeResult.replyText) {
    combinedBody = nativeResult.replyText;
  } else if (effectiveChunks.length > 0) {
    const top = effectiveChunks[0];
    combinedBody = `**${top.title}**\n\n${top.text}`;
  } else {
    combinedBody = nativeResult.replyText;
  }

  if (embeddedMath) {
    combinedBody = `**Calculated:** \`${embeddedMath.expression}\` = **${embeddedMath.formattedResult}**\n\n${combinedBody}`;
  }

  const uniqueLocalTitles = Array.from(
    new Set(effectiveChunks.map((c) => c.title.replace(/\s*accurately with key principles\.?/gi, '').trim()).filter(Boolean)),
  ).slice(0, 4);
  const localSynthText =
    docSynthesis && uniqueLocalTitles.length >= 2
      ? `Cross-referenced ${uniqueLocalTitles.length} local sources: ${uniqueLocalTitles.join(' · ')}.`
      : undefined;
  const finalReply = formatAdaptiveStructuredBody({
    baseReply: combinedBody,
    query: input.userText,
    reasoningMode: input.reasoningMode,
    learningPlan: input.learningPlan,
    vesperIntent: input.vesperIntent,
    docSynthesisSummary: localSynthText,
    projectContinuityBlock: input.projectContinuityBlock,
    langCode: input.detectedLanguage.code,
  });

  const mergedSourcesMap = new Map<string, GroundingSource>();
  for (const s of [...evidence.sources, ...datasetSources]) {
    if (!mergedSourcesMap.has(s.uri)) mergedSourcesMap.set(s.uri, s);
  }
  const mergedSources = Array.from(mergedSourcesMap.values()).slice(0, 8);
  const retrievedFromInternet = evidence.sources.length > 0;

  steps.push({
    label: retrievedFromInternet ? 'Independent Web & Evidence Synthesis' : 'Local Corpus & Reasoning',
    detail: retrievedFromInternet
      ? `Verified across ${evidence.sources.length} authoritative source(s) without Gemini chat API.`
      : `Synthesized from ${effectiveChunks.length} local knowledge chunk(s) and conversation continuity.`,
    status: 'done',
  });

  emitStreamChunks(finalReply, input.onDelta);

  return {
    replyText: finalReply,
    route: retrievedFromInternet
      ? 'google_search'
      : effectiveChunks.length > 0
        ? 'verified_database'
        : 'conversational',
    verificationStatus: retrievedFromInternet
      ? 'verified_web'
      : effectiveChunks.length > 0
        ? 'verified_database'
        : nativeResult.verificationStatus,
    modelUsed: retrievedFromInternet ? 'vesper-adaptive-web-v1' : adaptiveModelId,
    retrievedFromInternet,
    sources: mergedSources,
    contextChunksUsed: effectiveChunks,
    activeAdapterVersion: activeVersion,
    steps,
  };
}
