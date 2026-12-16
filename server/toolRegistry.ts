import type {
  AgentDefinition,
  AgentInstance,
  ApprovalRequest,
  ToolDefinition,
  ToolPermissionLevel,
} from '../src/types/assistant.ts';
import {
  createApprovalRequest,
  saveToolAuditLog,
} from './sqliteDb.ts';

const PERMISSION_RANK: Record<ToolPermissionLevel, number> = {
  READ: 1,
  WRITE: 2,
  EXECUTE: 3,
  ADMIN: 4,
};

export const REGISTERED_TOOLS: ToolDefinition[] = [
  {
    id: 'memory_retrieve',
    name: 'Categorized Memory Retriever',
    description: 'Queries persistent SQLite & personal memory records.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 3000,
    allowedCategories: [
      'Leadership & Management',
      'Software Development',
      'Research & Intelligence',
      'Creative & Communication',
      'Intelligence & Learning',
    ],
  },
  {
    id: 'dataset_lookup',
    name: 'Verified Knowledge Dataset Lookup',
    description: 'Searches Kestrel trained verified facts and context chunks.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 3000,
    allowedCategories: [
      'Leadership & Management',
      'Software Development',
      'Research & Intelligence',
      'Creative & Communication',
      'Intelligence & Learning',
    ],
  },
  {
    id: 'web_search',
    name: 'Live Web & Wikipedia Evidence Tool',
    description: 'Fetches authoritative live references with verified URLs.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 8000,
    allowedCategories: [
      'Research & Intelligence',
      'Intelligence & Learning',
      'Creative & Communication',
    ],
  },
  {
    id: 'db_inspect',
    name: 'SQLite Database Schema & Query Inspector',
    description: 'Inspects SQL tables, migrations, indexes, and project state.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 4000,
    allowedCategories: [
      'Leadership & Management',
      'Software Development',
      'Research & Intelligence',
      'Intelligence & Learning',
    ],
  },
  {
    id: 'code_analyzer',
    name: 'Multi-Language Code Analyzer & Formatter',
    description: 'Formats multi-line code and inspects syntax/architecture.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 4000,
    allowedCategories: ['Leadership & Management', 'Software Development'],
  },
  {
    id: 'website_generator',
    name: 'HTML5 Studio Builder',
    description: 'Generates multi-line standalone responsive websites with preview.',
    permissionLevel: 'WRITE',
    requiresApproval: false,
    timeoutMs: 12000,
    allowedCategories: ['Software Development', 'Creative & Communication'],
  },
  {
    id: 'project_auditor',
    name: 'Project & Website Auditor',
    description: 'Audits live project domains, SEO, accessibility, and headers.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 10000,
    allowedCategories: [
      'Leadership & Management',
      'Software Development',
      'Creative & Communication',
    ],
  },
  {
    id: 'file_doc_extractor',
    name: 'Multimodal File & Document Extractor',
    description: 'Parses uploaded documents, logs, code snippets, and images.',
    permissionLevel: 'READ',
    requiresApproval: false,
    timeoutMs: 5000,
    allowedCategories: [
      'Software Development',
      'Research & Intelligence',
      'Creative & Communication',
    ],
  },
  {
    id: 'prod_deploy_modify',
    name: 'Production Database / Deployment Mutator',
    description:
      'Executes sensitive production database deletion, schema drop, or live server modification.',
    permissionLevel: 'ADMIN',
    requiresApproval: true,
    timeoutMs: 8000,
    allowedCategories: ['Leadership & Management', 'Software Development'],
  },
];

export function getToolDefinition(toolId: string): ToolDefinition | undefined {
  return REGISTERED_TOOLS.find((t) => t.id === toolId);
}

export function detectSensitiveActionRequest(text: string): {
  isSensitive: boolean;
  toolId: string;
  title: string;
  targetResource: string;
} | null {
  if (
    /\b(delete all|drop table|truncate|wipe database|modify production|deploy to production|live database|erase all records|production server|force push|delete schema|schema delete|delete database|drop database|production deploy|deploy karne)\b/i.test(
      text,
    )
  ) {
    return {
      isSensitive: true,
      toolId: 'prod_deploy_modify',
      title: 'Sensitive Production / Database Mutation',
      targetResource: 'Production Environment & Database',
    };
  }
  return null;
}

export function checkAndExecuteTool(input: {
  ownerId: string;
  conversationId: string;
  agent: AgentDefinition;
  instance: AgentInstance;
  toolId: string;
  actionSummary: string;
  targetResource?: string;
  requireApprovalForSensitiveTools?: boolean;
}): {
  allowed: boolean;
  needsApproval?: boolean;
  approvalRequest?: ApprovalRequest;
  reason?: string;
} {
  const started = Date.now();
  const tool = getToolDefinition(input.toolId);
  if (!tool) {
    saveToolAuditLog({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.instance.id,
      toolId: input.toolId,
      permissionLevel: 'READ',
      actionSummary: `Unknown tool requested: ${input.toolId}`,
      status: 'failed',
      durationMs: Date.now() - started,
    });
    return { allowed: false, reason: `Tool "${input.toolId}" is not registered.` };
  }

  // Permission enforcement: agent must have tool assigned AND sufficient permission rank
  const isToolAssigned = input.agent.allowedTools.includes(tool.id);
  const maxAgentRank = Math.max(
    ...input.instance.permissions.map((p) => PERMISSION_RANK[p] ?? 1),
    1,
  );
  const hasPermission =
    isToolAssigned ||
    maxAgentRank >= PERMISSION_RANK[tool.permissionLevel];

  if (!hasPermission) {
    saveToolAuditLog({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.instance.id,
      toolId: tool.id,
      permissionLevel: tool.permissionLevel,
      actionSummary: `Permission denied for ${input.agent.name} on ${tool.name}`,
      status: 'blocked_permission',
      durationMs: Date.now() - started,
    });
    return {
      allowed: false,
      reason: `${input.agent.name} lacks ${tool.permissionLevel} permission for ${tool.name}.`,
    };
  }

  if (tool.requiresApproval && input.requireApprovalForSensitiveTools !== false) {
    const req = createApprovalRequest({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.instance.id,
      toolId: tool.id,
      permissionLevel: tool.permissionLevel,
      title: `Approval Required: ${tool.name}`,
      actionSummary: input.actionSummary,
      targetResource: input.targetResource || 'Production System',
      payloadPreview: JSON.stringify({
        agent: input.agent.name,
        tool: tool.id,
        permission: tool.permissionLevel,
        requestedAction: input.actionSummary,
      }),
    });

    saveToolAuditLog({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      agentInstanceId: input.instance.id,
      toolId: tool.id,
      permissionLevel: tool.permissionLevel,
      actionSummary: `Paused awaiting human approval: ${input.actionSummary}`,
      status: 'awaiting_approval',
      durationMs: Date.now() - started,
    });

    return {
      allowed: false,
      needsApproval: true,
      approvalRequest: req,
      reason: 'Awaiting explicit human approval before executing sensitive action.',
    };
  }

  saveToolAuditLog({
    ownerId: input.ownerId,
    conversationId: input.conversationId,
    agentInstanceId: input.instance.id,
    toolId: tool.id,
    permissionLevel: tool.permissionLevel,
    actionSummary: input.actionSummary,
    status: 'executed',
    durationMs: Date.now() - started,
  });

  return { allowed: true };
}
