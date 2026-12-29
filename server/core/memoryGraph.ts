/**
 * Vesper Core — Memory Graph & Project Continuity Engine
 *
 * Maintains a connected graph of user preferences, projects, architectural decisions,
 * topics, tasks, bugs, and superseded/outdated memories inside SQLite (`knowledge_nodes`,
 * `knowledge_edges`, `projects`) with strict owner isolation and full edit/delete support.
 */

import crypto from 'node:crypto';
import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  MemoryNote,
  ProjectContinuityState,
  ProjectRecord,
} from '../../src/types/assistant.ts';
import {
  getSqliteDb,
  listSqlProjects,
  listStoredGraphForOwner,
  upsertGraphEdge,
  upsertGraphNode,
} from '../sqliteDb.ts';
import type { VesperCoreModule } from './contracts.ts';
import { inferConflictKey } from './memoryLayers.ts';

export interface MemoryGraphView {
  nodes: Array<KnowledgeGraphNode & { outdated?: boolean; supersededBy?: string }>;
  edges: KnowledgeGraphEdge[];
  activePreferences: Array<{ id: string; key: string; summary: string; updatedAt: string }>;
  supersededMemories: Array<{ id: string; summary: string; supersededBy: string }>;
  projectContinuity: ProjectContinuityState[];
  generatedAt: string;
}

function stableNodeId(ownerId: string, kind: string, rawKey: string): string {
  const hash = crypto
    .createHash('sha1')
    .update(`${ownerId}::${kind}::${rawKey.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 12);
  return `mnode-${kind}-${hash}`;
}

export function extractProjectContinuityFromRecord(proj: ProjectRecord): ProjectContinuityState {
  let meta: Partial<ProjectContinuityState> = {};
  if (proj.techSpecs && proj.techSpecs.trim().startsWith('{')) {
    try {
      meta = JSON.parse(proj.techSpecs) as Partial<ProjectContinuityState>;
    } catch {
      meta = {};
    }
  }
  const decisionList = proj.architectureDecisions
    ? proj.architectureDecisions
        .split(/\n|;/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    projectId: proj.id,
    projectName: proj.name,
    objective: meta.objective || proj.description || proj.name,
    architecture: meta.architecture || '',
    stack: Array.isArray(meta.stack)
      ? meta.stack
      : proj.techSpecs && !proj.techSpecs.trim().startsWith('{')
        ? proj.techSpecs
            .split(/,|;/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    components: Array.isArray(meta.components) ? meta.components : [],
    knownBugs: Array.isArray(meta.knownBugs) ? meta.knownBugs : [],
    completedTasks: Array.isArray(meta.completedTasks) ? meta.completedTasks : [],
    pendingTasks: Array.isArray(meta.pendingTasks) ? meta.pendingTasks : [],
    decisions: Array.isArray(meta.decisions) ? meta.decisions : decisionList,
    updatedAt: proj.updatedAt,
  };
}

export function upsertProjectContinuityState(
  ownerId: string,
  state: Omit<ProjectContinuityState, 'projectId' | 'updatedAt'> & { projectId?: string },
): ProjectContinuityState {
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const existingProjects = listSqlProjects(ownerId);
  const existing = state.projectId
    ? existingProjects.find((p) => p.id === state.projectId)
    : existingProjects.find(
        (p) => p.name.trim().toLowerCase() === state.projectName.trim().toLowerCase(),
      );

  const projectId = existing?.id || state.projectId || `proj-${crypto.randomUUID().slice(0, 8)}`;
  const prev = existing ? extractProjectContinuityFromRecord(existing) : undefined;

  const merged: ProjectContinuityState = {
    projectId,
    projectName: state.projectName.trim() || prev?.projectName || 'Workspace Project',
    objective: (state.objective || prev?.objective || '').slice(0, 600),
    architecture: (state.architecture || prev?.architecture || '').slice(0, 1000),
    stack: Array.from(new Set([...(prev?.stack ?? []), ...(state.stack ?? [])])).slice(0, 20),
    components: Array.from(new Set([...(prev?.components ?? []), ...(state.components ?? [])])).slice(0, 30),
    knownBugs: Array.from(new Set([...(prev?.knownBugs ?? []), ...(state.knownBugs ?? [])])).slice(0, 25),
    completedTasks: Array.from(
      new Set([...(prev?.completedTasks ?? []), ...(state.completedTasks ?? [])]),
    ).slice(0, 30),
    pendingTasks: Array.from(
      new Set([
        ...(prev?.pendingTasks ?? []).filter((t) => !(state.completedTasks ?? []).includes(t)),
        ...(state.pendingTasks ?? []),
      ]),
    ).slice(0, 30),
    decisions: Array.from(
      new Set([...(prev?.decisions ?? []), ...(state.decisions ?? [])]),
    ).slice(0, 25),
    updatedAt: now,
  };

  const packedSpecs = JSON.stringify({
    objective: merged.objective,
    architecture: merged.architecture,
    stack: merged.stack,
    components: merged.components,
    knownBugs: merged.knownBugs,
    completedTasks: merged.completedTasks,
    pendingTasks: merged.pendingTasks,
    decisions: merged.decisions,
  });

  if (existing) {
    db.prepare(
      `UPDATE projects SET name = ?, description = ?, tech_specs = ?, architecture_decisions = ?, updated_at = ? WHERE id = ? AND owner_id = ?`,
    ).run(
      merged.projectName,
      merged.objective,
      packedSpecs,
      merged.decisions.join('\n'),
      now,
      projectId,
      ownerId,
    );
  } else {
    db.prepare(
      `INSERT INTO projects (id, owner_id, name, description, tech_specs, architecture_decisions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      projectId,
      ownerId,
      merged.projectName,
      merged.objective,
      packedSpecs,
      merged.decisions.join('\n'),
      now,
      now,
    );
  }

  return merged;
}

export function syncMemoryGraphForOwner(input: {
  ownerId: string;
  userName?: string;
  memoryNotes: MemoryNote[];
}): MemoryGraphView {
  const { ownerId, memoryNotes } = input;
  const userNodeId = stableNodeId(ownerId, 'user', ownerId);
  const now = new Date().toISOString();

  upsertGraphNode({
    id: userNodeId,
    label: input.userName?.trim() || 'User Workspace',
    nodeType: 'user',
    category: 'identity',
    summary: `Primary memory graph root for ${input.userName?.trim() || ownerId}`,
    ownerScope: ownerId,
    createdAt: now,
  });

  // Sort oldest -> newest so conflict keys trace supersedes edges accurately
  const orderedNotes = [...memoryNotes].sort(
    (a, b) => (Date.parse(a.updatedAt) || 0) - (Date.parse(b.updatedAt) || 0),
  );

  const latestByConflictKey = new Map<string, { nodeId: string; summary: string; updatedAt: string }>();
  const supersededList: Array<{ id: string; summary: string; supersededBy: string }> = [];
  const supersededNodeIds = new Map<string, string>();

  for (const note of orderedNotes) {
    const nodeId = `memnode-${note.id}`;
    const nodeType: KnowledgeGraphNode['nodeType'] =
      note.category === 'project'
        ? 'project'
        : note.category === 'goal'
          ? 'decision'
          : 'memory';

    upsertGraphNode({
      id: nodeId,
      label: note.content.slice(0, 64),
      nodeType,
      category: note.category,
      summary: note.content,
      ownerScope: ownerId,
      createdAt: note.createdAt || now,
    });

    upsertGraphEdge({
      id: `medge-${userNodeId}-${nodeId}`,
      source: userNodeId,
      target: nodeId,
      relation:
        note.category === 'preference'
          ? 'prefers'
          : note.category === 'project'
            ? 'works_on'
            : note.category === 'goal'
              ? 'aims_for'
              : 'remembers',
      ownerScope: ownerId,
    });

    const cKey = inferConflictKey(note.content);
    if (cKey) {
      const prev = latestByConflictKey.get(cKey);
      if (prev && prev.nodeId !== nodeId) {
        upsertGraphEdge({
          id: `medge-sup-${nodeId}-${prev.nodeId}`,
          source: nodeId,
          target: prev.nodeId,
          relation: 'supersedes',
          ownerScope: ownerId,
        });
        supersededNodeIds.set(prev.nodeId, nodeId);
        supersededList.push({
          id: prev.nodeId,
          summary: prev.summary,
          supersededBy: note.content,
        });
      }
      latestByConflictKey.set(cKey, {
        nodeId,
        summary: note.content,
        updatedAt: note.updatedAt,
      });
    }
  }

  // Sync SQL projects into project nodes + continuity objects
  const projects = listSqlProjects(ownerId);
  const projectContinuity = projects.map((p) => {
    const cont = extractProjectContinuityFromRecord(p);
    const projNodeId = `projnode-${p.id}`;
    upsertGraphNode({
      id: projNodeId,
      label: cont.projectName,
      nodeType: 'project',
      category: 'project_continuity',
      summary: `${cont.objective}${cont.stack.length ? ` · Stack: ${cont.stack.join(', ')}` : ''}`,
      ownerScope: ownerId,
      createdAt: p.createdAt,
    });
    upsertGraphEdge({
      id: `medge-${userNodeId}-${projNodeId}`,
      source: userNodeId,
      target: projNodeId,
      relation: 'owns_project',
      ownerScope: ownerId,
    });
    for (const dec of cont.decisions.slice(0, 6)) {
      const decId = stableNodeId(ownerId, 'decision', `${p.id}::${dec}`);
      upsertGraphNode({
        id: decId,
        label: dec.slice(0, 60),
        nodeType: 'decision',
        category: 'architecture',
        summary: dec,
        ownerScope: ownerId,
        createdAt: p.updatedAt,
      });
      upsertGraphEdge({
        id: `medge-${projNodeId}-${decId}`,
        source: projNodeId,
        target: decId,
        relation: 'decided',
        ownerScope: ownerId,
      });
    }
    return cont;
  });

  const stored = listStoredGraphForOwner(ownerId);
  const ownerOnlyNodes = stored.nodes
    .filter((n) => !supersededNodeIds.has(n.id) || n.id.startsWith('memnode-') || n.id.startsWith('projnode-') || n.id.startsWith('mnode-'))
    .map((n) => ({
      ...n,
      ...(supersededNodeIds.has(n.id)
        ? { outdated: true, supersededBy: supersededNodeIds.get(n.id) }
        : {}),
    }));

  return {
    nodes: ownerOnlyNodes.slice(0, 100),
    edges: stored.edges.slice(0, 180),
    activePreferences: Array.from(latestByConflictKey.entries()).map(([key, val]) => ({
      id: val.nodeId,
      key,
      summary: val.summary,
      updatedAt: val.updatedAt,
    })),
    supersededMemories: supersededList,
    projectContinuity,
    generatedAt: now,
  };
}

export function deleteGraphNodeForOwner(ownerId: string, nodeId: string): boolean {
  const db = getSqliteDb();
  const row = db
    .prepare('SELECT id FROM knowledge_nodes WHERE id = ? AND owner_scope = ?')
    .get(nodeId, ownerId) as { id: string } | undefined;
  if (!row) return false;
  db.prepare(
    'DELETE FROM knowledge_edges WHERE owner_scope = ? AND (source_id = ? OR target_id = ?)',
  ).run(ownerId, nodeId, nodeId);
  const info = db
    .prepare('DELETE FROM knowledge_nodes WHERE id = ? AND owner_scope = ?')
    .run(nodeId, ownerId);
  return Number(info.changes) > 0;
}

export function formatProjectContinuityContext(
  projects: ProjectContinuityState[],
  query: string,
): string {
  if (projects.length === 0) return '';
  const qLower = query.toLowerCase();
  const relevant = projects.filter((p) => {
    const tokens = p.projectName
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    return (
      qLower.includes(p.projectName.toLowerCase()) ||
      tokens.some((t) => qLower.includes(t)) ||
      /\b(continue|resume|our project|last time|pending tasks?|known bugs?|architecture)\b/i.test(
        qLower,
      )
    );
  });

  const selected = (relevant.length > 0 ? relevant : projects.slice(0, 1)).slice(0, 2);
  return selected
    .map((p) => {
      const parts = [
        `Project: ${p.projectName}`,
        p.objective ? `Objective: ${p.objective}` : '',
        p.stack.length ? `Stack: ${p.stack.join(', ')}` : '',
        p.components.length ? `Components: ${p.components.join(', ')}` : '',
        p.decisions.length ? `Decisions: ${p.decisions.slice(-4).join('; ')}` : '',
        p.pendingTasks.length ? `Pending tasks: ${p.pendingTasks.slice(0, 5).join('; ')}` : '',
        p.knownBugs.length ? `Known issues: ${p.knownBugs.slice(0, 4).join('; ')}` : '',
      ].filter(Boolean);
      return `- ${parts.join(' | ')}`;
    })
    .join('\n');
}

export const memoryGraphModule: VesperCoreModule = {
  id: 'vesper-memory-graph',
  name: 'Vesper Memory Graph & Project Continuity Engine',
  version: '2.0.0',
  category: 'memory',
  capabilities: [
    'connected_memory_nodes_edges',
    'superseded_memory_tracking',
    'project_continuity_recovery',
    'user_view_edit_delete_controls',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: 'Memory Graph and Project Continuity Engine operational.',
    checkedAt: new Date().toISOString(),
  }),
};
