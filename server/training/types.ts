/**
 * Vesper Continuous LLM Training & Knowledge Development Engine — Core Types
 */

export type TrainingRunState = 'idle' | 'running' | 'paused' | 'paused_resource' | 'stopped' | 'error';

export type TrainingPipelinePhase =
  | 'idle'
  | 'discover'
  | 'acquire'
  | 'process'
  | 'index'
  | 'train'
  | 'evaluate'
  | 'save'
  | 'repeat';

export type EighteenKnowledgeDomain =
  | 'General knowledge'
  | 'Mathematics'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Computer science'
  | 'Programming'
  | 'Artificial intelligence'
  | 'Engineering'
  | 'Astronomy'
  | 'History'
  | 'Geography'
  | 'Economics'
  | 'Business'
  | 'Literature'
  | 'Languages'
  | 'Technology'
  | 'Research methodology';

export const EIGHTEEN_KNOWLEDGE_DOMAINS: readonly EighteenKnowledgeDomain[] = [
  'General knowledge',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer science',
  'Programming',
  'Artificial intelligence',
  'Engineering',
  'Astronomy',
  'History',
  'Geography',
  'Economics',
  'Business',
  'Literature',
  'Languages',
  'Technology',
  'Research methodology',
] as const;

export interface HardwareTelemetryReport {
  checkedAt: string;
  hostname: string;
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  loadAvg1m: number;
  ramTotalMb: number;
  ramFreeMb: number;
  ramUsedPct: number;
  diskTotalGb: number;
  diskFreeGb: number;
  gpuAvailable: boolean;
  gpuName: string | null;
  gpuVramTotalMb: number | null;
  gpuVramFreeMb: number | null;
  gpuTempC: number | null;
  pythonVersion: string | null;
  pytorchAvailable: boolean;
  transformersAvailable: boolean;
  peftAvailable: boolean;
  datasetsAvailable: boolean;
  ollamaReachable: boolean;
  ollamaModels: string[];
  safeToTrain: boolean;
  safetyReasons: string[];
}

export interface ModelInspectionReport {
  primaryChatProvider: string;
  primaryChatModel: string;
  primaryChatContextWindow: number;
  primaryChatWeightsTunable: boolean;
  primaryChatNote: string;
  activeAdapterVersion: string | null;
  trainableLocalTarget: string;
  trainableMethod: 'lora_peft_gpu' | 'cpu_statistical_neural_adapter';
  loraScriptReady: boolean;
  loraScriptPath: string;
}

export interface TrainingDatasetRecord {
  id: string;
  name: string;
  source: string;
  sourceUrl?: string;
  license: string;
  licenseStatus: 'permitted' | 'rejected_license' | 'rejected_security' | 'unverified';
  downloadedAt: string;
  fileSizeBytes: number;
  recordCount: number;
  trainCount: number;
  validationCount: number;
  testCount: number;
  processingStatus: 'ready' | 'processing' | 'rejected' | 'failed';
  qualityScore: number;
  categories: string[];
  sha256: string;
  storagePath: string;
  rejectionReason?: string;
  updatedAt: string;
}

export interface TrainingRunStatus {
  id: string;
  state: TrainingRunState;
  phase: TrainingPipelinePhase;
  baseModel: string;
  targetModel: string;
  startedAt?: string;
  updatedAt: string;
  pausedAt?: string;
  stoppedAt?: string;
  retryCount: number;
  maxRetries: number;
  cyclesCompleted: number;
  samplesProcessed: number;
  trainLoss?: number;
  valLoss?: number;
  checkpointPath?: string;
  errorText?: string;
  hardwareSummary: Partial<HardwareTelemetryReport>;
}

export interface DomainBenchmarkScore {
  domain:
    | 'general_knowledge'
    | 'mathematics'
    | 'programming'
    | 'science'
    | 'multilingual'
    | 'contextual'
    | 'analytical'
    | 'instruction_following';
  label: string;
  passed: number;
  total: number;
  scorePct: number;
}

export interface ModelEvaluationReport {
  evaluatedAt: string;
  modelVersion: string;
  overallScorePct: number;
  baselineScorePct: number;
  deltaPct: number;
  regressionDetected: boolean;
  consistencyPct: number;
  heldOutTestPerplexity: number;
  domains: DomainBenchmarkScore[];
  summary: string;
}

export interface ModelVersionRecord {
  id: string;
  version: string;
  baseModel: string;
  trainingMethod: string;
  datasetIds: string[];
  trainSamples: number;
  valSamples: number;
  testSamples: number;
  trainLoss?: number;
  valLoss?: number;
  evalScore: number;
  baselineScore: number;
  evalBreakdown?: ModelEvaluationReport;
  checkpointPath: string;
  status: 'promoted' | 'rejected_regression' | 'rolled_back' | 'baseline';
  isActive: boolean;
  rollbackReady: boolean;
  notes: string;
  createdAt: string;
}

export interface TrainingJobLog {
  id: string;
  runId: string;
  jobType: string;
  phase: TrainingPipelinePhase;
  status: 'running' | 'completed' | 'paused' | 'failed' | 'rejected';
  detail: string;
  durationMs: number;
  createdAt: string;
  completedAt?: string;
}

export interface LabOverviewPayload {
  run: TrainingRunStatus;
  hardware: HardwareTelemetryReport;
  modelInspection: ModelInspectionReport;
  datasets: TrainingDatasetRecord[];
  versions: ModelVersionRecord[];
  jobs: TrainingJobLog[];
  activeVersion: ModelVersionRecord | null;
  domainCounts: Array<{ domain: string; datasetCount: number; recordCount: number }>;
}
