import type {
  AuthUser,
  KnowledgeDocumentRecord,
  KnowledgeGraphData,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  VerifiedFact,
} from '../src/types/assistant.ts';
import {
  listCategorizedMemories,
  listKnowledgeDocuments,
  listSqlProjects,
  listStoredGraphForOwner,
  upsertGraphEdge,
  upsertGraphNode,
} from './sqliteDb.ts';

function normalizeTopicKey(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'general'
  );
}

export function buildKnowledgeGraphForUser(input: {
  user: AuthUser;
  verifiedFacts?: VerifiedFact[];
  documents?: KnowledgeDocumentRecord[];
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
    category: input.user.role === 'admin' ? 'Head Admin' : 'Workspace Member',
    summary: `Knowledge workspace owner (${input.user.email})`,
    createdAt: input.user.createdAt,
  });

  // Stored SQL graph nodes/edges (excluding legacy agent/task nodes)
  const stored = listStoredGraphForOwner(input.user.id);
  for (const n of stored.nodes) {
    if (n.nodeType === 'agent' || n.nodeType === 'task') continue;
    addNode(n);
  }
  for (const e of stored.edges) {
    if (nodesMap.has(e.source) && nodesMap.has(e.target)) {
      edgesMap.set(e.id, e);
    }
  }

  // Knowledge Documents
  const documents = input.documents ?? listKnowledgeDocuments(input.user.id);
  const topicCounts = new Map<string, { label: string; docIds: string[] }>();

  for (const doc of documents.slice(0, 24)) {
    const docNodeId = `doc:${doc.id}`;
    addNode({
      id: docNodeId,
      label: doc.title.slice(0, 42),
      nodeType: 'document',
      category: doc.sourceType.replace(/_/g, ' '),
      summary: `${doc.chunkCount} chunks · ${doc.reviewStatus} · ${doc.publisher || 'Personal library'}`,
      createdAt: doc.updatedAt,
    });
    addEdge(userNodeId, docNodeId, 'curates');

    if (doc.projectId) {
      addEdge(`project:${doc.projectId}`, docNodeId, 'contains_doc');
    }

    if (doc.sourceUrl) {
      const sId = `doc-source:${doc.id}`;
      addNode({
        id: sId,
        label: (doc.publisher || doc.sourceUrl.replace(/^https?:\/\//, '').split('/')[0] || 'Source').slice(0, 36),
        nodeType: 'source',
        category: 'External Source',
        summary: doc.sourceUrl,
        createdAt: doc.ingestedAt,
      });
      addEdge(docNodeId, sId, 'sourced_from');
    }

    // Group document by source category or primary keyword topic
    const topicLabel =
      doc.publisher && doc.publisher.length <= 28
        ? doc.publisher
        : doc.sourceType === 'public_reference'
          ? 'Public Reference'
          : doc.sourceType === 'official_docs'
            ? 'Documentation'
            : doc.sourceType === 'uploaded_file'
              ? 'Uploaded Files'
              : 'Research Notes';
    const tKey = normalizeTopicKey(topicLabel);
    const existing = topicCounts.get(tKey) ?? { label: topicLabel, docIds: [] };
    existing.docIds.push(docNodeId);
    topicCounts.set(tKey, existing);
  }

  for (const [tKey, info] of topicCounts.entries()) {
    const tId = `topic:${tKey}`;
    addNode({
      id: tId,
      label: info.label,
      nodeType: 'topic',
      category: 'Collection',
      summary: `${info.docIds.length} linked document${info.docIds.length === 1 ? '' : 's'}`,
      createdAt: now,
    });
    for (const dId of info.docIds) {
      addEdge(tId, dId, 'groups');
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
      category: 'Project',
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
        category: 'Decision Record',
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
      summary: `Chat thread "${conv.title}"`,
      createdAt: now,
    });
    addEdge(userNodeId, cId, 'discussed_in');
  }

  // Categorized Memories
  const memories = listCategorizedMemories(input.user.id, undefined, 16);
  for (const mem of memories) {
    const mId = `memory:${mem.id}`;
    addNode({
      id: mId,
      label: mem.content.slice(0, 38),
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
  for (const fact of (input.verifiedFacts || []).slice(0, 14)) {
    const kId = `knowledge:${fact.id}`;
    addNode({
      id: kId,
      label: fact.topic.slice(0, 42),
      nodeType: 'knowledge',
      category: fact.category,
      summary: fact.summary.slice(0, 200),
      createdAt: fact.verifiedAt,
    });
    const catTopicId = `topic:${normalizeTopicKey(fact.category)}`;
    addNode({
      id: catTopicId,
      label: fact.category,
      nodeType: 'topic',
      category: 'Knowledge Topic',
      summary: `Verified facts in ${fact.category}`,
      createdAt: now,
    });
    addEdge(catTopicId, kId, 'contains_fact');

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
  projectId?: string;
}): void {
  const now = new Date().toISOString();
  const slug = normalizeTopicKey(input.topic);
  const conceptId = `knowledge:concept:${input.ownerId}:${slug}`;

  upsertGraphNode({
    id: conceptId,
    label: input.topic.slice(0, 48),
    nodeType: 'knowledge',
    category: input.category,
    summary: `Synthesized knowledge topic "${input.topic}"`,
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
}
