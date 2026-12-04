import crypto from 'node:crypto';
import type {
  AuthUser,
  ChatMessage,
  Conversation,
  GreetingQuote,
  PipelineStep,
  PipelineTrace,
  ProjectWebsiteProfile,
  VerifiedFact,
  WebsiteAuditReport,
} from '../src/types/assistant.ts';
import { logChatTurnToFile } from './chatLogger.ts';
import { runKestrelNativeEngine } from './kestrelNativeEngine.ts';
import {
  getSnapshotForUser,
  getStore,
  listGreetingQuotes,
  listMemoryNotesForOwner,
  listProjectProfiles,
  saveAllMemoryNotesForOwner,
  saveProjectAuditReport,
  upsertConversationMessage,
  upsertProjectProfile,
} from './store.ts';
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

export async function executeKestrelChatTurn(input: {
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  extraVerifiedFacts?: VerifiedFact[];
  extraGreetingQuotes?: GreetingQuote[];
}): Promise<ExecutedChatTurn> {
  const startedAt = Date.now();
  const store = getStore();
  const trimmed = input.userText.trim();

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
  const isAdmin = input.authUser.role === 'admin';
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
      detail: `Loaded data/system-prompt.txt with ${Math.min(history.length, 16)} recent turn(s).`,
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

  const trace: PipelineTrace | undefined = isAdmin
    ? {
        route:
          preFetchedAudits && preFetchedAudits.length > 0
            ? 'project_audit'
            : result.artifact
              ? 'website_builder'
              : result.contextChunksUsed.length > 0
                ? 'verified_database'
                : 'conversational',
        confidenceScore:
          preFetchedAudits && preFetchedAudits.length > 0
            ? 1
            : result.contextChunksUsed.length > 0
              ? result.contextChunksUsed[0].score
              : 0,
        matchedDocs: result.contextChunksUsed.map((c) => ({
          id: c.sourceId,
          title: c.title,
          category: c.category,
          score: c.score,
        })),
        providerUsed: 'kestrel-native',
        modelUsed: result.modelUsed,
        retrievedFromInternet: Boolean(preFetchedAudits?.some((a) => a.report.reachable)),
        sources:
          preFetchedAudits
            ?.filter((a) => a.report.reachable)
            .map((a) => ({ title: a.profile.name, uri: a.profile.url })) ?? [],
        steps,
      }
    : undefined;

  const nowMs = Date.now();
  const userMessage: ChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    role: 'user',
    content: trimmed,
    createdAt: new Date(nowMs).toISOString(),
  };

  const assistantMessage: ChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    role: 'assistant',
    content: result.replyText,
    createdAt: new Date(nowMs + 1).toISOString(),
    sources:
      preFetchedAudits
        ?.filter((a) => a.report.reachable)
        .map((a) => ({ title: a.profile.name, uri: a.profile.url })) ?? [],
    verificationStatus: result.verificationStatus,
    providerUsed: 'kestrel-native',
    modelUsed: result.modelUsed,
    trace,
    artifact: result.artifact,
  };

  const conversation = upsertConversationMessage(
    input.authUser.id,
    input.conversationId,
    userMessage,
    assistantMessage,
  );

  const extractedList = result.extractedMemories.map((m) => m.content);
  logChatTurnToFile({
    timestamp: new Date().toISOString(),
    userId: input.authUser.id,
    conversationId: conversation.id,
    userMessage: trimmed,
    assistantReply: result.replyText,
    historyMessagesIncluded: Math.min(history.length, 16),
    memoryNotesCount: result.memoryNotesUsed.length,
    contextChunksUsed: result.contextChunksUsed.map((c) => ({
      title: c.title,
      score: c.score,
    })),
    extractedMemories: extractedList,
    messagesSent: result.messagesSent,
    verificationStatus: result.verificationStatus,
    latencyMs: Date.now() - startedAt,
  });

  return {
    conversation,
    userMessage,
    assistantMessage,
    extractedMemories: extractedList,
    updatedProjectProfiles:
      updatedProjectsMap.size > 0
        ? Array.from(updatedProjectsMap.values())
        : undefined,
    snapshot: getSnapshotForUser(input.authUser),
  };
}
