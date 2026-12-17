import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Eye,
  FileCode,
  FileText,
  Layers,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import type {
  AgentInstance,
  OrchestratedAgentSummary,
  OrchestratorTask,
  VerifiedFact,
  WebsiteArtifact,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface AgentInspectorPaneProps {
  authFetch?: (input: string, init?: RequestInit) => Promise<Response>;
  recentSummonedAgents?: OrchestratedAgentSummary[];
  artifacts?: WebsiteArtifact[];
  verifiedFacts: VerifiedFact[];
  onClose: () => void;
  onSendMessageToChat: (prompt: string) => void;
  onPreviewArtifact?: (artifact: WebsiteArtifact) => void;
}

export function AgentInspectorPane({
  authFetch,
  recentSummonedAgents = [],
  artifacts = [],
  verifiedFacts = [],
  onClose,
  onSendMessageToChat,
  onPreviewArtifact,
}: AgentInspectorPaneProps) {
  const [tab, setTab] = useState<'agents' | 'tasks' | 'files'>('agents');
  const [liveInstances, setLiveInstances] = useState<AgentInstance[]>([]);
  const [liveTasks, setLiveTasks] = useState<OrchestratorTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [commandText, setCommandText] = useState('');

  const loadData = useCallback(async () => {
    if (!authFetch) return;
    setLoading(true);
    try {
      const [agentRes, taskRes] = await Promise.all([
        authFetch('/api/agents').catch(() => null),
        authFetch('/api/tasks').catch(() => null),
      ]);

      if (agentRes?.ok) {
        const agentData = await safeParseJsonResponse<{ instances?: AgentInstance[] }>(agentRes);
        if (Array.isArray(agentData.instances)) {
          setLiveInstances(agentData.instances);
        }
      }

      if (taskRes?.ok) {
        const taskData = await safeParseJsonResponse<{ tasks?: OrchestratorTask[] }>(taskRes);
        if (Array.isArray(taskData.tasks)) {
          setLiveTasks(taskData.tasks);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSendCommand = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendMessageToChat(trimmed);
    setCommandText('');
  };

  const QUICK_COMMANDS = [
    'Do my work right now and report results',
    'Summon math & algebra tutor agent',
    'Summarize all completed tasks and deliverables',
    'Audit active code and files for errors',
  ];

  return (
    <section
      aria-label="Agent Workspace and File Inspector"
      className="flex h-full w-full flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:w-[48%]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-700 text-xs font-bold text-white shadow-xs">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Agent Workspace & File Inspector
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Half-panel side inspector · Direct agent commands & file viewer
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadData()}
            aria-label="Refresh agent state"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-200 px-4 py-2 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40">
        <div className="flex items-center rounded-lg bg-zinc-200/60 p-0.5 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setTab('agents')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'agents'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Active Agents ({recentSummonedAgents.length > 0 ? recentSummonedAgents.length : liveInstances.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'tasks'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Tasks & Work ({liveTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('files')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'files'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Files & Data ({artifacts.length + verifiedFacts.length})
          </button>
        </div>
      </div>

      {/* Body Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-zinc-50 dark:bg-zinc-950">
        {/* Tab 1: Agents */}
        {tab === 'agents' && (
          <div className="space-y-3">
            {recentSummonedAgents.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Summoned in Current Turn ({recentSummonedAgents.length})</span>
                </div>
                {recentSummonedAgents.map((agent) => (
                  <article
                    key={agent.instanceId}
                    className="rounded-xl border border-teal-600/30 bg-white p-3.5 shadow-xs dark:border-teal-500/30 dark:bg-zinc-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {agent.name}
                      </span>
                      <span className="rounded-md bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-teal-700 dark:bg-teal-950/80 dark:text-teal-300">
                        {agent.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {agent.summary || `Specialist ${agent.role} active.`}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                      <span>Model: {agent.modelUsed}</span>
                      {agent.toolsUsed.length > 0 && <span>Tools: {agent.toolsUsed.join(', ')}</span>}
                      <span className="font-mono tabular-nums">{agent.durationMs}ms</span>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Workspace Agent Registry Instances ({liveInstances.length})
              </div>
              {liveInstances.length === 0 && recentSummonedAgents.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                  No specialist agents running yet. Click a quick command below or type &ldquo;summon database engineer&rdquo; in chat.
                </div>
              ) : (
                liveInstances.map((inst) => (
                  <article
                    key={inst.id}
                    className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {inst.agentName} ({inst.role})
                      </span>
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase ${
                          inst.status === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : inst.status === 'failed'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {inst.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">
                      {inst.outputSummary || inst.taskDescription}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span>Model: {inst.modelId}</span>
                      <span className="font-mono tabular-nums">{inst.durationMs ?? 0}ms</span>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Tasks */}
        {tab === 'tasks' && (
          <div className="space-y-3">
            {liveTasks.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                No active orchestrator tasks currently logged. Multi-agent workflows will log parallel milestones here.
              </div>
            ) : (
              liveTasks.map((task) => (
                <article
                  key={task.id}
                  className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {task.title}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {task.priority.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                    {task.description}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                    <span>Assigned: {task.assignedAgentName}</span>
                    <span className="capitalize">{task.status}</span>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* Tab 3: Files & Data */}
        {tab === 'files' && (
          <div className="space-y-3">
            {artifacts.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Generated Web & Code Artifacts ({artifacts.length})
                </div>
                {artifacts.map((art) => (
                  <div
                    key={art.id}
                    className="flex items-center justify-between rounded-xl border border-teal-600/30 bg-teal-50/50 p-3 dark:border-teal-500/30 dark:bg-teal-950/30"
                  >
                    <div className="flex items-center gap-2">
                      <FileCode className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                      <div>
                        <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                          {art.title}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          {new Date(art.createdAt).toLocaleTimeString()} · HTML5 Application
                        </div>
                      </div>
                    </div>
                    {onPreviewArtifact && (
                      <button
                        type="button"
                        onClick={() => onPreviewArtifact(art)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-600"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Preview</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Verified Knowledge Database Records ({verifiedFacts.length})
              </div>
              {verifiedFacts.slice(0, 20).map((fact) => (
                <div
                  key={fact.id}
                  className="rounded-xl border border-zinc-200 bg-white p-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                      {fact.topic}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {fact.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300 line-clamp-3">
                    {fact.summary}
                  </p>
                  {fact.sourceUrls?.[0] && (
                    <div className="mt-1.5 text-[11px] text-teal-700 dark:text-teal-400 truncate">
                      Source: {fact.sourceUrls[0]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Commands */}
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900 space-y-2">
          <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            Quick Actions & Agent Directives
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => handleSendCommand(cmd)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-teal-600/40 hover:text-teal-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-teal-500/40"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>

        {/* Direct Agent Command Input */}
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <label className="mb-1.5 block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Direct Agent Command Bar
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSendCommand(commandText);
                }
              }}
              placeholder="e.g. Do this my work right now and give all files..."
              className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              disabled={!commandText.trim()}
              onClick={() => handleSendCommand(commandText)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Instruct</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
