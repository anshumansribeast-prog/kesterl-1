import type {
  EvaluationMetricSummary,
  ImprovementProposal,
} from '../src/types/assistant.ts';
import {
  buildHonestImprovementRecord,
  classifyImprovementKind,
} from './core/learningEngine.ts';
import {
  addImprovementProposal,
  getEvaluationSummary,
  listImprovementProposals,
  recordEvaluationRun,
  updateImprovementProposalStatus,
} from './sqliteDb.ts';

export function logTurnEvaluation(input: {
  ownerId: string;
  requestSummary: string;
  agentId?: string;
  success: boolean;
  failureCategory?: string;
}): void {
  recordEvaluationRun({
    ownerId: input.ownerId,
    requestSummary: input.requestSummary,
    agentId: input.agentId,
    success: input.success,
    failureCategory: input.failureCategory,
  });
}

export function submitUserEvaluationFeedback(input: {
  ownerId: string;
  requestSummary: string;
  helpful: boolean;
  note?: string;
}): EvaluationMetricSummary {
  recordEvaluationRun({
    ownerId: input.ownerId,
    requestSummary: input.requestSummary,
    success: input.helpful,
    failureCategory: input.helpful ? undefined : 'user_reported_gap',
    feedbackScore: input.helpful ? 1 : -1,
    feedbackNote: input.note,
  });

  if (!input.helpful) {
    const rawRec =
      input.note?.trim() ||
      'Review retrieval depth, grounding evidence, and prompt clarity for this query pattern.';
    const honest = buildHonestImprovementRecord({ summary: rawRec });
    addImprovementProposal({
      category: `User Feedback (${honest.kind.replace(/_/g, ' ')})`,
      failurePattern: input.requestSummary.slice(0, 120),
      recommendation: honest.summary,
    });
  }

  return getEvaluationSummary();
}

export function runControlledSelfEvaluationPass(): {
  summary: EvaluationMetricSummary;
  proposals: ImprovementProposal[];
} {
  const summary = getEvaluationSummary();
  const existing = listImprovementProposals();

  for (const fail of summary.failureCategories) {
    const alreadyProposed = existing.some(
      (p) =>
        (p.failurePattern ?? '').toLowerCase() === fail.category.toLowerCase() &&
        p.status === 'pending_review',
    );
    if (!alreadyProposed && fail.count >= 1) {
      const baseRec =
        fail.category === 'agent_execution_timeout'
          ? 'Reduce subtask payload size or enable bounded chunking for long pipelines.'
          : fail.category === 'approval_required_pause'
            ? 'Approval Gate functioned as designed; keep destructive mutations under human review.'
            : `Add targeted regression test case covering "${fail.category}" before revising prompt or retrieval rules.`;
      const kind = classifyImprovementKind(baseRec);
      const honest = buildHonestImprovementRecord({ summary: baseRec, kind });
      addImprovementProposal({
        category: `Automated Review (${honest.kind.replace(/_/g, ' ')})`,
        failurePattern: fail.category,
        recommendation: honest.summary,
      });
    }
  }

  return {
    summary,
    proposals: listImprovementProposals(),
  };
}

export function reviewImprovementProposal(
  id: string,
  decision: 'accepted' | 'dismissed',
): boolean {
  return updateImprovementProposalStatus(id, decision);
}
