import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Play,
  RefreshCw,
  Terminal,
  Zap,
} from 'lucide-react';

interface BackendConsoleViewProps {
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

interface ServiceHealthData {
  status: string;
  version: string;
  timestamp: string;
  services: {
    database_sqlite?: { status: string };
    database_postgres?: {
      configured: boolean;
      connected: boolean;
      latency_ms: number;
    };
    cache?: {
      engine: string;
      hit_rate_pct: number;
      keys_count: number;
    };
    background_queue?: {
      pending_jobs: number;
      processing_jobs: number;
      completed_jobs: number;
      failed_jobs: number;
      dead_letter_jobs: number;
    };
    ai_providers?: {
      gemini_configured: boolean;
    };
  };
}

interface ModelCatalogEntry {
  id: string;
  owned_by: string;
  display_name: string;
  context_window: number;
  max_output_tokens: number;
  supports_streaming: boolean;
  supports_tool_calling: boolean;
  supports_vision: boolean;
  pricing: {
    prompt_tokens_per_1m: number;
    completion_tokens_per_1m: number;
  };
  is_active_provider: boolean;
}

const ENDPOINT_PRESETS: Record<
  string,
  { method: string; path: string; title: string; defaultBody: string }
> = {
  chat: {
    method: 'POST',
    path: '/api/v1/chat/completions',
    title: 'Chat Completion (OpenAI Format)',
    defaultBody: JSON.stringify(
      {
        model: 'gemini-2.5-flash',
        messages: [
          { role: 'system', content: 'You are Vesper, an enterprise-grade AI system.' },
          {
            role: 'user',
            content:
              'Summarize the primary benefits of event-driven background queues in 2 bullet points.',
          },
        ],
        temperature: 0.7,
        max_tokens: 300,
        stream: false,
      },
      null,
      2,
    ),
  },
  models: {
    method: 'GET',
    path: '/api/v1/models',
    title: 'List AI Models & Capabilities',
    defaultBody: '',
  },
  embeddings: {
    method: 'POST',
    path: '/api/v1/embeddings',
    title: 'Generate Vector Embeddings (gemini-embedding-2)',
    defaultBody: JSON.stringify(
      {
        input: 'Enterprise semantic search, vector clustering, and context augmentation',
      },
      null,
      2,
    ),
  },
  files: {
    method: 'POST',
    path: '/api/v1/files',
    title: 'Document RAG Ingestion Pipeline',
    defaultBody: JSON.stringify(
      {
        filename: 'platform-architecture.md',
        title: 'Platform Architecture Whitepaper',
        content:
          '# Vesper AI Platform\nVesper provides an enterprise API gateway, multi-provider fallback, and hybrid vector retrieval.',
      },
      null,
      2,
    ),
  },
  queue: {
    method: 'POST',
    path: '/api/v1/queue/jobs',
    title: 'Enqueue Background Priority Job (Admin)',
    defaultBody: JSON.stringify(
      {
        priority: 'high',
        label: 'Re-index Knowledge Cache',
      },
      null,
      2,
    ),
  },
  health: {
    method: 'GET',
    path: '/api/v1/health',
    title: 'System Health Diagnostics',
    defaultBody: '',
  },
  usage: {
    method: 'GET',
    path: '/api/v1/usage',
    title: 'Quota & Token Usage Breakdown',
    defaultBody: '',
  },
  conversations: {
    method: 'GET',
    path: '/api/v1/conversations',
    title: 'User Conversations List',
    defaultBody: '',
  },
  account: {
    method: 'GET',
    path: '/api/v1/account',
    title: 'Current Account Profile',
    defaultBody: '',
  },
  openapi: {
    method: 'GET',
    path: '/api/v1/openapi.json',
    title: 'OpenAPI 3.0.3 Specification',
    defaultBody: '',
  },
};

export function BackendConsoleView({ authFetch }: BackendConsoleViewProps) {
  const [activeTab, setActiveTab] = useState<'playground' | 'models' | 'cache' | 'openapi' | 'arch'>('playground');
  const [healthData, setHealthData] = useState<ServiceHealthData | null>(null);
  const [modelsData, setModelsData] = useState<ModelCatalogEntry[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [selectedEndpointKey, setSelectedEndpointKey] = useState<string>('chat');
  const [requestBody, setRequestBody] = useState<string>(ENDPOINT_PRESETS.chat.defaultBody);
  const [responseStatus, setResponseStatus] = useState<string | null>(null);
  const [responseOk, setResponseOk] = useState<boolean>(false);
  const [responseJson, setResponseJson] = useState<string | null>(null);
  const [responseLatency, setResponseLatency] = useState<number | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const [queueTestResult, setQueueTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [queueTestLoading, setQueueTestLoading] = useState(false);

  const fetchDiagnostics = async () => {
    setHealthLoading(true);
    setModelsError(null);
    try {
      const [healthRes, modelsRes] = await Promise.all([
        authFetch('/api/v1/health'),
        authFetch('/api/v1/models'),
      ]);
      try {
        const healthJson = await healthRes.json();
        setHealthData(healthJson);
      } catch {
        // Ignore malformed response
      }
      if (modelsRes.ok) {
        try {
          const modelsJson = await modelsRes.json();
          if (Array.isArray(modelsJson.data)) {
            setModelsData(modelsJson.data);
          }
        } catch {
          setModelsError('Could not parse model catalog response.');
        }
      } else {
        setModelsError(`Unable to load model catalog (HTTP ${modelsRes.status}).`);
      }
    } catch {
      setModelsError('Network error while loading backend diagnostics.');
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    void fetchDiagnostics();
  }, []);

  const activeProviderNames = useMemo(() => {
    const names = Array.from(
      new Set(modelsData.filter((m) => m.is_active_provider).map((m) => m.owned_by)),
    );
    return names;
  }, [modelsData]);

  const inactiveProviderNames = useMemo(() => {
    const active = new Set(activeProviderNames);
    return Array.from(
      new Set(modelsData.map((m) => m.owned_by).filter((name) => !active.has(name))),
    );
  }, [modelsData, activeProviderNames]);

  const handleSelectEndpoint = (key: string) => {
    setSelectedEndpointKey(key);
    setRequestBody(ENDPOINT_PRESETS[key].defaultBody);
    setResponseStatus(null);
    setResponseJson(null);
    setResponseLatency(null);
  };

  const handleExecuteRequest = async () => {
    setIsExecuting(true);
    setResponseStatus(null);
    setResponseJson(null);
    setResponseOk(false);

    const preset = ENDPOINT_PRESETS[selectedEndpointKey];
    const options: RequestInit = {
      method: preset.method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (preset.method !== 'GET' && requestBody.trim()) {
      options.body = requestBody;
    }

    const t0 = performance.now();
    try {
      const res = await authFetch(preset.path, options);
      const t1 = performance.now();
      setResponseLatency(Math.round(t1 - t0));
      setResponseOk(res.ok);
      setResponseStatus(`${res.status} ${res.statusText}`);

      const rawText = await res.text();
      try {
        const parsed = JSON.parse(rawText);
        setResponseJson(JSON.stringify(parsed, null, 2));
      } catch {
        setResponseJson(rawText || '(empty response)');
      }
      if (preset.path === '/api/v1/queue/jobs' && res.ok) {
        void fetchDiagnostics();
      }
    } catch (err: unknown) {
      setResponseOk(false);
      setResponseStatus('Network / Request Error');
      const msg = err instanceof Error ? err.message : String(err);
      setResponseJson(JSON.stringify({ error: msg }, null, 2));
    } finally {
      setIsExecuting(false);
    }
  };

  const generateCurl = (): string => {
    const preset = ENDPOINT_PRESETS[selectedEndpointKey];
    const origin = window.location.origin;
    if (preset.method === 'GET') {
      return `curl -X GET "${origin}${preset.path}" \\\n  -H "Authorization: Bearer <YOUR_SESSION_TOKEN>"`;
    }
    const compactBody = (() => {
      try {
        return JSON.stringify(JSON.parse(requestBody));
      } catch {
        return requestBody.replace(/\n/g, ' ');
      }
    })().replace(/'/g, "'\\''");
    return `curl -X POST "${origin}${preset.path}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer <YOUR_SESSION_TOKEN>" \\\n  -d '${compactBody}'`;
  };

  const handleCopyCurl = () => {
    void navigator.clipboard.writeText(generateCurl());
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  const handleCopyJson = () => {
    if (responseJson) {
      void navigator.clipboard.writeText(responseJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    }
  };

  const handleTriggerQueueJob = async (priority: 'critical' | 'high' | 'normal' | 'low') => {
    setQueueTestLoading(true);
    try {
      const res = await authFetch('/api/v1/queue/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priority,
          label: `Admin Synthetic Workload [${priority.toUpperCase()}]`,
        }),
      });
      const rawText = await res.text();
      let data: { job_id?: string; priority?: string; status?: string; error?: { message?: string } } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { error: { message: rawText || `HTTP ${res.status}` } };
      }
      if (!res.ok) {
        setQueueTestResult({
          ok: false,
          text: data.error?.message || `Failed to enqueue job (HTTP ${res.status})`,
        });
      } else {
        setQueueTestResult({
          ok: true,
          text: `Job queued: ${data.job_id || 'OK'} · Priority: ${data.priority || priority} · Status: ${data.status || 'pending'}`,
        });
        void fetchDiagnostics();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setQueueTestResult({ ok: false, text: `Queue error: ${msg}` });
    } finally {
      setQueueTestLoading(false);
    }
  };

  const pgStatus = healthData?.services.database_postgres;
  const sqliteStatus = healthData?.services.database_sqlite?.status;

  return (
    <div className="h-full overflow-y-auto bg-[#F6F8FC] p-5 text-[#0F172A] dark:bg-[#090B12] dark:text-[#F1F5F9] lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header with live diagnostics */}
        <div className="flex flex-col gap-4 rounded-2xl border border-[#D8E0EE] bg-white p-6 shadow-xs dark:border-[#1F273D] dark:bg-gradient-to-r dark:from-[#111522] dark:via-[#141A2D] dark:to-[#111522] xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#22D3EE] text-white shadow-md shadow-[#7C3AED]/20">
              <Terminal className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-white lg:text-2xl">
                  Admin Backend &amp; API Gateway
                </h1>
                <span className="rounded-md border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-2 py-0.5 text-xs font-semibold text-[#6D28D9] dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                  v1.0.0
                </span>
              </div>
              <p className="text-xs text-[#526079] dark:text-[#8E9AB0] lg:text-sm">
                Admin-only REST &amp; SSE API gateway, live model catalog, cache metrics, and priority job queue.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0 xl:flex-nowrap">
            <button
              type="button"
              onClick={fetchDiagnostics}
              disabled={healthLoading}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2 text-xs font-semibold text-[#4C1D95] transition hover:bg-[#E8EEF8] disabled:opacity-50 whitespace-nowrap dark:border-[#1F273D] dark:bg-[#161C2E] dark:text-[#C4B5FD] dark:hover:bg-[#1C243B]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <a
              href="/api/v1/docs"
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2 text-xs font-semibold text-[#0E7490] transition hover:bg-[#E8EEF8] whitespace-nowrap dark:border-[#1F273D] dark:bg-[#161C2E] dark:text-[#22D3EE] dark:hover:bg-[#1C243B]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Full Docs
            </a>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#7C3AED] whitespace-nowrap"
            >
              OpenAPI Spec (JSON)
            </a>
          </div>
        </div>

        {/* Live Service Diagnostics Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#1F273D] dark:bg-[#111522]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]">Databases</span>
              <Database className="h-4 w-4 text-[#0891B2] dark:text-[#22D3EE]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#0F172A] dark:text-white">
                {pgStatus?.connected
                  ? 'PG Connected'
                  : pgStatus?.configured
                    ? 'PG Offline'
                    : 'SQLite Primary'}
              </span>
              <span
                className={`font-mono text-xs ${
                  sqliteStatus === 'unhealthy'
                    ? 'text-[#E11D48] dark:text-[#F43F5E]'
                    : 'text-[#059669] dark:text-[#10B981]'
                }`}
              >
                {pgStatus?.latency_ms ? `${pgStatus.latency_ms}ms` : sqliteStatus || 'Checking'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#526079] dark:text-[#8E9AB0]">
              SQLite: {sqliteStatus || 'pending'} · PG: {pgStatus?.configured ? (pgStatus.connected ? 'online' : 'disconnected') : 'unconfigured'}
            </p>
          </div>

          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#1F273D] dark:bg-[#111522]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]">Caching Layer</span>
              <Zap className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#0F172A] dark:text-white">
                {healthData?.services.cache?.engine || 'Memory (LRU)'}
              </span>
              <span className="font-mono text-xs text-[#D97706] dark:text-[#F59E0B]">
                {healthData?.services.cache?.hit_rate_pct ?? 0}% Hit
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#526079] dark:text-[#8E9AB0]">
              {healthData?.services.cache?.keys_count ?? 0} keys cached (tenant-isolated)
            </p>
          </div>

          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#1F273D] dark:bg-[#111522]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]">Background Queue</span>
              <Activity className="h-4 w-4 text-[#059669] dark:text-[#10B981]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#0F172A] dark:text-white">
                {healthData?.services.background_queue?.completed_jobs ?? 0} Completed
              </span>
              <span className="font-mono text-xs text-[#526079] dark:text-[#8E9AB0]">
                {healthData?.services.background_queue?.pending_jobs ?? 0} Pending
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#526079] dark:text-[#8E9AB0]">
              Failed: {healthData?.services.background_queue?.failed_jobs ?? 0} · Dead-letter: {healthData?.services.background_queue?.dead_letter_jobs ?? 0}
            </p>
          </div>

          <div className="rounded-xl border border-[#D8E0EE] bg-white p-4 dark:border-[#1F273D] dark:bg-[#111522]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]">Active AI Providers</span>
              <Cpu className="h-4 w-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#0F172A] dark:text-white">
                {activeProviderNames.length > 0
                  ? `${activeProviderNames.length} Configured`
                  : healthData?.services.ai_providers?.gemini_configured
                    ? 'Gemini Active'
                    : 'Local Fallback'}
              </span>
              <span className="font-mono text-xs text-[#059669] dark:text-[#10B981]">
                {modelsData.length} Models
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-[#526079] dark:text-[#8E9AB0]">
              {activeProviderNames.length > 0
                ? `Active: ${activeProviderNames.join(', ')}`
                : 'No external provider keys detected'}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex overflow-x-auto border-b border-[#D8E0EE] text-sm dark:border-[#1F273D]">
          {(
            [
              ['playground', 'API Playground'],
              ['models', 'Model Matrix & Costs'],
              ['cache', 'Cache & Queue Monitor'],
              ['openapi', 'OpenAPI Specs'],
              ['arch', 'Architecture Graph'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`shrink-0 border-b-2 px-4 py-3 font-semibold transition whitespace-nowrap ${
                activeTab === id
                  ? 'border-[#8B5CF6] text-[#6D28D9] dark:text-white'
                  : 'border-transparent text-[#526079] hover:text-[#0F172A] dark:text-[#8E9AB0] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab 1: API Playground */}
        {activeTab === 'playground' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              <h2 className="text-xs font-bold tracking-wider text-[#526079] uppercase dark:text-[#8E9AB0]">
                Endpoints Index
              </h2>
              <div className="space-y-1.5">
                {Object.entries(ENDPOINT_PRESETS).map(([key, def]) => {
                  const isSelected = selectedEndpointKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectEndpoint(key)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        isSelected
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/10 text-[#0F172A] dark:text-white'
                          : 'border-[#D8E0EE] bg-white text-[#526079] hover:border-[#8B5CF6]/40 hover:text-[#0F172A] dark:border-[#1F273D] dark:bg-[#111522] dark:text-[#8E9AB0] dark:hover:border-[#334155] dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            def.method === 'GET'
                              ? 'bg-[#0891B2]/15 text-[#0E7490] dark:bg-[#22D3EE]/15 dark:text-[#22D3EE]'
                              : 'bg-[#059669]/15 text-[#047857] dark:bg-[#10B981]/15 dark:text-[#10B981]'
                          }`}
                        >
                          {def.method}
                        </span>
                        <span className="truncate font-mono text-xs font-semibold">{def.path}</span>
                      </div>
                      <div className="mt-1 text-xs opacity-80">{def.title}</div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 rounded-xl border border-[#D8E0EE] bg-white p-3 dark:border-[#1F273D] dark:bg-[#0E121E]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]">
                  <span>Terminal cURL</span>
                  <button
                    type="button"
                    onClick={handleCopyCurl}
                    className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline dark:text-[#C4B5FD]"
                  >
                    {copiedCurl ? <Check className="h-3 w-3 text-[#10B981]" /> : <Copy className="h-3 w-3" />}
                    {copiedCurl ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-[#0F172A] p-2.5 font-mono text-[11px] leading-relaxed text-[#A7F3D0]">
                  {generateCurl()}
                </pre>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-8">
              <div className="rounded-xl border border-[#D8E0EE] bg-white p-5 dark:border-[#1F273D] dark:bg-[#111522]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8E0EE] pb-4 dark:border-[#1F273D]">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-bold ${
                        ENDPOINT_PRESETS[selectedEndpointKey].method === 'GET'
                          ? 'bg-[#0891B2]/15 text-[#0E7490] dark:bg-[#22D3EE]/15 dark:text-[#22D3EE]'
                          : 'bg-[#059669]/15 text-[#047857] dark:bg-[#10B981]/15 dark:text-[#10B981]'
                      }`}
                    >
                      {ENDPOINT_PRESETS[selectedEndpointKey].method}
                    </span>
                    <span className="truncate font-mono text-sm font-semibold text-[#0F172A] dark:text-white">
                      {ENDPOINT_PRESETS[selectedEndpointKey].path}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleExecuteRequest}
                    disabled={isExecuting}
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#8B5CF6] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#7C3AED] disabled:opacity-50"
                  >
                    <Play className={`h-3.5 w-3.5 ${isExecuting ? 'animate-pulse' : ''}`} />
                    {isExecuting ? 'Running...' : 'Execute Call'}
                  </button>
                </div>

                {ENDPOINT_PRESETS[selectedEndpointKey].method !== 'GET' && (
                  <div className="mt-4 space-y-1.5">
                    <label
                      htmlFor="backend-json-payload"
                      className="text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]"
                    >
                      Request JSON Payload
                    </label>
                    <textarea
                      id="backend-json-payload"
                      value={requestBody}
                      onChange={(e) => setRequestBody(e.target.value)}
                      rows={8}
                      className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 font-mono text-xs text-[#0F172A] outline-none focus:border-[#8B5CF6] dark:border-[#1F273D] dark:bg-[#0A0D15] dark:text-[#F1F5F9]"
                    />
                  </div>
                )}

                <div className="mt-4 rounded-xl border border-[#1F273D] bg-[#0B0F19] p-4">
                  <div className="flex items-center justify-between border-b border-[#1F273D] pb-2 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-[#94A3B8]">Response Body</span>
                      {responseStatus && (
                        <span
                          className={`rounded px-2 py-0.5 font-mono font-bold ${
                            responseOk
                              ? 'bg-[#10B981]/20 text-[#34D399]'
                              : 'bg-[#F43F5E]/20 text-[#FB7185]'
                          }`}
                        >
                          {responseStatus}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {responseLatency !== null && (
                        <span className="font-mono text-xs text-[#94A3B8]">{responseLatency} ms</span>
                      )}
                      {responseJson && (
                        <button
                          type="button"
                          onClick={handleCopyJson}
                          className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-white"
                        >
                          {copiedJson ? <Check className="h-3 w-3 text-[#10B981]" /> : <Copy className="h-3 w-3" />}
                          {copiedJson ? 'Copied' : 'Copy JSON'}
                        </button>
                      )}
                    </div>
                  </div>
                  <pre className="mt-3 max-h-96 overflow-y-auto font-mono text-xs leading-relaxed text-[#A7F3D0]">
                    {responseJson || 'Click "Execute Call" to run endpoint against live backend...'}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Live Model Matrix */}
        {activeTab === 'models' && (
          <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-6 dark:border-[#1F273D] dark:bg-[#111522]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Live Model Catalog &amp; Cost Matrix
                </h2>
                <p className="text-xs text-[#526079] dark:text-[#8E9AB0]">
                  Populated directly from <code className="font-mono">GET /api/v1/models</code> showing real provider configuration status.
                </p>
              </div>
              {inactiveProviderNames.length > 0 && (
                <span className="text-xs text-[#526079] dark:text-[#8E9AB0]">
                  Unconfigured: {inactiveProviderNames.join(', ')}
                </span>
              )}
            </div>

            {modelsError && (
              <div className="rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[#BE123C] dark:text-[#FDA4AF]">
                {modelsError}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E0EE] text-[#526079] dark:border-[#1F273D] dark:text-[#8E9AB0]">
                    <th className="px-3 py-2.5">Model</th>
                    <th className="px-3 py-2.5">Provider</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Context Window</th>
                    <th className="px-3 py-2.5">Vision</th>
                    <th className="px-3 py-2.5">Tools</th>
                    <th className="px-3 py-2.5">Input / 1M</th>
                    <th className="px-3 py-2.5">Output / 1M</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E0EE] text-[#0F172A] dark:divide-[#1F273D] dark:text-[#F1F5F9]">
                  {modelsData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-[#526079] dark:text-[#8E9AB0]">
                        {healthLoading ? 'Loading live model catalog...' : 'No models returned from /api/v1/models.'}
                      </td>
                    </tr>
                  ) : (
                    modelsData.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2.5 font-semibold">{m.id}</td>
                        <td className="px-3 py-2.5 text-[#0E7490] capitalize dark:text-[#22D3EE]">{m.owned_by}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              m.is_active_provider
                                ? 'bg-[#10B981]/15 text-[#047857] dark:text-[#34D399]'
                                : 'bg-[#64748B]/15 text-[#475569] dark:text-[#94A3B8]'
                            }`}
                          >
                            {m.is_active_provider ? 'Configured' : 'Key Required'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">
                          {m.context_window.toLocaleString()} tokens
                        </td>
                        <td className="px-3 py-2.5">{m.supports_vision ? 'Yes' : 'No'}</td>
                        <td className="px-3 py-2.5">{m.supports_tool_calling ? 'Yes' : 'No'}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">
                          ${m.pricing.prompt_tokens_per_1m.toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">
                          ${m.pricing.completion_tokens_per_1m.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Cache & Queue Monitor */}
        {activeTab === 'cache' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-6 dark:border-[#1F273D] dark:bg-[#111522]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                    Multi-Tier Caching Layer
                  </h2>
                  <p className="text-xs text-[#526079] dark:text-[#8E9AB0]">
                    Tenant-isolated LRU memory &amp; Redis caching metrics
                  </p>
                </div>
                <Zap className="h-5 w-5 text-[#D97706] dark:text-[#F59E0B]" />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#1F273D] dark:bg-[#0A0D15]">
                  <span className="text-[#526079] dark:text-[#8E9AB0]">Engine:</span>
                  <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {healthData?.services.cache?.engine || 'Memory (TTL + LRU)'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#1F273D] dark:bg-[#0A0D15]">
                  <span className="text-[#526079] dark:text-[#8E9AB0]">Hit Rate:</span>
                  <div className="text-sm font-bold text-[#059669] dark:text-[#10B981]">
                    {healthData?.services.cache?.hit_rate_pct ?? 0}%
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 text-xs text-[#526079] dark:border-[#1F273D] dark:bg-[#0E121E] dark:text-[#8E9AB0]">
                Key format: <code className="text-[#0E7490] dark:text-[#22D3EE]">u:&lt;userId&gt;:*</code> for isolated user state and{' '}
                <code className="text-[#6D28D9] dark:text-[#C4B5FD]">sys:*</code> for shared embeddings.
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-6 dark:border-[#1F273D] dark:bg-[#111522]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                    Background Priority Queue
                  </h2>
                  <p className="text-xs text-[#526079] dark:text-[#8E9AB0]">
                    Dispatches real priority jobs to <code className="font-mono">POST /api/v1/queue/jobs</code>
                  </p>
                </div>
                <Activity className="h-5 w-5 text-[#059669] dark:text-[#10B981]" />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#526079] dark:text-[#8E9AB0]">
                  Dispatch Admin Maintenance Job
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['critical', 'high', 'normal', 'low'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={queueTestLoading}
                      onClick={() => handleTriggerQueueJob(p)}
                      className="rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-semibold text-[#4C1D95] transition hover:bg-[#E8EEF8] disabled:opacity-50 dark:border-[#1F273D] dark:bg-[#161C2E] dark:text-[#C4B5FD] dark:hover:bg-[#1C243B]"
                    >
                      Enqueue {p.toUpperCase()}
                    </button>
                  ))}
                </div>
                {queueTestResult && (
                  <div
                    className={`mt-2 rounded-lg border p-2.5 text-xs ${
                      queueTestResult.ok
                        ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#047857] dark:text-[#34D399]'
                        : 'border-[#F43F5E]/30 bg-[#F43F5E]/10 text-[#BE123C] dark:text-[#FDA4AF]'
                    }`}
                  >
                    {queueTestResult.text}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: OpenAPI Specs */}
        {activeTab === 'openapi' && (
          <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-6 dark:border-[#1F273D] dark:bg-[#111522]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  OpenAPI 3.0.3 Specification
                </h2>
                <p className="text-xs text-[#526079] dark:text-[#8E9AB0]">
                  Machine-readable schema covering all implemented v1 REST, streaming, and admin queue endpoints.
                </p>
              </div>
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#7C3AED] whitespace-nowrap"
              >
                Download openapi.json
              </a>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-4 dark:border-[#1F273D] dark:bg-[#0A0D15]">
                <div className="font-bold text-[#0E7490] dark:text-[#22D3EE]">Base URL:</div>
                <div className="mt-1 text-[#0F172A] dark:text-white">{window.location.origin}/api/v1</div>
              </div>

              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-4 dark:border-[#1F273D] dark:bg-[#0A0D15]">
                <div className="font-bold text-[#059669] dark:text-[#10B981]">Authentication:</div>
                <div className="mt-1 text-[#0F172A] dark:text-white">
                  Header: <code className="text-[#6D28D9] dark:text-[#C4B5FD]">Authorization: Bearer &lt;token&gt;</code> or HttpOnly session cookie
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Architecture Topology */}
        {activeTab === 'arch' && (
          <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-6 dark:border-[#1F273D] dark:bg-[#111522]">
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              Vesper Enterprise System Architecture
            </h2>
            <div className="overflow-x-auto rounded-xl border border-[#1F273D] bg-[#0B0F19] p-6 font-mono text-xs leading-loose text-[#A7F3D0]">
              {`
[ Client Applications: Web / Mobile / API Clients ]
                           │
                           ▼
        [ API Gateway: Express.js + Rate Limiting ]
                           │
      ┌────────────────────┴────────────────────┐
      ▼                                         ▼
[ Session / Bearer Auth ]              [ Request Correlation ID ]
      │                                         │
      └────────────────────┬────────────────────┘
                           │
                           ▼
        [ Intelligent AI Orchestration & Model Router ]
                           │
    ┌──────────────────────┼──────────────────────┐
    ▼                      ▼                      ▼
[ Google Gemini ]   [ Anthropic Claude ]   [ OpenAI GPT-4o ]
    │                      │                      │
    └──────────────────────┼──────────────────────┘
                           │ (Fallback Cascade)
                           ▼
         [ Tiered Caching: Memory LRU / Redis ]
                           │
    ┌──────────────────────┴──────────────────────┐
    ▼                                             ▼
[ SQLite / PostgreSQL + pgvector ]      [ Background Job Queue ]
(Embeddings, Documents, Quotas)         (Retries, Dead-Letter)
              `}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
