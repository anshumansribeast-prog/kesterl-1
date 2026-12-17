import type {
  AgentCategory,
  AgentDefinition,
  ToolPermissionLevel,
} from '../src/types/assistant.ts';
import {
  BUILT_IN_AGENTS,
  matchDirectSummonedAgentIds as catalogMatchDirectSummoned,
  selectAutonomousAgentIds as catalogSelectAutonomous,
} from '../src/utils/agentsCatalog.ts';

export { BUILT_IN_AGENTS };

const customAgents = new Map<string, AgentDefinition>();

export function listRegisteredAgents(): AgentDefinition[] {
  return [...BUILT_IN_AGENTS, ...Array.from(customAgents.values())];
}

export function findAgentById(id: string): AgentDefinition | undefined {
  return BUILT_IN_AGENTS.find((a) => a.id === id) || customAgents.get(id);
}

export function registerCustomAgentDefinition(input: {
  id?: string;
  name: string;
  role: string;
  category: AgentCategory;
  specialisation: string;
  description: string;
  capabilities?: string[];
  allowedTools?: string[];
  requiredPermission?: ToolPermissionLevel;
  defaultModelTier?: AgentDefinition['defaultModelTier'];
  keywords?: string[];
}): AgentDefinition {
  const slug =
    input.id?.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') ||
    `custom-${input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 36)}-${Date.now().toString(36)}`;

  const existingBuiltIn = BUILT_IN_AGENTS.find((a) => a.id === slug);
  if (existingBuiltIn) {
    throw new Error(`Agent ID "${slug}" conflicts with a built-in agent.`);
  }

  const def: AgentDefinition = {
    id: slug,
    name: input.name.trim().slice(0, 80),
    role: input.role.trim().slice(0, 80),
    category: input.category,
    specialisation: input.specialisation.trim().slice(0, 140),
    description: input.description.trim().slice(0, 400),
    capabilities:
      input.capabilities && input.capabilities.length > 0
        ? input.capabilities.slice(0, 8)
        : [input.specialisation.trim()],
    allowedTools:
      input.allowedTools && input.allowedTools.length > 0
        ? input.allowedTools
        : ['memory_retrieve', 'dataset_lookup'],
    requiredPermission: input.requiredPermission || 'READ',
    defaultModelTier: input.defaultModelTier || 'balanced',
    keywords:
      input.keywords && input.keywords.length > 0
        ? input.keywords
        : [input.name.toLowerCase(), input.role.toLowerCase()],
    builtIn: false,
    createdAt: new Date().toISOString(),
  };

  customAgents.set(def.id, def);
  return def;
}

export function matchDirectSummonedAgentIds(text: string): {
  isDirectSummon: boolean;
  requestedCount?: number;
  agentIds: string[];
} {
  return catalogMatchDirectSummoned(text, Array.from(customAgents.values()));
}

export function selectAutonomousAgentIds(
  text: string,
  maxCount = 5,
): string[] {
  return catalogSelectAutonomous(text, maxCount, listRegisteredAgents());
}
