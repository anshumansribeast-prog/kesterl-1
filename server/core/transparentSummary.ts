/**
 * Vesper Core — Transparent Intelligence Activity Summary (Project Vesper Feature G)
 *
 * Produces a concise, honest activity breakdown strictly from executed backend
 * telemetry and real verification checks:
 *   UNDERSTOOD / PLANNED / EXECUTED / VERIFIED / REMAINING
 *
 * Never invents background jobs, unrun tests, or fictional progress.
 */

import type {
  EpistemicBreakdown,
  RouteDecision,
  TransparentActivitySummary,
} from '../../src/types/assistant.ts';
import type { VerificationCheckResult } from './intelligenceMirror.ts';
import type { IntentOutcomeSpec } from './intentEngine.ts';
import type { ReasoningPlan } from './reasoningEngine.ts';

export function buildTransparentActivitySummary(input: {
  route: RouteDecision;
  userText: string;
  outcomeSpec?: IntentOutcomeSpec;
  reasoningPlan?: ReasoningPlan;
  stepsExecutedLabels: string[];
  toolsExecuted?: string[];
  sourcesCount: number;
  hasArtifact?: boolean;
  artifactTitle?: string;
  exportFilesCount?: number;
  verificationChecks: VerificationCheckResult[];
  epistemicBreakdown: EpistemicBreakdown;
  knowledgeGapMissingTopics: string[];
  needsExternalResearch: boolean;
}): TransparentActivitySummary | undefined {
  // Keep simple conversational greetings lightweight (no noisy report box)
  const wordCount = input.userText.trim().split(/\s+/).filter(Boolean).length;
  const isComplexOrDeliverable =
    input.route === 'website_builder' ||
    input.route === 'image_generator' ||
    input.route === 'project_audit' ||
    input.route === 'google_search' ||
    input.reasoningPlan?.complexity === 'high' ||
    input.reasoningPlan?.complexity === 'medium' ||
    (input.toolsExecuted?.length ?? 0) > 0 ||
    (input.exportFilesCount ?? 0) > 0 ||
    input.verificationChecks.some((c) => c.kind !== 'source_urls') ||
    wordCount >= 14;

  if (!isComplexOrDeliverable) {
    return undefined;
  }

  const understood =
    input.outcomeSpec?.objective ||
    `Address "${input.userText.trim().slice(0, 100)}"`;

  const planned = input.outcomeSpec
    ? `${input.outcomeSpec.expectedOutput} (${input.outcomeSpec.adaptiveStyle} mode${
        input.reasoningPlan ? `, ${input.reasoningPlan.complexity} reasoning` : ''
      })`
    : input.reasoningPlan
      ? `${input.reasoningPlan.taskKind} workflow (${input.reasoningPlan.complexity} complexity)`
      : `Direct ${input.route.replace(/_/g, ' ')} execution`;

  const executed: string[] = [];
  if (input.hasArtifact && input.artifactTitle) {
    executed.push(`Built artifact: ${input.artifactTitle}`);
  }
  if (input.toolsExecuted && input.toolsExecuted.length > 0) {
    executed.push(`Ran tool(s): ${input.toolsExecuted.join(', ')}`);
  }
  if (input.exportFilesCount && input.exportFilesCount > 0) {
    executed.push(`Generated ${input.exportFilesCount} structured export file(s)`);
  }
  if (input.sourcesCount > 0) {
    executed.push(`Retrieved & attributed ${input.sourcesCount} traceable source(s)`);
  }
  if (executed.length === 0 && input.stepsExecutedLabels.length > 0) {
    executed.push(...input.stepsExecutedLabels.slice(0, 3));
  }
  if (executed.length === 0) {
    executed.push('Synthesized response from active model & conversation context');
  }

  const verified = [...input.epistemicBreakdown.tested];
  if (verified.length === 0) {
    verified.push('No automated code/math check applicable; answer rests on text synthesis');
  }

  const remaining: string[] = [];
  for (const item of input.epistemicBreakdown.untested) {
    remaining.push(item);
  }
  for (const topic of input.knowledgeGapMissingTopics) {
    remaining.push(`Needs verification or additional detail: ${topic}`);
  }
  if (input.needsExternalResearch && input.sourcesCount === 0) {
    remaining.push('External live verification not attached for this response');
  }

  return {
    understood,
    planned,
    executed: executed.slice(0, 4),
    verified: verified.slice(0, 4),
    remaining: Array.from(new Set(remaining)).slice(0, 4),
  };
}
