/**
 * Enterprise Background Job Queue & Asynchronous Task Engine
 *
 * Provides resilient asynchronous job scheduling, priority dispatching,
 * exponential retry backoff, dead-letter recording, and progress tracking.
 * Ensures long-running operations (document chunking, embedding generation,
 * memory indexing) never block critical HTTP request handlers.
 */

import crypto from 'node:crypto';

export type JobType =
  | 'document_ingestion'
  | 'embedding_generation'
  | 'memory_consolidation'
  | 'usage_aggregation'
  | 'scheduled_maintenance'
  | 'cache_invalidation';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'dead_letter';

export interface JobOptions {
  priority?: 'low' | 'normal' | 'high' | 'critical';
  maxRetries?: number;
  backoffMs?: number;
  idempotencyKey?: string;
  timeoutMs?: number;
}

export interface JobRecord<TPayload = unknown, TResult = unknown> {
  id: string;
  type: JobType;
  status: JobStatus;
  priority: number;
  payload: TPayload;
  result?: TResult;
  error?: string;
  retries: number;
  maxRetries: number;
  backoffMs: number;
  idempotencyKey?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  progressPercent: number;
  executionDurationMs?: number;
}

export type JobWorkerHandler<TPayload = unknown, TResult = unknown> = (
  job: JobRecord<TPayload, TResult>,
  updateProgress: (percent: number) => void,
) => Promise<TResult>;

export interface QueueMetrics {
  totalEnqueued: number;
  pendingCount: number;
  processingCount: number;
  completedCount: number;
  failedCount: number;
  deadLetterCount: number;
  avgDurationMs: number;
}

export class BackgroundJobQueue {
  private jobs = new Map<string, JobRecord>();
  private idempotencyIndex = new Map<string, string>();
  private workers = new Map<JobType, JobWorkerHandler<any, any>>();
  private isProcessing = false;
  private queueInterval: NodeJS.Timeout | null = null;
  private totalEnqueued = 0;
  private durations: number[] = [];

  constructor() {
    this.queueInterval = setInterval(() => this.processNextBatch(), 250);
    if (this.queueInterval.unref) {
      this.queueInterval.unref();
    }
  }

  /**
   * Registers a worker processor for a specific job type.
   */
  public registerWorker<TPayload = unknown, TResult = unknown>(
    type: JobType,
    handler: JobWorkerHandler<TPayload, TResult>,
  ): void {
    this.workers.set(type, handler);
  }

  /**
   * Enqueues a job for background execution with optional idempotency and priority.
   */
  public enqueue<TPayload = unknown, TResult = unknown>(
    type: JobType,
    payload: TPayload,
    options: JobOptions = {},
  ): JobRecord<TPayload, TResult> {
    if (options.idempotencyKey) {
      const existingId = this.idempotencyIndex.get(options.idempotencyKey);
      if (existingId) {
        const existingJob = this.jobs.get(existingId);
        if (existingJob && existingJob.status !== 'failed' && existingJob.status !== 'dead_letter') {
          return existingJob as JobRecord<TPayload, TResult>;
        }
      }
    }

    const priorityMap: Record<NonNullable<JobOptions['priority']>, number> = {
      critical: 100,
      high: 75,
      normal: 50,
      low: 25,
    };

    const id = `job_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const job: JobRecord<TPayload, TResult> = {
      id,
      type,
      status: 'pending',
      priority: priorityMap[options.priority ?? 'normal'],
      payload,
      retries: 0,
      maxRetries: options.maxRetries ?? 3,
      backoffMs: options.backoffMs ?? 1000,
      idempotencyKey: options.idempotencyKey,
      createdAt: new Date().toISOString(),
      progressPercent: 0,
    };

    this.jobs.set(id, job as JobRecord);
    if (options.idempotencyKey) {
      this.idempotencyIndex.set(options.idempotencyKey, id);
    }
    this.totalEnqueued += 1;

    // Trigger immediate loop kick
    setImmediate(() => this.processNextBatch());
    return job;
  }

  /**
   * Retrieves a job by ID.
   */
  public getJob<TPayload = unknown, TResult = unknown>(
    id: string,
  ): JobRecord<TPayload, TResult> | null {
    const job = this.jobs.get(id);
    return (job as JobRecord<TPayload, TResult>) || null;
  }

  /**
   * Returns high-level metrics for administrative monitoring.
   */
  public getMetrics(): QueueMetrics {
    let pending = 0;
    let processing = 0;
    let completed = 0;
    let failed = 0;
    let deadLetter = 0;

    for (const job of this.jobs.values()) {
      switch (job.status) {
        case 'pending':
          pending += 1;
          break;
        case 'processing':
          processing += 1;
          break;
        case 'completed':
          completed += 1;
          break;
        case 'failed':
          failed += 1;
          break;
        case 'dead_letter':
          deadLetter += 1;
          break;
      }
    }

    const avgDurationMs =
      this.durations.length > 0
        ? Math.round(this.durations.reduce((a, b) => a + b, 0) / this.durations.length)
        : 0;

    return {
      totalEnqueued: this.totalEnqueued,
      pendingCount: pending,
      processingCount: processing,
      completedCount: completed,
      failedCount: failed,
      deadLetterCount: deadLetter,
      avgDurationMs,
    };
  }

  /**
   * Process next pending job in order of priority and arrival.
   */
  private async processNextBatch(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const pendingJobs = Array.from(this.jobs.values())
        .filter((j) => j.status === 'pending')
        .sort((a, b) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt));

      if (pendingJobs.length === 0) {
        this.isProcessing = false;
        return;
      }

      const job = pendingJobs[0];
      const worker = this.workers.get(job.type);

      if (!worker) {
        // No registered worker; retain in pending state until registered
        this.isProcessing = false;
        return;
      }

      job.status = 'processing';
      job.startedAt = new Date().toISOString();
      const startTime = Date.now();

      try {
        const updateProgress = (percent: number) => {
          job.progressPercent = Math.max(0, Math.min(100, Math.round(percent)));
        };

        const result = await worker(job, updateProgress);
        const duration = Date.now() - startTime;
        job.status = 'completed';
        job.result = result;
        job.completedAt = new Date().toISOString();
        job.progressPercent = 100;
        job.executionDurationMs = duration;

        this.durations.push(duration);
        if (this.durations.length > 200) {
          this.durations.shift();
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        job.retries += 1;
        job.error = errMsg;

        if (job.retries >= job.maxRetries) {
          job.status = 'dead_letter';
          job.completedAt = new Date().toISOString();
        } else {
          job.status = 'failed';
          const backoff = job.backoffMs * Math.pow(2, job.retries - 1);
          // Reschedule after exponential backoff
          setTimeout(() => {
            if (job.status === 'failed') {
              job.status = 'pending';
            }
          }, backoff);
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }

  public destroy(): void {
    if (this.queueInterval) {
      clearInterval(this.queueInterval);
      this.queueInterval = null;
    }
    this.jobs.clear();
    this.idempotencyIndex.clear();
    this.workers.clear();
  }
}

export const backgroundJobQueue = new BackgroundJobQueue();
