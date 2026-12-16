import { useCallback, useEffect, useState } from 'react';
import { Check, Cpu, RefreshCw } from 'lucide-react';
import type {
  ModelProviderStatus,
  ModelUsageLog,
  UserKestrelPreferences,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface ModelCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function ModelCentreView({ authFetch }: ModelCentreViewProps) {
  const [providers, setProviders] = useState<ModelProviderStatus[]>([]);
  const [logs, setLogs] = useState<ModelUsageLog[]>([]);
  const [prefs, setPrefs] = useState<UserKestrelPreferences | null>(null);
  const [saving, setSaving] = useState(false);

  const loadModels = useCallback(async () => {
    const res = await authFetch('/api/models/router');
    if (res.ok) {
      const data = await safeParseJsonResponse<{
        providers: ModelProviderStatus[];
        usageLogs: ModelUsageLog[];
        preferences: UserKestrelPreferences;
      }>(res);
      setProviders(data.providers || []);
      setLogs(data.usageLogs || []);
      setPrefs(data.preferences || null);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  const handleSetDefault = async (providerId: string, modelId: string) => {
    setSaving(true);
    try {
      const res = await authFetch('/api/settings/kestrel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferredModelProvider: providerId,
          preferredModelId: modelId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPrefs(data.preferences);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Model Intelligence Router
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Multi-provider server routing, availability health, task-complexity selection, and latency metrics.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSetDefault('auto', 'gemini-4-hydrogen')}
              className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
            >
              Auto-Route Best Model
            </button>
            <button
              type="button"
              onClick={() => void loadModels()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => {
            const isSelected = prefs?.preferredModelProvider === p.id;
            return (
              <article
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-zinc-500 dark:text-zinc-400">
                      {p.id}
                    </span>
                    <span
                      className={`font-semibold ${
                        p.configured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {p.configured ? 'Configured' : 'Standby'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                    <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {p.name}
                    </h2>
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {p.notes}
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-[11px] dark:border-zinc-800">
                    <div>
                      <div className="text-zinc-400">Calls</div>
                      <div className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                        {p.totalCalls}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-400">Success</div>
                      <div className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                        {p.successRate}%
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-400">Avg ms</div>
                      <div className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                        {p.avgLatencyMs}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2">
                  <button
                    type="button"
                    disabled={!p.configured || saving}
                    onClick={() => handleSetDefault(p.id, p.defaultModel)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium ${
                      isSelected
                        ? 'bg-teal-700 text-white'
                        : p.configured
                          ? 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
                          : 'border border-zinc-100 bg-zinc-50 text-zinc-400 cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-950'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                    <span>
                      {isSelected
                        ? `Preferred (${p.defaultModel})`
                        : p.configured
                          ? `Route to ${p.defaultModel}`
                          : 'Set Server Env Key'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Recent Model Usage Logs ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
              No routed model calls logged yet. Send any query or coding task to populate real telemetry.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Provider / Model</th>
                    <th className="px-4 py-2.5 font-medium">Task Type</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                    <th className="px-4 py-2.5 font-medium text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {logs.slice(0, 15).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2 font-mono text-zinc-900 dark:text-zinc-100">
                        {log.provider} · {log.modelId}
                      </td>
                      <td className="px-4 py-2 text-zinc-600 dark:text-zinc-300">
                        {log.taskType}
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={
                            log.success
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-red-600 dark:text-red-400 font-medium'
                          }
                        >
                          {log.success ? 'Success' : 'Fallback'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-zinc-500">
                        {log.estimatedTokens}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-zinc-500">
                        {log.latencyMs}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
