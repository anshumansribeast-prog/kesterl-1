import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWebsiteBuildExecutionOutcome,
  evaluateTaskPlanForTurn,
  findLatestTaskPlanInHistory,
  formatTaskPlanProgressReport,
  formatTaskPlanSystemDirective,
  recordTaskExecutionError,
} from './taskPlanner.ts';

test('TEST 1: Simple factual explanation does not generate unnecessary phases', () => {
  const res = evaluateTaskPlanForTurn({
    userText: 'Explain how black holes work.',
  });
  assert.equal(res.shouldPlan, false);
  assert.equal(res.mode, 'direct_answer');
  assert.equal(res.complexity, 'simple');
  assert.equal(res.activePlan, null);
});

test('TEST 2: Portfolio website generates a short 3-4 phase execution plan', () => {
  const res = evaluateTaskPlanForTurn({
    userText: 'Create a personal portfolio website.',
  });
  assert.equal(res.shouldPlan, true);
  assert.equal(res.complexity, 'moderate');
  assert.ok(res.activePlan);
  assert.ok(res.activePlan.phases.length >= 3 && res.activePlan.phases.length <= 4);
  for (const phase of res.activePlan.phases) {
    assert.ok(phase.tasks.length >= 2);
  }
  assert.ok(res.activePlan.phases[1].dependsOnPhaseIds.includes('p-1'));
});

test('TEST 3: Complete e-commerce platform generates 4-6 dynamic phases with dependencies', () => {
  const res = evaluateTaskPlanForTurn({
    userText: 'Build a complete e-commerce platform.',
  });
  assert.equal(res.shouldPlan, true);
  assert.equal(res.complexity, 'large');
  assert.ok(res.activePlan);
  assert.ok(res.activePlan.phases.length >= 4 && res.activePlan.phases.length <= 6);
  const allTaskText = res.activePlan.phases.flatMap((p) => p.tasks.map((t) => t.label)).join(' ');
  assert.match(allTaskText, /Catalog|Cart|Checkout|Order/i);
  assert.ok(res.activePlan.phases.some((p) => p.dependsOnPhaseIds.length > 0));
});

test('TEST 4: School management system decomposes explicitly named modules', () => {
  const res = evaluateTaskPlanForTurn({
    userText:
      'Create a school management system with student records, attendance, fees, examinations, and administration.',
  });
  assert.equal(res.shouldPlan, true);
  assert.equal(res.complexity, 'large');
  assert.ok(res.activePlan);
  const allLabels = res.activePlan.phases.flatMap((p) => p.tasks.map((t) => t.label)).join(' ');
  assert.match(allLabels, /Student Records/i);
  assert.match(allLabels, /Attendance/i);
  assert.match(allLabels, /Fees/i);
  assert.match(allLabels, /Examinations/i);
  assert.match(allLabels, /Administration/i);
});

test('TEST 5: Database technology change plans audit, schema/adapter, cutover, and validation', () => {
  const res = evaluateTaskPlanForTurn({
    userText: 'Change the database technology in our existing project.',
  });
  assert.equal(res.shouldPlan, true);
  assert.equal(res.mode, 'migration_plan');
  assert.ok(res.activePlan);
  assert.equal(res.activePlan.phases.length, 4);
  assert.match(res.activePlan.phases[0].title, /Audit/i);
  assert.match(res.activePlan.phases[1].title, /Schema|Adapter/i);
  assert.match(res.activePlan.phases[2].title, /Cutover|Consumer/i);
  assert.match(res.activePlan.phases[3].title, /Validation|Rollback/i);
});

test('TEST 6: Adding a feature preserves existing project plan and completed tasks', () => {
  const initial = evaluateTaskPlanForTurn({
    userText: 'Create a school management system with student records, attendance, and fees.',
  });
  assert.ok(initial.activePlan);
  const executed = applyWebsiteBuildExecutionOutcome(initial.activePlan, {
    passedValidation: true,
    isSingleFilePreview: true,
  });
  assert.ok(executed.progress.completedTasks > 0);
  // Backend/server API task remains honestly pending for single-file previews
  const backendPending = executed.phases
    .flatMap((p) => p.tasks)
    .some((t) => /REST APIs|role-based authentication/i.test(t.label) && t.status === 'pending');
  assert.equal(backendPending, true);

  const followUp = evaluateTaskPlanForTurn({
    userText: 'Add a new library module to the project we were working on.',
    previousPlan: executed,
  });
  assert.equal(followUp.mode, 'update_plan');
  assert.ok(followUp.activePlan);
  assert.equal(followUp.activePlan.revision, executed.revision + 1);
  assert.equal(followUp.activePlan.projectTitle, executed.projectTitle);
  assert.equal(followUp.activePlan.phases[0].status, 'completed');
  const hasNewTask = followUp.activePlan.phases
    .flatMap((p) => p.tasks)
    .some((t) => /library module/i.test(t.label));
  assert.equal(hasNewTask, true);
});

test('TEST 7: Skipping current phase respects dependencies and blocks dependent tasks', () => {
  const initial = evaluateTaskPlanForTurn({
    userText: 'Build a complete e-commerce platform.',
  });
  assert.ok(initial.activePlan);
  const skipped = evaluateTaskPlanForTurn({
    userText: 'Skip the current phase and implement the next independent task.',
    previousPlan: initial.activePlan,
  });
  assert.equal(skipped.mode, 'skip_and_advance');
  assert.ok(skipped.activePlan);
  assert.equal(skipped.activePlan.phases[0].status, 'skipped');
  assert.ok(skipped.activePlan.progress.blockedTasks >= 1);
  assert.match(skipped.skipOutcomeNote ?? '', /Skipped/i);
  assert.match(skipped.skipOutcomeNote ?? '', /blocked/i);
});

test('Progress queries, error tracking, specialized scope notice, and history lookup work honestly', () => {
  const specialized = evaluateTaskPlanForTurn({
    userText: 'Build a multi-region Kubernetes distributed consensus engine from scratch.',
  });
  assert.equal(specialized.exceedsNormalScope, true);
  assert.equal(specialized.complexity, 'specialized_exceeds_scope');
  assert.ok(specialized.activePlan?.scopeNote);

  const base = evaluateTaskPlanForTurn({
    userText: 'Create a personal portfolio website.',
  }).activePlan!;
  const withErr = recordTaskExecutionError(base, 't-2.1', 'CSS overflow on mobile', 'Switch nav to flex-wrap');
  assert.equal(withErr.progress.failedTasks, 1);
  assert.equal(withErr.phases[1].status, 'failed');

  const recovered = findLatestTaskPlanInHistory([{ taskPlan: withErr }]);
  assert.ok(recovered);

  const progress = evaluateTaskPlanForTurn({
    userText: 'What is our project progress?',
    previousPlan: recovered,
  });
  assert.equal(progress.mode, 'progress_query');
  const report = formatTaskPlanProgressReport(progress.activePlan!);
  assert.match(report, /Project Progress:/);
  assert.match(report, /CSS overflow on mobile/);

  const directive = formatTaskPlanSystemDirective(progress.activePlan!);
  assert.match(directive, /Never mark unexecuted/);
});
