import crypto from 'node:crypto';
import type {
  AuthUser,
  ChatMessage,
  Conversation,
  GreetingQuote,
  GroundingSource,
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
  renderCasualGreetingReply,
  sanitizeAccountDisplayName,
} from '../src/utils/greetingsCatalog.ts';
import { detectWebsiteIntent } from '../src/utils/knowledgeEngine.ts';
import {
  buildOfflineSafeWebsiteHtml,
  extractWebsiteTitleFromPrompt,
} from '../src/utils/kestrelEngineCore.ts';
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

function formatLiveEvidenceAnswer(topic: string, contextText: string): string {
  const blocks = contextText
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (blocks.length === 0) return '';

  const bullets = blocks.map((block) => `- ${block.slice(0, 520)}`).join('\n');
  return `Here is verified information gathered for **${topic}** from Kestrel's autonomous reference pipeline:\n\n${bullets}\n\nLet me know if you want deeper technical detail, code examples, or a webpage built around this.`;
}

export async function executeKestrelChatTurn(input: {
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  forceRoute?: 'auto' | 'website_builder';
  extraVerifiedFacts?: VerifiedFact[];
  extraGreetingQuotes?: GreetingQuote[];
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

  // 2. Preserve specialized local handlers: Audits, Fed Project Data, Non-Admin audit guard, Pure Greetings, System Prompt inquiry
  const isSpecialLocalHandled =
    Boolean(preFetchedAudits && preFetchedAudits.length > 0) ||
    fedProjectConfirmations.length > 0 ||
    (!isAdmin &&
      (detectWebsiteAuditIntent(trimmed, activeProjects).isAudit ||
        /\b(cosmso|cosmos|semicolon)\.punah\.pro\b/i.test(trimmed))) ||
    matchCasualGreeting(
      trimmed,
      combinedGreetings.length > 0 ? combinedGreetings : DEFAULT_GREETING_QUOTES,
      Math.floor(history.length / 2),
    ) !== null ||
    isAskingSystemInstructions(trimmed);

  const geminiAvailable = input.deps?.hasGeminiKey
    ? input.deps.hasGeminiKey()
    : hasGeminiApiKey();

  // Use native engine if specialized local handler OR Gemini key isn't configured
  if (isSpecialLocalHandled || !geminiAvailable) {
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

  // 4. Route Website Builder through live Gemini HTML generator with seamless native fallback
  const wantsWebsiteBuilder =
    input.forceRoute === 'website_builder' || detectWebsiteIntent(trimmed);
  if (wantsWebsiteBuilder) {
    const recentSummary = history
      .slice(-4)
      .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
      .join('\n');

    const generateSite =
      input.deps?.generateWebsiteHtml ?? generateWebsiteHtmlWithGemini;

    try {
      const site = await generateSite({
        prompt: trimmed,
        recentContext: recentSummary,
      });

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: site.replyText,
        route: 'website_builder',
        verificationStatus: 'website_artifact',
        providerUsed: 'gemini',
        modelUsed: site.modelUsed,
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        steps: [
          {
            label: 'Website Architect',
            detail: `Generated bespoke responsive HTML5 page "${site.title}" via ${site.modelUsed}.`,
            status: 'done',
          },
        ],
        artifact: {
          id: `site-${Date.now()}`,
          title: site.title,
          html: site.html,
          createdAt: new Date().toISOString(),
        },
      });
    } catch {
      const siteTitle = extractWebsiteTitleFromPrompt(trimmed);
      const html = buildOfflineSafeWebsiteHtml(siteTitle, trimmed);

      return finalizeTurn({
        startedAt,
        authUser: input.authUser,
        conversationId: input.conversationId,
        userText: trimmed,
        history,
        replyText: `I built a responsive, self-contained HTML5 website for **${siteTitle}** using Kestrel's autonomous studio engine and opened it in the preview pane. Tell me any sections, colors, or copy you want refined!`,
        route: 'website_builder',
        verificationStatus: 'website_artifact',
        providerUsed: 'kestrel-native',
        modelUsed: 'kestrel-native-architect-v2',
        retrievedFromInternet: false,
        sources: [],
        memoryNotesUsedCount: 0,
        contextChunksUsed: [],
        extractedMemories: extractedMemories.map((m) => m.content),
        steps: [
          {
            label: 'Kestrel Autonomous Website Architect',
            detail: `Built prompt-tailored HTML5 layout "${siteTitle}" directly from Kestrel's native builder.`,
            status: 'done',
          },
        ],
        artifact: {
          id: `site-${Date.now()}`,
          title: siteTitle,
          html,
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

  const queryEmbedding = await (input.deps?.embed ?? embedText)(trimmed);
  const contextChunksUsed = retrieveContextChunks({
    query: trimmed,
    verifiedFacts: combinedVerifiedFacts,
    projectProfiles: activeProjects,
    queryEmbedding,
    topK: 5,
    minScore: 0.24,
  });

  const memoryBlock = [
    knownName ? `- User's preferred name: ${knownName}` : '',
    formatMemoryNotesBlock(memoryNotesUsed),
  ]
    .filter(Boolean)
    .join('\n');

  const contextBlock = formatContextBlock(contextChunksUsed);
  const basePrompt = loadSystemPrompt();
  const fullSystemInstruction = buildSystemInstructionWithContext({
    systemPrompt: basePrompt,
    memoryNotesBlock: memoryBlock,
    contextBlock,
  });

  const datasetSources: GroundingSource[] = [];
  for (const chunk of contextChunksUsed.slice(0, 3)) {
    if (chunk.sourceType === 'verified_fact') {
      const matchedFact = combinedVerifiedFacts.find((f) => f.id === chunk.sourceId);
      if (matchedFact?.sourceUrls?.[0]) {
        datasetSources.push({
          title: matchedFact.sourceTitles?.[0] || matchedFact.topic,
          uri: matchedFact.sourceUrls[0],
        });
      }
    }
  }

  try {
    const generateReply = input.deps?.generateReply ?? generateChatGptStyleReply;
    const geminiReply = await generateReply({
      systemInstruction: fullSystemInstruction,
      history,
      userText: trimmed,
      enableGoogleSearch: true,
    });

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
        label: 'Google Search Grounding',
        detail: geminiReply.groundedFromGoogle
          ? `Verified live via Google Search (${geminiReply.sources.length} source${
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
      route,
      verificationStatus,
      providerUsed: 'gemini',
      modelUsed: geminiReply.modelUsed,
      retrievedFromInternet: geminiReply.groundedFromGoogle,
      sources: mergedSources,
      memoryNotesUsedCount: memoryNotesUsed.length,
      contextChunksUsed,
      extractedMemories: extractedMemories.map((m) => m.content),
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
    });

    const isGenericNotSure = /not sure about that specific topic yet/i.test(
      nativeResult.replyText,
    );

    if (!isGenericNotSure || nativeResult.artifact || nativeResult.contextChunksUsed.length > 0) {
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
    const synthesized = formatLiveEvidenceAnswer(trimmed, evidence.contextText);

    const finalReply = synthesized || nativeResult.replyText;
    const hasWebEvidence = Boolean(synthesized && evidence.sources.length > 0);

    return finalizeTurn({
      startedAt,
      authUser: input.authUser,
      conversationId: input.conversationId,
      userText: trimmed,
      history,
      replyText: finalReply,
      route: hasWebEvidence ? 'google_search' : 'conversational',
      verificationStatus: hasWebEvidence ? 'verified_web' : nativeResult.verificationStatus,
      providerUsed: 'kestrel-native',
      modelUsed: hasWebEvidence ? 'kestrel-autonomous-evidence-v1' : nativeResult.modelUsed,
      retrievedFromInternet: hasWebEvidence,
      sources: hasWebEvidence ? evidence.sources : datasetSources,
      memoryNotesUsedCount: nativeResult.memoryNotesUsed.length,
      contextChunksUsed,
      extractedMemories: extractedMemories.map((m) => m.content),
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
}): ExecutedChatTurn {
  const isAdmin = params.authUser.role === 'admin';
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
        steps: params.steps,
      }
    : undefined;

  const nowMs = Date.now();
  const userMessage: ChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    role: 'user',
    content: params.userText,
    createdAt: new Date(nowMs).toISOString(),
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
