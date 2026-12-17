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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadModels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/models/router');
      const data = await safeParseJsonResponse<{
        providers?: ModelProviderStatus[];
        usageLogs?: ModelUsageLog[];
        preferences?: UserKestrelPreferences;
        error?: string;
      }>(res, 'Failed to load model routing telemetry.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load model routing telemetry.');
      }
      setProviders(data.providers || []);
      setLogs(data.usageLogs || []);
      setPrefs(data.preferences || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Model Centre.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  const handleSetDefault = async (providerId: string, modelId: string) => {
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await authFetch('/api/settings/kestrel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferredModelProvider: providerId,
          preferredModelId: modelId,
        }),
      });
      const data = await safeParseJsonResponse<{
        preferences?: UserKestrelPreferences;
        error?: string;
      }>(res, 'Failed to update model routing preference.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update model routing preference.');
      }
      if (data.preferences) {
        setPrefs(data.preferences);
      }
      setStatusMessage(
        providerId === 'auto'
          ? 'Auto-routing enabled: Kestrel selects the best configured provider automatically.'
          : `Pinned preferred routing to ${providerId} (${modelId}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update routing preference.');
    } finally {
      setSaving(false);
    }
  };

  const isAutoRouting = !prefs || prefs.preferredModelProvider === 'auto';

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Model Intelligence Router
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Multi-provider routing, provider availability, task-complexity selection, and latency telemetry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSetDefault('auto', 'gemini-4-hydrogen')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                isAutoRouting
                  ? 'bg-teal-700 text-white'
                  : 'border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
              }`}
            >
              {isAutoRouting && <Check className="h-3.5 w-3.5" />}
              <span>Auto-Route Best Model</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadModels()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Active Routing Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
            <span className="font-semibold text-zinc-950 dark:text-zinc-50">
              Active Route Policy:
            </span>
            <span className="font-mono text-teal-700 dark:text-teal-400">
              {isAutoRouting
                ? 'auto (Autonomous complexity & fallback router)'
                : `${prefs?.preferredModelProvider} · ${prefs?.preferredModelId}`}
            </span>
          </div>
          <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
            {providers.filter((p) => p.configured).length} of {providers.length} providers ready
          </span>
        </div>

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

        {loading && providers.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500">
            Loading Model Intelligence Router...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {providers.map((p) => {
              const isSelected = prefs?.preferredModelProvider === p.id;
              return (
                <article
                  key={p.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition-colors dark:bg-zinc-900 ${
                    isSelected
                      ? 'border-teal-600 dark:border-teal-500'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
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
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {p.configured ? 'Configured' : 'Standby'}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Cpu className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                      <h2 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {p.name}
                      </h2>
                    </div>
                    <p className="mt-2 min-h-[2.75rem] text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {p.notes}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-[11px] dark:border-zinc-800">
                      <div>
                        <div className="text-zinc-500 dark:text-zinc-400">Calls</div>
                        <div className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {p.totalCalls}
                        </div>
                      </div>
                      <div>
                        <div className="text-zinc-500 dark:text-zinc-400">Success</div>
                        <div className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {p.successRate}%
                        </div>
                      </div>
                      <div>
                        <div className="text-zinc-500 dark:text-zinc-400">Avg ms</div>
                        <div className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {p.avgLatencyMs}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!p.configured || saving}
                      onClick={() => handleSetDefault(p.id, p.defaultModel)}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-teal-700 text-white'
                          : p.configured
                            ? 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                            : 'border border-zinc-200 bg-zinc-50 text-zinc-400 cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-500'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                      <span className="truncate">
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
        )}

        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Recent Model Usage Logs ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              No routed model calls logged yet. Send any query or coding task to populate live routing metrics.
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
                    <tr key={log.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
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
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {log.estimatedTokens}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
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
