/**
 * Vesper Core — Centralized Observability Collector (Phase 9)
 *
 * Lightweight ring-buffered telemetry for API latency (p50/p95/p99), error counts,
 * model failures, token consumption by provider, DB errors, tool execution failures,
 * memory/knowledge retrieval timing, and unhandled application errors.
 */

import type { VesperCoreModule } from './contracts.ts';

export interface ProviderTelemetry {
  calls: number;
  failures: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ObservabilitySnapshot {
  uptimeSec: number;
  apiRequestsTotal: number;
  apiErrorsTotal: number;
  modelCallsTotal: number;
  modelFailuresTotal: number;
  dbErrorsTotal: number;
  toolExecutionsTotal: number;
  toolFailuresTotal: number;
  unhandledErrorsTotal: number;
  latencyMs: {
    samples: number;
    p50: number;
    p95: number;
    p99: number;
    avg: number;
  };
  retrievalLatencyMs: {
    samples: number;
    avg: number;
  };
  providers: Record<string, ProviderTelemetry>;
  recentErrors: Array<{ scope: string; message: string; timestamp: string }>;
  capturedAt: string;
}

class RingBuffer {
  private readonly buf: number[];
  private cursor = 0;
  private filled = 0;

  constructor(private readonly capacity: number) {
    this.buf = new Array<number>(capacity).fill(0);
  }

  push(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    this.buf[this.cursor] = value;
    this.cursor = (this.cursor + 1) % this.capacity;
    if (this.filled < this.capacity) this.filled += 1;
  }

  values(): number[] {
    return this.buf.slice(0, this.filled);
  }

  clear(): void {
    this.cursor = 0;
    this.filled = 0;
  }
}

export function computePercentile(sortedValues: readonly number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  const rank = Math.ceil((percentile / 100) * sortedValues.length) - 1;
  const idx = Math.max(0, Math.min(sortedValues.length - 1, rank));
  return Math.round(sortedValues[idx]);
}

export class VesperObservabilityCollector {
  private readonly startedAt = Date.now();
  private readonly apiLatencies = new RingBuffer(500);
  private readonly retrievalLatencies = new RingBuffer(200);
  private readonly providers = new Map<string, ProviderTelemetry>();
  private readonly recentErrors: Array<{ scope: string; message: string; timestamp: string }> = [];

  private apiRequestsTotal = 0;
  private apiErrorsTotal = 0;
  private modelCallsTotal = 0;
  private modelFailuresTotal = 0;
  private dbErrorsTotal = 0;
  private toolExecutionsTotal = 0;
  private toolFailuresTotal = 0;
  private unhandledErrorsTotal = 0;

  private pushRecentError(scope: string, message: string): void {
    this.recentErrors.push({
      scope,
      message: message.slice(0, 220),
      timestamp: new Date().toISOString(),
    });
    if (this.recentErrors.length > 30) {
      this.recentErrors.shift();
    }
  }

  recordApiRequest(durationMs: number, statusCode: number): void {
    this.apiRequestsTotal += 1;
    this.apiLatencies.push(durationMs);
    if (statusCode >= 500) {
      this.apiErrorsTotal += 1;
    }
  }

  recordModelCall(input: {
    provider: string;
    success: boolean;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    errorMessage?: string;
  }): void {
    this.modelCallsTotal += 1;
    const key = input.provider || 'unknown';
    const current = this.providers.get(key) ?? {
      calls: 0,
      failures: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
    current.calls += 1;
    const pTok = Math.max(0, input.promptTokens ?? 0);
    const cTok = Math.max(0, input.completionTokens ?? 0);
    current.promptTokens += pTok;
    current.completionTokens += cTok;
    current.totalTokens += Math.max(pTok + cTok, input.totalTokens ?? 0);
    if (!input.success) {
      current.failures += 1;
      this.modelFailuresTotal += 1;
      if (input.errorMessage) {
        this.pushRecentError(`model:${key}`, input.errorMessage);
      }
    }
    this.providers.set(key, current);
  }

  recordDbError(message: string): void {
    this.dbErrorsTotal += 1;
    this.pushRecentError('database', message);
  }

  recordToolExecution(toolId: string, ok: boolean, errorMessage?: string): void {
    this.toolExecutionsTotal += 1;
    if (!ok) {
      this.toolFailuresTotal += 1;
      this.pushRecentError(`tool:${toolId}`, errorMessage || 'Tool execution failed');
    }
  }

  recordRetrievalLatency(durationMs: number): void {
    this.retrievalLatencies.push(durationMs);
  }

  recordUnhandledError(scope: string, message: string): void {
    this.unhandledErrorsTotal += 1;
    this.pushRecentError(scope, message);
  }

  getSnapshot(): ObservabilitySnapshot {
    const apiSorted = this.apiLatencies.values().sort((a, b) => a - b);
    const apiAvg =
      apiSorted.length > 0
        ? Math.round(apiSorted.reduce((s, v) => s + v, 0) / apiSorted.length)
        : 0;

    const retVals = this.retrievalLatencies.values();
    const retAvg =
      retVals.length > 0 ? Math.round(retVals.reduce((s, v) => s + v, 0) / retVals.length) : 0;

    const providersObj: Record<string, ProviderTelemetry> = {};
    for (const [k, v] of this.providers.entries()) {
      providersObj[k] = { ...v };
    }

    return {
      uptimeSec: Math.max(0, Math.round((Date.now() - this.startedAt) / 1000)),
      apiRequestsTotal: this.apiRequestsTotal,
      apiErrorsTotal: this.apiErrorsTotal,
      modelCallsTotal: this.modelCallsTotal,
      modelFailuresTotal: this.modelFailuresTotal,
      dbErrorsTotal: this.dbErrorsTotal,
      toolExecutionsTotal: this.toolExecutionsTotal,
      toolFailuresTotal: this.toolFailuresTotal,
      unhandledErrorsTotal: this.unhandledErrorsTotal,
      latencyMs: {
        samples: apiSorted.length,
        p50: computePercentile(apiSorted, 50),
        p95: computePercentile(apiSorted, 95),
        p99: computePercentile(apiSorted, 99),
        avg: apiAvg,
      },
      retrievalLatencyMs: {
        samples: retVals.length,
        avg: retAvg,
      },
      providers: providersObj,
      recentErrors: [...this.recentErrors],
      capturedAt: new Date().toISOString(),
    };
  }

  reset(): void {
    this.apiLatencies.clear();
    this.retrievalLatencies.clear();
    this.providers.clear();
    this.recentErrors.length = 0;
    this.apiRequestsTotal = 0;
    this.apiErrorsTotal = 0;
    this.modelCallsTotal = 0;
    this.modelFailuresTotal = 0;
    this.dbErrorsTotal = 0;
    this.toolExecutionsTotal = 0;
    this.toolFailuresTotal = 0;
    this.unhandledErrorsTotal = 0;
  }
}

export const observability = new VesperObservabilityCollector();

export const observabilityModule: VesperCoreModule = {
  id: 'vesper-observability',
  name: 'Vesper Observability Collector',
  version: '2.0.0',
  category: 'observability',
  capabilities: [
    'latency_percentiles',
    'provider_token_tracking',
    'error_ring_buffer',
    'tool_and_db_counters',
  ],
  getHealth: () => {
    const snap = observability.getSnapshot();
    const highErrors = snap.apiErrorsTotal >= 25 || snap.unhandledErrorsTotal >= 5;
    return {
      ok: !highErrors,
      status: highErrors ? 'degraded' : 'healthy',
      detail: `${snap.apiRequestsTotal} API req(s), p95=${snap.latencyMs.p95}ms, ${snap.modelFailuresTotal} model err(s).`,
      checkedAt: snap.capturedAt,
    };
  },
};
