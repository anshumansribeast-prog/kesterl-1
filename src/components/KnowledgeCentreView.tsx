import { useCallback, useEffect, useMemo, useState } from 'react';
import { Network, Plus, RefreshCw } from 'lucide-react';
import type {
  CategorizedMemoryRecord,
  KnowledgeGraphData,
  KnowledgeGraphNode,
  StructuredMemoryType,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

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

export function KnowledgeCentreView({ authFetch }: KnowledgeCentreViewProps) {
  const [graph, setGraph] = useState<KnowledgeGraphData>({
    nodes: [],
    edges: [],
    generatedAt: '',
  });
  const [memories, setMemories] = useState<CategorizedMemoryRecord[]>([]);
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [selectedNode, setSelectedNode] = useState<KnowledgeGraphNode | null>(null);
  const [loading, setLoading] = useState(true);

  const [memContent, setMemContent] = useState('');
  const [memType, setMemType] = useState<StructuredMemoryType>('long_term');
  const [savingMem, setSavingMem] = useState(false);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/knowledge/graph');
      if (res.ok) {
        const data = await safeParseJsonResponse<{
          graph: KnowledgeGraphData;
          categorizedMemories: CategorizedMemoryRecord[];
          verifiedFactsCount: number;
        }>(res);
        setGraph(data.graph || { nodes: [], edges: [], generatedAt: '' });
        setMemories(data.categorizedMemories || []);
        setVerifiedCount(data.verifiedFactsCount || 0);
        if (data.graph?.nodes?.length && !selectedNode) {
          setSelectedNode(data.graph.nodes[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch, selectedNode]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memContent.trim() || savingMem) return;
    setSavingMem(true);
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
      if (res.ok) {
        setMemContent('');
        await loadGraph();
      }
    } finally {
      setSavingMem(false);
    }
  };

  // Compute deterministic clean circular-radial coordinates for live graph rendering
  const positionedNodes = useMemo(() => {
    const visible = graph.nodes.slice(0, 22);
    const center = visible.find((n) => n.nodeType === 'user') || visible[0];
    const others = visible.filter((n) => n.id !== center?.id);
    const positions = new Map<string, { x: number; y: number }>();

    if (center) {
      positions.set(center.id, { x: 440, y: 230 });
    }

    others.forEach((node, idx) => {
      const ring = idx % 2 === 0 ? 122 : 196;
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2;
      positions.set(node.id, {
        x: Math.round(440 + Math.cos(angle) * ring * 1.65),
        y: Math.round(230 + Math.sin(angle) * ring * 0.92),
      });
    });

    return { visible, positions };
  }, [graph.nodes]);

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Knowledge Centre &amp; Graph
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Live relational graph connecting users, projects, agents, tasks, verified facts ({verifiedCount}), and categorized memory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadGraph()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Graph</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
                <Network className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Interactive Knowledge Graph ({graph.nodes.length} nodes · {graph.edges.length} edges)</span>
              </span>
              <span>Click any node to inspect</span>
            </div>

            {loading ? (
              <div className="flex h-80 items-center justify-center text-xs text-zinc-500">
                Building Knowledge Graph...
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                <svg
                  viewBox="0 0 880 460"
                  data-testid="knowledge-graph-svg"
                  className="h-80 w-full select-none"
                >
                  {graph.edges.map((edge) => {
                    const src = positionedNodes.positions.get(edge.source);
                    const tgt = positionedNodes.positions.get(edge.target);
                    if (!src || !tgt) return null;
                    return (
                      <line
                        key={edge.id}
                        x1={src.x}
                        y1={src.y}
                        x2={tgt.x}
                        y2={tgt.y}
                        stroke="currentColor"
                        className="text-zinc-300 dark:text-zinc-700"
                        strokeWidth={1.2}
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
                        <circle
                          r={isSelected ? 15 : 11}
                          fill={fill}
                          stroke={isSelected ? '#ffffff' : 'none'}
                          strokeWidth={2}
                        />
                        <text
                          y={24}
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

          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Selected Graph Entity
              </h2>
              {selectedNode ? (
                <div className="mt-3 space-y-2 text-xs">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {selectedNode.label}
                  </div>
                  <div className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                    {selectedNode.nodeType} · {selectedNode.category}
                  </div>
                  <p className="leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {selectedNode.summary}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-zinc-500">
                  Select a node in the graph to inspect details and relationships.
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
                <option value="project">Project & Architecture Spec</option>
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
                  <span>{new Date(mem.updatedAt).toLocaleDateString()}</span>
                </div>
                <p className="mt-1.5 text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {mem.content}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
