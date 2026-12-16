import type {
  AuthUser,
  KnowledgeGraphData,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  VerifiedFact,
} from '../src/types/assistant.ts';
import {
  listAgentInstances,
  listCategorizedMemories,
  listOrchestratorTasks,
  listSqlProjects,
  listStoredGraphForOwner,
  upsertGraphEdge,
  upsertGraphNode,
} from './sqliteDb.ts';

export function buildKnowledgeGraphForUser(input: {
  user: AuthUser;
  verifiedFacts?: VerifiedFact[];
  conversationTitles?: Array<{ id: string; title: string }>;
}): KnowledgeGraphData {
  const nodesMap = new Map<string, KnowledgeGraphNode>();
  const edgesMap = new Map<string, KnowledgeGraphEdge>();
  const now = new Date().toISOString();

  const addNode = (node: KnowledgeGraphNode) => {
    if (!nodesMap.has(node.id)) {
      nodesMap.set(node.id, node);
    }
  };

  const addEdge = (source: string, target: string, relation: string) => {
    const id = `edge:${source}:${relation}:${target}`;
    if (!edgesMap.has(id) && nodesMap.has(source) && nodesMap.has(target)) {
      edgesMap.set(id, { id, source, target, relation });
    }
  };

  const userNodeId = `user:${input.user.id}`;
  addNode({
    id: userNodeId,
    label: input.user.name,
    nodeType: 'user',
    category: input.user.role === 'admin' ? 'Head Admin' : 'Workspace User',
    summary: `Account ${input.user.email}`,
    createdAt: input.user.createdAt,
  });

  // Stored SQL graph nodes/edges first
  const stored = listStoredGraphForOwner(input.user.id);
  for (const n of stored.nodes) {
    addNode(n);
  }
  for (const e of stored.edges) {
    if (nodesMap.has(e.source) && nodesMap.has(e.target)) {
      edgesMap.set(e.id, e);
    }
  }

  // Projects from SQLite
  const projects = listSqlProjects(input.user.id);
  for (const proj of projects.slice(0, 12)) {
    const pNodeId = `project:${proj.id}`;
    addNode({
      id: pNodeId,
      label: proj.name,
      nodeType: 'project',
      category: 'Software Project',
      summary: proj.description || proj.techSpecs,
      createdAt: proj.createdAt,
    });
    addEdge(userNodeId, pNodeId, 'owns_project');
    if (proj.architectureDecisions) {
      const decId = `decision:${proj.id}`;
      addNode({
        id: decId,
        label: `ADR · ${proj.name}`,
        nodeType: 'decision',
        category: 'Architecture Decision',
        summary: proj.architectureDecisions,
        createdAt: proj.updatedAt,
      });
      addEdge(pNodeId, decId, 'has_decision');
    }
  }

  // Conversations
  for (const conv of (input.conversationTitles || []).slice(0, 8)) {
    const cId = `conv:${conv.id}`;
    addNode({
      id: cId,
      label: conv.title,
      nodeType: 'conversation',
      category: 'Conversation',
      summary: `Workspace thread "${conv.title}"`,
      createdAt: now,
    });
    addEdge(userNodeId, cId, 'participates_in');
  }

  // Recent Agent Instances & Tasks
  const instances = listAgentInstances(input.user.id, 18);
  const tasks = listOrchestratorTasks(input.user.id, 18);

  for (const inst of instances) {
    const agentNodeId = `agent:${inst.definitionId}`;
    addNode({
      id: agentNodeId,
      label: inst.agentName.replace(/\s+Agent$/, ''),
      nodeType: 'agent',
      category: inst.category,
      summary: inst.specialisation,
      createdAt: inst.startedAt,
    });
    addEdge(userNodeId, agentNodeId, 'summoned');
  }

  for (const task of tasks.slice(0, 12)) {
    const tId = `task:${task.id}`;
    addNode({
      id: tId,
      label: task.title.slice(0, 44),
      nodeType: 'task',
      category: task.status,
      summary: task.actualDeliverables || task.description,
      createdAt: task.startedAt,
    });
    const agentNodeId = `agent:${task.assignedAgentId}`;
    if (nodesMap.has(agentNodeId)) {
      addEdge(agentNodeId, tId, 'executes');
    }
    if (task.projectId && nodesMap.has(`project:${task.projectId}`)) {
      addEdge(`project:${task.projectId}`, tId, 'tracks_task');
    }
  }

  // Categorized Memories
  const memories = listCategorizedMemories(input.user.id, undefined, 16);
  for (const mem of memories) {
    const mId = `memory:${mem.id}`;
    addNode({
      id: mId,
      label: `${mem.memoryType.toUpperCase()}: ${mem.content.slice(0, 36)}`,
      nodeType: 'memory',
      category: mem.memoryType,
      summary: mem.content,
      createdAt: mem.createdAt,
    });
    addEdge(userNodeId, mId, 'remembers');
    if (mem.projectId && nodesMap.has(`project:${mem.projectId}`)) {
      addEdge(`project:${mem.projectId}`, mId, 'project_memory');
    }
  }

  // Verified Knowledge & Sources
  for (const fact of (input.verifiedFacts || []).slice(0, 12)) {
    const kId = `knowledge:${fact.id}`;
    addNode({
      id: kId,
      label: fact.topic.slice(0, 42),
      nodeType: 'knowledge',
      category: fact.category,
      summary: fact.summary.slice(0, 200),
      createdAt: fact.verifiedAt,
    });
    if (fact.sourceUrls?.[0]) {
      const sId = `source:${fact.id}`;
      addNode({
        id: sId,
        label: (fact.sourceTitles?.[0] || 'Verified Source').slice(0, 38),
        nodeType: 'source',
        category: 'External Source',
        summary: fact.sourceUrls[0],
        createdAt: fact.verifiedAt,
      });
      addEdge(kId, sId, 'verified_by');
    }
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges: Array.from(edgesMap.values()),
    generatedAt: now,
  };
}

export function recordConceptRelationsInGraph(input: {
  ownerId: string;
  topic: string;
  category: string;
  agentIds?: string[];
  projectId?: string;
}): void {
  const now = new Date().toISOString();
  const slug =
    input.topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'topic';
  const conceptId = `knowledge:concept:${input.ownerId}:${slug}`;

  upsertGraphNode({
    id: conceptId,
    label: input.topic.slice(0, 48),
    nodeType: 'knowledge',
    category: input.category,
    summary: `Synthesized during conversation topic "${input.topic}"`,
    ownerScope: input.ownerId,
    createdAt: now,
  });

  if (input.projectId) {
    upsertGraphEdge({
      id: `edge:${input.ownerId}:${input.projectId}:${conceptId}`,
      source: `project:${input.projectId}`,
      target: conceptId,
      relation: 'relates_to',
      ownerScope: input.ownerId,
    });
  }

  for (const agentId of input.agentIds || []) {
    upsertGraphEdge({
      id: `edge:${input.ownerId}:${agentId}:${conceptId}`,
      source: `agent:${agentId}`,
      target: conceptId,
      relation: 'contributed_to',
      ownerScope: input.ownerId,
    });
  }
}
