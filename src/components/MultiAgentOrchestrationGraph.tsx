import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  ORCHESTRATION_EDGES,
  ORCHESTRATION_NODES,
  SIMULATION_SCENARIOS,
  getConnectedEdgesForNode,
  getNodeById,
  type OrchestrationMode,
  type OrchestrationNode,
  type SimulationScenario,
} from '../utils/orchestrationTopology';

interface MultiAgentOrchestrationGraphProps {
  darkMode?: boolean;
  compact?: boolean;
  trainingFactsCount?: number;
  totalRagDocs?: number;
  isTrainingActive?: boolean;
  onExploreAgents?: () => void;
}

export function MultiAgentOrchestrationGraph({
  darkMode = false,
  compact = false,
  trainingFactsCount = 61,
  totalRagDocs = 47,
  isTrainingActive = true,
  onExploreAgents,
}: MultiAgentOrchestrationGraphProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('kestrel-core');
  const [mode, setMode] = useState<OrchestrationMode>('hybrid');
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [simStep, setSimStep] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  const selectedNode = getNodeById(selectedNodeId) || ORCHESTRATION_NODES[0];
  const activeScenario = activeScenarioId
    ? SIMULATION_SCENARIOS.find((s) => s.id === activeScenarioId)
    : null;

  // Connected edges for the currently inspected node
  const activeEdges = selectedNodeId
    ? getConnectedEdgesForNode(selectedNodeId).map((e) => e.id)
    : [];

  // Step simulation ticker
  useEffect(() => {
    if (!isSimulating || !activeScenario) return;
    const timer = setInterval(() => {
      setSimStep((prev) => {
        if (prev >= activeScenario.steps.length) {
          setIsSimulating(false);
          return prev;
        }
        const nextStep = prev + 1;
        const currentStepObj = activeScenario.steps[nextStep - 1];
        if (currentStepObj) {
          setSelectedNodeId(currentStepObj.nodeId);
        }
        return nextStep;
      });
    }, 1200);

    return () => clearInterval(timer);
  }, [isSimulating, activeScenario]);

  const handleStartSimulation = (scenario: SimulationScenario) => {
    setActiveScenarioId(scenario.id);
    setSimStep(1);
    setIsSimulating(true);
    const firstStep = scenario.steps[0];
    if (firstStep) {
      setSelectedNodeId(firstStep.nodeId);
    }
  };

  const handleResetSimulation = () => {
    setIsSimulating(false);
    setActiveScenarioId(null);
    setSimStep(0);
    setSelectedNodeId('kestrel-core');
  };

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/95 shadow-lg backdrop-blur-md transition-all dark:border-zinc-800/90 dark:bg-[#0c1214]/95 ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      }`}
    >
      {/* Header bar: Title, Topology Mode selector, and Live Training Pulse */}
      <div className="flex flex-col gap-4 border-b border-zinc-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-teal-500 animate-pulse" />
            <h3 className="font-display text-base font-bold tracking-tight text-zinc-950 sm:text-lg dark:text-zinc-50">
              Kestrel Multi-Agent Orchestration Graph
            </h3>
            <span className="font-mono text-[11px] font-medium text-teal-700 dark:text-teal-400">
              v2.4
            </span>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-xl">
            Autonomous multi-agent DAG engine coordinating 28 specialists, dynamic domain
            classification, and verified SQLite vector retrieval.
          </p>
        </div>

        {/* Mode & Live status controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Orchestration execution mode"
            className="inline-flex rounded-lg border border-zinc-200/90 bg-zinc-100/80 p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/80"
          >
            {(
              [
                { id: 'hybrid', label: 'Autonomous Hybrid' },
                { id: 'parallel_dag', label: 'Parallel DAG' },
                { id: 'sequential', label: 'Sequential' },
              ] as const
            ).map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMode(m.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                    active
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Autonomous Training Loop Status */}
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
            <span>
              {isTrainingActive ? 'Training Loop Active' : 'Knowledge Store Synced'} (
              {trainingFactsCount} Facts)
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Simulation Preset Row */}
      <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            Simulate Flow:
          </span>
          {SIMULATION_SCENARIOS.map((sc) => {
            const isSelected = activeScenarioId === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleStartSimulation(sc)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition-all ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50 text-teal-900 shadow-2xs dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                    : 'border-zinc-200/80 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <Play className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                <span>{sc.tag}</span>
              </button>
            );
          })}
        </div>

        {activeScenario && (
          <button
            type="button"
            onClick={handleResetSimulation}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Simulation</span>
          </button>
        )}
      </div>

      {/* Main Interactive Topology Visual Canvas (SVG) */}
      <div className="relative my-2 w-full overflow-hidden rounded-xl border border-zinc-200/90 bg-stone-50/70 p-2 dark:border-zinc-800/80 dark:bg-[#070b0c]">
        {/* Subtle background ambient mesh */}
        <div
          className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 50%, rgba(20, 184, 166, 0.15) 0%, transparent 65%)',
          }}
        />

        <svg
          viewBox="0 0 800 460"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Interactive Multi-Agent Orchestration Diagram"
        >
          <defs>
            {/* Linear gradients for signal paths */}
            <linearGradient id="edge-grad-teal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f766e" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="edge-grad-muted" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#71717a" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#71717a" stopOpacity="0.2" />
            </linearGradient>

            {/* Glowing filter for active nodes */}
            <filter id="core-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* SVG Edges connecting nodes */}
          <g className="edges">
            {ORCHESTRATION_EDGES.map((edge) => {
              const src = getNodeById(edge.source);
              const tgt = getNodeById(edge.target);
              if (!src || !tgt) return null;

              const isScenarioActive =
                activeScenario?.activeEdgeIds.includes(edge.id) ?? false;
              const isNodeSelected = activeEdges.includes(edge.id);
              const isHighlight = isScenarioActive || isNodeSelected;

              // Curving bezier path calculation
              const dx = tgt.x - src.x;
              const dy = tgt.y - src.y;
              const cx1 = src.x + dx * 0.35;
              const cy1 = src.y + dy * 0.1;
              const cx2 = src.x + dx * 0.65;
              const cy2 = src.y + dy * 0.9;
              const pathD = `M ${src.x} ${src.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tgt.x} ${tgt.y}`;

              return (
                <g key={edge.id} className="transition-all duration-300">
                  {/* Background path line */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={
                      isHighlight
                        ? '#0d9488'
                        : darkMode
                          ? '#27272a'
                          : '#e4e4e7'
                    }
                    strokeWidth={isHighlight ? 2.8 : 1.4}
                    strokeLinecap="round"
                    className="transition-colors duration-300"
                  />

                  {/* Pulsating animated dash signal when highlighted */}
                  {isHighlight && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#2dd4bf"
                      strokeWidth={2.4}
                      strokeDasharray="6 8"
                      strokeLinecap="round"
                      className="animate-kestrel-stream"
                    />
                  )}
                </g>
              );
            })}
          </g>

          {/* SVG Nodes */}
          <g className="nodes">
            {ORCHESTRATION_NODES.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const isScenarioActive =
                activeScenario?.activeNodeIds.includes(node.id) ?? false;
              const isCurrentSimStep =
                activeScenario &&
                simStep > 0 &&
                activeScenario.steps[simStep - 1]?.nodeId === node.id;
              const isCore = node.id === 'kestrel-core';

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedNodeId(node.id)}
                  className="cursor-pointer transition-transform duration-200 hover:scale-105"
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${node.label}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedNodeId(node.id);
                    }
                  }}
                >
                  {/* Outer aura for central core or active node */}
                  {isCore && (
                    <circle
                      r={42}
                      className="fill-teal-500/10 stroke-teal-500/20 animate-pulse"
                      strokeWidth={1.5}
                    />
                  )}

                  {isCurrentSimStep && (
                    <circle
                      r={36}
                      className="fill-cyan-500/20 stroke-cyan-400 animate-ping"
                      strokeWidth={1.8}
                    />
                  )}

                  {/* Node base circle */}
                  <circle
                    r={isCore ? 32 : 24}
                    className={`transition-all duration-200 ${
                      isSelected || isCurrentSimStep
                        ? 'fill-teal-700 stroke-teal-300 shadow-lg'
                        : isScenarioActive
                          ? 'fill-teal-900/90 stroke-teal-500'
                          : isCore
                            ? 'fill-teal-800 stroke-teal-400'
                            : darkMode
                              ? 'fill-[#121a1c] stroke-zinc-700 hover:stroke-teal-500'
                              : 'fill-white stroke-zinc-300 hover:stroke-teal-600'
                    }`}
                    strokeWidth={isSelected || isCurrentSimStep ? 2.8 : 1.6}
                  />

                  {/* Node internal glyph or code badge */}
                  <text
                    textAnchor="middle"
                    dy=".35em"
                    className={`font-mono text-[10px] font-bold pointer-events-none ${
                      isSelected || isCurrentSimStep || isCore
                        ? 'fill-white'
                        : darkMode
                          ? 'fill-zinc-300'
                          : 'fill-zinc-800'
                    }`}
                  >
                    {node.code.split('-')[0]}
                  </text>

                  {/* Node label rendered with halo for high legibility */}
                  <text
                    textAnchor="middle"
                    y={isCore ? -46 : 38}
                    paintOrder="stroke fill"
                    stroke={darkMode ? '#080c0d' : '#f8faf9'}
                    strokeWidth={4}
                    strokeLinejoin="round"
                    className={`font-sans text-[11px] font-semibold tracking-tight pointer-events-none ${
                      isSelected || isCurrentSimStep
                        ? 'fill-teal-600 dark:fill-teal-300 font-bold'
                        : darkMode
                          ? 'fill-zinc-200'
                          : 'fill-zinc-800'
                    }`}
                  >
                    {node.label}
                  </text>

                  <text
                    textAnchor="middle"
                    y={isCore ? -34 : 50}
                    paintOrder="stroke fill"
                    stroke={darkMode ? '#080c0d' : '#f8faf9'}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    className="font-mono text-[9px] fill-zinc-500 dark:fill-zinc-400 pointer-events-none"
                  >
                    {node.sublabel}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Live Simulation Step Banner (when running) */}
      {activeScenario && simStep > 0 && (
        <div className="my-2 flex flex-col gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 p-3 text-xs dark:border-teal-400/30 dark:bg-teal-950/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-teal-900 dark:text-teal-200">
              <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>
                Simulating Scenario: {activeScenario.title} (Step {simStep} of{' '}
                {activeScenario.steps.length})
              </span>
            </div>
            <span className="font-mono text-[11px] text-teal-700 dark:text-teal-300">
              {isSimulating ? 'Processing...' : 'Completed'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
            <div className="sm:col-span-8 space-y-0.5">
              <div className="font-medium text-zinc-900 dark:text-zinc-100">
                {activeScenario.steps[simStep - 1]?.action}:{' '}
                <span className="font-normal text-zinc-600 dark:text-zinc-300">
                  {activeScenario.steps[simStep - 1]?.detail}
                </span>
              </div>
            </div>
            <div className="sm:col-span-4 flex items-center justify-end gap-1.5">
              {activeScenario.steps.map((s) => {
                const isPast = s.step <= simStep;
                const isCurrent = s.step === simStep;
                return (
                  <span
                    key={s.step}
                    className={`h-2 flex-1 rounded-full transition-all ${
                      isCurrent
                        ? 'bg-teal-500 ring-2 ring-teal-400/40'
                        : isPast
                          ? 'bg-teal-700 dark:bg-teal-500'
                          : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Selected Node Detailed Inspector Card */}
      <div className="mt-2 rounded-xl border border-zinc-200/90 bg-zinc-50/80 p-4 dark:border-zinc-800/90 dark:bg-zinc-950/70">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="shrink-0 font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                {selectedNode.code}
              </span>
              <span className="h-1 w-1 shrink-0 rounded-full bg-zinc-400" />
              <h4 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                {selectedNode.label}
              </h4>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                ({selectedNode.specialisation})
              </span>
            </div>
            <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
              {selectedNode.description}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 font-mono text-[11px]">
            <div className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              SLA: &lt;{selectedNode.latencyBudgetMs}ms
            </div>
            <div className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              Tier: {selectedNode.modelTier.replace('_', '-')}
            </div>
          </div>
        </div>

        {/* Capabilities & Permissions Row */}
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-zinc-200/70 pt-3 sm:grid-cols-2 dark:border-zinc-800/70">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Core Capabilities
            </div>
            <ul className="mt-1 space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
              {selectedNode.capabilities.map((c, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Permissions &amp; Example Execution
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {selectedNode.permissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  {perm}
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-xs italic text-zinc-600 dark:text-zinc-400">
              "{selectedNode.exampleTask}"
            </p>
          </div>
        </div>

        {/* Action footer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5 text-xs dark:border-zinc-800/70">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Click any node on the graph to inspect its role, permissions, and live connection paths.
          </span>
          {onExploreAgents && (
            <button
              type="button"
              onClick={onExploreAgents}
              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              <span>View All 28 Specialist Agents</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
