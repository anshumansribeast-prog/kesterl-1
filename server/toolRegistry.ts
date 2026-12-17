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

import {
  BUILT_IN_TOOLS as REGISTERED_TOOLS,
  detectSensitiveActionRequest,
} from '../src/utils/agentsCatalog.ts';

export { REGISTERED_TOOLS, detectSensitiveActionRequest };

const PERMISSION_RANK: Record<ToolPermissionLevel, number> = {
  READ: 1,
  WRITE: 2,
  EXECUTE: 3,
  ADMIN: 4,
};

export function getToolDefinition(toolId: string): ToolDefinition | undefined {
  return REGISTERED_TOOLS.find((t) => t.id === toolId);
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
