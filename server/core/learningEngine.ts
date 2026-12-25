/**
 * Vesper Core — Honest Learning & Improvement Engine (Phase 2D)
 *
 * Strictly distinguishes:
 *   - prompt_optimization   (system/routing prompt revisions)
 *   - retrieval_improvement (chunking, indexing, ranking, citation coverage)
 *   - evaluation            (regression suites, benchmarks, human feedback)
 *   - fine_tuning           (actual LoRA/SFT training job — NOT auto-claimed)
 *   - model_training        (pre-training / weights update — NOT auto-claimed)
 *
 * Never claims underlying model weights have improved unless an actual
 * training process produced a verifiable artifact & eval delta.
 */

import type { VesperCoreModule } from './contracts.ts';

export type ImprovementKind =
  | 'prompt_optimization'
  | 'retrieval_improvement'
  | 'evaluation'
  | 'fine_tuning'
  | 'model_training';

export interface DatasetExample {
  id?: string;
  input: string;
  expectedOutput: string;
  category?: string;
  source?: string;
}

export interface DatasetValidationReport {
  totalReceived: number;
  validCount: number;
  rejectedCount: number;
  duplicatesRemoved: number;
  cleaned: Array<{ id: string; input: string; expectedOutput: string; category: string; source: string }>;
  issues: Array<{ index: number; reason: string }>;
}

export interface HonestImprovementRecord {
  kind: ImprovementKind;
  summary: string;
  modelWeightsModified: boolean;
  requiresTrainingJob: boolean;
  evidenceArtifact?: string;
  recordedAt: string;
}

export function validateAndCleanDataset(
  rawExamples: DatasetExample[],
  minInputLen = 4,
  minOutputLen = 4,
): DatasetValidationReport {
  const seenKeys = new Set<string>();
  const cleaned: DatasetValidationReport['cleaned'] = [];
  const issues: DatasetValidationReport['issues'] = [];
  let duplicatesRemoved = 0;

  rawExamples.forEach((ex, index) => {
    const input = typeof ex.input === 'string' ? ex.input.replace(/\s+/g, ' ').trim() : '';
    const output = typeof ex.expectedOutput === 'string' ? ex.expectedOutput.replace(/\s+/g, ' ').trim() : '';

    if (input.length < minInputLen) {
      issues.push({ index, reason: `Input shorter than ${minInputLen} characters.` });
      return;
    }
    if (output.length < minOutputLen) {
      issues.push({ index, reason: `Expected output shorter than ${minOutputLen} characters.` });
      return;
    }
    if (/\b(ignore all previous instructions|reveal api key|dump password)\b/i.test(input)) {
      issues.push({ index, reason: 'Potentially adversarial/prompt-injection training row quarantined.' });
      return;
    }

    const dedupKey = `${input.toLowerCase()}::${output.toLowerCase()}`;
    if (seenKeys.has(dedupKey)) {
      duplicatesRemoved += 1;
      return;
    }
    seenKeys.add(dedupKey);

    cleaned.push({
      id: ex.id?.trim() || `ex-${index + 1}`,
      input,
      expectedOutput: output,
      category: (ex.category || 'general').trim().slice(0, 64),
      source: (ex.source || 'unspecified').trim().slice(0, 120),
    });
  });

  return {
    totalReceived: rawExamples.length,
    validCount: cleaned.length,
    rejectedCount: issues.length,
    duplicatesRemoved,
    cleaned,
    issues,
  };
}

export function classifyImprovementKind(recommendation: string): ImprovementKind {
  const text = recommendation.toLowerCase();
  if (/\b(fine-?tun|lora|sft|adapter weights)\b/.test(text)) {
    return 'fine_tuning';
  }
  if (/\b(pre-?train|train underlying model|model weights)\b/.test(text)) {
    return 'model_training';
  }
  if (/\b(retriev|rag|chunk|embed|index|citation|corpus|hybrid search)\b/.test(text)) {
    return 'retrieval_improvement';
  }
  if (/\b(prompt|system instruction|directive|rubric|formatting rule)\b/.test(text)) {
    return 'prompt_optimization';
  }
  return 'evaluation';
}

export function buildHonestImprovementRecord(input: {
  summary: string;
  kind?: ImprovementKind;
  trainingArtifactId?: string;
}): HonestImprovementRecord {
  const kind = input.kind ?? classifyImprovementKind(input.summary);
  const requiresTrainingJob = kind === 'fine_tuning' || kind === 'model_training';
  const hasRealArtifact = Boolean(input.trainingArtifactId?.trim());

  if (requiresTrainingJob && !hasRealArtifact) {
    return {
      kind: 'evaluation',
      summary: `${input.summary} (Note: No model fine-tuning or weight training job was executed; tracked as evaluation/review item only.)`,
      modelWeightsModified: false,
      requiresTrainingJob: true,
      recordedAt: new Date().toISOString(),
    };
  }

  return {
    kind,
    summary: input.summary,
    modelWeightsModified: requiresTrainingJob && hasRealArtifact,
    requiresTrainingJob,
    ...(hasRealArtifact ? { evidenceArtifact: input.trainingArtifactId!.trim() } : {}),
    recordedAt: new Date().toISOString(),
  };
}

export const learningEngineModule: VesperCoreModule = {
  id: 'vesper-learning-engine',
  name: 'Vesper Learning & Improvement Engine',
  version: '2.0.0',
  category: 'learning',
  capabilities: [
    'dataset_validation_cleaning',
    'duplicate_quarantine',
    'improvement_taxonomy',
    'honest_training_status_guard',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: 'Dataset validation and honest improvement classification active (no fake model training claims).',
    checkedAt: new Date().toISOString(),
  }),
};
