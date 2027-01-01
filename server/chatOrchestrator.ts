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
  ProvenanceOriginKind,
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
import { generateVectorArtwork } from './imageGenerator.ts';
import { resolveTurnRoutePrecedence } from './intentPrecedence.ts';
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
  sanitizeUntrustedContextText,
  type KnowledgeChunk,
} from './contextRetrieval.ts';
import {
  expandQueryWithConceptGraph,
  formatConceptGraphBlock,
} from './knowledge/knowledgeGraph.ts';
import { hydrateFactsWithSqliteEmbeddings } from './knowledge/embeddingStore.ts';
import { synthesizeAcrossDocuments } from './knowledge/documentSynthesis.ts';
import { classifyKnowledgeTaxonomy } from './knowledge/universalTaxonomy.ts';
import { generateIndependentWebsiteBuild } from './independentCoder.ts';
import {
  buildAnimatedVideoPlayerHtml,
  buildDeterministicStoryboard,
  detectAnimatedVideoIntent,
} from '../src/utils/animationStudio.ts';
import { generateStoryboardProject } from './animationDirector.ts';
import { runIndependentAdaptiveTurn } from './independentEngine.ts';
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
  buildKnowledgeTimeMachineReport,
  buildSafeEditWorkflow,
  buildTransparentActivitySummary,
  classifyCodingTask,
  classifyDomainId,
  classifyVesperIntent,
  classifyWebsiteAndGenerateIdeas,
  compressMemoriesToBudget,
  detectRequestedExportFormat,
  detectTimeMachineQuery,
  evaluateTaskPlanForTurn,
  evaluateWithIntelligenceMirror,
  extractProjectContinuityFromRecord,
  findLatestTaskPlanInHistory,
  formatProjectContinuityContext,
  formatTaskPlanProgressReport,
  formatTaskPlanSystemDirective,
  formatTimeMachineMarkdown,
  fuseKnowledgeSources,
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
import { listKnowledgeTimelineSnapshots, recordKnowledgeGap } from './sqliteDb.ts';
import { runLiveInternetSearchPipeline } from './liveInternetPipeline.ts';
import {
  parseTrainingChatCommand,
  runMaxKnowledgeTrainingSession,
  startTrainingLoop,
  stopTrainingLoop,
} from './trainingLoop.ts';
import {
  evaluateLabModelNow,
  getLabOverview,
  pauseContinuousEngine,
  resumeContinuousEngine,
  rollbackLabModelVersion,
  startContinuousEngine,
  stopContinuousEngine,
} from './training/continuousEngine.ts';
import {
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
  inspectPublicWebsiteForBlueprint,
  runLiveWebsiteAudit,
} from './websiteAuditor.ts';
import {
  isAuthorizedForTrainingChatCommand,
  shouldTreatAsWebsiteFollowUpEdit,
} from './chatRoutingGuards.ts';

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
  generateWebsiteHtml?: (input: {
    prompt: string;
    recentContext?: string;
    websiteConceptBrief?: string;
    publicReferences?: PublicSiteBlueprint[];
  }) => Promise<{ title: string; html: string; replyText: string; modelUsed: string }>;
  generateReply?: (input: Record<string, unknown>) => Promise<unknown>;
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
        .replace(/^(?:Live Direct Answer|Live Web|Live News|Hacker News|Wikipedia|DuckDuckGo Reference|DuckDuckGo|MDN Web Docs|StackOverflow)\s*(?:\([^)]+\)|—[^:]+)?:\s*/i, '')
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

  // 1. Handle Continuous Training Loop control commands in chat (Admin only)
  if (
    isAuthorizedForTrainingChatCommand(isAdmin) &&
    !preFetchedAudits &&
    fedProjectConfirmations.length === 0
  ) {
    const trainCmd = parseTrainingChatCommand(trimmed);
    if (trainCmd.action === 'stop') {
      const stoppedState = stopTrainingLoop('Stopped via owner VESPER, STOP TRAINING command');
      const engineRun = stopContinuousEngine('VESPER, STOP TRAINING issued by owner');
      const totalFacts = listAllVerifiedFacts().length;
      const replyText =
        `Continuous Vesper training and knowledge engine is now **STOPPED**.\n\n` +
        `- **Engine state:** ${engineRun.state} (will remain stopped across restarts until you issue \`VESPER, START TRAINING\` or \`VESPER, RESUME TRAINING\`)\n` +
        `- **Completed cycles:** ${engineRun.cyclesCompleted} training epochs / ${stoppedState.cyclesCompleted} research cycles\n` +
        `- **Saved verified knowledge records:** ${totalFacts}\n` +
        `- **Active adapter checkpoint:** \`${engineRun.targetModel}\`\n\n` +
        `All processed datasets, model versions, and knowledge indexes remain preserved.`;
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
        modelUsed: 'vesper-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Continuous Training Control',
            detail: 'Stopped continuous LLM & knowledge training loop cleanly.',
            status: 'done',
          },
        ],
      });
    }

    if (trainCmd.action === 'pause') {
      const pausedRun = pauseContinuousEngine('VESPER, PAUSE TRAINING issued by owner');
      const replyText =
        `Vesper continuous training is now **PAUSED**.\n\n` +
        `- **Current phase saved:** \`${pausedRun.phase}\`\n` +
        `- **Samples processed:** ${pausedRun.samplesProcessed}\n` +
        `- **Active model version:** \`${pausedRun.targetModel}\`\n\n` +
        `Use \`VESPER, RESUME TRAINING\` anytime to pick up cleanly from the saved checkpoint.`;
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
        modelUsed: 'vesper-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [{ label: 'Training Paused', detail: `Paused at cycle ${pausedRun.cyclesCompleted}.`, status: 'done' }],
      });
    }

    if (trainCmd.action === 'resume') {
      const resumed = await resumeContinuousEngine('VESPER, RESUME TRAINING issued by owner');
      const replyText = resumed.resumed
        ? `Vesper continuous training engine has **RESUMED**.\n\n- **State:** ${resumed.run.state}\n- **Phase:** ${resumed.run.phase}\n- **Active checkpoint:** \`${resumed.run.targetModel}\``
        : `Unable to resume training right now: ${resumed.message}`;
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
        modelUsed: 'vesper-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [{ label: 'Training Resumed', detail: resumed.message, status: 'done' }],
      });
    }

    if (trainCmd.action === 'start') {
      const startedState = startTrainingLoop({
        intervalSeconds: trainCmd.intervalSeconds,
        customTopics: trainCmd.customTopics,
        immediate: true,
      });
      const engineStart = await startContinuousEngine({ runImmediate: false, delayMs: 2500 });
      const focusLine =
        startedState.customTopics.length > 0
          ? `\n- **Priority topics:** ${startedState.customTopics.join(', ')}`
          : '';
      const replyText =
        `Continuous Vesper LLM & knowledge training engine is **RUNNING**.\n\n` +
        `- **Engine state:** ${engineStart.run.state} (remains active across restarts until \`VESPER, STOP TRAINING\`)\n` +
        `- **Target adapter:** \`${engineStart.run.targetModel}\`\n` +
        `- **Research cycle interval:** every ${startedState.intervalSeconds} seconds${focusLine}\n\n` +
        `Normal chat runs independently on Vesper Adaptive Workspace with the Always-On Live Internet Pipeline (Wikipedia, MDN, StackOverflow, DuckDuckGo, News RSS), and Website Builder runs on Vesper Independent Coder Machine with zero external AI API dependencies.`;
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
        modelUsed: 'vesper-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Continuous Training Loop Started',
            detail: engineStart.message,
            status: 'done',
          },
        ],
      });
    }

    if (trainCmd.action === 'evaluate') {
      const ev = await evaluateLabModelNow(trainCmd.targetVersion);
      const breakdownLines = ev.report.domains
        .map((d) => `  - **${d.label}:** ${d.passed}/${d.total} (${d.scorePct}%)`)
        .join('\n');
      const replyText =
        `Model Evaluation Complete for **${ev.version.version}**:\n\n` +
        `- **Overall Score:** ${ev.report.overallScorePct}% (Baseline: ${ev.report.baselineScorePct}%, Delta: ${ev.report.deltaPct >= 0 ? '+' : ''}${ev.report.deltaPct}%)\n` +
        `- **Held-Out Test Perplexity:** ${ev.report.heldOutTestPerplexity}\n` +
        `- **Regression Gate:** ${ev.report.regressionDetected ? 'REGRESSION DETECTED (Blocked)' : 'PASSED'}\n\n` +
        `**Domain Breakdown:**\n${breakdownLines}`;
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
        modelUsed: 'vesper-evaluator',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [{ label: '8-Domain Benchmark Suite', detail: ev.report.summary, status: 'done' }],
      });
    }

    if (trainCmd.action === 'show_datasets') {
      const overview = await getLabOverview({ skipExternalProbes: true });
      const lines = overview.datasets.slice(0, 12).map(
        (d) =>
          `- **${d.name}** (\`${d.license}\`, status: ${d.processingStatus}) — ${d.recordCount} records (${d.trainCount} train / ${d.validationCount} val / ${d.testCount} test), quality ${Math.round(d.qualityScore * 100)}%`,
      );
      const replyText =
        overview.datasets.length === 0
          ? 'No datasets are registered yet.'
          : `**Dataset Registry (${overview.datasets.length} registered):**\n\n${lines.join('\n')}`;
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
        modelUsed: 'vesper-dataset-registry',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [{ label: 'Dataset Registry Query', detail: `Listed ${overview.datasets.length} dataset(s).`, status: 'done' }],
      });
    }

    if (trainCmd.action === 'show_versions') {
      const overview = await getLabOverview({ skipExternalProbes: true });
      const lines = overview.versions.slice(0, 12).map(
        (v) =>
          `- **${v.version}**${v.isActive ? ' **(ACTIVE)**' : ''} [${v.status}] — eval ${v.evalScore}% | train loss ${v.trainLoss ?? 'n/a'} | val loss ${v.valLoss ?? 'n/a'} (${v.trainingMethod})`,
      );
      const replyText =
        overview.versions.length === 0
          ? 'No model versions recorded yet.'
          : `**Model Version Registry (${overview.versions.length} versions):**\n\n${lines.join('\n')}`;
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
        modelUsed: 'vesper-model-registry',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [{ label: 'Model Version Registry Query', detail: `Listed ${overview.versions.length} version(s).`, status: 'done' }],
      });
    }

    if (trainCmd.action === 'rollback') {
      const rb = rollbackLabModelVersion(trainCmd.targetVersion);
      const replyText = rb.ok
        ? `Model rollback **succeeded**: switched active adapter from \`${rb.previousVersion || 'none'}\` back to **${rb.activeVersion?.version}** (eval score ${rb.activeVersion?.evalScore ?? 0}%).`
        : `Rollback could not complete: ${rb.reason}`;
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
        modelUsed: 'vesper-version-manager',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [{ label: 'Model Rollback', detail: rb.reason, status: 'done' }],
      });
    }

    if (trainCmd.action === 'max_train') {
      const maxRes = await runMaxKnowledgeTrainingSession({
        liveWebCycles: 6,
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
      const overview = await getLabOverview({ skipExternalProbes: true });
      const totalFacts = listAllVerifiedFacts().length;
      const replyText =
        `Here is your current Vesper Continuous Training & Knowledge status:\n\n` +
        `- **Engine state:** \`${overview.run.state}\` (phase: \`${overview.run.phase}\`)\n` +
        `- **Normal chat engine:** ${overview.modelInspection.primaryChatModel} (100% independent adaptive workspace + always-on live internet pipeline)\n` +
        `- **Website generation engine:** Vesper Independent Coder Machine (vesper-independent-coder-v2 — iterative HTML patching, zero external API)\n` +
        `- **Active trainable adapter:** \`${overview.run.targetModel}\` (${overview.modelInspection.trainableMethod})\n` +
        `- **Training / validation loss:** ${overview.run.trainLoss ?? 'n/a'} / ${overview.run.valLoss ?? 'n/a'}\n` +
        `- **Training cycles completed:** ${overview.run.cyclesCompleted} (${overview.run.samplesProcessed} samples processed)\n` +
        `- **Datasets registered:** ${overview.datasets.length} | **Model versions:** ${overview.versions.length} | **Verified knowledge facts:** ${totalFacts}\n` +
        `- **Host resources:** ${overview.hardware.ramFreeMb} MB free RAM / ${overview.hardware.ramTotalMb} MB, ${overview.hardware.diskFreeGb} GB free disk, GPU=${overview.hardware.gpuAvailable ? overview.hardware.gpuName : 'Not present (CPU host)'}\n` +
        `- **Research loop status:** ${st.status} (${st.intervalSeconds}s interval)` +
        (overview.run.errorText ? `\n- **Notice:** ${overview.run.errorText}` : '');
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
        modelUsed: 'vesper-training-controller',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        steps: [
          {
            label: 'Training Status Check',
            detail: `Engine=${overview.run.state}, phase=${overview.run.phase}, datasets=${overview.datasets.length}, facts=${totalFacts}.`,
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

  // 1D. Unified Intent Precedence Resolver (prevents Website/Video/Image cross-hijacking)
  const routeDecision = resolveTurnRoutePrecedence({
    trimmed,
    history,
    forceRoute: input.forceRoute,
    isWebsiteAudit: detectWebsiteAuditIntent(trimmed, activeProjects).isAudit,
  });
  const wantsImageGeneration = routeDecision.route === 'image_generation';
  if (wantsImageGeneration) {
    const imgIntent = detectImageGenerationIntent(trimmed);
    const chosenRatio =
      input.imageAspectRatio || imgIntent.aspectRatio || '1:1';
    const promptForImage =
      (routeDecision.imagePrompt || imgIntent.prompt || trimmed).slice(0, 600);
    const quality: 'standard' | 'hd' =
      isAdmin || plan.allowHdExport ? 'hd' : 'standard';
    const generatedImg = await generateVectorArtwork({
      prompt: promptForImage,
      aspectRatio: chosenRatio,
      quality,
    });
    const usedVectorFallback = (generatedImg.modelUsed || '').startsWith(
      'vesper-vector-studio',
    );
    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: generatedImg.description?.trim()
        ? `Created **${generatedImg.title}** (${chosenRatio}${quality === 'hd' ? ' · 2K HD' : ''}) locally via Vesper Vector Studio.\n\n${generatedImg.description}`
        : `Created **${generatedImg.title}** (${chosenRatio}${quality === 'hd' ? ' · 2K HD' : ''}) locally via Vesper Vector Studio. You can zoom, refine the prompt, or export as PNG/SVG below.`,
      route: 'image_generator',
      verificationStatus: 'image_artifact',
      providerUsed: 'kestrel-native',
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

  const isWebsiteFollowUpEdit = routeDecision.isFollowUpWebsiteEdit;
  const wantsWebsiteBuilderEarly = routeDecision.route === 'website_builder';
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

  // Use fast specialized handler ONLY for Audits, Fed Project Data, Pure Greetings & System Prompt inquiry.
  // All normal questions flow cleanly through Memory Extraction, Task Planning, Learning Mode & Vesper Independent Adaptive Workspace.
  if (isSpecialLocalHandled) {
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

  // 3.9 Route standalone Animated Video requests via unified precedence resolver
  if (routeDecision.route === 'animated_video') {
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
      providerUsed: 'kestrel-native',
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

    // Route exclusively through Vesper Independent Coder Machine (zero external AI API calls)
    const built = generateIndependentWebsiteBuild({
      prompt: trimmed,
      history,
      isFollowUpEdit: isWebsiteFollowUpEdit,
      publicReferences,
    });

    const executedTaskPlan = taskPlanEval.activePlan
      ? applyWebsiteBuildExecutionOutcome(taskPlanEval.activePlan, {
          passedValidation: built.consistencyReport.passed,
          errorText: built.consistencyReport.passed
            ? undefined
            : built.consistencyReport.brokenStructureIssues?.[0] ||
              built.consistencyReport.missingRequirements?.[0] ||
              built.htmlVerification.warnings[0] ||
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
      replyText:
        built.editMode === 'patched'
          ? built.replyText
          : `${
              built.intent.domainId === 'enterprise_software'
                ? `Classified as **${built.intentClassification.categoryLabel}** for **${built.title}** — interactive management app with live CRUD modules, KPIs, search/filters, CSV export, and browser storage.`
                : websiteIdeas.briefSummaryLine
            }\n\n${built.replyText}`,
      route: 'website_builder',
      verificationStatus: 'website_artifact',
      providerUsed: 'kestrel-native',
      modelUsed: built.modelUsed,
      retrievedFromInternet: false,
      sources: [],
      memoryNotesUsedCount: 0,
      contextChunksUsed: [],
      extractedMemories: extractedMemories.map((m) => m.content),
      taskPlan: executedTaskPlan,
      vesperIntent: {
        ...websiteIntentTrace,
        websiteLayout: built.intentClassification.layoutLabel,
        websiteComponents: built.intentClassification.recommendedComponents,
      },
      steps: [
        {
          label: 'Intent & Website Classification',
          detail: `${vesperIntent.summary} → ${built.intentClassification.categoryLabel} (${Math.round(built.intentClassification.confidence * 100)}%)`,
          status: 'done',
        },
        {
          label:
            built.editMode === 'patched'
              ? 'Iterative HTML Patcher'
              : 'Topic-Matched Architecture',
          detail:
            built.editMode === 'patched'
              ? `Applied ${built.changesApplied.length} iterative edit(s) directly to existing HTML artifact.`
              : `Selected "${built.intentClassification.layoutLabel}" with ${built.intentClassification.recommendedComponents.length} tailored components.`,
          status: 'done',
        },
        {
          label: 'Independent Coder Verification',
          detail: `Verified "${built.title}" (${built.consistencyReport.semanticAlignmentScore}% domain alignment, JS syntax ${built.htmlVerification.jsSyntaxOk ? 'OK' : 'warn'}, zero external API calls).`,
          status: 'done',
        },
      ],
      artifact: {
        id: `site-${Date.now()}`,
        title: built.title,
        html: built.html,
        createdAt: new Date().toISOString(),
        websiteCategory: built.intentClassification.categoryLabel,
        websiteLayout: built.intentClassification.layoutLabel,
        websiteComponents: built.intentClassification.recommendedComponents,
        websiteClassificationConfidence: built.intentClassification.confidence,
      },
    });
  }

  // 5. Vesper Independent Adaptive Workspace Engine (zero external LLM API calls)
  const layeredMemories = mapMemoryNotesToLayers(updatedOwnerMemories);
  const compressedMemories = compressMemoriesToBudget(layeredMemories, trimmed, 500);
  const memoryNotesUsed =
    compressedMemories.selected.length > 0
      ? selectMemoryNotesForTurn(updatedOwnerMemories, trimmed, 10)
      : [];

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

  const reasoningPlan = buildReasoningPlan(trimmed, {
    verifiedFactsCount: combinedVerifiedFacts.length,
    knowledgeChunksCount: authorizedDocChunks.length,
    webSourcesCount: 0,
    memoryNotesCount: memoryNotesUsed.length,
  });

  // 1E. Knowledge Time Machine — handles evolution & dated-source comparison queries natively
  const tmQuery = detectTimeMachineQuery(trimmed);
  if (tmQuery.matched && !isPureGreeting && !input.attachments?.length) {
    const normalizeOrigin = (raw: string): ProvenanceOriginKind =>
      raw === 'historical_record' ||
      raw === 'external_website' ||
      raw === 'uploaded_document' ||
      raw === 'verified_information' ||
      raw === 'internal_knowledge' ||
      raw === 'calculated_result'
        ? raw
        : 'verified_information';
    const ownerSnapshots = listKnowledgeTimelineSnapshots(input.authUser.id, tmQuery.topic, 60);
    const mappedSnapshots = ownerSnapshots.map((s) => ({
      ...s,
      originKind: normalizeOrigin(s.originKind),
    }));
    const localReport = buildKnowledgeTimeMachineReport({
      topic: trimmed,
      snapshots: mappedSnapshots,
      facts: combinedVerifiedFacts,
    });

    let externalDatedItems: Array<{
      title: string;
      snippet: string;
      uri: string;
      publishedAt?: string;
      fetchedAt: string;
    }> = [];
    const needsWebForTimeline =
      internetLookupEnabled &&
      (localReport.entries.length < 3 || Boolean(tmQuery.toYear && tmQuery.toYear >= 2024));
    if (needsWebForTimeline) {
      try {
        const web = await runLiveInternetSearchPipeline(
          `${tmQuery.topic} history timeline specification evolution`,
          { maxResults: 5 },
        );
        externalDatedItems = web.results.slice(0, 4).map((item) => ({
          title: item.title,
          snippet: item.snippet,
          uri: item.uri,
          publishedAt: item.publishedAt,
          fetchedAt: item.fetchedAt,
        }));
      } catch {
        externalDatedItems = [];
      }
    }

    const finalReport =
      externalDatedItems.length > 0
        ? buildKnowledgeTimeMachineReport({
            topic: trimmed,
            snapshots: mappedSnapshots,
            facts: combinedVerifiedFacts,
            externalDatedItems,
          })
        : localReport;

    const citedSources: GroundingSource[] = [];
    const seenUrls = new Set<string>();
    for (const entry of finalReport.entries) {
      if (entry.sourceUrl && !seenUrls.has(entry.sourceUrl)) {
        seenUrls.add(entry.sourceUrl);
        citedSources.push({
          title: entry.sourceTitle,
          uri: entry.sourceUrl,
          publishedAt: entry.effectiveDate,
        });
      }
    }

    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: formatTimeMachineMarkdown(finalReport),
      route: externalDatedItems.length > 0 ? 'google_search' : 'verified_database',
      verificationStatus: externalDatedItems.length > 0 ? 'verified_web' : 'verified_database',
      providerUsed: 'kestrel-native',
      modelUsed: 'vesper-time-machine-v2',
      retrievedFromInternet: externalDatedItems.length > 0,
      sources: citedSources,
      memoryNotesUsedCount: memoryNotesUsed.length,
      contextChunksUsed: [],
      extractedMemories: [],
      detectedLanguage,
      reasoningMode: effectiveReasoningMode,
      vesperIntent: intentTraceBase,
      reasoningPlan,
      steps: [
        {
          label: 'Knowledge Time Machine',
          detail: `Compared ${finalReport.entries.length} dated record(s) for "${finalReport.topic}" (${finalReport.historicalCount} historical, ${finalReport.transitionalCount} transitional, ${finalReport.currentCount} current, ${finalReport.shifts.length} shift(s)).`,
          status: 'done',
        },
        ...(externalDatedItems.length > 0
          ? [
              {
                label: 'Dated Web Enrichment',
                detail: `Merged ${externalDatedItems.length} dated external source(s).`,
                status: 'done' as const,
              },
            ]
          : []),
      ],
    });
  }

  const retrievalStartMs = Date.now();
  const independentRes = await runIndependentAdaptiveTurn({
    authUser: input.authUser,
    userText: trimmed,
    history,
    reasoningMode: effectiveReasoningMode,
    detectedLanguage,
    preferredLanguage: userPrefs.preferredLanguage,
    verifiedFacts: combinedVerifiedFacts,
    authorizedDocChunks,
    activeProjects,
    greetingQuotes: combinedGreetings,
    memoryNotes: updatedOwnerMemories,
    memoryNotesUsed,
    pastTurnSummaryBlock: pastHistoryBlock,
    projectContinuityBlock,
    attachments: input.attachments,
    scopedDocumentIds: input.scopedDocumentIds,
    internetLookupEnabled,
    vesperIntent,
    reasoningPlan,
    learningPlan,
    fetchEvidence: input.deps?.fetchEvidence,
    onDelta: input.onDelta,
  });
  observability.recordRetrievalLatency(Date.now() - retrievalStartMs);

  const knowledgeFusion = fuseKnowledgeSources({
    query: trimmed,
    chunks: independentRes.contextChunksUsed,
    webSources: independentRes.retrievedFromInternet ? independentRes.sources : [],
    memoryNotesCount: memoryNotesUsed.length,
    hasProjectContext: Boolean(projectContinuityBlock),
    hasPastConversationContext: pastTurnMatches.length > 0,
  });

  const docSynthesis = synthesizeAcrossDocuments({
    query: trimmed,
    chunks: independentRes.contextChunksUsed,
  });

  return finalizeTurn({
    startedAt,
    authUser: input.authUser,
    conversationId: input.conversationId,
    userText: trimmed,
    history,
    replyText: independentRes.replyText,
    route: independentRes.route,
    verificationStatus: independentRes.verificationStatus,
    providerUsed: 'kestrel-native',
    modelUsed: independentRes.modelUsed,
    retrievedFromInternet: independentRes.retrievedFromInternet,
    sources: independentRes.sources,
    memoryNotesUsedCount: memoryNotesUsed.length,
    contextChunksUsed: independentRes.contextChunksUsed,
    extractedMemories: extractedMemories.map((m) => m.content),
    detectedLanguage,
    reasoningMode: effectiveReasoningMode,
    attachments: input.attachments,
    vesperIntent: intentTraceBase,
    reasoningPlan,
    learningPlan,
    taskPlan: taskPlanEval.activePlan ?? undefined,
    steps: [
      ...independentRes.steps,
      {
        label: 'Memory & Continuity Context',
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
      ...(knowledgeFusion.items.length > 0
        ? [
            {
              label: 'Knowledge Fusion Engine',
              detail: `Fused ${knowledgeFusion.items.length} weighted source(s) across ${knowledgeFusion.sourceKindsPresent.join(', ')}${
                knowledgeFusion.contradictions.length > 0
                  ? ` (${knowledgeFusion.contradictions.length} discrepancy noted)`
                  : ''
              }.`,
              status: 'done' as const,
            },
          ]
        : []),
    ],
  });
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
  toolsExecuted?: string[];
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

  // Feed real detected knowledge gaps into SQLite for the Knowledge Gap Radar
  if (mirror.knowledgeGaps.hasGap && mirror.confidenceTier === 'D' && params.userText.trim().length >= 5) {
    try {
      recordKnowledgeGap({
        ownerId: params.authUser.id,
        domainId: classifyDomainId(params.userText),
        topic: params.userText.trim().slice(0, 120),
        reason: mirror.knowledgeGaps.assumptionsOrUnverified[0] || 'Insufficient verified knowledge during chat turn.',
        severity: 'high',
      });
    } catch {
      // Never break chat response delivery if gap telemetry write fails
    }
  }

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
            detail: `Tier ${mirror.confidenceTier} (${mirror.confidenceLabel}) · ${mirror.verificationChecks.filter((c) => c.ran).length} check(s) run${
              mirror.repairsApplied.length ? `, ${mirror.repairsApplied.length} self-repair(s)` : ''
            }.`,
            status: 'done',
          },
        ]
      : params.steps;

  const activitySummary = buildTransparentActivitySummary({
    route: params.route,
    userText: params.userText,
    reasoningPlan: params.reasoningPlan,
    stepsExecutedLabels: enrichedSteps
      .filter((s) => s.status === 'done')
      .map((s) => `${s.label}: ${s.detail}`),
    toolsExecuted: params.toolsExecuted,
    sourcesCount: params.sources.length,
    hasArtifact: Boolean(params.artifact || params.imageArtifact),
    artifactTitle: params.artifact?.title || params.imageArtifact?.title,
    exportFilesCount: generatedExports?.length ?? 0,
    verificationChecks: mirror.verificationChecks,
    epistemicBreakdown: mirror.epistemicBreakdown,
    knowledgeGapMissingTopics: mirror.knowledgeGaps.missingTopics,
    needsExternalResearch: mirror.knowledgeGaps.needsExternalResearch,
  });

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
          epistemicBreakdown: mirror.epistemicBreakdown,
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
    epistemicBreakdown: mirror.epistemicBreakdown,
    ...(activitySummary ? { activitySummary } : {}),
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
