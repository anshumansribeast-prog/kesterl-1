import { useCallback, useEffect, useState } from 'react';
import { Bot, Play, Plus, RefreshCw, Search } from 'lucide-react';
import type {
  AgentCategory,
  AgentDefinition,
  AgentInstance,
  UserSubscription,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface AgentCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onOpenChatWithResult?: () => void;
}

const CATEGORIES: Array<'All' | AgentCategory> = [
  'All',
  'Leadership & Management',
  'Software Development',
  'Research & Intelligence',
  'Creative & Communication',
  'Intelligence & Learning',
];

export function AgentCentreView({ authFetch }: AgentCentreViewProps) {
  const [registry, setRegistry] = useState<AgentDefinition[]>([]);
  const [instances, setInstances] = useState<AgentInstance[]>([]);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'All' | AgentCategory>('All');
  const [search, setSearch] = useState('');
  const [summonPrompt, setSummonPrompt] = useState('');
  const [summoningId, setSummoningId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showRegister, setShowRegister] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newCategory, setNewCategory] = useState<AgentCategory>('Software Development');
  const [newSpec, setNewSpec] = useState('');

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/agents');
      const data = await safeParseJsonResponse<{
        registry: AgentDefinition[];
        instances: AgentInstance[];
        subscription: UserSubscription;
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Failed to load agents.');
      setRegistry(data.registry || []);
      setInstances(data.instances || []);
      setSubscription(data.subscription || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Agent Centre.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const handleSummon = async (agentId: string, agentName: string) => {
    setSummoningId(agentId);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await authFetch('/api/agents/summon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentIds: [agentId],
          taskDescription:
            summonPrompt.trim() ||
            `Direct specialist summons for ${agentName}`,
        }),
      });
      const data = await safeParseJsonResponse<{
        instances?: AgentInstance[];
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Summon failed.');
      if (data.instances) setInstances(data.instances);
      setStatusMessage(`${agentName} completed specialist assignment and logged results.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to summon agent.');
    } finally {
      setSummoningId(null);
    }
  };

  const handleRegisterCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/agents/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          role: newRole.trim(),
          category: newCategory,
          specialisation: newSpec.trim(),
          description: newSpec.trim(),
        }),
      });
      const data = await safeParseJsonResponse<{
        registry?: AgentDefinition[];
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Could not register custom agent.');
      if (data.registry) setRegistry(data.registry);
      setNewName('');
      setNewRole('');
      setNewSpec('');
      setShowRegister(false);
      setStatusMessage('Registered new specialist agent in Kestrel’s orchestrator registry.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Agent registration failed.');
    }
  };

  const filteredAgents = registry.filter((agent) => {
    const matchesCat = category === 'All' || agent.category === category;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      agent.name.toLowerCase().includes(q) ||
      agent.role.toLowerCase().includes(q) ||
      agent.specialisation.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Agent Centre
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {registry.length} registered specialist roles · Plan concurrency cap:{' '}
              <span className="font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {subscription?.maxConcurrentAgents ?? 2} parallel agents ({subscription?.planName ?? 'Free'})
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRegister((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-600 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Register Specialist</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAgents()}
              aria-label="Refresh agent registry"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {showRegister && (
          <form
            onSubmit={handleRegisterCustom}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200 bg-white p-5 sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Agent Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Kubernetes SRE Agent"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Role Title
              </label>
              <input
                type="text"
                required
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder="e.g. Site Reliability Engineer"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as AgentCategory)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Specialisation
              </label>
              <input
                type="text"
                required
                value={newSpec}
                onChange={(e) => setNewSpec(e.target.value)}
                placeholder="Containers, Helm charts & incident triage"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-600"
              >
                Add Agent to Registry
              </button>
            </div>
          </form>
        )}

        {statusMessage && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            {statusMessage}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Recent Summoned Instances from SQLite */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
              Recent Specialist Executions ({instances.length})
            </h2>
          </div>
          {instances.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              No specialist agents summoned yet in this workspace. Summon any agent below or ask
              Kestrel in chat (e.g. &ldquo;Kestrel, summon the database engineer&rdquo;).
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Agent</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Task & Output</th>
                    <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {instances.slice(0, 10).map((inst) => (
                    <tr key={inst.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {inst.agentName}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            inst.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : inst.status === 'failed'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {inst.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300 max-w-md truncate">
                        {inst.outputSummary || inst.taskDescription}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-zinc-500 tabular-nums dark:text-zinc-400 whitespace-nowrap">
                        {inst.durationMs ?? 0}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Filter & Direct Summon Prompt Bar */}
        <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search agent registry"
                placeholder="Search 28+ specialists (database, security, Hindi, debugging...)"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-3 pl-9 text-xs text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={summonPrompt}
                onChange={(e) => setSummonPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && summonPrompt.trim()) {
                    e.preventDefault();
                    void (async () => {
                      setSummoningId('__auto__');
                      setError(null);
                      setStatusMessage(null);
                      try {
                        const res = await authFetch('/api/agents/summon', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            agentIds: [],
                            taskDescription: summonPrompt.trim(),
                          }),
                        });
                        const data = await safeParseJsonResponse<{
                          instances?: AgentInstance[];
                          error?: string;
                        }>(res, 'Summon failed.');
                        if (!res.ok) throw new Error(data.error || 'Summon failed.');
                        if (data.instances) setInstances(data.instances);
                        setStatusMessage(
                          `Summoned matching specialists for: "${summonPrompt.trim()}"`,
                        );
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Failed to summon specialists.',
                        );
                      } finally {
                        setSummoningId(null);
                      }
                    })();
                  }
                }}
                aria-label="Direct summon instruction"
                placeholder="Instruction to summon matching specialists (e.g. Audit SQL indexes)..."
                className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="button"
                disabled={summoningId === '__auto__' || !summonPrompt.trim()}
                onClick={() => {
                  void (async () => {
                    setSummoningId('__auto__');
                    setError(null);
                    setStatusMessage(null);
                    try {
                      const res = await authFetch('/api/agents/summon', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          agentIds: [],
                          taskDescription: summonPrompt.trim(),
                        }),
                      });
                      const data = await safeParseJsonResponse<{
                        instances?: AgentInstance[];
                        error?: string;
                      }>(res, 'Summon failed.');
                      if (!res.ok) throw new Error(data.error || 'Summon failed.');
                      if (data.instances) setInstances(data.instances);
                      setStatusMessage(
                        `Summoned matching specialists for: "${summonPrompt.trim()}"`,
                      );
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Failed to summon specialists.',
                      );
                    } finally {
                      setSummoningId(null);
                    }
                  })();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="h-3 w-3" />
                <span>{summoningId === '__auto__' ? 'Running...' : 'Summon Match'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            Loading specialist registry...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredAgents.map((agent) => (
              <article
                key={agent.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="truncate">{agent.category}</span>
                    <span className="font-mono">{agent.requiredPermission}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Bot className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                    <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {agent.name}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                    {agent.specialisation}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {agent.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-[11px] dark:border-zinc-800">
                  <span className="font-mono text-zinc-500 dark:text-zinc-400">
                    {agent.allowedTools.slice(0, 2).join(' · ')}
                  </span>
                  <button
                    type="button"
                    disabled={summoningId === agent.id}
                    onClick={() => handleSummon(agent.id, agent.name)}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 whitespace-nowrap"
                  >
                    <Play className="h-3 w-3" />
                    <span>{summoningId === agent.id ? 'Running...' : 'Summon'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
