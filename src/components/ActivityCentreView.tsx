import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type {
  ApprovalRequest,
  ToolDefinition,
  ToolExecutionLog,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface ActivityCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onApprovalChanged?: () => void;
}

export function ActivityCentreView({
  authFetch,
  onApprovalChanged,
}: ActivityCentreViewProps) {
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [toolLogs, setToolLogs] = useState<ToolExecutionLog[]>([]);
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/activity');
      const data = await safeParseJsonResponse<{
        approvals?: ApprovalRequest[];
        toolLogs?: ToolExecutionLog[];
        registeredTools?: ToolDefinition[];
        error?: string;
      }>(res, 'Failed to load Activity Centre.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load Activity Centre.');
      }
      setApprovals(data.approvals || []);
      setToolLogs(data.toolLogs || []);
      setTools(data.registeredTools || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Activity Centre.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const handleDecision = async (id: string, decision: 'approved' | 'denied') => {
    setDecidingId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/approvals/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data = await safeParseJsonResponse<{
        approvals?: ApprovalRequest[];
        toolLogs?: ToolExecutionLog[];
        error?: string;
      }>(res, 'Failed to record approval decision.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to record approval decision.');
      }
      setApprovals(data.approvals || []);
      setToolLogs(data.toolLogs || []);
      onApprovalChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process approval decision.');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Activity Centre &amp; Safety Approvals
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Tool execution permissions, audit trail, and human-in-the-loop approval gates for sensitive actions.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadActivity()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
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

        {/* Approval Requests */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Approval Requests ({approvals.length})
          </h2>
          {approvals.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
              No sensitive approval requests pending. Destructive database drops or production writes trigger an approval pause automatically.
            </div>
          ) : (
            <div className="space-y-3">
              {approvals.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                        {req.title}
                      </span>
                      <span className="font-mono text-zinc-400">
                        · {req.permissionLevel} · {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      {req.actionSummary}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-400">
                      Target: {req.targetResource} · ID: {req.id}
                    </p>
                  </div>

                  {req.status === 'pending' ? (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={decidingId === req.id}
                        onClick={() => handleDecision(req.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={decidingId === req.id}
                        onClick={() => handleDecision(req.id, 'denied')}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-zinc-950 dark:text-red-400"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Deny</span>
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`font-mono text-xs font-semibold ${
                        req.status === 'approved'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {req.status.toUpperCase()}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Registered Tool Permissions */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Central Tool Registry ({tools.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {tools.map((tool) => (
              <div
                key={tool.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-semibold text-teal-700 dark:text-teal-400">
                    {tool.permissionLevel}
                  </span>
                  <span className="text-zinc-400">
                    {tool.requiresApproval ? 'Approval Gate' : `${tool.timeoutMs}ms`}
                  </span>
                </div>
                <div className="mt-1.5 font-semibold text-zinc-950 dark:text-zinc-50">
                  {tool.name}
                </div>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  {tool.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Tool Audit Trail */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Tool Execution Audit Trail ({toolLogs.length})
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Tool</th>
                  <th className="px-4 py-2.5 font-medium">Level</th>
                  <th className="px-4 py-2.5 font-medium">Action Summary</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {toolLogs.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 font-mono text-zinc-900 dark:text-zinc-100">
                      {log.toolId}
                    </td>
                    <td className="px-4 py-2 font-mono text-zinc-500">
                      {log.permissionLevel}
                    </td>
                    <td className="px-4 py-2 text-zinc-600 dark:text-zinc-300">
                      {log.actionSummary}
                    </td>
                    <td className="px-4 py-2 font-mono text-zinc-700 dark:text-zinc-200">
                      {log.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
