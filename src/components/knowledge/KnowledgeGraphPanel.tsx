import { useMemo, useState } from 'react';
import type {
  KnowledgeGraphData,
  KnowledgeGraphNode,
  KnowledgeGraphNodeType,
} from '../../types/assistant';

interface KnowledgeGraphPanelProps {
  graph: KnowledgeGraphData | null;
  onOpenDocument?: (docId: string) => void;
}

const NODE_COLORS: Record<KnowledgeGraphNodeType, string> = {
  user: '#0f766e',
  topic: '#0284c7',
  document: '#0d9488',
  knowledge: '#059669',
  source: '#64748b',
  memory: '#7c3aed',
  project: '#2563eb',
  decision: '#4f46e5',
  conversation: '#6b7280',
  agent: '#94a3b8',
  task: '#94a3b8',
};

const NODE_LABELS: Record<KnowledgeGraphNodeType, string> = {
  user: 'Owner',
  topic: 'Topic',
  document: 'Document',
  knowledge: 'Verified Fact',
  source: 'Source',
  memory: 'Memory',
  project: 'Project',
  decision: 'Decision',
  conversation: 'Thread',
  agent: 'Legacy',
  task: 'Legacy',
};

export function KnowledgeGraphPanel({
  graph,
  onOpenDocument,
}: KnowledgeGraphPanelProps) {
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visibleNodes = useMemo(() => {
    const raw = (graph?.nodes || []).filter(
      (n) => n.nodeType !== 'agent' && n.nodeType !== 'task',
    );
    if (filterType === 'all') return raw;
    return raw.filter((n) => n.nodeType === filterType || n.nodeType === 'user');
  }, [graph, filterType]);

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const cx = 420;
    const cy = 240;
    const center = visibleNodes.find((n) => n.nodeType === 'user');
    if (center) map.set(center.id, { x: cx, y: cy });

    const ring1 = visibleNodes.filter((n) => n.nodeType === 'topic' || n.nodeType === 'project');
    const ring2 = visibleNodes.filter(
      (n) => n.nodeType !== 'user' && n.nodeType !== 'topic' && n.nodeType !== 'project',
    );

    ring1.forEach((n, i) => {
      const angle = (i / Math.max(1, ring1.length)) * Math.PI * 2 - Math.PI / 2;
      map.set(n.id, { x: cx + Math.cos(angle) * 120, y: cy + Math.sin(angle) * 95 });
    });

    ring2.forEach((n, i) => {
      const angle = (i / Math.max(1, ring2.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = 250 + (i % 2 === 0 ? 28 : -20);
      const ry = 175 + (i % 3 === 0 ? 18 : -10);
      map.set(n.id, { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
    });

    return map;
  }, [visibleNodes]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () =>
      (graph?.edges || []).filter(
        (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target),
      ),
    [graph, visibleNodeIds],
  );

  const selectedNode: KnowledgeGraphNode | null = useMemo(
    () => visibleNodes.find((n) => n.id === selectedId) || null,
    [visibleNodes, selectedId],
  );

  const filterOptions: Array<{ id: string; label: string }> = [
    { id: 'all', label: 'All Nodes' },
    { id: 'topic', label: 'Topics' },
    { id: 'document', label: 'Documents' },
    { id: 'knowledge', label: 'Facts' },
    { id: 'memory', label: 'Memories' },
    { id: 'project', label: 'Projects' },
    { id: 'source', label: 'Sources' },
  ];

  const isDocNode = selectedNode?.nodeType === 'document' && selectedNode.id.startsWith('doc:');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterType(opt.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                filterType === opt.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="font-mono text-xs text-zinc-500 tabular-nums">
          {visibleNodes.length} nodes · {visibleEdges.length} links
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <svg
            viewBox="0 0 840 480"
            className="h-[460px] w-full"
            role="img"
            aria-label="Interactive Knowledge Graph"
          >
            {visibleEdges.map((e) => {
              const p1 = positions.get(e.source);
              const p2 = positions.get(e.target);
              if (!p1 || !p2) return null;
              const isHighlighted =
                selectedId !== null && (e.source === selectedId || e.target === selectedId);
              return (
                <line
                  key={e.id}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={isHighlighted ? '#0f766e' : '#cbd5e1'}
                  strokeOpacity={selectedId && !isHighlighted ? 0.25 : 0.7}
                  strokeWidth={isHighlighted ? 2 : 1}
                />
              );
            })}
            {visibleNodes.map((n) => {
              const pos = positions.get(n.id);
              if (!pos) return null;
              const active = selectedId === n.id;
              const radius = n.nodeType === 'user' ? 16 : n.nodeType === 'topic' || n.nodeType === 'project' ? 11 : 8;
              return (
                <g
                  key={n.id}
                  transform={`translate(${pos.x},${pos.y})`}
                  onClick={() => setSelectedId(n.id)}
                  className="cursor-pointer"
                >
                  <circle
                    r={radius + (active ? 4 : 0)}
                    fill={NODE_COLORS[n.nodeType] || '#64748b'}
                    fillOpacity={active ? 1 : 0.88}
                    stroke={active ? '#111827' : '#ffffff'}
                    strokeWidth={active ? 2.5 : 1.5}
                  />
                  <text
                    y={radius + 13}
                    textAnchor="middle"
                    className="fill-zinc-700 text-[10px] font-medium dark:fill-zinc-300"
                  >
                    {n.label.length > 20 ? `${n.label.slice(0, 19)}…` : n.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <aside className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Node Inspector
          </div>
          {selectedNode ? (
            <div className="space-y-2.5 text-xs">
              <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                {NODE_LABELS[selectedNode.nodeType]} · {selectedNode.category}
              </div>
              <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                {selectedNode.label}
              </h3>
              <p className="leading-relaxed text-zinc-600 dark:text-zinc-300">
                {selectedNode.summary || 'Connected workspace concept.'}
              </p>
              {isDocNode && onOpenDocument && (
                <button
                  type="button"
                  onClick={() => onOpenDocument(selectedNode.id.replace(/^doc:/, ''))}
                  className="mt-2 w-full rounded-xl bg-teal-700 px-3 py-2 font-semibold text-white hover:bg-teal-800"
                >
                  Open Document
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Select any node in the graph to inspect its connections across your documents, topics, verified facts, memories, and projects.
            </p>
          )}
          <div className="border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {(['topic', 'document', 'knowledge', 'memory', 'project', 'source'] as KnowledgeGraphNodeType[]).map((t) => (
                <div key={t} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: NODE_COLORS[t] }}
                  />
                  <span>{NODE_LABELS[t]}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
