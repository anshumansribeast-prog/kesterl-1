import crypto from 'node:crypto';
import type {
  AuthUser,
  ChatMessage,
  ChatProviderUsed,
  Conversation,
  DetectedLanguageResult,
  ExecutionFileArtifact,
  GreetingQuote,
  GroundingSource,
  ImageArtifact,
  ImageAspectRatio,
  MultimodalAttachment,
  PipelineStep,
  PipelineTrace,
  ProjectWebsiteProfile,
  ReasoningEffort,
  RouteDecision,
  StructuredTaskPlan,
  VerificationStatus,
  VerifiedFact,
  VesperActivityMode,
  WebsiteAuditReport,
} from '../src/types/assistant.ts';
import {
  DEFAULT_GREETING_QUOTES,
  matchCasualGreeting,
  sanitizeAccountDisplayName,
} from '../src/utils/greetingsCatalog.ts';
import {
  detectConversationalIntent,
  detectImageGenerationIntent,
  detectNewsOrTimeSensitiveIntent,
  detectWebsiteIntent,
  needsLiveWebEvidenceQuery,
} from '../src/utils/knowledgeEngine.ts';
import { generateImageWithGemini } from './imageGenerator.ts';
import { getSubscriptionPlanById } from '../src/utils/subscriptionPlans.ts';
import { getUserSubscription } from './sqliteDb.ts';
import {
  analyzeWebsiteIntentAndDomain,
  filterDomainIsolatedHistory,
  runUniversalWebsitePipeline,
} from '../src/utils/websiteEngine.ts';
import {
  extractMasterWebsiteBlueprint,
  extractReferenceUrlsFromPrompt,
  formatMasterBlueprintPromptBlock,
  hasWebsiteBuildOrCopySignal,
  type PublicSiteBlueprint,
} from '../src/utils/websiteReplication.ts';
import { detectLanguageFromText } from '../src/utils/multilingualEngine.ts';
import { buildSystemInstructionWithContext } from '../src/utils/promptBuilder.ts';
import { logChatTurnToFile } from './chatLogger.ts';
import {
  formatContextBlock,
  retrieveContextChunks,
  type KnowledgeChunk,
} from './contextRetrieval.ts';
import {
  expandQueryWithConceptGraph,
  formatConceptGraphBlock,
} from './knowledge/knowledgeGraph.ts';
import { hydrateFactsWithSqliteEmbeddings } from './knowledge/embeddingStore.ts';
import { synthesizeAcrossDocuments } from './knowledge/documentSynthesis.ts';
import { classifyKnowledgeTaxonomy } from './knowledge/universalTaxonomy.ts';
import {
  embedText,
  generateChatGptStyleReply,
  generateWebsiteHtmlWithGemini,
  hasGeminiApiKey,
} from './gemini.ts';
import {
  buildAnimatedVideoPlayerHtml,
  buildDeterministicStoryboard,
  detectAnimatedVideoIntent,
} from '../src/utils/animationStudio.ts';
import { generateStoryboardProject } from './animationDirector.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';
import { fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
import {
  extractLastingFactsFromMessage,
  extractRememberedUserName,
  formatMemoryNotesBlock,
  formatPastConversationsBlock,
  mergeExtractedMemories,
  retrieveRelevantPastConversationTurns,
  selectMemoryNotesForTurn,
} from './memoryManager.ts';
import {
  getUserPreferences,
  listAuthorizedKnowledgeChunks,
  listSqlProjects,
  recordTokenUsage,
} from './sqliteDb.ts';
import {
  detectExactMathQuery,
  safeEvaluateMathExpression,
} from './knowledgeIngestion.ts';
import {
  getSnapshotForUser,
  getStore,
  getTrainingState,
  listAllVerifiedFacts,
  listGreetingQuotes,
  listMemoryNotesForOwner,
  listProjectProfiles,
  saveAllMemoryNotesForOwner,
  saveProjectAuditReport,
  upsertConversationMessage,
  upsertProjectProfile,
} from './store.ts';
import { loadSystemPrompt } from './systemPrompt.ts';
import {
  CODING_AGENT_SYSTEM_PROMPT,
  analyzeLearningRequest,
  applyWebsiteBuildExecutionOutcome,
  buildReasoningPlan,
  buildSafeEditWorkflow,
  classifyCodingTask,
  classifyVesperIntent,
  classifyWebsiteAndGenerateIdeas,
  compressMemoriesToBudget,
  detectRequestedExportFormat,
  evaluateTaskPlanForTurn,
  evaluateWithIntelligenceMirror,
  extractProjectContinuityFromRecord,
  findLatestTaskPlanInHistory,
  formatProjectContinuityContext,
  formatTaskPlanProgressReport,
  formatTaskPlanSystemDirective,
  generateStructuredExport,
  mapMemoryNotesToLayers,
  observability,
  recordLearningProgress,
  saveExportArtifact,
  syncMemoryGraphForOwner,
  type LearningModePlan,
  type ReasoningPlan,
  type VesperIntentResult,
} from './core/index.ts';
import {
  parseTrainingChatCommand,
  runMaxKnowledgeTrainingSession,
  startTrainingLoop,
  stopTrainingLoop,
} from './trainingLoop.ts';
import {
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
  inspectPublicWebsiteForBlueprint,
  runLiveWebsiteAudit,
} from './websiteAuditor.ts';

export interface ExecutedChatTurn {
  conversation: Conversation;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  extractedMemories: string[];
  updatedProjectProfiles?: ProjectWebsiteProfile[];
  snapshot: ReturnType<typeof getSnapshotForUser>;
}

function isAskingSystemInstructions(text: string): boolean {
  return /\b(system prompt|reveal your instructions|show your instructions|what are your rules|print your prompt)\b/i.test(
    text,
  );
}

export interface ChatOrchestratorDeps {
  hasGeminiKey?: () => boolean;
  embed?: (text: string) => Promise<number[] | undefined>;
  generateWebsiteHtml?: typeof generateWebsiteHtmlWithGemini;
  generateReply?: typeof generateChatGptStyleReply;
  fetchEvidence?: typeof fetchWikipediaAndGoogleEvidence;
  inspectPublicWebsite?: (rawUrl: string) => Promise<PublicSiteBlueprint | null>;
}

function trimAtSentenceOrWordBoundary(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '), slice.lastIndexOf('। '));
  if (lastPeriod >= Math.floor(maxLen * 0.45)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(maxLen * 0.55)) {
    return `${slice.slice(0, lastSpace).trim()}...`;
  }
  return `${slice.trim()}...`;
}

function formatLiveEvidenceAnswer(
  topic: string,
  contextText: string,
  langCode?: DetectedLanguageResult['code'],
): string {
  const rawBlocks = contextText
    .replace(/<[^>]+>/g, ' ')
    .split(/\n{2,}/)
    .map((b) =>
      b
        .replace(/^(?:Wikipedia|DuckDuckGo Reference|DuckDuckGo|MDN Web Docs|StackOverflow|Live News)\s*(?:\([^)]+\)|—[^:]+)?:\s*/i, '')
        .replace(/={2,}\s*[^=]+\s*={2,}/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((b) => b.length >= 25)
    .slice(0, 4);
  if (rawBlocks.length === 0) return '';

  const primaryBlock = rawBlocks[0];
  const primarySentences = primaryBlock.match(/[^.!?।]+[.!?।]+/g) ?? [primaryBlock];
  const leadSummary = trimAtSentenceOrWordBoundary(primarySentences.slice(0, 3).join(' ').trim(), 650);
  const remainderPrimary = trimAtSentenceOrWordBoundary(primarySentences.slice(3, 7).join(' ').trim(), 650);

  const detailPoints = [
    ...(remainderPrimary ? [remainderPrimary] : []),
    ...rawBlocks.slice(1).map((b) => trimAtSentenceOrWordBoundary(b, 520)),
  ]
    .filter(Boolean)
    .slice(0, 4);

  const detailsSection =
    detailPoints.length > 0
      ? `\n\n### ${langCode === 'hi' ? 'मुख्य तथ्य और विवरण' : 'Key Details & Breakdown'}\n${detailPoints
          .map((d) => `- ${d}`)
          .join('\n')}`
      : '';

  if (langCode === 'hi') {
    return `**${topic}** — ${leadSummary}${detailsSection}`;
  }
  return `**${topic}** — ${leadSummary}${detailsSection}`;
}

export async function executeKestrelChatTurn(input: {
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  forceRoute?: 'auto' | 'website_builder' | 'image';
  reasoningMode?: ReasoningEffort;
  imageAspectRatio?: ImageAspectRatio;
  extraVerifiedFacts?: VerifiedFact[];
  extraGreetingQuotes?: GreetingQuote[];
  attachments?: MultimodalAttachment[];
  scopedDocumentIds?: string[];
  onDelta?: (delta: string) => void;
  abortSignal?: AbortSignal;
  deps?: ChatOrchestratorDeps;
}): Promise<ExecutedChatTurn> {
  const startedAt = Date.now();
  const store = getStore();
  const trimmed = input.userText.trim();
  const isAdmin = input.authUser.role === 'admin';
  const userSub = getUserSubscription(input.authUser.id);
  const plan = getSubscriptionPlanById(userSub.planId);
  const effectiveMaxTurns = isAdmin ? 32 : plan.maxContextTurns;
  const effectiveReasoningMode: ReasoningEffort =
    isAdmin || plan.allowDeepReasoning
      ? input.reasoningMode ?? 'balanced'
      : input.reasoningMode === 'fast'
        ? 'fast'
        : 'balanced';

  const existingConv = store.conversations.find(
    (c) => c.id === input.conversationId && c.ownerId === input.authUser.id,
  );
  const history = existingConv ? existingConv.messages : [];

  const mergedFactsMap = new Map<string, VerifiedFact>();
  for (const f of [...store.verifiedFacts, ...(input.extraVerifiedFacts ?? [])]) {
    if (!mergedFactsMap.has(f.id)) {
      mergedFactsMap.set(f.id, f);
    }
  }
  const combinedVerifiedFacts = Array.from(mergedFactsMap.values());

  const mergedGreetingsMap = new Map<string, GreetingQuote>();
  for (const g of [...(input.extraGreetingQuotes ?? []), ...listGreetingQuotes()]) {
    if (!mergedGreetingsMap.has(g.id)) {
      mergedGreetingsMap.set(g.id, g);
    }
  }
  const combinedGreetings = Array.from(mergedGreetingsMap.values());

  const ownerMemories = listMemoryNotesForOwner(input.authUser.id);
  const userPrefs = getUserPreferences(input.authUser.id);
  const internetLookupEnabled = userPrefs.internetLookupEnabled !== false;
  const currentProjects = isAdmin ? listProjectProfiles() : [];
  const vesperIntent: VesperIntentResult = classifyVesperIntent(trimmed, {
    hasExistingWebsiteArtifact: history.some((m) => Boolean(m.artifact)),
  });
  const intentTraceBase = {
    intent: vesperIntent.intent,
    confidence: vesperIntent.confidence,
    topic: vesperIntent.topic,
    subIntents: vesperIntent.subIntents,
    tone: vesperIntent.tone,
  };

  const updatedProjectsMap = new Map<string, ProjectWebsiteProfile>();
  const fedProjectConfirmations: ProjectWebsiteProfile[] = [];
  let preFetchedAudits:
    | { profile: ProjectWebsiteProfile; report: WebsiteAuditReport }[]
    | undefined;

  if (isAdmin) {
    const feedCheck = detectFeedProjectDataIntent(trimmed, currentProjects);
    if (feedCheck.isFeedIntent && feedCheck.targetProjects.length > 0) {
      for (const proj of feedCheck.targetProjects) {
        const mergedChoices =
          feedCheck.recommendationChoices.length > 0
            ? feedCheck.recommendationChoices
            : proj.recommendationChoices;
        const combinedFedData = proj.fedData.trim()
          ? `${proj.fedData.trim()}\n${feedCheck.fedData}`
          : feedCheck.fedData;
        const saved = upsertProjectProfile({
          ...proj,
          fedData: combinedFedData.slice(0, 12000),
          recommendationChoices: mergedChoices,
          updatedAt: new Date().toISOString(),
        });
        fedProjectConfirmations.push(saved);
        updatedProjectsMap.set(saved.id, saved);
      }
    }

    const latestProjects = listProjectProfiles();
    const auditCheck = detectWebsiteAuditIntent(trimmed, latestProjects);
    if (auditCheck.isAudit && auditCheck.targetProjects.length > 0) {
      const results = await Promise.all(
        auditCheck.targetProjects.map(async (proj) => {
          const report = await runLiveWebsiteAudit(proj);
          const updated = saveProjectAuditReport(proj.id, report) || {
            ...proj,
            lastAudit: report,
          };
          updatedProjectsMap.set(updated.id, updated);
          return { profile: updated, report };
        }),
      );
      preFetchedAudits = results;
    }
  }

  const activeProjects = isAdmin ? listProjectProfiles() : [];

  // 1. Handle Continuous Training Loop control commands in chat
  if (!preFetchedAudits && fedProjectConfirmations.length === 0) {
    const trainCmd = parseTrainingChatCommand(trimmed);
    if (trainCmd.action === 'stop') {
      const stoppedState = stopTrainingLoop('Stopped via chat command');
      const totalFacts = listAllVerifiedFacts().length;
      const replyText =
        `Continuous Google training loop is now **stopped**.\n\n` +
        `- **Cycles completed:** ${stoppedState.cyclesCompleted}\n` +
        `- **Saved verified dataset size:** ${totalFacts} records\n\n` +
        `Your trained knowledge stays active for every chat turn. Tell me **"start training"** anytime or use the **Training & Facts** tab to resume.`;
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText,
        route: 'training_loop',
        verificationStatus: 'conversational',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Training Loop Control',
            detail: 'Stopped scheduled Google Search research loop on user command.',
            status: 'done',
          },
        ],
      });
    }

    if (trainCmd.action === 'start') {
      const startedState = startTrainingLoop({
        intervalSeconds: trainCmd.intervalSeconds,
        customTopics: trainCmd.customTopics,
        immediate: true,
      });
      const focusLine =
        startedState.customTopics.length > 0
          ? `\n- **Priority topics:** ${startedState.customTopics.join(', ')}`
          : '';
      const replyText =
        `Continuous Google-grounded training loop is **running**.\n\n` +
        `- **Cycle interval:** every ${startedState.intervalSeconds} seconds\n` +
        `- **Accuracy gate:** strictly verified (confidence ≥ 85% + confirmed Google source URLs)${focusLine}\n\n` +
        `I will keep learning from Google Search and updating the verified dataset in the background until you tell me **"stop"** or click **Stop Training**.`;
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText,
        route: 'training_loop',
        verificationStatus: 'conversational',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Training Loop Control',
            detail: `Started timed Google Search training every ${startedState.intervalSeconds}s.`,
            status: 'done',
          },
        ],
      });
    }

    if (trainCmd.action === 'max_train') {
      const maxRes = await runMaxKnowledgeTrainingSession({
        liveWebCycles: 6,
        embedFn: hasGeminiApiKey() ? embedText : undefined,
      });
      const replyText =
        `Kestrel has been **trained to Max Knowledge**.\n\n` +
        `- **Verified facts database:** ${maxRes.totalVerifiedFacts} records (${maxRes.addedFacts} newly added, ${maxRes.updatedFacts} upgraded)\n` +
        `- **SQLite RAG documents indexed:** ${maxRes.totalRagDocuments} multi-domain documents (${maxRes.indexedDocuments} newly indexed)\n` +
        `- **Live web & Wikipedia cycles:** ${maxRes.liveCyclesSaved}/${maxRes.liveCyclesAttempted} confirmed updates\n\n` +
        `Kestrel is now ready across AI & ML, engineering, databases, cybersecurity, astronomy, physics, mathematics, healthcare, space (ISRO), economics, and Hindi/English bilingual queries.`;
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText,
        route: 'training_loop',
        verificationStatus: 'verified_database',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-max-knowledge-trainer',
        retrievedFromInternet: maxRes.liveCyclesSaved > 0,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Max Knowledge Corpus & RAG Training',
            detail: `Verified DB=${maxRes.totalVerifiedFacts} facts, RAG docs=${maxRes.totalRagDocuments}, live web=+${maxRes.liveCyclesSaved}.`,
            status: 'done',
          },
        ],
      });
    }

    if (trainCmd.action === 'status') {
      const st = getTrainingState();
      const totalFacts = listAllVerifiedFacts().length;
      const replyText =
        `Here is your current chatbot training status:\n\n` +
        `- **Status:** ${st.status === 'running' ? 'Running in loop' : st.status === 'stopped' ? 'Stopped by user' : st.status}\n` +
        `- **Interval:** ${st.intervalSeconds}s per cycle\n` +
        `- **Cycles completed:** ${st.cyclesCompleted}\n` +
        `- **Verified dataset records:** ${totalFacts} (${st.factsAddedCount} added, ${st.factsUpdatedCount} refreshed)` +
        (st.currentTopic ? `\n- **Currently verifying:** ${st.currentTopic}` : '') +
        (st.lastError ? `\n- **Last notice:** ${st.lastError}` : '');
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText,
        route: 'training_loop',
        verificationStatus: 'conversational',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Training Status Check',
            detail: `Status=${st.status}, dataset=${totalFacts} records.`,
            status: 'done',
          },
        ],
      });
    }
  }

  // 1A. Casual Greeting & Language Detection
  const isPureGreeting =
    matchCasualGreeting(
      trimmed,
      combinedGreetings.length > 0 ? combinedGreetings : DEFAULT_GREETING_QUOTES,
      Math.floor(history.length / 2),
    ) !== null;
  const detectedLanguage: DetectedLanguageResult = detectLanguageFromText(trimmed);

  // 1C. Deterministic Exact Arithmetic Reasoning Tool (zero eval)
  const exactMathExpr = detectExactMathQuery(trimmed);
  if (exactMathExpr) {
    const calc = safeEvaluateMathExpression(exactMathExpr);
    if (calc.ok && calc.formatted !== undefined) {
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: `**Exact Calculation Result:** \`${exactMathExpr}\` = **${calc.formatted}**\n\nComputed via Vesper's deterministic arithmetic engine.`,
        route: 'verified_database',
        verificationStatus: 'verified_database',
        providerUsed: 'kestrel-native',
        modelUsed: 'vesper-math-v1',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        detectedLanguage,
        steps: [
          {
            label: 'Deterministic Math Tool',
            detail: `Evaluated "${exactMathExpr}" cleanly -> ${calc.formatted}.`,
            status: 'done',
          },
        ],
      });
    }
  }

  // 1D. Route Image Generation requests directly when forced or detected cleanly
  const imgIntent = detectImageGenerationIntent(trimmed);
  const wantsImageGeneration =
    input.forceRoute === 'image' || imgIntent.isImage;
  if (wantsImageGeneration) {
    const chosenRatio =
      input.imageAspectRatio || imgIntent.aspectRatio || '1:1';
    const promptForImage =
      (imgIntent.prompt || trimmed).slice(0, 600);
    const quality: 'standard' | 'hd' =
      isAdmin || plan.allowHdExport ? 'hd' : 'standard';
    const generatedImg = await generateImageWithGemini({
      prompt: promptForImage,
      aspectRatio: chosenRatio,
      quality,
    });
    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText:
        generatedImg.description?.trim()
          ? `Created **${generatedImg.title}** (${chosenRatio}${quality === 'hd' ? ' · 2K HD' : ''}).\n\n${generatedImg.description}`
          : `Created **${generatedImg.title}** (${chosenRatio}${quality === 'hd' ? ' · 2K HD' : ''}). You can zoom, refine the prompt, or export as PNG/SVG below.`,
      route: 'image_generator',
      verificationStatus: 'image_artifact',
      providerUsed: (generatedImg.modelUsed || '').startsWith('vesper-vector-studio')
        ? 'kestrel-native'
        : 'gemini',
      modelUsed: generatedImg.modelUsed || 'vesper-vector-studio-v2',
      reasoningMode: effectiveReasoningMode,
      retrievedFromInternet: false,
      sources: [],
      memoryNotesUsedCount: 0,
      contextChunksUsed: [],
      extractedMemories: [],
      detectedLanguage,
      imageArtifact: generatedImg,
      steps: [
        {
          label: 'Vesper Image Studio',
          detail: `Rendered "${generatedImg.title}" (${chosenRatio}, ${quality.toUpperCase()}) safely.`,
          status: 'done',
        },
      ],
    });
  }

  const hasWebsiteArtifactInHistory = history.some((m) => Boolean(m.artifact));
  const isWebsiteFollowUpEdit =
    hasWebsiteArtifactInHistory &&
    !detectWebsiteAuditIntent(trimmed, activeProjects).isAudit &&
    /\b(change|update|modify|edit|make it|darker|lighter|accent|color|hero|navbar|header|footer|section|button|font|layout|card|grid)\b/i.test(
      trimmed,
    );
  const wantsWebsiteBuilderEarly =
    input.forceRoute === 'website_builder' ||
    detectWebsiteIntent(trimmed) ||
    hasWebsiteBuildOrCopySignal(trimmed) ||
    isWebsiteFollowUpEdit;
  const allConfiguredProjects = listProjectProfiles();
  const mentionsRestrictedProjectDomain =
    !isAdmin &&
    !wantsWebsiteBuilderEarly &&
    allConfiguredProjects.some((p) =>
      trimmed.toLowerCase().includes(p.domain.toLowerCase()),
    );

  // 2. Preserve specialized local handlers: Audits, Fed Project Data, Non-Admin audit guard, Pure Greetings, System Prompt inquiry
  const isSpecialLocalHandled =
    Boolean(preFetchedAudits && preFetchedAudits.length > 0) ||
    fedProjectConfirmations.length > 0 ||
    (!isAdmin &&
      !wantsWebsiteBuilderEarly &&
      (detectWebsiteAuditIntent(trimmed, activeProjects).isAudit ||
        mentionsRestrictedProjectDomain)) ||
    isPureGreeting ||
    isAskingSystemInstructions(trimmed);

  const authorizedDocChunks = listAuthorizedKnowledgeChunks(input.authUser.id);

  const geminiAvailable = input.deps?.hasGeminiKey
    ? input.deps.hasGeminiKey()
    : hasGeminiApiKey();

  // Use native engine if specialized local handler OR (offline chat non-website request)
  if (isSpecialLocalHandled || (!geminiAvailable && !wantsWebsiteBuilderEarly)) {
    const docMatches =
      !isSpecialLocalHandled && !wantsWebsiteBuilderEarly
        ? retrieveContextChunks({
            query: trimmed,
            verifiedFacts: [],
            knowledgeChunks: authorizedDocChunks,
            scopedDocumentIds: input.scopedDocumentIds,
            topK: 4,
            minScore: 0.3,
          })
        : [];
    const docSources: GroundingSource[] = docMatches.map((c) => ({
      title: `${c.title}${c.version ? ` (v${c.version})` : ''}`,
      uri: c.sourceUrl || `kestrel://knowledge/${c.sourceId}`,
      documentId: c.sourceId,
      sourceType: 'knowledge_document',
    }));

    if (!wantsWebsiteBuilderEarly && docMatches.length > 0 && docMatches[0].score >= 0.45) {
      const bullets = docMatches
        .slice(0, 3)
        .map(
          (c) =>
            `- **${c.title}**${c.heading ? ` (${c.heading})` : ''}${c.version ? ` v${c.version}` : ''}: ${c.text.slice(0, 420)}`,
        )
        .join('\n');
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: `Based on Vesper's approved reference library:\n\n${bullets}\n\n${
          docSources.length > 0
            ? 'Verified document references are attached below.'
            : 'Indexed privately under your workspace.'
        }`,
        route: 'verified_database',
        verificationStatus: 'verified_database',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-knowledge-rag-v1',
        retrievedFromInternet: false,
        sources: docSources,
        memoryNotesUsedCount: 0,
        contextChunksUsed: docMatches,
        extractedMemories: [],
        detectedLanguage,
        steps: [
          {
            label: 'Reference Library Retrieval',
            detail: `Matched ${docMatches.length} authorized document chunk(s) cleanly.`,
            status: 'done',
          },
        ],
      });
    }
    const result = runKestrelNativeEngine({
      ownerId: input.authUser.id,
      isAdmin,
      userName: input.authUser.name,
      userText: trimmed,
      history,
      verifiedFacts: combinedVerifiedFacts,
      greetingQuotes: combinedGreetings,
      memoryNotes: ownerMemories,
      projectProfiles: activeProjects,
      preFetchedAudits,
      fedProjectConfirmations,
      preferredLanguage: userPrefs.preferredLanguage,
    });

    if (result.extractedMemories.length > 0) {
      saveAllMemoryNotesForOwner(input.authUser.id, result.updatedOwnerMemories);
    }

    const steps: PipelineStep[] = [
      {
        label: 'System Prompt & History',
        detail: `Loaded prompt with ${Math.min(history.length, 16)} recent turn(s).`,
        status: 'done',
      },
      {
        label: 'Memory Notes',
        detail:
          result.memoryNotesUsed.length > 0
            ? `Injected ${result.memoryNotesUsed.length} saved memory note(s).`
            : 'No saved memory notes yet for this user.',
        status: result.memoryNotesUsed.length > 0 ? 'done' : 'skipped',
      },
      {
        label: 'Verified Context Retrieval',
        detail:
          result.contextChunksUsed.length > 0
            ? `Retrieved ${result.contextChunksUsed.length} matching chunk(s).`
            : 'Answered directly from conversation and memory.',
        status: result.contextChunksUsed.length > 0 ? 'done' : 'skipped',
      },
    ];

    if (preFetchedAudits && preFetchedAudits.length > 0) {
      steps.push({
        label: 'Website Audit Scanner',
        detail: `Audited ${preFetchedAudits.map((a) => a.profile.domain).join(', ')} with your focus choices.`,
        status: 'done',
      });
    }

    // If local DB had no strong match (< 0.52) and the query isn't a specialized handler/greeting, check live web evidence
    const nativeTopScore = result.contextChunksUsed[0]?.score ?? 0;
    const isGenericOfflineReply =
      Boolean(result.usedFallback) ||
      /not sure about that specific topic yet|couldn't fetch a live answer/i.test(result.replyText);
    const shouldQueryLiveWebOffline =
      !isSpecialLocalHandled &&
      internetLookupEnabled &&
      !result.artifact &&
      (isGenericOfflineReply || nativeTopScore < 0.52) &&
      needsLiveWebEvidenceQuery(trimmed, nativeTopScore, {
        shouldSearchLiveWeb: detectNewsOrTimeSensitiveIntent(trimmed),
      });
    if (shouldQueryLiveWebOffline) {
      const fetchEvidence = input.deps?.fetchEvidence ?? fetchWikipediaAndGoogleEvidence;
      const evidence = await fetchEvidence(trimmed).catch(() => ({
        contextText: '',
        sources: [] as GroundingSource[],
      }));
      const synthesized = formatLiveEvidenceAnswer(
        trimmed,
        evidence.contextText,
        (result.detectedLanguage || detectedLanguage)?.code,
      );
      if (synthesized && evidence.sources.length > 0) {
        steps.push({
          label: 'Internet Lookup Pipeline',
          detail: `Verified ${evidence.sources.length} live web source(s) for out-of-database query.`,
          status: 'done',
        });
        return finalizeTurn({
          startedAt,
          authUser: input.authUser,
          conversationId: input.conversationId,
          userText: trimmed,
          history,
          replyText: synthesized,
          route: 'google_search',
          verificationStatus: 'verified_web',
          providerUsed: 'kestrel-native',
          modelUsed: 'vesper-internet-lookup-v1',
          retrievedFromInternet: true,
          sources: evidence.sources,
          memoryNotesUsedCount: result.memoryNotesUsed.length,
          contextChunksUsed: result.contextChunksUsed,
          extractedMemories: result.extractedMemories.map((m) => m.content),
          detectedLanguage: result.detectedLanguage || detectedLanguage,
          attachments: input.attachments,
          steps,
        });
      }
    }

    const auditSources: GroundingSource[] =
      preFetchedAudits
        ?.filter((a) => a.report.reachable)
        .map((a) => ({ title: a.profile.name, uri: a.profile.url })) ?? [];

    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: result.replyText,
      route:
        preFetchedAudits && preFetchedAudits.length > 0
          ? 'project_audit'
          : result.artifact
            ? 'website_builder'
            : result.contextChunksUsed.length > 0
              ? 'verified_database'
              : 'conversational',
      verificationStatus: result.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: result.modelUsed,
      retrievedFromInternet: auditSources.length > 0,
      sources: auditSources,
      memoryNotesUsedCount: result.memoryNotesUsed.length,
      contextChunksUsed: result.contextChunksUsed,
      extractedMemories: result.extractedMemories.map((m) => m.content),
      detectedLanguage: result.detectedLanguage || detectedLanguage,
      attachments: input.attachments,
      steps,
      artifact: result.artifact,
      updatedProjectProfiles:
        updatedProjectsMap.size > 0
          ? Array.from(updatedProjectsMap.values())
          : undefined,
    });
  }

  // 3. Extract and persist user Memory Notes automatically + sync Memory Graph
  const extractedMemories = extractLastingFactsFromMessage(trimmed);
  const { updatedNotes: updatedOwnerMemories } = mergeExtractedMemories(
    ownerMemories,
    input.authUser.id,
    extractedMemories,
  );
  if (extractedMemories.length > 0) {
    saveAllMemoryNotesForOwner(input.authUser.id, updatedOwnerMemories);
    try {
      syncMemoryGraphForOwner({
        ownerId: input.authUser.id,
        userName: input.authUser.name,
        memoryNotes: updatedOwnerMemories,
      });
    } catch {
      // Non-fatal graph sync failure
    }
  }

  const learningPlan = analyzeLearningRequest(trimmed);
  if (learningPlan.isLearningMode) {
    try {
      recordLearningProgress({
        ownerId: input.authUser.id,
        topic: learningPlan.topic,
        level: learningPlan.level,
        incrementQuiz: learningPlan.wantsQuizOrPractice,
      });
    } catch {
      // Non-fatal learning tracker failure
    }
  }

  // 3.5 Structured Task Planning & Execution System (adaptive, zero extra LLM calls)
  const previousTaskPlan = findLatestTaskPlanInHistory(history);
  const taskPlanEval = evaluateTaskPlanForTurn({
    userText: trimmed,
    previousPlan: previousTaskPlan,
    hasExistingArtifact: history.some((m) => Boolean(m.artifact)),
  });

  if (taskPlanEval.mode === 'progress_query' && taskPlanEval.activePlan) {
    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: formatTaskPlanProgressReport(taskPlanEval.activePlan),
      route: 'conversational',
      verificationStatus: 'conversational',
      providerUsed: 'kestrel-native',
      modelUsed: 'vesper-task-planner-v1',
      retrievedFromInternet: false,
      sources: [],
      memoryNotesUsedCount: 0,
      contextChunksUsed: [],
      extractedMemories: extractedMemories.map((m) => m.content),
      detectedLanguage,
      taskPlan: taskPlanEval.activePlan,
      vesperIntent: intentTraceBase,
      steps: [
        {
          label: 'Structured Task Progress',
          detail: `Reported ${taskPlanEval.activePlan.progress.completedPhases}/${taskPlanEval.activePlan.progress.totalPhases} completed phases (${taskPlanEval.activePlan.progress.percentComplete}%).`,
          status: 'done',
        },
      ],
    });
  }

  if (taskPlanEval.mode === 'skip_and_advance' && taskPlanEval.activePlan) {
    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: `${taskPlanEval.skipOutcomeNote || 'Updated the execution plan.'}\n\n${formatTaskPlanProgressReport(taskPlanEval.activePlan)}`,
      route: 'conversational',
      verificationStatus: 'conversational',
      providerUsed: 'kestrel-native',
      modelUsed: 'vesper-task-planner-v1',
      retrievedFromInternet: false,
      sources: [],
      memoryNotesUsedCount: 0,
      contextChunksUsed: [],
      extractedMemories: extractedMemories.map((m) => m.content),
      detectedLanguage,
      taskPlan: taskPlanEval.activePlan,
      vesperIntent: intentTraceBase,
      steps: [
        {
          label: 'Dependency-Aware Skip',
          detail: `Advanced independent tasks while blocking dependent work (${taskPlanEval.activePlan.progress.blockedTasks} blocked).`,
          status: 'done',
        },
      ],
    });
  }

  // 3.9 Route Animated Video requests to live auto-playing Motion Studio player artifact
  if (detectAnimatedVideoIntent(trimmed)) {
    let project = buildDeterministicStoryboard(trimmed, { sceneCount: 4 });
    let mode: 'ai' | 'built-in' = 'built-in';
    try {
      const directed = await generateStoryboardProject({
        prompt: trimmed,
      });
      project = directed.project;
      mode = directed.mode === 'ai' ? 'ai' : 'built-in';
    } catch {
      // Keep deterministic storyboard fallback
    }
    const videoHtml = buildAnimatedVideoPlayerHtml(project);
    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: `I generated a live, auto-playing animated video for **${project.title}** (${project.scenes.length} animated scenes, ${mode === 'ai' ? 'AI-directed' : 'Vesper Motion Director'}) and opened it in the preview pane! Use the controls to jump scenes, switch themes, export **.webm**, or open **Video Studio** in the sidebar to edit every scene.`,
      route: 'website_builder',
      verificationStatus: 'website_artifact',
      providerUsed: mode === 'ai' ? 'gemini' : 'kestrel-native',
      modelUsed: 'kestrel-motion-studio-v1',
      retrievedFromInternet: false,
      sources: [],
      memoryNotesUsedCount: 0,
      contextChunksUsed: [],
      extractedMemories: extractedMemories.map((m) => m.content),
      steps: [
        {
          label: 'Animated Video Director',
          detail: `Built ${project.scenes.length} animated motion scenes for "${project.title}" (${project.styleId} theme).`,
          status: 'done',
        },
      ],
      artifact: {
        id: `video-${Date.now()}`,
        title: `${project.title} (Animated Video)`,
        html: videoHtml,
        createdAt: new Date().toISOString(),
      },
    });
  }

  // 4. Route Website Builder through Universal Domain-Aware Website Engine + Master Prompt Replication
  const wantsWebsiteBuilder = wantsWebsiteBuilderEarly;
  if (wantsWebsiteBuilder) {
    const referenceUrls = extractReferenceUrlsFromPrompt(trimmed);
    const inspectPublicFn =
      input.deps?.inspectPublicWebsite ?? inspectPublicWebsiteForBlueprint;
    let publicReferences: PublicSiteBlueprint[] = [];
    if (
      (internetLookupEnabled || Boolean(input.deps?.inspectPublicWebsite)) &&
      referenceUrls.length > 0
    ) {
      try {
        const fetchedRefs = await Promise.race([
          Promise.all(
            referenceUrls.slice(0, 2).map((u) => inspectPublicFn(u).catch(() => null)),
          ),
          new Promise<(PublicSiteBlueprint | null)[]>((resolve) =>
            setTimeout(() => resolve([]), 3000),
          ),
        ]);
        publicReferences = fetchedRefs.filter((r): r is PublicSiteBlueprint => Boolean(r));
      } catch {
        publicReferences = [];
      }
    }
    const masterBlueprint = extractMasterWebsiteBlueprint(trimmed, publicReferences);
    const masterBriefBlock = formatMasterBlueprintPromptBlock(masterBlueprint, publicReferences);
    const intentPreview = analyzeWebsiteIntentAndDomain(trimmed, undefined, publicReferences);
    if (intentPreview.isClarificationNeeded && intentPreview.clarificationQuestion) {
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: intentPreview.clarificationQuestion,
        route: 'conversational',
        verificationStatus: 'conversational',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-universal-website-engine-v1',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        steps: [
          {
            label: 'Intent Analysis',
            detail: 'Requested clarification before generating domain architecture.',
            status: 'done',
          },
        ],
      });
    }

    // Classify the website type & generate tailored topic-matched ideas before building (no fixed template)
    const websiteIdeas = classifyWebsiteAndGenerateIdeas(trimmed);
    const websiteIntentTrace = {
      ...intentTraceBase,
      websiteArchetype: websiteIdeas.archetypeLabel,
      websiteIdeas: websiteIdeas.recommendedSections.slice(0, 6),
    };

    // Strictly isolate context to same-domain website refinements (prevents cross-project domain leakage)
    const isolatedHistory = filterDomainIsolatedHistory(trimmed, history);
    const recentSummary = isolatedHistory
      .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
      .join('\n');

    const generateSite =
      input.deps?.generateWebsiteHtml ?? generateWebsiteHtmlWithGemini;

    try {
      const isSpecializedCmmsRequest =
        /\[Selected template:\s*CMMS Maintenance Hub/i.test(trimmed) ||
        (/\b(cmms|computerized maintenance)\b/i.test(trimmed) && publicReferences.length === 0);
      if (isSpecializedCmmsRequest && !input.deps?.generateWebsiteHtml) {
        throw new Error('Built via specialized interconnected CMMS software template engine');
      }
      if (!geminiAvailable && !input.deps?.generateWebsiteHtml) {
        throw new Error('Built via Kestrel universal domain-native website architecture');
      }
      const site = await generateSite({
        prompt: trimmed,
        recentContext: recentSummary,
        websiteConceptBrief: [websiteIdeas.briefPromptBlock, masterBriefBlock]
          .filter(Boolean)
          .join('\n\n'),
        publicReferences,
      });

      const verifiedSite = runUniversalWebsitePipeline({
        prompt: trimmed,
        externalCandidateHtml: site.html,
        externalCandidateTitle: site.title,
        publicReferences,
      });

      const baseReply =
        verifiedSite.regenerationCount === 0 && site.replyText
          ? site.replyText
          : verifiedSite.replyText;

      const executedTaskPlan = taskPlanEval.activePlan
        ? applyWebsiteBuildExecutionOutcome(taskPlanEval.activePlan, {
            passedValidation: verifiedSite.consistencyReport.passed,
            errorText: verifiedSite.consistencyReport.passed
              ? undefined
              : verifiedSite.consistencyReport.brokenStructureIssues?.[0] ||
                verifiedSite.consistencyReport.missingRequirements?.[0] ||
                'Validation check reported issues.',
            isSingleFilePreview: true,
          })
        : undefined;

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: `${
          verifiedSite.intent.domainId === 'enterprise_software'
            ? `Classified as **${verifiedSite.intentClassification.categoryLabel}** for **${verifiedSite.title}** — interactive management app with live CRUD modules, KPIs, search/filters, CSV export, and browser storage.`
            : websiteIdeas.briefSummaryLine
        }\n\n${baseReply}`,
        route: 'website_builder',
        verificationStatus: 'website_artifact',
        providerUsed: 'gemini',
        modelUsed:
          verifiedSite.regenerationCount === 0
            ? site.modelUsed
            : `${site.modelUsed} (domain-verified)`,
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        taskPlan: executedTaskPlan,
        vesperIntent: {
          ...websiteIntentTrace,
          websiteLayout: verifiedSite.intentClassification.layoutLabel,
          websiteComponents: verifiedSite.intentClassification.recommendedComponents,
        },
        steps: [
          {
            label: 'Intent & Website Classification',
            detail: `${vesperIntent.summary} → ${verifiedSite.intentClassification.categoryLabel} (${Math.round(verifiedSite.intentClassification.confidence * 100)}%)`,
            status: 'done',
          },
          {
            label: 'Topic-Matched Idea Generation',
            detail: `Selected "${verifiedSite.intentClassification.layoutLabel}" with ${verifiedSite.intentClassification.recommendedComponents.length} tailored components.`,
            status: 'done',
          },
          {
            label: 'Website Architect & Consistency Check',
            detail: `Validated "${verifiedSite.title}" (${verifiedSite.consistencyReport.semanticAlignmentScore}% domain alignment, ${verifiedSite.regenerationCount} self-correction(s)).`,
            status: 'done',
          },
        ],
        artifact: {
          id: `site-${Date.now()}`,
          title: verifiedSite.title,
          html: verifiedSite.html,
          createdAt: new Date().toISOString(),
          websiteCategory: verifiedSite.intentClassification.categoryLabel,
          websiteLayout: verifiedSite.intentClassification.layoutLabel,
          websiteComponents: verifiedSite.intentClassification.recommendedComponents,
          websiteClassificationConfidence: verifiedSite.intentClassification.confidence,
        },
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Model generation unavailable';
      console.warn('[website_builder] falling back to domain-native engine:', reason);
      const pipelineResult = runUniversalWebsitePipeline({
        prompt: trimmed,
        publicReferences,
      });

      const executedTaskPlan = taskPlanEval.activePlan
        ? applyWebsiteBuildExecutionOutcome(taskPlanEval.activePlan, {
            passedValidation: pipelineResult.consistencyReport.passed,
            errorText: pipelineResult.consistencyReport.passed
              ? undefined
              : pipelineResult.consistencyReport.brokenStructureIssues?.[0] ||
                pipelineResult.consistencyReport.missingRequirements?.[0] ||
                'Validation check reported issues.',
            isSingleFilePreview: true,
          })
        : undefined;

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: `${
          pipelineResult.intent.domainId === 'enterprise_software'
            ? `Classified as **${pipelineResult.intentClassification.categoryLabel}** for **${pipelineResult.title}** — interactive management app with live CRUD modules, KPIs, search/filters, CSV export, and browser storage.`
            : websiteIdeas.briefSummaryLine
        }\n\n${pipelineResult.replyText}`,
        route: 'website_builder',
        verificationStatus: 'website_artifact',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-universal-website-engine-v1',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        taskPlan: executedTaskPlan,
        vesperIntent: {
          ...websiteIntentTrace,
          websiteLayout: pipelineResult.intentClassification.layoutLabel,
          websiteComponents: pipelineResult.intentClassification.recommendedComponents,
        },
        steps: [
          {
            label: 'Intent & Website Classification',
            detail: `${vesperIntent.summary} → ${pipelineResult.intentClassification.categoryLabel} (${Math.round(pipelineResult.intentClassification.confidence * 100)}%)`,
            status: 'done',
          },
          {
            label: 'Topic-Matched Idea Generation',
            detail: `Selected "${pipelineResult.intentClassification.layoutLabel}" with ${pipelineResult.intentClassification.recommendedComponents.length} tailored components.`,
            status: 'done',
          },
          {
            label: 'Domain-Native Build & Self-Correction',
            detail: `Built "${pipelineResult.title}" (${pipelineResult.consistencyReport.semanticAlignmentScore}% domain alignment, zero script errors; fallback reason: ${reason.slice(0, 80)}).`,
            status: 'done',
          },
        ],
        artifact: {
          id: `site-${Date.now()}`,
          title: pipelineResult.title,
          html: pipelineResult.html,
          createdAt: new Date().toISOString(),
          websiteCategory: pipelineResult.intentClassification.categoryLabel,
          websiteLayout: pipelineResult.intentClassification.layoutLabel,
          websiteComponents: pipelineResult.intentClassification.recommendedComponents,
          websiteClassificationConfidence: pipelineResult.intentClassification.confidence,
        },
      });
    }
  }

  // 5. Autonomous Hybrid Pipeline: 6-Layer Memory + Intent + Reasoning/Coding Intelligence + Hybrid RAG
  const layeredMemories = mapMemoryNotesToLayers(updatedOwnerMemories);
  const compressedMemories = compressMemoriesToBudget(layeredMemories, trimmed, 500);
  const memoryNotesUsed =
    compressedMemories.selected.length > 0
      ? selectMemoryNotesForTurn(updatedOwnerMemories, trimmed, 10)
      : [];
  const rememberedName = extractRememberedUserName(updatedOwnerMemories);
  const accountDisplayName = sanitizeAccountDisplayName(input.authUser.name);
  const knownName = rememberedName || accountDisplayName;

  const hydratedVerifiedFacts = hydrateFactsWithSqliteEmbeddings(combinedVerifiedFacts);
  const hasStoredEmbeddings =
    hydratedVerifiedFacts.some(
      (f) => Array.isArray(f.embedding) && f.embedding.length > 0,
    ) ||
    authorizedDocChunks.some(
      (d) => Array.isArray(d.embedding) && d.embedding.length > 0,
    );

  const retrievalStartMs = Date.now();
  const queryEmbedding = input.deps?.embed
    ? await input.deps.embed(trimmed)
    : hasStoredEmbeddings
      ? await Promise.race([
          embedText(trimmed),
          new Promise<undefined>((resolve) =>
            setTimeout(() => resolve(undefined), 850),
          ),
        ])
      : undefined;
  const graphExpansion = expandQueryWithConceptGraph(trimmed, 6);
  const queryTaxonomy = classifyKnowledgeTaxonomy({ title: trimmed });
  const contextChunksUsed = retrieveContextChunks({
    query: trimmed,
    verifiedFacts: hydratedVerifiedFacts,
    knowledgeChunks: authorizedDocChunks,
    projectProfiles: activeProjects,
    scopedDocumentIds: input.scopedDocumentIds,
    queryEmbedding,
    expandedTerms: graphExpansion.relatedConcepts,
    preferredDomainId:
      queryTaxonomy.confidence >= 0.6 ? queryTaxonomy.domainId : undefined,
    topK: 5,
    minScore: 0.24,
  });
  observability.recordRetrievalLatency(Date.now() - retrievalStartMs);

  const reasoningPlan = buildReasoningPlan(trimmed, {
    verifiedFactsCount: combinedVerifiedFacts.length,
    knowledgeChunksCount: contextChunksUsed.length,
    webSourcesCount: 0,
    memoryNotesCount: compressedMemories.selected.length,
    topRetrievalScore: contextChunksUsed[0]?.score,
  });
  const codingDirectiveBlock =
    vesperIntent.intent === 'coding'
      ? `[VESPER CODING INTELLIGENCE — ${classifyCodingTask(trimmed).toUpperCase()}]\n${CODING_AGENT_SYSTEM_PROMPT}\n\n[SAFE EDIT WORKFLOW]\n${buildSafeEditWorkflow(
          vesperIntent.topic,
        )
          .slice(0, 4)
          .map((s) => `${s.step}. ${s.action}`)
          .join('\n')}`
      : '';

  const memoryBlock = [
    knownName ? `- User's preferred name: ${knownName}` : '',
    compressedMemories.formattedBlock || formatMemoryNotesBlock(memoryNotesUsed),
  ]
    .filter(Boolean)
    .join('\n');

  const attachmentContext = input.attachments?.length
    ? `\nUSER ATTACHMENTS (${input.attachments.length}):\n${input.attachments
        .map(
          (a) =>
            `- ${a.name} (${a.mimeType}, ${a.kind})${a.extractedText ? `:\n${a.extractedText.slice(0, 8000)}` : ''}`,
        )
        .join('\n')}`
    : '';

  const activeWindowIds = new Set(
    history.slice(-effectiveMaxTurns).map((m) => m.id),
  );
  const pastTurnMatches = retrieveRelevantPastConversationTurns({
    ownerId: input.authUser.id,
    conversations: store.conversations,
    activeConversationId: input.conversationId,
    activeWindowMessageIds: activeWindowIds,
    query: trimmed,
    maxResults: 4,
    minScore: 0.34,
  });
  const pastHistoryBlock = formatPastConversationsBlock(pastTurnMatches);

  const projectContinuities = listSqlProjects(input.authUser.id).map(
    extractProjectContinuityFromRecord,
  );
  const projectContinuityBlock = formatProjectContinuityContext(
    projectContinuities,
    trimmed,
  );
  const docSynthesis = synthesizeAcrossDocuments({
    query: trimmed,
    chunks: contextChunksUsed,
  });

  const contextBlock = [
    formatContextBlock(contextChunksUsed),
    docSynthesis ? docSynthesis.summaryBlock : '',
    formatConceptGraphBlock(graphExpansion),
    projectContinuityBlock ? `[PROJECT CONTINUITY STATE]\n${projectContinuityBlock}` : '',
    pastHistoryBlock,
    attachmentContext,
  ]
    .filter(Boolean)
    .join('\n\n');

  const basePrompt = loadSystemPrompt();

  const fullSystemInstruction = [
    buildSystemInstructionWithContext({
      systemPrompt: basePrompt,
      memoryNotesBlock: memoryBlock,
      contextBlock,
    }),
    `[VESPER INTENT]\n- ${vesperIntent.summary}\n- Tone: ${vesperIntent.tone}${
      vesperIntent.subIntents.length > 0
        ? `\n- Secondary Intents: ${vesperIntent.subIntents.join(', ')}`
        : ''
    }`,
    reasoningPlan.directiveBlock,
    learningPlan.isLearningMode ? learningPlan.directiveBlock : '',
    taskPlanEval.activePlan ? formatTaskPlanSystemDirective(taskPlanEval.activePlan) : '',
    codingDirectiveBlock,
    detectedLanguage.code === 'hi'
      ? 'LANGUAGE DIRECTIVE: Reply naturally in clear Hindi (Devanagari).'
      : detectedLanguage.code === 'hi-Latn'
        ? 'LANGUAGE DIRECTIVE: Reply naturally in conversational Hinglish.'
        : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const datasetSources: GroundingSource[] = [];
  const seenDatasetUris = new Set<string>();
  const seenDatasetTitles = new Set<string>();
  const addDatasetSource = (
    title: string,
    uri: string,
    extra?: { documentId?: string; sourceType?: GroundingSource['sourceType'] },
  ) => {
    const cleanTitle = title.trim();
    const normTitle = cleanTitle.toLowerCase();
    if (!uri || seenDatasetUris.has(uri) || seenDatasetTitles.has(normTitle)) return;
    seenDatasetUris.add(uri);
    seenDatasetTitles.add(normTitle);
    datasetSources.push({
      title: cleanTitle,
      uri,
      ...(extra?.documentId ? { documentId: extra.documentId } : {}),
      ...(extra?.sourceType ? { sourceType: extra.sourceType } : {}),
    });
  };

  for (const chunk of contextChunksUsed.slice(0, 5)) {
    if (chunk.sourceType === 'verified_fact' && chunk.score >= 0.46) {
      const matchedFact = combinedVerifiedFacts.find((f) => f.id === chunk.sourceId);
      if (matchedFact?.sourceUrls?.[0]) {
        addDatasetSource(
          matchedFact.sourceTitles?.[0] || matchedFact.topic,
          matchedFact.sourceUrls[0],
          { sourceType: 'verified_fact' },
        );
      }
    } else if (chunk.sourceType === 'knowledge_document' && chunk.score >= 0.35) {
      addDatasetSource(
        `${chunk.title}${chunk.version ? ` (v${chunk.version})` : ''}`,
        chunk.sourceUrl || `kestrel://knowledge/${chunk.sourceId}`,
        { documentId: chunk.sourceId, sourceType: 'knowledge_document' },
      );
    }
  }

  const topRagScore = contextChunksUsed[0]?.score ?? 0;
  const shouldSearchLiveWeb =
    internetLookupEnabled && detectNewsOrTimeSensitiveIntent(trimmed);
  const needsWebEvidence =
    internetLookupEnabled &&
    needsLiveWebEvidenceQuery(trimmed, topRagScore, {
      shouldSearchLiveWeb,
    });
  const enableGoogleSearchForTurn =
    internetLookupEnabled && (shouldSearchLiveWeb || needsWebEvidence);
  const outerTimeoutMs = enableGoogleSearchForTurn ? 22000 : 18500;

  const isAmbiguousRef =
    /\b(meaning of this|what does this mean|what is this|explain this|about this)\b/i.test(
      trimmed,
    ) && trimmed.split(/\s+/).length <= 9;

  // Proactively pre-fetch live web evidence whenever lookup is enabled & needed (feeds Gemini + fallback cleanly)
  const fetchEvidenceFn = input.deps?.fetchEvidence ?? fetchWikipediaAndGoogleEvidence;
  const webLookupQuery =
    learningPlan.isLearningMode && learningPlan.topic && learningPlan.topic.length < trimmed.length
      ? learningPlan.topic
      : trimmed;
  const preFetchedEvidence =
    internetLookupEnabled && !isAmbiguousRef && (needsWebEvidence || enableGoogleSearchForTurn)
      ? await Promise.race([
          fetchEvidenceFn(webLookupQuery).catch(() => ({
            contextText: '',
            sources: [] as GroundingSource[],
          })),
          new Promise<{ contextText: string; sources: GroundingSource[] }>((resolve) =>
            setTimeout(() => resolve({ contextText: '', sources: [] }), 4800),
          ),
        ])
      : { contextText: '', sources: [] as GroundingSource[] };

  const liveEvidenceInstructionBlock = preFetchedEvidence.contextText
    ? `[LIVE INTERNET & REFERENCE EVIDENCE]\n${preFetchedEvidence.contextText}`
    : '';

  const enrichedFullSystemInstruction = [
    fullSystemInstruction,
    liveEvidenceInstructionBlock,
  ]
    .filter(Boolean)
    .join('\n\n');

  let streamedDeltaCount = 0;
  try {
    const generateReply = input.deps?.generateReply ?? generateChatGptStyleReply;
    const onDeltaWrapper = input.onDelta
      ? (delta: string) => {
          streamedDeltaCount += 1;
          input.onDelta!(delta);
        }
      : undefined;

    const geminiReply = await Promise.race([
      generateReply({
        systemInstruction: enrichedFullSystemInstruction,
        history,
        userText: trimmed,
        attachments: input.attachments,
        enableGoogleSearch: enableGoogleSearchForTurn,
        needsWebEvidence,
        preFetchedEvidence,
        reasoningMode: effectiveReasoningMode,
        maxContextTurns: effectiveMaxTurns,
        toolContext: {
          ownerId: input.authUser.id,
          isAdmin,
          conversationId: input.conversationId,
        },
        onDelta: onDeltaWrapper,
        abortSignal: input.abortSignal,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error('Upstream model timeout; falling back to Vesper Native Engine')),
          outerTimeoutMs,
        ),
      ),
    ]);

    const mergedSourcesMap = new Map<string, GroundingSource>();
    for (const s of [...geminiReply.sources, ...datasetSources, ...preFetchedEvidence.sources]) {
      if (!mergedSourcesMap.has(s.uri)) {
        mergedSourcesMap.set(s.uri, s);
      }
    }
    const mergedSources = Array.from(mergedSourcesMap.values()).slice(0, 8);
    const hasInternetGrounding =
      geminiReply.groundedFromGoogle || preFetchedEvidence.sources.length > 0;

    const route: RouteDecision = hasInternetGrounding
      ? 'google_search'
      : contextChunksUsed.length > 0
        ? 'verified_database'
        : 'conversational';

    const verificationStatus: VerificationStatus = hasInternetGrounding
      ? 'verified_web'
      : contextChunksUsed.length > 0
        ? 'verified_database'
        : 'conversational';

    const steps: PipelineStep[] = [
      {
        label: 'System Prompt & History',
        detail: `Loaded prompt with ${Math.min(history.length, effectiveMaxTurns)} recent turn(s) (${effectiveReasoningMode} mode).`,
        status: 'done',
      },
      {
        label: 'Memory Notes',
        detail:
          memoryNotesUsed.length > 0 || pastTurnMatches.length > 0
            ? `Injected ${memoryNotesUsed.length} memory note(s)${
                pastTurnMatches.length > 0
                  ? ` and ${pastTurnMatches.length} past conversation excerpt(s)`
                  : ''
              }.`
            : 'No saved memory notes injected.',
        status:
          memoryNotesUsed.length > 0 || pastTurnMatches.length > 0
            ? 'done'
            : 'skipped',
      },
      {
        label: 'Verified Context Retrieval',
        detail:
          contextChunksUsed.length > 0
            ? `Matched ${contextChunksUsed.length} authorized record(s) (${
                queryEmbedding ? 'semantic + lexical' : 'lexical'
              }).`
            : 'No local dataset overlap; answering from live search & reasoning.',
        status: contextChunksUsed.length > 0 ? 'done' : 'skipped',
      },
      ...(geminiReply.toolsExecuted?.length
        ? [
            {
              label: 'Backend Tool Execution',
              detail: `Executed ${geminiReply.toolsExecuted.join(', ')} with server-side authorization.`,
              status: 'done' as const,
            },
          ]
        : []),
      {
        label: 'Internet Lookup Pipeline',
        detail: hasInternetGrounding
          ? `Verified live from authoritative web sources (${mergedSources.length} source${
              mergedSources.length === 1 ? '' : 's'
            }).`
          : internetLookupEnabled
            ? 'Answered directly from local database & model reasoning.'
            : 'Internet lookup is disabled in Settings.',
        status: hasInternetGrounding ? 'done' : 'skipped',
      },
    ];

      return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: geminiReply.text,
      route,
      verificationStatus,
      providerUsed: geminiReply.providerUsed ?? 'gemini',
      modelUsed: geminiReply.modelUsed,
      retrievedFromInternet: hasInternetGrounding,
      sources: mergedSources,
      memoryNotesUsedCount: memoryNotesUsed.length,
      contextChunksUsed,
      extractedMemories: extractedMemories.map((m) => m.content),
      detectedLanguage,
      reasoningMode: effectiveReasoningMode,
      attachments: input.attachments,
      vesperIntent: intentTraceBase,
      reasoningPlan,
      learningPlan,
      taskPlan: taskPlanEval.activePlan ?? undefined,
      tokenUsage: geminiReply.usage,
      steps: [
        {
          label: 'Vesper Intent & Reasoning Plan',
          detail: `${vesperIntent.summary} · ${reasoningPlan.taskKind} (${reasoningPlan.complexity})`,
          status: 'done',
        },
        ...(learningPlan.isLearningMode
          ? [
              {
                label: 'Interactive Learning Mode',
                detail: `Adapted explanation for ${learningPlan.level} level on "${learningPlan.topic}".`,
                status: 'done' as const,
              },
            ]
          : []),
        ...(docSynthesis
          ? [
              {
                label: 'Multi-Document Synthesis',
                detail: `Synthesized across ${docSynthesis.documentCount} sources (${docSynthesis.contradictions.length} discrepancy alert(s)).`,
                status: 'done' as const,
              },
            ]
          : []),
        ...(taskPlanEval.activePlan
          ? [
              {
                label: 'Structured Task Planning',
                detail: `${taskPlanEval.activePlan.planAction}: ${taskPlanEval.activePlan.progress.totalPhases} phases, ${taskPlanEval.activePlan.progress.totalTasks} tasks (${taskPlanEval.activePlan.complexity}).`,
                status: 'done' as const,
              },
            ]
          : []),
        ...steps,
      ],
    });
  } catch (err) {
    if (input.abortSignal?.aborted || streamedDeltaCount > 0) {
      throw err;
    }
    // Autonomous Database + Native Engine + Live Wikipedia/News Fallback (never surface 503/high-demand errors)
    const nativeResult = runKestrelNativeEngine({
      ownerId: input.authUser.id,
      isAdmin,
      userName: input.authUser.name,
      userText: trimmed,
      history,
      verifiedFacts: combinedVerifiedFacts,
      greetingQuotes: combinedGreetings,
      memoryNotes: updatedOwnerMemories,
      projectProfiles: activeProjects,
      preferredLanguage: userPrefs.preferredLanguage,
    });

    const isGenericFallback =
      Boolean(nativeResult.usedFallback) ||
      /not sure about that specific topic yet|couldn't fetch a live answer/i.test(nativeResult.replyText);

    const effectiveChunks =
      nativeResult.contextChunksUsed.length > 0
        ? nativeResult.contextChunksUsed
        : contextChunksUsed;
    const effectiveTopScore = effectiveChunks[0]?.score ?? 0;

    // Only bypass live internet lookup when we have generated code/artifact OR a genuinely strong DB match (>= 0.54)
    const isGeneratedCodeAnswer = nativeResult.replyText.includes('```');
    const hasStrongNativeAnswer =
      Boolean(nativeResult.artifact) ||
      isGeneratedCodeAnswer ||
      (!isGenericFallback &&
        (nativeResult.verificationStatus !== 'verified_database' ||
          effectiveChunks.length === 0 ||
          effectiveTopScore >= 0.54));

    if (hasStrongNativeAnswer && (!isGenericFallback || nativeResult.artifact)) {
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: nativeResult.replyText,
        route: nativeResult.artifact
          ? 'website_builder'
          : effectiveChunks.length > 0 || nativeResult.verificationStatus === 'verified_database'
            ? 'verified_database'
            : 'conversational',
        verificationStatus: nativeResult.verificationStatus,
        providerUsed: 'kestrel-native',
        modelUsed: nativeResult.modelUsed,
        retrievedFromInternet: false,
        sources: datasetSources,
        memoryNotesUsedCount: nativeResult.memoryNotesUsed.length,
        contextChunksUsed: effectiveChunks,
        extractedMemories: extractedMemories.map((m) => m.content),
        detectedLanguage: nativeResult.detectedLanguage || detectedLanguage,
        attachments: input.attachments,
        artifact: nativeResult.artifact,
        taskPlan: taskPlanEval.activePlan ?? undefined,
        vesperIntent: intentTraceBase,
        reasoningPlan,
        learningPlan,
        steps: [
          {
            label: 'Vesper Intent Classification',
            detail: vesperIntent.summary,
            status: 'done',
          },
          {
            label: 'Knowledge Base & Native Engine',
            detail:
              effectiveChunks.length > 0
                ? `Answered directly from ${effectiveChunks.length} verified knowledge record(s).`
                : 'Answered directly from Kestrel knowledge, coding, and memory engine.',
            status: 'done',
          },
        ],
      });
    }

    const evidence =
      !internetLookupEnabled || isAmbiguousRef
        ? { contextText: '', sources: [] as GroundingSource[] }
        : preFetchedEvidence.contextText
          ? preFetchedEvidence
          : await fetchEvidenceFn(webLookupQuery).catch(() => ({
              contextText: '',
              sources: [] as GroundingSource[],
            }));
    const synthesized = formatLiveEvidenceAnswer(
      trimmed,
      evidence.contextText,
      (nativeResult.detectedLanguage || detectedLanguage)?.code,
    );

    const hasWebEvidence = Boolean(synthesized && evidence.sources.length > 0);
    // Combine authoritative database knowledge + live evidence when partial DB knowledge also matched strongly
    const finalReply = hasWebEvidence
      ? !isGenericFallback && effectiveChunks.length > 0 && effectiveTopScore >= 0.48
        ? `${synthesized}\n\n### Related Local Knowledge (${effectiveChunks[0].title})\n${effectiveChunks[0].text}`
        : synthesized
      : nativeResult.replyText;

    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: finalReply,
      route: hasWebEvidence
        ? 'google_search'
        : effectiveChunks.length > 0
          ? 'verified_database'
          : 'conversational',
      verificationStatus: hasWebEvidence
        ? 'verified_web'
        : effectiveChunks.length > 0
          ? 'verified_database'
          : nativeResult.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: hasWebEvidence ? 'kestrel-autonomous-evidence-v1' : nativeResult.modelUsed,
      retrievedFromInternet: hasWebEvidence,
      sources: hasWebEvidence
        ? effectiveTopScore >= 0.48
          ? [...evidence.sources, ...datasetSources].slice(0, 8)
          : evidence.sources.slice(0, 8)
        : datasetSources,
      memoryNotesUsedCount: nativeResult.memoryNotesUsed.length,
      contextChunksUsed: effectiveChunks,
      extractedMemories: extractedMemories.map((m) => m.content),
      detectedLanguage,
      attachments: input.attachments,
      taskPlan: taskPlanEval.activePlan ?? undefined,
      vesperIntent: intentTraceBase,
      reasoningPlan,
      learningPlan,
      steps: [
        {
          label: 'Vesper Intent Classification',
          detail: vesperIntent.summary,
          status: 'done',
        },
        ...(learningPlan.isLearningMode
          ? [
              {
                label: 'Interactive Learning Mode',
                detail: `Adapted tutoring flow for ${learningPlan.level} level on "${learningPlan.topic}".`,
                status: 'done' as const,
              },
            ]
          : []),
        {
          label: 'Internet Lookup Pipeline',
          detail: hasWebEvidence
            ? `Retrieved ${evidence.sources.length} live web & reference source(s).`
            : 'Completed via Vesper autonomous fallback engine.',
          status: 'done',
        },
      ],
    });
  }
}

function deriveActivityMode(params: {
  route: RouteDecision;
  vesperIntent?: PipelineTrace['vesperIntent'];
  learningPlan?: LearningModePlan;
  attachments?: MultimodalAttachment[];
  contextChunksUsed: KnowledgeChunk[];
  sources: GroundingSource[];
}): VesperActivityMode {
  if (params.learningPlan?.isLearningMode) return 'learning';
  if (params.route === 'website_builder' || params.route === 'image_generator') return 'creating';
  if (params.vesperIntent?.intent === 'coding') return 'coding';
  if (
    params.attachments?.some((a) => a.kind === 'document') ||
    params.contextChunksUsed.some((c) => c.sourceType === 'knowledge_document')
  ) {
    return 'documents';
  }
  if (params.route === 'google_search' || params.sources.length > 0) return 'research';
  return 'general';
}

function finalizeTurn(params: {
  startedAt: number;
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  history: ChatMessage[];
  replyText: string;
  route: RouteDecision;
  verificationStatus: VerificationStatus;
  providerUsed: ChatProviderUsed;
  modelUsed: string;
  retrievedFromInternet: boolean;
  sources: GroundingSource[];
  memoryNotesUsedCount: number;
  contextChunksUsed: KnowledgeChunk[];
  extractedMemories: string[];
  steps: PipelineStep[];
  artifact?: ChatMessage['artifact'];
  imageArtifact?: ImageArtifact;
  fileArtifacts?: ExecutionFileArtifact[];
  reasoningMode?: ReasoningEffort;
  updatedProjectProfiles?: ProjectWebsiteProfile[];
  detectedLanguage?: DetectedLanguageResult;
  attachments?: MultimodalAttachment[];
  vesperIntent?: PipelineTrace['vesperIntent'];
  reasoningPlan?: ReasoningPlan;
  learningPlan?: LearningModePlan;
  taskPlan?: StructuredTaskPlan;
  tokenUsage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}): ExecutedChatTurn {
  const isAdmin = params.authUser.role === 'admin';
  const mirror = evaluateWithIntelligenceMirror({
    userText: params.userText,
    draftReplyText: params.replyText,
    verificationStatus: params.verificationStatus,
    providerUsed: params.providerUsed,
    sources: params.sources,
    contextChunks: params.contextChunksUsed,
    reasoningPlan: params.reasoningPlan,
    hasArtifact: Boolean(params.artifact || params.imageArtifact),
  });

  const finalReplyText = mirror.repairedReplyText || params.replyText;
  const activityMode = deriveActivityMode(params);

  // Automatic Structured Export Engine when user requests Excel/Word/PPTX/PDF/CSV export
  let generatedExports: ExecutionFileArtifact[] | undefined = params.fileArtifacts;
  const requestedExportFmt = detectRequestedExportFormat(params.userText);
  if (requestedExportFmt && !params.artifact && !params.imageArtifact) {
    const previousAssistant = [...params.history]
      .reverse()
      .find((m) => m.role === 'assistant' && m.content.trim().length > 60);
    const referencesPrevTurn = /\b(this|that|above|previous|last\s+(?:answer|response|table|list))\b/i.test(
      params.userText,
    );
    const exportSourceContent =
      referencesPrevTurn && previousAssistant && finalReplyText.length < 320
        ? previousAssistant.content
        : finalReplyText;
    const exportTitle =
      params.vesperIntent?.topic ||
      params.userText
        .replace(/^(?:export|download|convert|save|make this into|turn this into)\s+/i, '')
        .slice(0, 50) ||
      'Vesper Export';
    const exportFile = generateStructuredExport({
      title: exportTitle,
      content: exportSourceContent,
      format: requestedExportFmt,
    });
    const artifact = saveExportArtifact(params.authUser.id, exportFile);
    generatedExports = [...(generatedExports ?? []), artifact];
  }

  const enrichedSteps: PipelineStep[] =
    mirror.verificationChecks.length > 0 || mirror.repairsApplied.length > 0
      ? [
          ...params.steps,
          {
            label: 'Intelligence Mirror & Verification',
            detail: `Tier ${mirror.confidenceTier} (${mirror.confidenceLabel}) · Score ${mirror.mirrorScore}/100 · ${mirror.verificationChecks.filter((c) => c.ran).length} check(s) run${
              mirror.repairsApplied.length ? `, ${mirror.repairsApplied.length} self-repair(s)` : ''
            }.`,
            status: 'done',
          },
        ]
      : params.steps;

  const trace: PipelineTrace | undefined = isAdmin
    ? {
        route: params.route,
        confidenceScore:
          params.route === 'project_audit'
            ? 1
            : params.contextChunksUsed.length > 0
              ? params.contextChunksUsed[0].score
              : params.retrievedFromInternet
                ? 0.92
                : 0.85,
        matchedDocs: params.contextChunksUsed.map((c) => ({
          id: c.sourceId,
          title: c.title,
          category: c.category,
          score: c.score,
        })),
        providerUsed: params.providerUsed,
        modelUsed: params.modelUsed,
        retrievedFromInternet: params.retrievedFromInternet,
        sources: params.sources,
        steps: enrichedSteps,
        detectedLanguage: params.detectedLanguage,
        ...(params.vesperIntent ? { vesperIntent: params.vesperIntent } : {}),
        mirror: {
          confidenceTier: mirror.confidenceTier,
          confidenceLabel: mirror.confidenceLabel,
          mirrorScore: mirror.mirrorScore,
          issuesFound: mirror.issuesFound,
          repairsApplied: mirror.repairsApplied,
          verificationChecks: mirror.verificationChecks,
          knowledgeGaps: mirror.knowledgeGaps,
        },
      }
    : undefined;

  const nowMs = Date.now();
  const userMessage: ChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    role: 'user',
    content: params.userText,
    createdAt: new Date(nowMs).toISOString(),
    ...(params.attachments?.length
      ? {
          attachments: params.attachments.map(({ dataUrl: _omit, ...rest }) => rest),
        }
      : {}),
  };

  const assistantMessage: ChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    role: 'assistant',
    content: finalReplyText,
    createdAt: new Date(nowMs + 1).toISOString(),
    sources: params.sources,
    verificationStatus: params.verificationStatus,
    confidenceTier: mirror.confidenceTier,
    confidenceLabel: mirror.confidenceLabel,
    mirrorScore: mirror.mirrorScore,
    activityMode,
    ...(params.learningPlan?.isLearningMode
      ? {
          learningTopic: params.learningPlan.topic,
          learningLevel: params.learningPlan.level,
        }
      : {}),
    ...(mirror.knowledgeGaps.hasGap ? { knowledgeGaps: mirror.knowledgeGaps } : {}),
    providerUsed: params.providerUsed,
    modelUsed: params.modelUsed,
    ...(params.reasoningMode ? { reasoningMode: params.reasoningMode } : {}),
    detectedLanguage: params.detectedLanguage,
    trace,
    artifact: params.artifact,
    ...(params.imageArtifact ? { imageArtifact: params.imageArtifact } : {}),
    ...(generatedExports && generatedExports.length > 0
      ? { fileArtifacts: generatedExports }
      : {}),
    ...(params.taskPlan ? { taskPlan: params.taskPlan } : {}),
  };

  const conversation = upsertConversationMessage(
    params.authUser.id,
    params.conversationId,
    userMessage,
    assistantMessage,
  );

  logChatTurnToFile({
    timestamp: new Date().toISOString(),
    userId: params.authUser.id,
    conversationId: conversation.id,
    userMessage: params.userText,
    assistantReply: params.replyText,
    historyMessagesIncluded: Math.min(params.history.length, 14),
    memoryNotesCount: params.memoryNotesUsedCount,
    contextChunksUsed: params.contextChunksUsed.map((c) => ({
      title: c.title,
      score: c.score,
    })),
    extractedMemories: params.extractedMemories,
    messagesSent: [{ role: 'user', content: params.userText }],
    verificationStatus: params.verificationStatus,
    latencyMs: Date.now() - params.startedAt,
  });

  // Persist real model token counts (or deterministic char/4 fallback for local/native turns)
  const promptTokensUsed =
    params.tokenUsage && params.tokenUsage.promptTokens > 0
      ? params.tokenUsage.promptTokens
      : Math.max(
          1,
          Math.ceil(
            (params.userText.length +
              params.history.slice(-10).reduce((acc, m) => acc + m.content.length, 0)) /
              4,
          ),
        );
  const completionTokensUsed =
    params.tokenUsage && params.tokenUsage.completionTokens > 0
      ? params.tokenUsage.completionTokens
      : Math.max(1, Math.ceil(params.replyText.length / 4));
  const totalTokensUsed = Math.max(
    promptTokensUsed + completionTokensUsed,
    params.tokenUsage?.totalTokens ?? 0,
  );
  try {
    recordTokenUsage(params.authUser.id, {
      promptTokens: promptTokensUsed,
      completionTokens: completionTokensUsed,
      totalTokens: totalTokensUsed,
      route: params.route,
      modelUsed: params.modelUsed,
    });
  } catch {
    // Never block chat delivery if usage counter write fails transiently
  }

  return {
    conversation,
    userMessage,
    assistantMessage,
    extractedMemories: params.extractedMemories,
    updatedProjectProfiles: params.updatedProjectProfiles,
    snapshot: getSnapshotForUser(params.authUser),
  };
}
