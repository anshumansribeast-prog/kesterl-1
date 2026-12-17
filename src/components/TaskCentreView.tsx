import { useCallback, useEffect, useState } from 'react';
import { ListTodo, RefreshCw } from 'lucide-react';
import type { OrchestratorTask } from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface TaskCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function TaskCentreView({ authFetch }: TaskCentreViewProps) {
  const [tasks, setTasks] = useState<OrchestratorTask[]>([]);
  const [filter, setFilter] = useState<'all' | 'completed' | 'active' | 'failed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/tasks');
      const data = await safeParseJsonResponse<{
        tasks?: OrchestratorTask[];
        error?: string;
      }>(res, 'Failed to load tasks.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load tasks.');
      }
      setTasks(data.tasks || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Task Centre.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const filtered = tasks.filter((t) => {
    if (filter === 'completed') return t.status === 'completed';
    if (filter === 'failed') return t.status === 'failed';
    if (filter === 'active') {
      return (
        t.status === 'working' ||
        t.status === 'assigned' ||
        t.status === 'waiting_dependencies' ||
        t.status === 'under_review'
      );
    }
    return true;
  });

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const failedCount = tasks.filter((t) => t.status === 'failed').length;

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Task Centre
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Hierarchical task decomposition, DAG dependencies, and specialist deliverables stored in SQLite.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadTasks()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Logged Tasks</div>
            <div className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
              {tasks.length}
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Completed</div>
            <div className="mt-1 font-display text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {completedCount}
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Failures / Blocked</div>
            <div className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
              {failedCount}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All Tasks' },
              { id: 'completed', label: 'Completed' },
              { id: 'active', label: 'In Progress / Review' },
              { id: 'failed', label: 'Failed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                filter === tab.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-white border border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-zinc-500">Loading tasks...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <ListTodo className="mx-auto h-6 w-6 text-zinc-400" />
            <p className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
              No tasks match this filter yet
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Ask Kestrel to design an app, audit a database, or summon specialists to inspect real task plans.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {filtered.map((task) => (
              <div key={task.id} className="p-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                      {task.title}
                    </span>
                    <span className="text-zinc-400">·</span>
                    <span className="text-teal-700 dark:text-teal-400">
                      {task.assignedAgentName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-zinc-500">{task.priority}</span>
                    <span className="text-zinc-400">·</span>
                    <span
                      className={`font-semibold ${
                        task.status === 'completed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : task.status === 'failed'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {task.status}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                  {task.actualDeliverables || task.description}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-zinc-400 tabular-nums">
                  <span>ID: {task.id}</span>
                  {task.parentTaskId && <span>Parent: {task.parentTaskId}</span>}
                  {task.dependencies.length > 0 && (
                    <span>Deps: {task.dependencies.length}</span>
                  )}
                  <span>{new Date(task.startedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
