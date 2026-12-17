import { useCallback, useEffect, useMemo, useState } from 'react';
import { Network, Plus, RefreshCw } from 'lucide-react';
import type {
  CategorizedMemoryRecord,
  KnowledgeGraphData,
  KnowledgeGraphNode,
  StructuredMemoryType,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import { KnowledgeCorePanel } from './KnowledgeCorePanel';

interface KnowledgeCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const NODE_COLORS: Record<KnowledgeGraphNode['nodeType'], string> = {
  user: '#0f766e',
  project: '#0369a1',
  agent: '#4338ca',
  task: '#b45309',
  memory: '#7c3aed',
  knowledge: '#047857',
  decision: '#be123c',
  source: '#334155',
  conversation: '#0e7490',
};

const NODE_FILTERS: Array<{ id: 'all' | KnowledgeGraphNode['nodeType']; label: string }> = [
  { id: 'all', label: 'All Nodes' },
  { id: 'project', label: 'Projects' },
  { id: 'agent', label: 'Agents' },
  { id: 'memory', label: 'Memory' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'conversation', label: 'Chats' },
];

export function KnowledgeCentreView({ authFetch }: KnowledgeCentreViewProps) {
  const [graph, setGraph] = useState<KnowledgeGraphData>({
    nodes: [],
    edges: [],
    generatedAt: '',
  });
  const [memories, setMemories] = useState<CategorizedMemoryRecord[]>([]);
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [selectedNode, setSelectedNode] = useState<KnowledgeGraphNode | null>(null);
  const [nodeFilter, setNodeFilter] = useState<'all' | KnowledgeGraphNode['nodeType']>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [memContent, setMemContent] = useState('');
  const [memType, setMemType] = useState<StructuredMemoryType>('long_term');
  const [savingMem, setSavingMem] = useState(false);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/knowledge/graph');
      const data = await safeParseJsonResponse<{
        graph?: KnowledgeGraphData;
        categorizedMemories?: CategorizedMemoryRecord[];
        verifiedFactsCount?: number;
        error?: string;
      }>(res, 'Failed to load Knowledge Graph.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load Knowledge Graph.');
      }
      const nextGraph = data.graph || { nodes: [], edges: [], generatedAt: '' };
      setGraph(nextGraph);
      setMemories(data.categorizedMemories || []);
      setVerifiedCount(data.verifiedFactsCount || 0);
      setSelectedNode((prev) => {
        if (!nextGraph.nodes.length) return null;
        if (prev) {
          const updated = nextGraph.nodes.find((n) => n.id === prev.id);
          if (updated) return updated;
        }
        return nextGraph.nodes[0];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Knowledge Graph.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memContent.trim() || savingMem) return;
    setSavingMem(true);
    setError(null);
    try {
      const res = await authFetch('/api/memories/categorized', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: memContent.trim(),
          memoryType: memType,
          tags: [memType],
        }),
      });
      const data = await safeParseJsonResponse<{ error?: string }>(
        res,
        'Failed to save categorized memory.',
      );
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save categorized memory.');
      }
      setMemContent('');
      await loadGraph();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save memory.');
    } finally {
      setSavingMem(false);
    }
  };

  // Compute deterministic circular-radial coordinates preserving user anchor when filtered
  const positionedNodes = useMemo(() => {
    const filteredList =
      nodeFilter === 'all'
        ? graph.nodes
        : graph.nodes.filter((n) => n.nodeType === 'user' || n.nodeType === nodeFilter);
    const visible = filteredList.slice(0, 24);
    const center = visible.find((n) => n.nodeType === 'user') || visible[0];
    const others = visible.filter((n) => n.id !== center?.id);
    const positions = new Map<string, { x: number; y: number }>();

    if (center) {
      positions.set(center.id, { x: 440, y: 230 });
    }

    others.forEach((node, idx) => {
      const ring = idx % 2 === 0 ? 124 : 196;
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
      positions.set(node.id, {
        x: Math.round(440 + Math.cos(angle) * ring * 1.65),
        y: Math.round(230 + Math.sin(angle) * ring * 0.92),
      });
    });

    return { visible, positions };
  }, [graph.nodes, nodeFilter]);

  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    return graph.edges
      .filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id)
      .map((edge) => {
        const peerId = edge.source === selectedNode.id ? edge.target : edge.source;
        const peer = nodeMap.get(peerId) ?? null;
        return { edge, peer };
      })
      .filter((entry) => entry.peer !== null)
      .slice(0, 8);
  }, [graph.edges, graph.nodes, selectedNode]);

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Knowledge Centre &amp; Graph
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Live relational graph connecting users, projects, agents, verified facts (
              <span className="tabular-nums font-medium">{verifiedCount}</span>), and categorized memory.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadGraph()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Graph</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-8 flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
                <Network className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span className="tabular-nums">
                  Graph View ({positionedNodes.visible.length} shown · {graph.edges.length} links)
                </span>
              </span>
              <span>Click any node to inspect links</span>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {NODE_FILTERS.map((f) => {
                const active = nodeFilter === f.id;
                const dotColor = f.id === 'all' ? undefined : NODE_COLORS[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNodeFilter(f.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {dotColor && (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div className="flex flex-1 min-h-80 items-center justify-center text-xs text-zinc-500">
                Building Knowledge Graph...
              </div>
            ) : positionedNodes.visible.length === 0 ? (
              <div className="flex flex-1 min-h-80 items-center justify-center rounded-xl border border-zinc-100 bg-zinc-50 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                No graph nodes match this filter yet.
              </div>
            ) : (
              <div className="flex-1 overflow-hidden rounded-xl border border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                <svg
                  viewBox="0 0 880 460"
                  data-testid="knowledge-graph-svg"
                  className="h-full min-h-80 w-full select-none"
                >
                  {graph.edges.map((edge) => {
                    const src = positionedNodes.positions.get(edge.source);
                    const tgt = positionedNodes.positions.get(edge.target);
                    if (!src || !tgt) return null;
                    const touchesSelected =
                      selectedNode &&
                      (edge.source === selectedNode.id || edge.target === selectedNode.id);
                    return (
                      <line
                        key={edge.id}
                        x1={src.x}
                        y1={src.y}
                        x2={tgt.x}
                        y2={tgt.y}
                        stroke={touchesSelected ? '#0f766e' : 'currentColor'}
                        className={
                          touchesSelected
                            ? 'opacity-90'
                            : selectedNode
                              ? 'text-zinc-300 opacity-35 dark:text-zinc-700'
                              : 'text-zinc-300 dark:text-zinc-700'
                        }
                        strokeWidth={touchesSelected ? 2 : 1.15}
                      />
                    );
                  })}

                  {positionedNodes.visible.map((node) => {
                    const pos = positionedNodes.positions.get(node.id);
                    if (!pos) return null;
                    const isSelected = selectedNode?.id === node.id;
                    const fill = NODE_COLORS[node.nodeType] || '#0f766e';
                    const shortLabel =
                      node.label.length > 16
                        ? `${node.label.slice(0, 15)}…`
                        : node.label;
                    return (
                      <g
                        key={node.id}
                        transform={`translate(${pos.x}, ${pos.y})`}
                        onClick={() => setSelectedNode(node)}
                        className="cursor-pointer"
                      >
                        <title>{node.label}</title>
                        {isSelected && (
                          <circle
                            r={21}
                            fill="none"
                            stroke="#0f766e"
                            strokeWidth={2}
                            strokeDasharray="3 2"
                          />
                        )}
                        <circle
                          r={isSelected ? 15 : 11}
                          fill={fill}
                          stroke={isSelected ? '#ffffff' : 'none'}
                          strokeWidth={2}
                        />
                        <text
                          y={26}
                          textAnchor="middle"
                          className="fill-zinc-700 text-[10px] font-medium dark:fill-zinc-300"
                        >
                          {shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between gap-4">
            <div className="flex-1 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Selected Graph Entity
              </h2>
              {selectedNode ? (
                <div className="mt-3 space-y-3 text-xs">
                  <div>
                    <div className="font-semibold text-zinc-950 dark:text-zinc-50">
                      {selectedNode.label}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-teal-700 dark:text-teal-400">
                      {selectedNode.nodeType} · {selectedNode.category}
                    </div>
                  </div>
                  <p className="leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {selectedNode.summary}
                  </p>

                  {connectedEdges.length > 0 && (
                    <div className="border-t border-zinc-100 pt-3 dark:border-zinc-800">
                      <div className="mb-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                        Connected Links ({connectedEdges.length})
                      </div>
                      <ul className="space-y-1">
                        {connectedEdges.map(({ edge, peer }) =>
                          peer ? (
                            <li key={edge.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedNode(peer)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                                  {peer.label}
                                </span>
                                <span className="shrink-0 font-mono text-zinc-500">
                                  {edge.relation}
                                </span>
                              </button>
                            </li>
                          ) : null,
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-zinc-500">
                  Select any node in the graph to inspect entity details and relationships.
                </p>
              )}
            </div>

            <form
              onSubmit={handleSaveMemory}
              className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Store Categorized Memory
              </h2>
              <select
                value={memType}
                onChange={(e) => setMemType(e.target.value as StructuredMemoryType)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="long_term">Long-Term Memory</option>
                <option value="project">Project &amp; Architecture Spec</option>
                <option value="user">User Preference / Identity</option>
                <option value="knowledge">Verified Knowledge Memory</option>
                <option value="agent">Agent Context Memory</option>
              </select>
              <textarea
                rows={3}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="e.g. Project Atlas uses PostgreSQL with pgvector and read replicas..."
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={savingMem || !memContent.trim()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{savingMem ? 'Saving...' : 'Save Categorized Memory'}</span>
              </button>
            </form>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Categorized Memory Store ({memories.length})
          </h2>
          {memories.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              No categorized memory records yet. Save an architectural decision, user preference, or fact above to link it into the graph.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {memories.slice(0, 12).map((mem) => (
                <div
                  key={mem.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {mem.memoryType}
                    </span>
                    <span className="tabular-nums">
                      {new Date(mem.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1.5 text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    {mem.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <KnowledgeCorePanel authFetch={authFetch} isAdmin />
      </div>
    </div>
  );
}
