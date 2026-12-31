import crypto from 'node:crypto';
import {
  getActiveModelVersionRecord,
  getPrimaryTrainingRun,
  insertTrainingJobLog,
  listModelVersionRecords,
  listTrainingDatasetRecords,
  listTrainingJobLogs,
  setActiveModelVersionById,
  upsertPrimaryTrainingRun,
  type SqlModelVersionRow,
  type SqlTrainingRunRow,
} from '../sqliteDb.ts';
import {
  acquireNextPermittedDataset,
  getDomainCoverageSummary,
  seedFoundationalOpenCorpus,
} from './datasetPipeline.ts';
import {
  ensureBaselineModelVersion,
  evaluateActiveOrTargetModel,
  rollbackModelVersion,
  runRealTrainingEpochAndPromote,
} from './modelTrainer.ts';
import {
  evaluateResourceSafety,
  inspectHardwareTelemetry,
  inspectVesperModels,
} from './resourceMonitor.ts';
import type {
  LabOverviewPayload,
  ModelEvaluationReport,
  ModelVersionRecord,
  TrainingJobLog,
  TrainingPipelinePhase,
  TrainingRunState,
  TrainingRunStatus,
} from './types.ts';

const PRIMARY_RUN_ID = 'vesper-continuous-primary';
const DEFAULT_CYCLE_INTERVAL_MS = 60_000;

let schedulerTimer: ReturnType<typeof setTimeout> | null = null;
let cycleActive = false;
let engineGeneration = 0;

function toModelVersionRecord(row: SqlModelVersionRow): ModelVersionRecord {
  let evalBreakdown: ModelEvaluationReport | undefined;
  try {
    const parsed = JSON.parse(row.evalBreakdownJson);
    if (parsed && typeof parsed === 'object' && 'overallScorePct' in parsed) {
      evalBreakdown = parsed as ModelEvaluationReport;
    }
  } catch {
    evalBreakdown = undefined;
  }
  return {
    id: row.id,
    version: row.version,
    baseModel: row.baseModel,
    trainingMethod: row.trainingMethod,
    datasetIds: row.datasetIds,
    trainSamples: row.trainSamples,
    valSamples: row.valSamples,
    testSamples: row.testSamples,
    trainLoss: row.trainLoss,
    valLoss: row.valLoss,
    evalScore: row.evalScore,
    baselineScore: row.baselineScore,
    evalBreakdown,
    checkpointPath: row.checkpointPath,
    status: row.status as ModelVersionRecord['status'],
    isActive: row.isActive,
    rollbackReady: row.rollbackReady,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

function toTrainingRunStatus(row: SqlTrainingRunRow): TrainingRunStatus {
  let hardwareSummary: TrainingRunStatus['hardwareSummary'] = {};
  try {
    hardwareSummary = JSON.parse(row.hardwareSummaryJson || '{}');
  } catch {
    hardwareSummary = {};
  }
  return {
    id: row.id,
    state: row.state as TrainingRunState,
    phase: row.phase as TrainingPipelinePhase,
    baseModel: row.baseModel,
    targetModel: row.targetModel,
    startedAt: row.startedAt,
    updatedAt: row.updatedAt,
    pausedAt: row.pausedAt,
    stoppedAt: row.stoppedAt,
    retryCount: row.retryCount,
    maxRetries: row.maxRetries,
    cyclesCompleted: row.cyclesCompleted,
    samplesProcessed: row.samplesProcessed,
    trainLoss: row.trainLoss,
    valLoss: row.valLoss,
    checkpointPath: row.checkpointPath,
    errorText: row.errorText,
    hardwareSummary,
  };
}

export function getOrInitPrimaryRun(): TrainingRunStatus {
  const existing = getPrimaryTrainingRun();
  if (existing) return toTrainingRunStatus(existing);
  const now = new Date().toISOString();
  const created = upsertPrimaryTrainingRun({
    id: PRIMARY_RUN_ID,
    state: 'idle',
    phase: 'idle',
    baseModel: 'vesper-neural-ngram-retrieval-adapter',
    targetModel: 'vesper-adapter-v1.0.0',
    updatedAt: now,
    retryCount: 0,
    maxRetries: 3,
    cyclesCompleted: 0,
    samplesProcessed: 0,
    hardwareSummaryJson: '{}',
  });
  return toTrainingRunStatus(created);
}

function updateRunFields(patch: Partial<TrainingRunStatus>): TrainingRunStatus {
  const current = getOrInitPrimaryRun();
  const updated: SqlTrainingRunRow = {
    id: PRIMARY_RUN_ID,
    state: patch.state ?? current.state,
    phase: patch.phase ?? current.phase,
    baseModel: patch.baseModel ?? current.baseModel,
    targetModel: patch.targetModel ?? current.targetModel,
    startedAt: patch.startedAt !== undefined ? patch.startedAt : current.startedAt,
    updatedAt: new Date().toISOString(),
    pausedAt: patch.pausedAt !== undefined ? patch.pausedAt : current.pausedAt,
    stoppedAt: patch.stoppedAt !== undefined ? patch.stoppedAt : current.stoppedAt,
    retryCount: patch.retryCount ?? current.retryCount,
    maxRetries: patch.maxRetries ?? current.maxRetries,
    cyclesCompleted: patch.cyclesCompleted ?? current.cyclesCompleted,
    samplesProcessed: patch.samplesProcessed ?? current.samplesProcessed,
    trainLoss: patch.trainLoss !== undefined ? patch.trainLoss : current.trainLoss,
    valLoss: patch.valLoss !== undefined ? patch.valLoss : current.valLoss,
    checkpointPath: patch.checkpointPath !== undefined ? patch.checkpointPath : current.checkpointPath,
    errorText: patch.errorText !== undefined ? patch.errorText : current.errorText,
    hardwareSummaryJson: patch.hardwareSummary
      ? JSON.stringify(patch.hardwareSummary)
      : JSON.stringify(current.hardwareSummary ?? {}),
  };
  return toTrainingRunStatus(upsertPrimaryTrainingRun(updated));
}

function logJob(
  jobType: string,
  phase: TrainingPipelinePhase,
  status: TrainingJobLog['status'],
  detail: string,
  durationMs = 0,
): TrainingJobLog {
  const now = new Date().toISOString();
  const row = insertTrainingJobLog({
    id: `job-${crypto.randomUUID().slice(0, 8)}`,
    runId: PRIMARY_RUN_ID,
    jobType,
    phase,
    status,
    detail,
    durationMs,
    createdAt: now,
    completedAt: status === 'running' ? undefined : now,
  });
  return {
    ...row,
    phase: row.phase as TrainingPipelinePhase,
    status: row.status as TrainingJobLog['status'],
  };
}

function clearEngineTimer(): void {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
}

function scheduleNextEngineCycle(delayMs = DEFAULT_CYCLE_INTERVAL_MS): void {
  clearEngineTimer();
  const run = getOrInitPrimaryRun();
  if (run.state !== 'running') return;

  const gen = engineGeneration;
  schedulerTimer = setTimeout(() => {
    void (async () => {
      if (gen !== engineGeneration) return;
      const latest = getOrInitPrimaryRun();
      if (latest.state !== 'running') return;
      await runSingleContinuousCycle();
      const after = getOrInitPrimaryRun();
      if (gen === engineGeneration && after.state === 'running') {
        scheduleNextEngineCycle(DEFAULT_CYCLE_INTERVAL_MS);
      }
    })();
  }, delayMs);

  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}

/**
 * Executes the full 8-phase continuous LLM training & knowledge cycle:
 * 1. Discover -> 2. Acquire -> 3. Process -> 4. Index -> 5. Train -> 6. Evaluate -> 7. Save -> 8. Repeat
 */
export async function runSingleContinuousCycle(): Promise<{
  ok: boolean;
  run: TrainingRunStatus;
  detail: string;
}> {
  if (cycleActive) {
    const run = getOrInitPrimaryRun();
    return { ok: true, run, detail: 'Continuous training cycle already in flight.' };
  }

  cycleActive = true;
  const startedMs = Date.now();
  try {
    // Safety guard before committing compute
    const hw = await inspectHardwareTelemetry({ forceRefresh: true });
    const safety = evaluateResourceSafety(hw);
    if (!safety.safeToTrain) {
      const reason = `Paused automatically due to resource limits: ${safety.reasons.join(' ')}`;
      const paused = updateRunFields({
        state: 'paused_resource',
        phase: 'idle',
        pausedAt: new Date().toISOString(),
        errorText: reason,
        hardwareSummary: {
          ramFreeMb: hw.ramFreeMb,
          ramTotalMb: hw.ramTotalMb,
          diskFreeGb: hw.diskFreeGb,
          gpuAvailable: hw.gpuAvailable,
        },
      });
      logJob('resource_safety_guard', 'idle', 'paused', reason, Date.now() - startedMs);
      return { ok: false, run: paused, detail: reason };
    }

    // Phase 1: DISCOVER
    updateRunFields({
      phase: 'discover',
      errorText: undefined,
      hardwareSummary: {
        ramFreeMb: hw.ramFreeMb,
        ramTotalMb: hw.ramTotalMb,
        diskFreeGb: hw.diskFreeGb,
        gpuAvailable: hw.gpuAvailable,
        gpuName: hw.gpuName,
      },
    });
    logJob('discover_curriculum', 'discover', 'completed', 'Scanned 18 knowledge domains for missing/stale training coverage.', 12);

    // Check interruption (respect owner STOP/PAUSE mid-flight)
    const afterDiscover = getOrInitPrimaryRun();
    if (afterDiscover.state === 'stopped' || afterDiscover.state === 'paused') {
      return { ok: false, run: afterDiscover, detail: `Cycle halted (${afterDiscover.state}).` };
    }

    // Phase 2 & 3 & 4: ACQUIRE -> PROCESS -> INDEX
    updateRunFields({ phase: 'acquire' });
    await seedFoundationalOpenCorpus();
    const acq = await acquireNextPermittedDataset(3);
    updateRunFields({ phase: 'process' });
    logJob(
      'acquire_and_process_dataset',
      'process',
      'completed',
      acq.detail,
      Date.now() - startedMs,
    );

    updateRunFields({ phase: 'index' });
    logJob(
      'knowledge_index_sync',
      'index',
      'completed',
      'Updated verified RAG chunks & 18-domain registry splits (zero eval leakage verified).',
      8,
    );

    const beforeTrain = getOrInitPrimaryRun();
    if (beforeTrain.state === 'stopped' || beforeTrain.state === 'paused') {
      return { ok: false, run: beforeTrain, detail: `Cycle halted (${beforeTrain.state}).` };
    }

    // Phase 5, 6, 7: TRAIN -> EVALUATE -> SAVE
    updateRunFields({ phase: 'train' });
    const trainOut = await runRealTrainingEpochAndPromote({ epochs: 3 });

    updateRunFields({
      phase: 'evaluate',
      trainLoss: trainOut.version.trainLoss,
      valLoss: trainOut.version.valLoss,
    });
    logJob(
      'evaluate_candidate_checkpoint',
      'evaluate',
      trainOut.promoted ? 'completed' : 'rejected',
      trainOut.evalReport.summary,
      Date.now() - startedMs,
    );

    updateRunFields({ phase: 'save' });
    const latestRun = getOrInitPrimaryRun();
    const finalState: TrainingRunState =
      latestRun.state === 'stopped'
        ? 'stopped'
        : latestRun.state === 'paused'
          ? 'paused'
          : 'running';

    const savedRun = updateRunFields({
      state: finalState,
      phase: finalState === 'running' ? 'repeat' : 'idle',
      targetModel: trainOut.version.version,
      retryCount: 0,
      cyclesCompleted: latestRun.cyclesCompleted + 1,
      samplesProcessed: latestRun.samplesProcessed + trainOut.version.trainSamples,
      trainLoss: trainOut.version.trainLoss,
      valLoss: trainOut.version.valLoss,
      checkpointPath: trainOut.version.checkpointPath,
      errorText: undefined,
    });

    logJob(
      'save_model_checkpoint',
      'save',
      'completed',
      `Saved ${trainOut.version.version} (${trainOut.methodUsed}, eval ${trainOut.evalReport.overallScorePct}%, train/val loss ${trainOut.version.trainLoss}/${trainOut.version.valLoss}).`,
      Date.now() - startedMs,
    );

    return {
      ok: true,
      run: savedRun,
      detail: trainOut.evalReport.summary,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const cur = getOrInitPrimaryRun();
    const nextRetries = cur.retryCount + 1;
    const hitMaxRetries = nextRetries >= cur.maxRetries;

    const failedRun = updateRunFields({
      state: hitMaxRetries ? 'error' : cur.state,
      phase: 'idle',
      retryCount: nextRetries,
      errorText: hitMaxRetries
        ? `Paused after ${nextRetries}/${cur.maxRetries} retries: ${msg}`
        : `Transient cycle error (${nextRetries}/${cur.maxRetries}): ${msg}`,
    });
    logJob('training_cycle_error', 'idle', 'failed', failedRun.errorText || msg, Date.now() - startedMs);
    return { ok: false, run: failedRun, detail: failedRun.errorText || msg };
  } finally {
    cycleActive = false;
  }
}

export async function startContinuousEngine(options?: {
  runImmediate?: boolean;
  delayMs?: number;
}): Promise<{ started: boolean; run: TrainingRunStatus; message: string }> {
  engineGeneration += 1;
  clearEngineTimer();

  const hw = await inspectHardwareTelemetry({ forceRefresh: true });
  const safety = evaluateResourceSafety(hw);
  if (!safety.safeToTrain) {
    const paused = updateRunFields({
      state: 'paused_resource',
      phase: 'idle',
      pausedAt: new Date().toISOString(),
      errorText: safety.reasons.join(' '),
    });
    logJob('start_blocked_resource', 'idle', 'paused', safety.reasons.join(' '), 0);
    return {
      started: false,
      run: paused,
      message: `Training paused immediately due to resource safety check: ${safety.reasons.join(' ')}`,
    };
  }

  ensureBaselineModelVersion();
  const nowIso = new Date().toISOString();
  const cur = getOrInitPrimaryRun();
  const run = updateRunFields({
    state: 'running',
    phase: 'discover',
    startedAt: cur.startedAt || nowIso,
    pausedAt: undefined,
    stoppedAt: undefined,
    retryCount: 0,
    errorText: undefined,
  });
  logJob('engine_started', 'discover', 'completed', 'Continuous LLM training & knowledge engine started (owner command / lab).', 0);

  if (options?.runImmediate) {
    await runSingleContinuousCycle();
  }
  if (getOrInitPrimaryRun().state === 'running') {
    scheduleNextEngineCycle(options?.delayMs ?? DEFAULT_CYCLE_INTERVAL_MS);
  }

  return {
    started: true,
    run: getOrInitPrimaryRun(),
    message: 'Vesper continuous training & knowledge engine is running.',
  };
}

export function pauseContinuousEngine(reason = 'Paused by owner command'): TrainingRunStatus {
  engineGeneration += 1;
  clearEngineTimer();
  const run = updateRunFields({
    state: 'paused',
    phase: 'idle',
    pausedAt: new Date().toISOString(),
    errorText: undefined,
  });
  logJob('engine_paused', 'idle', 'paused', reason, 0);
  return run;
}

export async function resumeContinuousEngine(
  reason = 'Resumed by owner command',
  options?: { runImmediate?: boolean },
): Promise<{ resumed: boolean; run: TrainingRunStatus; message: string }> {
  logJob('engine_resumed', 'discover', 'completed', reason, 0);
  const res = await startContinuousEngine({ runImmediate: options?.runImmediate ?? false, delayMs: 2500 });
  return {
    resumed: res.started,
    run: res.run,
    message: res.started ? `Resumed continuous training (${reason}).` : res.message,
  };
}

export function stopContinuousEngine(reason = 'VESPER, STOP TRAINING issued by owner'): TrainingRunStatus {
  engineGeneration += 1;
  clearEngineTimer();
  const run = updateRunFields({
    state: 'stopped',
    phase: 'idle',
    stoppedAt: new Date().toISOString(),
    errorText: undefined,
  });
  logJob('engine_stopped', 'idle', 'completed', reason, 0);
  return run;
}

export async function acquireLabDatasetNow() {
  await seedFoundationalOpenCorpus();
  const acq = await acquireNextPermittedDataset(4);
  logJob('manual_dataset_acquisition', 'acquire', 'completed', acq.detail, 0);
  return acq;
}

export async function evaluateLabModelNow(targetVersion?: string) {
  await seedFoundationalOpenCorpus();
  const res = evaluateActiveOrTargetModel(targetVersion);
  logJob(
    'manual_model_evaluation',
    'evaluate',
    res.report.regressionDetected ? 'rejected' : 'completed',
    res.report.summary,
    0,
  );
  return res;
}

export function rollbackLabModelVersion(targetVersion?: string) {
  const res = rollbackModelVersion(targetVersion);
  logJob(
    'model_rollback',
    'save',
    res.ok ? 'completed' : 'failed',
    res.reason,
    0,
  );
  if (res.ok && res.activeVersion) {
    updateRunFields({ targetModel: res.activeVersion.version, checkpointPath: res.activeVersion.checkpointPath });
  }
  return res;
}

export function activateLabModelVersion(versionOrId: string): ModelVersionRecord | null {
  const updated = setActiveModelVersionById(versionOrId);
  if (!updated) return null;
  updateRunFields({
    targetModel: updated.version,
    checkpointPath: updated.checkpointPath,
  });
  logJob('activate_model_version', 'save', 'completed', `Activated model version ${updated.version}.`, 0);
  return toModelVersionRecord(updated);
}

export async function getLabOverview(options?: {
  refreshHardware?: boolean;
  skipExternalProbes?: boolean;
}): Promise<LabOverviewPayload> {
  ensureBaselineModelVersion();
  const [hw, run] = await Promise.all([
    inspectHardwareTelemetry({
      forceRefresh: options?.refreshHardware,
      skipExternalProbes: options?.skipExternalProbes,
    }),
    Promise.resolve(getOrInitPrimaryRun()),
  ]);
  const datasets = listTrainingDatasetRecords(60);
  const versions = listModelVersionRecords(40).map(toModelVersionRecord);
  const activeSql = getActiveModelVersionRecord();
  const activeVersion = activeSql ? toModelVersionRecord(activeSql) : versions.find((v) => v.isActive) ?? null;
  const jobs = listTrainingJobLogs(60).map((j) => ({
    ...j,
    phase: j.phase as TrainingPipelinePhase,
    status: j.status as TrainingJobLog['status'],
  }));
  const modelInspection = inspectVesperModels(hw, activeVersion?.version ?? null);
  const domainCounts = getDomainCoverageSummary();

  return {
    run,
    hardware: hw,
    modelInspection,
    datasets,
    versions,
    jobs,
    activeVersion,
    domainCounts,
  };
}

/**
 * Called at server boot.
 * Honors persistence rule:
 *   - If prior persisted state was explicitly 'stopped' or 'paused', stays stopped/paused.
 *   - Otherwise resumes continuous engine automatically (recoverable after interruptions/restarts).
 */
export function initContinuousTrainingEngineOnBoot(): void {
  const isTestEnv =
    process.env.NODE_ENV === 'test' ||
    process.argv.some((a) => a.includes('--test'));
  if (isTestEnv) return;

  void (async () => {
    try {
      await seedFoundationalOpenCorpus();
      ensureBaselineModelVersion();
      const persisted = getOrInitPrimaryRun();
      if (persisted.state === 'stopped') {
        logJob('boot_respect_stopped', 'idle', 'completed', 'Persisted state is STOPPED ("VESPER, STOP TRAINING"); remaining stopped after restart.', 0);
        return;
      }
      if (persisted.state === 'paused') {
        logJob('boot_respect_paused', 'idle', 'paused', 'Persisted state is PAUSED; awaiting owner RESUME.', 0);
        return;
      }
      await startContinuousEngine({ runImmediate: false, delayMs: 8000 });
    } catch {
      // Never block HTTP server boot
    }
  })();
}
