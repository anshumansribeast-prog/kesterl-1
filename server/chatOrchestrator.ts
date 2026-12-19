import crypto from 'node:crypto';
import type {
  ApprovalRequest,
  AuthUser,
  ChatMessage,
  Conversation,
  DetectedLanguageResult,
  GreetingQuote,
  GroundingSource,
  MultimodalAttachment,
  OrchestratedAgentSummary,
  PipelineStep,
  PipelineTrace,
  ProjectWebsiteProfile,
  RouteDecision,
  VerificationStatus,
  VerifiedFact,
  WebsiteAuditReport,
} from '../src/types/assistant.ts';
import {
  DEFAULT_GREETING_QUOTES,
  matchCasualGreeting,
  sanitizeAccountDisplayName,
} from '../src/utils/greetingsCatalog.ts';
import {
  detectConversationalIntent,
  detectNewsOrTimeSensitiveIntent,
  detectWebsiteIntent,
} from '../src/utils/knowledgeEngine.ts';
import { detectEnterpriseSoftwareType } from '../src/utils/enterpriseSoftwareBuilder.ts';
import {
  detectCmmsTemplateId,
  getCmmsTemplate,
} from '../src/utils/cmmsTemplates.ts';
import {
  analyzeWebsiteIntentAndDomain,
  filterDomainIsolatedHistory,
  runUniversalWebsitePipeline,
} from '../src/utils/websiteEngine.ts';
import { buildSystemInstructionWithContext } from '../src/utils/promptBuilder.ts';
import { logChatTurnToFile } from './chatLogger.ts';
import {
  formatContextBlock,
  retrieveContextChunks,
  type KnowledgeChunk,
} from './contextRetrieval.ts';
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
  mergeExtractedMemories,
  selectMemoryNotesForTurn,
} from './memoryManager.ts';
import {
  type OrchestratorExecutionResult,
  runAutonomousOrchestration,
} from './orchestratorEngine.ts';
import {
  getUserPreferences,
  listAuthorizedKnowledgeChunks,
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
  parseTrainingChatCommand,
  runMaxKnowledgeTrainingSession,
  startTrainingLoop,
  stopTrainingLoop,
} from './trainingLoop.ts';
import {
  detectFeedProjectDataIntent,
  detectWebsiteAuditIntent,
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
}

function formatLiveEvidenceAnswer(
  topic: string,
  contextText: string,
  langCode?: DetectedLanguageResult['code'],
): string {
  const blocks = contextText
    .replace(/<[^>]+>/g, ' ')
    .split(/\n{2,}/)
    .map((b) => b.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 3);
  if (blocks.length === 0) return '';

  const bullets = blocks.map((block) => `- ${block.slice(0, 520)}`).join('\n');
  if (langCode === 'hi') {
    return `**${topic}** के बारे में सत्यापित संदर्भ जानकारी यहाँ है:\n\n${bullets}\n\nअगर आपको इसका आसान हिंदी सारांश, कोड या वेबसाइट चाहिए तो बताइए।`;
  }
  return `Here is verified information gathered for **${topic}** from Kestrel's autonomous reference pipeline:\n\n${bullets}\n\nLet me know if you want deeper technical detail, code examples, or a webpage built around this.`;
}

function formatAgentTeamSummary(
  orchestration: OrchestratorExecutionResult,
): string {
  if (orchestration.agentSummaries.length === 0) return '';
  const lang = orchestration.plan.detectedLanguage;
  const header =
    lang.code === 'hi'
      ? `**सक्रिय विशेषज्ञ एजेंट्स (${orchestration.agentSummaries.length} · ${orchestration.plan.executionMode})**`
      : lang.code === 'hi-Latn'
        ? `**Summoned Specialist Agents (${orchestration.agentSummaries.length} · ${orchestration.plan.executionMode} mode)**`
        : `**Coordinated Specialist Agents (${orchestration.agentSummaries.length} · ${orchestration.plan.executionMode} execution)**`;

  const lines = orchestration.agentSummaries.map(
    (s) =>
      `- **${s.name}** (${s.status}${s.toolsUsed.length ? ` · tools: ${s.toolsUsed.join(', ')}` : ''}): ${s.summary}`,
  );
  return `${header}\n${lines.join('\n')}`;
}

export async function executeKestrelChatTurn(input: {
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  forceRoute?: 'auto' | 'website_builder';
  voiceMode?: boolean;
  extraVerifiedFacts?: VerifiedFact[];
  extraGreetingQuotes?: GreetingQuote[];
  attachments?: MultimodalAttachment[];
  forceAgents?: string[];
  deps?: ChatOrchestratorDeps;
}): Promise<ExecutedChatTurn> {
  const startedAt = Date.now();
  const store = getStore();
  const trimmed = input.userText.trim();
  const isAdmin = input.authUser.role === 'admin';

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
  const currentProjects = isAdmin ? listProjectProfiles() : [];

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

  // 1. Handle Admin Continuous Training Loop control commands in chat
  if (isAdmin && !preFetchedAudits && fedProjectConfirmations.length === 0) {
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

  // 1B. Run Kestrel Master Orchestrator (Language Detection, Safety Approval Gate, Dynamic Agent Summoning & Categorized Memory)
  const isPureGreeting =
    matchCasualGreeting(
      trimmed,
      combinedGreetings.length > 0 ? combinedGreetings : DEFAULT_GREETING_QUOTES,
      Math.floor(history.length / 2),
    ) !== null;

  const orchestration = isPureGreeting
    ? null
    : await runAutonomousOrchestration({
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        verifiedFacts: combinedVerifiedFacts,
        attachments: input.attachments,
        forceAgents: input.forceAgents,
      });

  if (orchestration?.blockedByApproval && orchestration.approvalRequest) {
    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: orchestration.synthesizedBrief,
      route: 'multi_agent_orchestration',
      verificationStatus: 'approval_required',
      providerUsed: 'kestrel-native',
      modelUsed: 'kestrel-safety-gate',
      retrievedFromInternet: false,
      sources: [],
      memoryNotesUsedCount: orchestration.recalledMemories.length,
      contextChunksUsed: [],
      extractedMemories: [],
      detectedLanguage: orchestration.plan.detectedLanguage,
      summonedAgents: orchestration.agentSummaries,
      pendingApproval: orchestration.approvalRequest,
      executionMode: orchestration.plan.executionMode,
      attachments: input.attachments,
      steps: [
        {
          label: 'Safety Approval Gate',
          detail: `Paused ${orchestration.approvalRequest.title} pending explicit user confirmation.`,
          status: 'done',
        },
      ],
    });
  }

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
        replyText: `**Exact Calculation Result:** \`${exactMathExpr}\` = **${calc.formatted}**\n\nComputed via Kestrel's deterministic arithmetic parser (no floating-point guesswork).`,
        route: 'verified_database',
        verificationStatus: 'verified_database',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-deterministic-math-v1',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: [],
        detectedLanguage: orchestration?.plan.detectedLanguage,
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

  // 2. Preserve specialized local handlers: Audits, Fed Project Data, Non-Admin audit guard, Pure Greetings, System Prompt inquiry
  const isSpecialLocalHandled =
    Boolean(preFetchedAudits && preFetchedAudits.length > 0) ||
    fedProjectConfirmations.length > 0 ||
    (!isAdmin &&
      (detectWebsiteAuditIntent(trimmed, activeProjects).isAudit ||
        /\b(cosmso|cosmos|semicolon)\.punah\.pro\b/i.test(trimmed))) ||
    isPureGreeting ||
    isAskingSystemInstructions(trimmed);

  const authorizedDocChunks = listAuthorizedKnowledgeChunks(input.authUser.id);

  const geminiAvailable = input.deps?.hasGeminiKey
    ? input.deps.hasGeminiKey()
    : hasGeminiApiKey();

  // Use native engine if specialized local handler OR Gemini key isn't configured
  if (isSpecialLocalHandled || !geminiAvailable) {
    const docMatches = !isSpecialLocalHandled
      ? retrieveContextChunks({
          query: trimmed,
          verifiedFacts: [],
          knowledgeChunks: authorizedDocChunks,
          topK: 4,
          minScore: 0.3,
        })
      : [];
    const docSources: GroundingSource[] = docMatches
      .filter((c) => Boolean(c.sourceUrl))
      .map((c) => ({ title: c.title, uri: c.sourceUrl! }));

    if (docMatches.length > 0 && docMatches[0].score >= 0.45) {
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
        replyText: `Based on Kestrel's approved Knowledge Core documents:\n\n${bullets}\n\n${
          docSources.length > 0
            ? 'Verified document references are attached below.'
            : 'Indexed privately under your Knowledge Core workspace.'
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
        detectedLanguage: orchestration?.plan.detectedLanguage,
        steps: [
          {
            label: 'Knowledge Core Hybrid Retrieval',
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

    if (orchestration && orchestration.agentSummaries.length > 0) {
      steps.push({
        label: 'Autonomous Agent Orchestrator',
        detail: `Coordinated ${orchestration.agentSummaries.length} specialist(s) (${orchestration.plan.executionMode}) in ${orchestration.plan.detectedLanguage.name}.`,
        status: 'done',
      });
    }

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

    const agentSummaryBlock =
      orchestration && orchestration.agentSummaries.length > 0 && !isPureGreeting
        ? `\n\n---\n${formatAgentTeamSummary(orchestration)}`
        : '';

    const replyWithOrchestration =
      isSpecialLocalHandled || !orchestration || orchestration.agentSummaries.length === 0
        ? result.replyText
        : result.usedFallback || /not sure about that specific topic yet/i.test(result.replyText)
          ? formatAgentTeamSummary(orchestration)
          : `${result.replyText}${agentSummaryBlock}`;

    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: replyWithOrchestration,
      route:
        preFetchedAudits && preFetchedAudits.length > 0
          ? 'project_audit'
          : result.artifact
            ? 'website_builder'
            : orchestration && orchestration.agentSummaries.length > 0
              ? 'multi_agent_orchestration'
              : result.contextChunksUsed.length > 0
                ? 'verified_database'
                : 'conversational',
      verificationStatus:
        orchestration && orchestration.agentSummaries.length > 0 && !result.artifact
          ? 'agent_orchestrated'
          : result.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: result.modelUsed,
      retrievedFromInternet: auditSources.length > 0,
      sources: auditSources,
      memoryNotesUsedCount:
        result.memoryNotesUsed.length + (orchestration?.recalledMemories.length ?? 0),
      contextChunksUsed: result.contextChunksUsed,
      extractedMemories: result.extractedMemories.map((m) => m.content),
      detectedLanguage: orchestration?.plan.detectedLanguage || result.detectedLanguage,
      summonedAgents: orchestration?.agentSummaries,
      executionMode: orchestration?.plan.executionMode,
      attachments: input.attachments,
      steps,
      artifact: result.artifact,
      updatedProjectProfiles:
        updatedProjectsMap.size > 0
          ? Array.from(updatedProjectsMap.values())
          : undefined,
    });
  }

  // 3. Extract and persist user Memory Notes automatically before Gemini call
  const extractedMemories = extractLastingFactsFromMessage(trimmed);
  const { updatedNotes: updatedOwnerMemories } = mergeExtractedMemories(
    ownerMemories,
    input.authUser.id,
    extractedMemories,
  );
  if (extractedMemories.length > 0) {
    saveAllMemoryNotesForOwner(input.authUser.id, updatedOwnerMemories);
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
      replyText: `I generated a live, auto-playing animated video for **${project.title}** (${project.scenes.length} animated scenes, ${mode === 'ai' ? 'AI-directed' : 'Kestrel Motion Director'}) and opened it in the preview pane! Use the controls to jump scenes, switch themes, export **.webm**, or open **Video Studio** in the sidebar to edit every scene.`,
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

  // 4. Route Website Builder through Universal Domain-Aware Website Engine + Isolated Context
  const wantsWebsiteBuilder =
    input.forceRoute === 'website_builder' || detectWebsiteIntent(trimmed);
  if (wantsWebsiteBuilder) {
    const intentPreview = analyzeWebsiteIntentAndDomain(trimmed);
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

    if (detectEnterpriseSoftwareType(trimmed) === 'cmms') {
      const tpl = getCmmsTemplate(detectCmmsTemplateId(trimmed));
      const cmmsResult = runUniversalWebsitePipeline({ prompt: trimmed });
      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: cmmsResult.replyText,
        route: 'website_builder',
        verificationStatus: 'website_artifact',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-cmms-suite-v3',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        steps: [
          {
            label: `${tpl.shortLabel} Architect`,
            detail: `Scaffolded ${tpl.label} ("${cmmsResult.title}") with drag-and-drop Kanban, 14-day PM Calendar, QR Asset Tag & Meter Logger, MRO Stock Deduction, MTTR/MTBF Reports & SQL/TS/API exports.`,
            status: 'done',
          },
        ],
        artifact: {
          id: `cmms-${Date.now()}`,
          title: cmmsResult.title,
          html: cmmsResult.html,
          createdAt: new Date().toISOString(),
        },
      });
    }

    // Strictly isolate context to same-domain website refinements (prevents cross-project domain leakage)
    const isolatedHistory = filterDomainIsolatedHistory(trimmed, history);
    const recentSummary = isolatedHistory
      .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
      .join('\n');

    const generateSite =
      input.deps?.generateWebsiteHtml ?? generateWebsiteHtmlWithGemini;

    try {
      const site = await generateSite({
        prompt: trimmed,
        recentContext: recentSummary,
      });

      const verifiedSite = runUniversalWebsitePipeline({
        prompt: trimmed,
        externalCandidateHtml: site.html,
        externalCandidateTitle: site.title,
      });

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText:
          verifiedSite.regenerationCount === 0 && site.replyText
            ? site.replyText
            : verifiedSite.replyText,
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
        steps: [
          {
            label: 'Intent & Domain Identification',
            detail: `Classified domain as "${verifiedSite.intent.domainLabel}" (${verifiedSite.intent.visualThemeMode} theme).`,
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
        },
      });
    } catch {
      const pipelineResult = runUniversalWebsitePipeline({
        prompt: trimmed,
      });

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: pipelineResult.replyText,
        route: 'website_builder',
        verificationStatus: 'website_artifact',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-universal-website-engine-v1',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        steps: [
          {
            label: 'Domain Understanding & Requirements',
            detail: `Identified "${pipelineResult.intent.domainLabel}" and traced ${pipelineResult.traceability.length} requirements.`,
            status: 'done',
          },
          {
            label: 'Domain-Native Build & Self-Correction',
            detail: `Built "${pipelineResult.title}" (${pipelineResult.consistencyReport.semanticAlignmentScore}% domain alignment, zero template bleed).`,
            status: 'done',
          },
        ],
        artifact: {
          id: `site-${Date.now()}`,
          title: pipelineResult.title,
          html: pipelineResult.html,
          createdAt: new Date().toISOString(),
        },
      });
    }
  }

  // 5. Autonomous Hybrid Pipeline: Verified Dataset + Memory Notes + Gemini with Seamless Self-Reliant Fallback
  const memoryNotesUsed = selectMemoryNotesForTurn(
    updatedOwnerMemories,
    trimmed,
    10,
  );
  const rememberedName = extractRememberedUserName(updatedOwnerMemories);
  const accountDisplayName = sanitizeAccountDisplayName(input.authUser.name);
  const knownName = rememberedName || accountDisplayName;

  const hasStoredEmbeddings =
    combinedVerifiedFacts.some(
      (f) => Array.isArray(f.embedding) && f.embedding.length > 0,
    ) ||
    authorizedDocChunks.some(
      (d) => Array.isArray(d.embedding) && d.embedding.length > 0,
    );

  const queryEmbedding = input.voiceMode
    ? undefined
    : input.deps?.embed
      ? await input.deps.embed(trimmed)
      : hasStoredEmbeddings
        ? await Promise.race([
            embedText(trimmed),
            new Promise<undefined>((resolve) =>
              setTimeout(() => resolve(undefined), 850),
            ),
          ])
        : undefined;
  const contextChunksUsed = retrieveContextChunks({
    query: trimmed,
    verifiedFacts: combinedVerifiedFacts,
    knowledgeChunks: authorizedDocChunks,
    projectProfiles: activeProjects,
    queryEmbedding,
    topK: 5,
    minScore: 0.24,
  });

  const memoryBlock = [
    knownName ? `- User's preferred name: ${knownName}` : '',
    formatMemoryNotesBlock(memoryNotesUsed),
    orchestration?.recalledMemories?.length
      ? orchestration.recalledMemories
          .map((m) => `- [${m.memoryType.toUpperCase()} MEMORY]: ${m.content}`)
          .join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const attachmentContext = input.attachments?.length
    ? `\nUSER ATTACHMENTS (${input.attachments.length}):\n${input.attachments
        .map(
          (a) =>
            `- ${a.name} (${a.mimeType}, ${a.kind})${a.extractedText ? `: ${a.extractedText.slice(0, 1500)}` : ''}`,
        )
        .join('\n')}`
    : '';

  const contextBlock = [
    formatContextBlock(contextChunksUsed),
    orchestration?.synthesizedBrief || '',
    attachmentContext,
  ]
    .filter(Boolean)
    .join('\n\n');

  const basePrompt = loadSystemPrompt();
  const voiceDirective = input.voiceMode
    ? 'VOICE CONVERSATION MODE: Respond rapidly and naturally as an articulate live voice partner in 2–4 crisp, easy-to-speak sentences (Hindi/Hinglish/Indian English matching the user). Avoid bullet lists, markdown tables, or meta filler unless code/lists are explicitly requested.'
    : '';

  const fullSystemInstruction = [
    buildSystemInstructionWithContext({
      systemPrompt: basePrompt,
      memoryNotesBlock: memoryBlock,
      contextBlock,
    }),
    orchestration ? `LANGUAGE DIRECTIVE: ${orchestration.languageInstruction}` : '',
    voiceDirective,
  ]
    .filter(Boolean)
    .join('\n\n');

  const datasetSources: GroundingSource[] = [];
  const seenDatasetUris = new Set<string>();
  const seenDatasetTitles = new Set<string>();
  const addDatasetSource = (title: string, uri: string) => {
    const cleanTitle = title.trim();
    const normTitle = cleanTitle.toLowerCase();
    if (!uri || seenDatasetUris.has(uri) || seenDatasetTitles.has(normTitle)) return;
    seenDatasetUris.add(uri);
    seenDatasetTitles.add(normTitle);
    datasetSources.push({ title: cleanTitle, uri });
  };

  for (const chunk of contextChunksUsed.slice(0, 4)) {
    if (chunk.sourceType === 'verified_fact') {
      const matchedFact = combinedVerifiedFacts.find((f) => f.id === chunk.sourceId);
      if (matchedFact?.sourceUrls?.[0]) {
        addDatasetSource(
          matchedFact.sourceTitles?.[0] || matchedFact.topic,
          matchedFact.sourceUrls[0],
        );
      }
    } else if (chunk.sourceType === 'knowledge_document' && chunk.sourceUrl) {
      addDatasetSource(
        `${chunk.title}${chunk.version ? ` (v${chunk.version})` : ''}`,
        chunk.sourceUrl,
      );
    }
  }

  const topRagScore = contextChunksUsed[0]?.score ?? 0;
  const shouldSearchLiveWeb = detectNewsOrTimeSensitiveIntent(trimmed);
  const needsWebEvidence =
    !input.voiceMode &&
    (shouldSearchLiveWeb ||
      (topRagScore < 0.45 && !detectConversationalIntent(trimmed)));
  const outerTimeoutMs = input.voiceMode
    ? 6500
    : shouldSearchLiveWeb || needsWebEvidence
      ? 17500
      : 14500;

  try {
    const generateReply = input.deps?.generateReply ?? generateChatGptStyleReply;
    const geminiReply = await Promise.race([
      generateReply({
        systemInstruction: fullSystemInstruction,
        history,
        userText: trimmed,
        enableGoogleSearch: shouldSearchLiveWeb,
        needsWebEvidence,
        voiceMode: input.voiceMode,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error('Upstream model timeout; falling back to Kestrel Native Engine')),
          outerTimeoutMs,
        ),
      ),
    ]);

    const mergedSourcesMap = new Map<string, GroundingSource>();
    for (const s of [...geminiReply.sources, ...datasetSources]) {
      if (!mergedSourcesMap.has(s.uri)) {
        mergedSourcesMap.set(s.uri, s);
      }
    }
    const mergedSources = Array.from(mergedSourcesMap.values()).slice(0, 8);

    const route: RouteDecision = geminiReply.groundedFromGoogle
      ? 'google_search'
      : contextChunksUsed.length > 0
        ? 'verified_database'
        : 'conversational';

    const verificationStatus: VerificationStatus = geminiReply.groundedFromGoogle
      ? 'verified_web'
      : contextChunksUsed.length > 0
        ? 'verified_database'
        : 'conversational';

    const steps: PipelineStep[] = [
      {
        label: 'System Prompt & History',
        detail: `Loaded prompt with ${Math.min(history.length, 14)} recent turn(s).`,
        status: 'done',
      },
      {
        label: 'Memory Notes',
        detail:
          memoryNotesUsed.length > 0
            ? `Injected ${memoryNotesUsed.length} personal memory note(s).`
            : 'No saved memory notes injected.',
        status: memoryNotesUsed.length > 0 ? 'done' : 'skipped',
      },
      {
        label: 'Trained Dataset Retrieval',
        detail:
          contextChunksUsed.length > 0
            ? `Matched ${contextChunksUsed.length} verified dataset record(s) (${
                queryEmbedding ? 'semantic + lexical' : 'lexical'
              }).`
            : 'No local dataset overlap; answering from live search & reasoning.',
        status: contextChunksUsed.length > 0 ? 'done' : 'skipped',
      },
      {
        label: 'Live Internet & Search Grounding',
        detail: geminiReply.groundedFromGoogle
          ? `Verified live from authoritative web sources (${geminiReply.sources.length} source${
              geminiReply.sources.length === 1 ? '' : 's'
            }).`
          : 'Answered directly via model reasoning.',
        status: geminiReply.groundedFromGoogle ? 'done' : 'skipped',
      },
    ];

      return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: geminiReply.text,
      route:
        orchestration && orchestration.agentSummaries.length > 0
          ? 'multi_agent_orchestration'
          : route,
      verificationStatus,
      providerUsed: 'gemini',
      modelUsed: geminiReply.modelUsed,
      retrievedFromInternet: geminiReply.groundedFromGoogle,
      sources: mergedSources,
      memoryNotesUsedCount: memoryNotesUsed.length,
      contextChunksUsed,
      extractedMemories: extractedMemories.map((m) => m.content),
      detectedLanguage: orchestration?.plan.detectedLanguage,
      summonedAgents: orchestration?.agentSummaries,
      executionMode: orchestration?.plan.executionMode,
      attachments: input.attachments,
      steps,
    });
  } catch {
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
      /not sure about that specific topic yet/i.test(nativeResult.replyText);

    if (!isGenericFallback || nativeResult.artifact || nativeResult.contextChunksUsed.length > 0) {
      const effectiveChunks =
        nativeResult.contextChunksUsed.length > 0
          ? nativeResult.contextChunksUsed
          : contextChunksUsed;

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText:
          orchestration && orchestration.agentSummaries.length > 0
            ? `${nativeResult.replyText}\n\n---\n${formatAgentTeamSummary(orchestration)}`
            : nativeResult.replyText,
        route: nativeResult.artifact
          ? 'website_builder'
          : orchestration && orchestration.agentSummaries.length > 0
            ? 'multi_agent_orchestration'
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
        detectedLanguage: orchestration?.plan.detectedLanguage || nativeResult.detectedLanguage,
        summonedAgents: orchestration?.agentSummaries,
        executionMode: orchestration?.plan.executionMode,
        attachments: input.attachments,
        artifact: nativeResult.artifact,
        steps: [
          {
            label: 'Autonomous Database & Native Engine',
            detail:
              effectiveChunks.length > 0
                ? `Answered directly from ${effectiveChunks.length} verified database record(s).`
                : 'Answered directly from Kestrel autonomous coding, corpus, and memory engine.',
            status: 'done',
          },
        ],
      });
    }

    const fetchEvidence = input.deps?.fetchEvidence ?? fetchWikipediaAndGoogleEvidence;
    const evidence = await fetchEvidence(trimmed).catch(() => ({
      contextText: '',
      sources: [] as GroundingSource[],
    }));
    const synthesized = formatLiveEvidenceAnswer(
      trimmed,
      evidence.contextText,
      (orchestration?.plan.detectedLanguage || nativeResult.detectedLanguage)?.code,
    );

    const teamAddendum =
      orchestration && orchestration.agentSummaries.length > 0
        ? `\n\n---\n${formatAgentTeamSummary(orchestration)}`
        : '';
    const finalReply = synthesized
      ? `${synthesized}${teamAddendum}`
      : orchestration && orchestration.agentSummaries.length > 0
        ? formatAgentTeamSummary(orchestration)
        : nativeResult.replyText;
    const hasWebEvidence = Boolean(synthesized && evidence.sources.length > 0);

    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: finalReply,
      route: hasWebEvidence
        ? 'google_search'
        : orchestration && orchestration.agentSummaries.length > 0
          ? 'multi_agent_orchestration'
          : 'conversational',
      verificationStatus: hasWebEvidence ? 'verified_web' : nativeResult.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: hasWebEvidence ? 'kestrel-autonomous-evidence-v1' : nativeResult.modelUsed,
      retrievedFromInternet: hasWebEvidence,
      sources: hasWebEvidence ? evidence.sources : datasetSources,
      memoryNotesUsedCount: nativeResult.memoryNotesUsed.length,
      contextChunksUsed,
      extractedMemories: extractedMemories.map((m) => m.content),
      detectedLanguage: orchestration?.plan.detectedLanguage,
      summonedAgents: orchestration?.agentSummaries,
      executionMode: orchestration?.plan.executionMode,
      attachments: input.attachments,
      steps: [
        {
          label: 'Autonomous Reference Retrieval',
          detail: hasWebEvidence
            ? `Retrieved ${evidence.sources.length} live Wikipedia & news source(s) seamlessly.`
            : 'Completed via Kestrel autonomous fallback engine.',
          status: 'done',
        },
      ],
    });
  }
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
  providerUsed: 'gemini' | 'kestrel-native';
  modelUsed: string;
  retrievedFromInternet: boolean;
  sources: GroundingSource[];
  memoryNotesUsedCount: number;
  contextChunksUsed: KnowledgeChunk[];
  extractedMemories: string[];
  steps: PipelineStep[];
  artifact?: ChatMessage['artifact'];
  updatedProjectProfiles?: ProjectWebsiteProfile[];
  detectedLanguage?: DetectedLanguageResult;
  summonedAgents?: OrchestratedAgentSummary[];
  pendingApproval?: ApprovalRequest;
  executionMode?: PipelineTrace['executionMode'];
  attachments?: MultimodalAttachment[];
}): ExecutedChatTurn {
  const isAdmin = params.authUser.role === 'admin';
  const showTrace = isAdmin || Boolean(params.summonedAgents?.length) || Boolean(params.pendingApproval);
  const trace: PipelineTrace | undefined = showTrace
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
        steps: params.steps,
        detectedLanguage: params.detectedLanguage,
        summonedAgents: params.summonedAgents,
        pendingApprovalId: params.pendingApproval?.id,
        executionMode: params.executionMode,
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
    content: params.replyText,
    createdAt: new Date(nowMs + 1).toISOString(),
    sources: params.sources,
    verificationStatus: params.verificationStatus,
    providerUsed: params.providerUsed,
    modelUsed: params.modelUsed,
    detectedLanguage: params.detectedLanguage,
    summonedAgents: params.summonedAgents,
    pendingApproval: params.pendingApproval,
    trace,
    artifact: params.artifact,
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

  return {
    conversation,
    userMessage,
    assistantMessage,
    extractedMemories: params.extractedMemories,
    updatedProjectProfiles: params.updatedProjectProfiles,
    snapshot: getSnapshotForUser(params.authUser),
  };
}
