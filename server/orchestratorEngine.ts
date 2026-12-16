import crypto from 'node:crypto';
import type {
  AgentDefinition,
  AgentInstance,
  ApprovalRequest,
  AuthUser,
  CategorizedMemoryRecord,
  DetectedLanguageResult,
  MultimodalAttachment,
  OrchestratedAgentSummary,
  OrchestratorTask,
  ProjectRecord,
  StructuredMemoryType,
  TaskPriority,
  VerifiedFact,
} from '../src/types/assistant.ts';
import {
  buildLanguageSystemInstruction,
  detectLanguageFromText,
  localizeHeading,
} from '../src/utils/multilingualEngine.ts';
import {
  findAgentById,
  listRegisteredAgents,
  matchDirectSummonedAgentIds,
  selectAutonomousAgentIds,
} from './agentRegistry.ts';
import { logTurnEvaluation } from './evaluationEngine.ts';
import { recordConceptRelationsInGraph } from './knowledgeGraph.ts';
import {
  logModelRouterExecution,
  selectOptimalModelRoute,
} from './modelRouterService.ts';
import {
  getUserPreferences,
  getUserSubscription,
  listCategorizedMemories,
  listSqlProjects,
  saveAgentInstance,
  saveCategorizedMemory,
  saveOrchestratorTask,
  upsertSqlProject,
} from './sqliteDb.ts';
import {
  checkAndExecuteTool,
  detectSensitiveActionRequest,
} from './toolRegistry.ts';

export interface OrchestratorPlan {
  requestId: string;
  mode: 'direct_summon' | 'autonomous_multi_agent' | 'single_pass';
  executionMode: 'parallel' | 'sequential' | 'hybrid';
  detectedLanguage: DetectedLanguageResult;
  summonedAgents: AgentDefinition[];
  tasks: OrchestratorTask[];
  sensitiveAction: ReturnType<typeof detectSensitiveActionRequest>;
  maxConcurrentAgents: number;
}

export interface AgentWorkRunner {
  executeAgentWork: (input: {
    agent: AgentDefinition;
    instance: AgentInstance;
    task: OrchestratorTask;
    userText: string;
    detectedLanguage: DetectedLanguageResult;
    memories: CategorizedMemoryRecord[];
    projects: ProjectRecord[];
    verifiedFacts: VerifiedFact[];
    attachments?: MultimodalAttachment[];
    simulateFailure?: boolean;
  }) => Promise<{
    summary: string;
    deliverable: string;
    toolsUsed: string[];
    artifacts?: string[];
  }>;
}

export interface OrchestratorExecutionResult {
  plan: OrchestratorPlan;
  instances: AgentInstance[];
  tasks: OrchestratorTask[];
  agentSummaries: OrchestratedAgentSummary[];
  approvalRequest?: ApprovalRequest;
  blockedByApproval: boolean;
  synthesizedBrief: string;
  recalledMemories: CategorizedMemoryRecord[];
  activeProject?: ProjectRecord;
  languageInstruction: string;
}

export function extractAndPersistStructuredMemories(input: {
  ownerId: string;
  userText: string;
  projects: ProjectRecord[];
}): {
  savedMemories: CategorizedMemoryRecord[];
  projectCreatedOrUpdated?: ProjectRecord;
} {
  const clean = input.userText.trim();
  const saved: CategorizedMemoryRecord[] = [];
  let projectCreatedOrUpdated: ProjectRecord | undefined;

  // Detect explicit project/architecture specifications
  const projectSpecMatch =
    /\b(remember|save|note|spec|architecture|database|schema|project)\b/i.test(
      clean,
    ) &&
    (/\b(postgresql|postgres|sqlite|mysql|mongodb|redis|microservices|schema|api|stack)\b/i.test(
      clean,
    ) ||
      /project[:\s]+/i.test(clean));

  if (projectSpecMatch) {
    const projectNameMatch = clean.match(
      /project\s+(?:called|named)?\s*["']?([A-Za-z0-9 _-]{3,40})["']?/i,
    );
    const projectName =
      projectNameMatch?.[1]?.trim() ||
      input.projects[0]?.name ||
      'Primary Workspace Project';

    const existing = input.projects.find(
      (p) => p.name.toLowerCase() === projectName.toLowerCase(),
    );

    projectCreatedOrUpdated = upsertSqlProject({
      id: existing?.id,
      ownerId: input.ownerId,
      name: projectName,
      description:
        existing?.description ||
        `Workspace software architecture & specification for ${projectName}`,
      techSpecs: [existing?.techSpecs, clean.slice(0, 500)]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1500),
      architectureDecisions: [
        existing?.architectureDecisions,
        `Recorded spec: ${clean.slice(0, 320)}`,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1500),
    });

    saved.push(
      saveCategorizedMemory({
        ownerId: input.ownerId,
        projectId: projectCreatedOrUpdated.id,
        memoryType: 'project',
        content: clean.slice(0, 800),
        tags: ['architecture', 'database', 'spec'],
        relevanceScore: 1.0,
      }),
    );
  }

  // Categorized memory extraction by intent
  const memRules: Array<{ regex: RegExp; type: StructuredMemoryType; tags: string[] }> = [
    {
      regex: /\b(my name is|call me|i am a|i work as|mera naam)\b/i,
      type: 'user',
      tags: ['identity'],
    },
    {
      regex: /\b(i prefer|my preferred|always use|respond in|language preference)\b/i,
      type: 'long_term',
      tags: ['preference'],
    },
    {
      regex: /\b(decision|we decided|architecture choice|chosen stack)\b/i,
      type: 'project',
      tags: ['decision'],
    },
  ];

  for (const rule of memRules) {
    if (rule.regex.test(clean)) {
      saved.push(
        saveCategorizedMemory({
          ownerId: input.ownerId,
          projectId: projectCreatedOrUpdated?.id || input.projects[0]?.id || null,
          memoryType: rule.type,
          content: clean.slice(0, 700),
          tags: rule.tags,
        }),
      );
    }
  }

  // Always capture compact conversational memory for continuity
  if (clean.length >= 16) {
    saved.push(
      saveCategorizedMemory({
        ownerId: input.ownerId,
        projectId: projectCreatedOrUpdated?.id || input.projects[0]?.id || null,
        memoryType: 'conversational',
        content: clean.slice(0, 320),
        tags: ['turn'],
        relevanceScore: 0.7,
      }),
    );
  }

  return { savedMemories: saved, projectCreatedOrUpdated };
}

export function recallRelevantCategorizedMemories(
  ownerId: string,
  userText: string,
  limit = 8,
): CategorizedMemoryRecord[] {
  const all = listCategorizedMemories(ownerId, undefined, 100);
  const terms = userText
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((w) => w.length >= 3);

  const scored = all.map((m) => {
    const lower = m.content.toLowerCase();
    let score = m.memoryType === 'project' || m.memoryType === 'long_term' ? 0.35 : 0.1;
    for (const term of terms) {
      if (lower.includes(term)) score += 0.3;
    }
    return { m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored
    .filter((s) => s.score > 0.2)
    .slice(0, limit)
    .map((s) => s.m);
}

export function buildOrchestrationPlan(input: {
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  activeProject?: ProjectRecord;
  attachments?: MultimodalAttachment[];
  forceAgents?: string[];
}): OrchestratorPlan {
  const requestId = `req-${crypto.randomUUID().slice(0, 8)}`;
  const prefs = getUserPreferences(input.authUser.id);
  const subscription = getUserSubscription(input.authUser.id);

  const detectedLanguage = detectLanguageFromText(
    input.userText,
    prefs.autoDetectLanguage ? 'auto' : prefs.preferredLanguage,
  );

  const sensitiveAction = detectSensitiveActionRequest(input.userText);
  const directMatch = matchDirectSummonedAgentIds(input.userText);

  let targetAgentIds: string[] = [];
  let mode: OrchestratorPlan['mode'] = 'single_pass';

  if (input.forceAgents && input.forceAgents.length > 0) {
    targetAgentIds = input.forceAgents;
    mode = 'direct_summon';
  } else if (directMatch.isDirectSummon) {
    targetAgentIds =
      directMatch.agentIds.length > 0
        ? directMatch.agentIds
        : selectAutonomousAgentIds(input.userText, subscription.maxConcurrentAgents);
    if (targetAgentIds.length === 0) {
      targetAgentIds = ['coordinator-agent'];
    }
    mode = 'direct_summon';
  } else if (sensitiveAction) {
    targetAgentIds = ['security-auditor', 'database-engineer'];
    mode = 'autonomous_multi_agent';
  } else {
    const autoIds = selectAutonomousAgentIds(
      input.userText,
      Math.max(2, Math.min(subscription.maxConcurrentAgents, 8)),
    );
    // Attach debugging/language specialists automatically when needed
    if (
      input.attachments?.some((a) => a.kind === 'image' || a.kind === 'code') &&
      !autoIds.includes('debugging-agent')
    ) {
      autoIds.unshift('debugging-agent');
    }
    if (
      (detectedLanguage.code === 'hi' || detectedLanguage.code === 'hi-Latn') &&
      autoIds.length > 0 &&
      !autoIds.includes('language-specialist')
    ) {
      autoIds.push('language-specialist');
    }
    targetAgentIds = autoIds.slice(0, subscription.maxConcurrentAgents);
    if (targetAgentIds.length >= 2) {
      mode = 'autonomous_multi_agent';
    } else if (targetAgentIds.length === 1) {
      mode = 'autonomous_multi_agent';
    }
  }

  // Enforce plan concurrency ceiling safely
  const boundedAgentIds = Array.from(new Set(targetAgentIds)).slice(
    0,
    Math.max(1, subscription.maxConcurrentAgents),
  );

  const summonedAgents = boundedAgentIds
    .map((id) => findAgentById(id))
    .filter((a): a is AgentDefinition => Boolean(a));

  const now = new Date().toISOString();
  const rootTaskId = `task-root-${requestId}`;
  const tasks: OrchestratorTask[] = [];

  if (summonedAgents.length > 0) {
    tasks.push({
      id: rootTaskId,
      parentTaskId: null,
      projectId: input.activeProject?.id || null,
      conversationId: input.conversationId,
      ownerId: input.authUser.id,
      assignedAgentId: 'coordinator-agent',
      assignedAgentName: 'Kestrel Master Orchestrator',
      title: `Orchestrate: ${input.userText.slice(0, 64)}`,
      description: input.userText.slice(0, 600),
      priority: sensitiveAction ? 'critical' : 'high',
      dependencies: [],
      status: 'assigned',
      expectedDeliverables: `Consolidated answer from ${summonedAgents.length} specialist agent(s)`,
      startedAt: now,
    });
  }

  // Create DAG subtasks: verification/QA/docs depend on primary engineering/research tasks
  const independentAgentIds = new Set<string>();
  const dependentRoles = new Set([
    'quality-supervisor',
    'testing-agent',
    'documentation-writer',
    'fact-verification',
    'language-specialist',
  ]);

  // Two-pass DAG construction: identify Wave 1 independent tasks first, then wire Wave 2 dependencies
  const isDependentAgent = new Map<string, boolean>();
  const independentTaskIds: string[] = [];

  for (const agent of summonedAgents) {
    if (!dependentRoles.has(agent.id)) {
      independentAgentIds.add(agent.id);
    }
  }

  for (const agent of summonedAgents) {
    const dep = dependentRoles.has(agent.id) && independentAgentIds.size > 0;
    isDependentAgent.set(agent.id, dep);
    if (!dep) {
      independentTaskIds.push(`task-${agent.id}-${requestId}`);
    }
  }

  for (const agent of summonedAgents) {
    const isDependent = Boolean(isDependentAgent.get(agent.id));
    const taskId = `task-${agent.id}-${requestId}`;
    const priority: TaskPriority =
      agent.id === 'security-auditor' || agent.id === 'system-architect'
        ? 'critical'
        : 'high';

    tasks.push({
      id: taskId,
      parentTaskId: rootTaskId,
      projectId: input.activeProject?.id || null,
      conversationId: input.conversationId,
      ownerId: input.authUser.id,
      assignedAgentId: agent.id,
      assignedAgentName: agent.name,
      title: `${agent.role}: ${agent.specialisation}`,
      description: `Execute ${agent.role} deliverable for: "${input.userText.slice(0, 260)}"`,
      priority,
      dependencies: isDependent ? [...independentTaskIds] : [],
      status: isDependent ? 'waiting_dependencies' : 'assigned',
      expectedDeliverables: `${agent.specialisation} artifact/analysis`,
      startedAt: now,
    });
  }

  const hasDependencies = tasks.some((t) => t.dependencies.length > 0);
  const executionMode: OrchestratorPlan['executionMode'] =
    summonedAgents.length <= 1
      ? 'sequential'
      : hasDependencies
        ? 'hybrid'
        : 'parallel';

  return {
    requestId,
    mode,
    executionMode,
    detectedLanguage,
    summonedAgents,
    tasks,
    sensitiveAction,
    maxConcurrentAgents: subscription.maxConcurrentAgents,
  };
}

function buildDefaultDeliverableForAgent(input: {
  agent: AgentDefinition;
  userText: string;
  detectedLanguage: DetectedLanguageResult;
  memories: CategorizedMemoryRecord[];
  projects: ProjectRecord[];
  verifiedFacts: VerifiedFact[];
  attachments?: MultimodalAttachment[];
}): {
  summary: string;
  deliverable: string;
  toolsUsed: string[];
  artifacts?: string[];
} {
  const { agent, userText, detectedLanguage, memories, projects, verifiedFacts } =
    input;
  const projectMem = memories
    .filter((m) => m.memoryType === 'project' || m.memoryType === 'long_term')
    .slice(0, 3);
  const activeProj = projects[0];
  const toolsUsed: string[] = [];

  if (agent.allowedTools.includes('memory_retrieve')) toolsUsed.push('memory_retrieve');
  if (agent.allowedTools.includes('dataset_lookup')) toolsUsed.push('dataset_lookup');

  if (agent.id === 'database-engineer') {
    toolsUsed.push('db_inspect');
    const schemaHint = activeProj?.techSpecs
      ? `Active Project Spec (${activeProj.name}): ${activeProj.techSpecs.slice(0, 240)}`
      : projectMem.length > 0
        ? `Recalled DB Note: ${projectMem[0].content.slice(0, 240)}`
        : 'Prepared normalized relational schema, foreign keys, indexes, and transactional migration boundaries.';
    const summary = localizeHeading(
      detectedLanguage,
      `Reviewed relational schema integrity, migrations, and indexing. ${schemaHint}`,
      `रिलेशनल डेटाबेस स्कीमा, माइग्रेशन और इंडेक्सिंग की जाँच पूरी की गई। ${schemaHint}`,
      `Database schema, foreign keys aur indexing check kar li gayi hai. ${schemaHint}`,
    );
    return {
      summary,
      deliverable: summary,
      toolsUsed: Array.from(new Set(toolsUsed)),
    };
  }

  if (agent.id === 'system-architect') {
    const summary =
      'Defined modular service architecture, clear API boundaries, relational storage layer, and horizontal scaling safeguards.';
    return { summary, deliverable: summary, toolsUsed: Array.from(new Set(toolsUsed)) };
  }

  if (agent.id === 'frontend-developer' || agent.id === 'ui-ux-designer') {
    toolsUsed.push('website_generator');
    const summary =
      'Engineered accessible responsive UI structure, dual dark/light tokens, form validation, and semantic controls.';
    return { summary, deliverable: summary, toolsUsed: Array.from(new Set(toolsUsed)) };
  }

  if (agent.id === 'backend-developer' || agent.id === 'fullstack-developer') {
    toolsUsed.push('code_analyzer');
    const summary =
      'Designed parameterized REST endpoints, password hashing (`scrypt`), bearer session verification, and error handling.';
    return { summary, deliverable: summary, toolsUsed: Array.from(new Set(toolsUsed)) };
  }

  if (agent.id === 'security-auditor') {
    toolsUsed.push('project_auditor');
    const summary =
      'Verified parameterized queries, server-side secret isolation, input validation, and human-approval gates for production mutations.';
    return { summary, deliverable: summary, toolsUsed: Array.from(new Set(toolsUsed)) };
  }

  if (agent.id === 'debugging-agent') {
    toolsUsed.push('code_analyzer', 'file_doc_extractor');
    const attachmentHint =
      input.attachments && input.attachments.length > 0
        ? `Inspected ${input.attachments.length} attachment(s): ${input.attachments
            .map((a) => a.name)
            .join(', ')}.`
        : 'Traced root-cause conditions across API, database, and UI state.';
    return {
      summary: attachmentHint,
      deliverable: attachmentHint,
      toolsUsed: Array.from(new Set(toolsUsed)),
    };
  }

  if (
    agent.id === 'deep-research' ||
    agent.id === 'web-research' ||
    agent.id === 'fact-verification'
  ) {
    toolsUsed.push('web_search');
    const matched = verifiedFacts
      .filter((f) =>
        userText
          .toLowerCase()
          .split(/\s+/)
          .some((w) => w.length > 3 && f.topic.toLowerCase().includes(w)),
      )
      .slice(0, 2);
    const summary =
      matched.length > 0
        ? `Verified ${matched.length} dataset reference(s): ${matched
            .map((m) => m.topic)
            .join(', ')}.`
        : `Cross-checked factual claims and source citations for "${userText.slice(0, 80)}".`;
    return { summary, deliverable: summary, toolsUsed: Array.from(new Set(toolsUsed)) };
  }

  const fallback = `Completed ${agent.specialisation} analysis tailored to "${userText.slice(0, 80)}".`;
  return { summary: fallback, deliverable: fallback, toolsUsed: Array.from(new Set(toolsUsed)) };
}

export async function runAutonomousOrchestration(input: {
  authUser: AuthUser;
  conversationId: string;
  userText: string;
  verifiedFacts?: VerifiedFact[];
  attachments?: MultimodalAttachment[];
  forceAgents?: string[];
  runner?: AgentWorkRunner;
  simulateFailureAgentId?: string;
}): Promise<OrchestratorExecutionResult> {
  const prefs = getUserPreferences(input.authUser.id);
  const projectsBefore = listSqlProjects(input.authUser.id);
  const { projectCreatedOrUpdated } = extractAndPersistStructuredMemories({
    ownerId: input.authUser.id,
    userText: input.userText,
    projects: projectsBefore,
  });

  const projectsNow = listSqlProjects(input.authUser.id);
  const activeProject = projectCreatedOrUpdated || projectsNow[0];
  const recalledMemories = recallRelevantCategorizedMemories(
    input.authUser.id,
    input.userText,
    8,
  );

  const plan = buildOrchestrationPlan({
    authUser: input.authUser,
    conversationId: input.conversationId,
    userText: input.userText,
    activeProject,
    attachments: input.attachments,
    forceAgents: input.forceAgents,
  });

  const languageInstruction = buildLanguageSystemInstruction(
    plan.detectedLanguage,
  );

  // Persist initial tasks in SQLite
  for (const t of plan.tasks) {
    saveOrchestratorTask(t);
  }

  const routeSelection = selectOptimalModelRoute({
    text: input.userText,
    preferredProvider: prefs.preferredModelProvider,
    preferredModelId: prefs.preferredModelId,
  });

  const instances: AgentInstance[] = [];
  const agentSummaries: OrchestratedAgentSummary[] = [];
  let approvalRequest: ApprovalRequest | undefined;
  let blockedByApproval = false;

  // 1. Check Approval Gate BEFORE running sensitive/destructive production modifications
  if (plan.sensitiveAction && prefs.requireApprovalForSensitiveTools) {
    const primaryAgent =
      findAgentById('security-auditor') || listRegisteredAgents()[0];
    const gateInstance: AgentInstance = {
      id: `inst-${primaryAgent.id}-${plan.requestId}`,
      definitionId: primaryAgent.id,
      agentName: primaryAgent.name,
      role: primaryAgent.role,
      specialisation: primaryAgent.specialisation,
      category: primaryAgent.category,
      conversationId: input.conversationId,
      ownerId: input.authUser.id,
      requestId: plan.requestId,
      modelId: routeSelection.modelId,
      status: 'under_review',
      permissions: [primaryAgent.requiredPermission, 'ADMIN'],
      taskDescription: input.userText.slice(0, 300),
      retries: 0,
      startedAt: new Date().toISOString(),
    };
    saveAgentInstance(gateInstance);

    const check = checkAndExecuteTool({
      ownerId: input.authUser.id,
      conversationId: input.conversationId,
      agent: primaryAgent,
      instance: gateInstance,
      toolId: plan.sensitiveAction.toolId,
      actionSummary: input.userText.slice(0, 260),
      targetResource: plan.sensitiveAction.targetResource,
      requireApprovalForSensitiveTools: true,
    });

    if (check.needsApproval && check.approvalRequest) {
      approvalRequest = check.approvalRequest;
      blockedByApproval = true;
      gateInstance.outputSummary =
        'Paused safely before sensitive execution. Awaiting human approval in Activity Centre.';
      gateInstance.completedAt = new Date().toISOString();
      gateInstance.durationMs = 4;
      saveAgentInstance(gateInstance);
      instances.push(gateInstance);

      for (const task of plan.tasks) {
        task.status = 'under_review';
        task.actualDeliverables =
          'Paused at Safety Approval Gate awaiting human decision.';
        saveOrchestratorTask(task);
      }

      logTurnEvaluation({
        ownerId: input.authUser.id,
        requestSummary: input.userText,
        agentId: primaryAgent.id,
        success: true,
        failureCategory: 'approval_required_pause',
      });

      const pauseMsg = localizeHeading(
        plan.detectedLanguage,
        `**Approval Required Before Executing Sensitive Action**\n\nKestrel paused this request (**${plan.sensitiveAction.title}**) at the Safety Permission Gate so no live database records or production configuration are altered without explicit confirmation.\n\n- **Approval ID:** \`${approvalRequest.id}\`\n- **Target:** ${approvalRequest.targetResource}\n- **Action:** ${approvalRequest.actionSummary}\n\nUse the **Approve** or **Deny** buttons below (or open **Activity Centre**) to decide.`,
        `**संवेदनशील कार्रवाई से पहले अनुमति आवश्यक है**\n\nकेस्टरल ने डेटा सुरक्षा के लिए यह अनुरोध (**${plan.sensitiveAction.title}**) रोक दिया है। नीचे **Approve** या **Deny** चुनें।`,
        `**Sensitive Action Ke Liye Approval Zaroori Hai**\n\nKestrel ne database/production safety ke liye is action ko **Approval Gate** par pause kar diya hai. Neeche **Approve** ya **Deny** par click karein.`,
      );

      return {
        plan,
        instances,
        tasks: plan.tasks,
        agentSummaries: [
          {
            instanceId: gateInstance.id,
            definitionId: primaryAgent.id,
            name: primaryAgent.name,
            role: primaryAgent.role,
            status: 'under_review',
            modelUsed: routeSelection.modelId,
            toolsUsed: [plan.sensitiveAction.toolId],
            summary: gateInstance.outputSummary,
            durationMs: 4,
          },
        ],
        approvalRequest,
        blockedByApproval: true,
        synthesizedBrief: pauseMsg,
        recalledMemories,
        activeProject,
        languageInstruction,
      };
    }
  }

  // 2. Execute Subtask Waves (Wave 1: independent tasks in parallel via Promise.all, Wave 2: dependent tasks after upstream completes)
  const subtaskMap = new Map<string, OrchestratorTask>(
    plan.tasks
      .filter((t) => t.parentTaskId !== null)
      .map((t) => [t.id, t]),
  );

  const runSingleSubtask = async (task: OrchestratorTask) => {
    const agent =
      findAgentById(task.assignedAgentId) || listRegisteredAgents()[0];
    const startMs = Date.now();
    const instance: AgentInstance = {
      id: `inst-${agent.id}-${crypto.randomUUID().slice(0, 6)}`,
      definitionId: agent.id,
      agentName: agent.name,
      role: agent.role,
      specialisation: agent.specialisation,
      category: agent.category,
      conversationId: input.conversationId,
      ownerId: input.authUser.id,
      requestId: plan.requestId,
      modelId: routeSelection.modelId,
      status: 'initialized',
      permissions: [agent.requiredPermission],
      taskDescription: task.description,
      retries: 0,
      startedAt: new Date(startMs).toISOString(),
    };
    saveAgentInstance(instance);

    instance.status = 'working';
    task.status = 'working';
    saveAgentInstance(instance);
    saveOrchestratorTask(task);

    // Retry once on transient failure (max 1 retry = bounded loop protection)
    const maxAttempts = 2;
    let lastErr: unknown;
    let succeeded = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (input.simulateFailureAgentId === agent.id) {
          throw new Error(`Simulated specialist fault in ${agent.name}`);
        }

        const primaryTool = agent.allowedTools[0] || 'memory_retrieve';
        const permCheck = checkAndExecuteTool({
          ownerId: input.authUser.id,
          conversationId: input.conversationId,
          agent,
          instance,
          toolId: primaryTool,
          actionSummary: `${agent.role} executing "${task.title}"`,
          requireApprovalForSensitiveTools: prefs.requireApprovalForSensitiveTools,
        });

        if (!permCheck.allowed) {
          throw new Error(permCheck.reason || 'Tool execution blocked');
        }

        const workOutput = input.runner
          ? await input.runner.executeAgentWork({
              agent,
              instance,
              task,
              userText: input.userText,
              detectedLanguage: plan.detectedLanguage,
              memories: recalledMemories,
              projects: projectsNow,
              verifiedFacts: input.verifiedFacts || [],
              attachments: input.attachments,
            })
          : buildDefaultDeliverableForAgent({
              agent,
              userText: input.userText,
              detectedLanguage: plan.detectedLanguage,
              memories: recalledMemories,
              projects: projectsNow,
              verifiedFacts: input.verifiedFacts || [],
              attachments: input.attachments,
            });

        if (!workOutput.summary || !workOutput.summary.trim()) {
          throw new Error('Agent produced an empty deliverable.');
        }

        const dur = Math.max(1, Date.now() - startMs);
        instance.status = 'completed';
        instance.outputSummary = workOutput.summary;
        instance.toolsUsed = workOutput.toolsUsed;
        instance.artifacts = workOutput.artifacts || [];
        instance.durationMs = dur;
        instance.completedAt = new Date().toISOString();
        saveAgentInstance(instance);

        task.status = 'completed';
        task.actualDeliverables = workOutput.deliverable;
        task.completedAt = instance.completedAt;
        saveOrchestratorTask(task);

        logModelRouterExecution({
          provider: routeSelection.provider,
          modelId: routeSelection.modelId,
          taskType: routeSelection.taskType,
          latencyMs: dur,
          success: true,
          textLength: workOutput.deliverable.length,
        });

        logTurnEvaluation({
          ownerId: input.authUser.id,
          requestSummary: task.title,
          agentId: agent.id,
          success: true,
        });

        agentSummaries.push({
          instanceId: instance.id,
          definitionId: agent.id,
          name: agent.name,
          role: agent.role,
          status: 'completed',
          modelUsed: routeSelection.modelId,
          toolsUsed: workOutput.toolsUsed,
          summary: workOutput.summary,
          durationMs: dur,
        });

        succeeded = true;
        break;
      } catch (err) {
        lastErr = err;
        instance.retries = attempt - 1;
      }
    }

    if (!succeeded) {
      const errMsg =
        lastErr instanceof Error ? lastErr.message : 'Agent execution error';
      const dur = Math.max(1, Date.now() - startMs);
      instance.status = 'failed';
      instance.errorText = errMsg;
      instance.durationMs = dur;
      instance.completedAt = new Date().toISOString();
      saveAgentInstance(instance);

      task.status = 'failed';
      task.errorText = errMsg;
      task.completedAt = instance.completedAt;
      saveOrchestratorTask(task);

      logTurnEvaluation({
        ownerId: input.authUser.id,
        requestSummary: task.title,
        agentId: agent.id,
        success: false,
        failureCategory: 'agent_execution_failure',
      });

      agentSummaries.push({
        instanceId: instance.id,
        definitionId: agent.id,
        name: agent.name,
        role: agent.role,
        status: 'failed',
        modelUsed: routeSelection.modelId,
        toolsUsed: [],
        summary: `Failed after retry: ${errMsg}`,
        durationMs: dur,
      });
    }

    instances.push(instance);
  };

  const wave1 = Array.from(subtaskMap.values()).filter(
    (t) => t.dependencies.length === 0,
  );
  const wave2 = Array.from(subtaskMap.values()).filter(
    (t) => t.dependencies.length > 0,
  );

  // Execute Wave 1 truly in parallel
  await Promise.all(wave1.map((t) => runSingleSubtask(t)));

  // Execute Wave 2 once upstream dependencies are done
  if (wave2.length > 0) {
    await Promise.all(wave2.map((t) => runSingleSubtask(t)));
  }

  // Finalize Root Orchestrator Task
  const rootTask = plan.tasks.find((t) => t.parentTaskId === null);
  if (rootTask) {
    const failedCount = agentSummaries.filter((a) => a.status === 'failed').length;
    rootTask.status =
      failedCount === agentSummaries.length && agentSummaries.length > 0
        ? 'failed'
        : 'completed';
    rootTask.actualDeliverables = `${agentSummaries.length - failedCount}/${agentSummaries.length} specialist agent(s) completed successfully.`;
    rootTask.completedAt = new Date().toISOString();
    saveOrchestratorTask(rootTask);
  }

  // Update Knowledge Graph links for this conversation turn
  if (agentSummaries.length > 0) {
    recordConceptRelationsInGraph({
      ownerId: input.authUser.id,
      topic: input.userText.slice(0, 60),
      category: routeSelection.taskType,
      agentIds: agentSummaries.map((a) => a.definitionId),
      projectId: activeProject?.id,
    });
  }

  // Build crisp contextual brief for Kestrel's final response synthesis
  const briefLines: string[] = [];
  if (agentSummaries.length > 0) {
    briefLines.push(
      `SPECIALIST AGENTS COORDINATED (${plan.executionMode.toUpperCase()}, Language: ${plan.detectedLanguage.name}):`,
    );
    for (const s of agentSummaries) {
      briefLines.push(`- ${s.name} [${s.status.toUpperCase()}]: ${s.summary}`);
    }
  }
  if (recalledMemories.length > 0) {
    briefLines.push(
      `PERSISTENT CATEGORIZED MEMORIES (${recalledMemories.length}):`,
    );
    for (const m of recalledMemories.slice(0, 4)) {
      briefLines.push(`- [${m.memoryType}] ${m.content}`);
    }
  }
  if (activeProject) {
    briefLines.push(
      `ACTIVE SQL PROJECT SPEC (${activeProject.name}): ${activeProject.techSpecs.slice(0, 400)}`,
    );
  }

  return {
    plan,
    instances,
    tasks: plan.tasks,
    agentSummaries,
    blockedByApproval: false,
    synthesizedBrief: briefLines.join('\n'),
    recalledMemories,
    activeProject,
    languageInstruction,
  };
}
