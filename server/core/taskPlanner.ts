/**
 * Vesper Core — Structured Task Planning & Execution System
 *
 * Lightweight, deterministic task-planning layer integrated directly into
 * Vesper's existing chat intelligence (no specialist agents, no multi-agent
 * orchestration, no Vesper CIL features, and zero extra LLM calls).
 *
 * Capabilities:
 * - Adaptive complexity assessment (simple questions answer directly with no plan)
 * - Dynamic 3–6 phase generation tailored to the user's actual objective & modules
 * - Actionable task decomposition with explicit task & phase dependencies
 * - Context-preserving updates (feature additions, tech migrations, progress queries)
 * - Safe skip/jump handling that respects dependency constraints
 * - Honest progress tracking & error/recovery recording
 */

import crypto from 'node:crypto';
import type {
  StructuredPlanPhase,
  StructuredPlanTask,
  StructuredTaskPlan,
  TaskExecutionStatus,
  TaskPlanComplexity,
} from '../../src/types/assistant.ts';
import type { VesperCoreModule } from './contracts.ts';

export type TaskPlanIntentMode =
  | 'direct_answer'
  | 'create_plan'
  | 'update_plan'
  | 'migration_plan'
  | 'progress_query'
  | 'skip_and_advance';

export interface TaskPlanEvaluation {
  shouldPlan: boolean;
  mode: TaskPlanIntentMode;
  complexity: TaskPlanComplexity;
  exceedsNormalScope: boolean;
  reason: string;
  activePlan: StructuredTaskPlan | null;
  skipOutcomeNote?: string;
}

const PROGRESS_QUERY_PATTERN =
  /\b(what(?:'s| is) (?:the |our |my )?(?:project |task |current )?progress|how far along|status update|project status|which phase|current phase|what(?:'s| is) left|remaining tasks?|pending tasks?|completed tasks?|show (?:the )?(?:current )?plan|show progress)\b/i;

const SKIP_PHASE_PATTERN =
  /\b(skip (?:the |this )?(?:current )?(?:phase|step|task)|jump to (?:the )?next|move (?:on )?to (?:the )?next independent|bypass (?:this |the )?(?:current )?(?:phase|step))\b/i;

const MIGRATION_PATTERN =
  /\b(change|switch|migrate|replace|move|convert|swap|upgrade)\s+(?:the\s+)?(?:database|db|postgresql|postgres|mysql|sqlite|mongodb|mongo|supabase|firebase|orm|prisma|drizzle|framework|backend|frontend|auth|hosting|stack|architecture|technology)\b|\bmigration plan\b|\bdatabase migration\b/i;

const CONTEXT_UPDATE_PATTERN =
  /\b(add (?:a |an |the )?(?:new )?(?:feature|module|page|section|endpoint|tab|field|option|export|filter|chart|dark mode|search|login|role)|also (?:add|include|support|build)|update (?:the )?(?:existing |current )?(?:project|app|site|plan|system)|to the project we were working on|to our existing|to this project|modify (?:the )?(?:existing |current )?(?:project|app|system)|extend (?:the )?(?:existing |current )?(?:project|app|system))\b/i;

const SPECIALIZED_LARGE_SCOPE_PATTERN =
  /\b(multi[- ]region kubernetes|distributed consensus engine|from scratch (?:llm|large language model|foundation model|operating system|compiler|browser engine|blockchain)|train (?:a )?(?:\d+b|billion[- ]parameter)|aaa (?:3d )?(?:open[- ]world )?game engine|autonomous driving stack|full bank core banking network|global telecom billing network)\b/i;

const SIMPLE_QUESTION_PATTERN =
  /^\s*(?:what\s+(?:is|are|was|were)|who\s+(?:is|are|was|were)|when\s+(?:is|was|did)|where\s+(?:is|are|was)|why\s+(?:is|are|do|does|did)|how\s+(?:do|does|did|many|much|old|tall|far|long)|explain(?:\s+how|\s+what|\s+why)?|define|tell me about|meaning of|difference between|compare|list \d+|give me \d+ facts?|translate|summarize|solve|calculate|compute)\b/i;

const BUILD_ACTION_PATTERN =
  /\b(build|create|make|develop|design|implement|launch|architect|set up|setup|refactor|migrate|construct|ship|generate|write a complete|full[- ]stack|end[- ]to[- ]end|system|platform|application|portal|software|website|web app|app|dashboard|tracker|manager|storefront|e-?commerce|marketplace|portfolio|cmms|erp|crm|hrms|lms|wms|pos|billing|helpdesk|workflow|roadmap|business plan|launch plan|study plan|marketing plan|project plan)\b/i;

const COMPLEXITY_LARGE_HINT_PATTERN =
  /\b(complete|full[- ]stack|entire|comprehensive|production[- ]ready|end[- ]to[- ]end|platform|management system|e-?commerce|marketplace|erp|cmms|crm|hrms|hospital|school|college|warehouse|inventory|banking|multi[- ]user|authentication|admin(?:istration)?|payments?|checkout|migration|microservices|api and database)\b/i;

const MODERATE_HINT_PATTERN =
  /\b(portfolio|landing page|website|web app|blog|resume|dashboard|tracker|calculator|quiz|booking|reservation|menu|showcase|gallery|tool|app|roadmap|plan|strategy|curriculum|course|schedule|redesign)\b/i;

function titleCase(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map((w) => {
      const low = w.toLowerCase();
      if (/^(cmms|crm|hrms|erp|wms|pos|lms|hms|api|sql|ui|ux|ai|ml|qa|ci|cd|seo|kpi|csv|pdf|sso|rbac)$/.test(low)) {
        return low.toUpperCase();
      }
      if (low === 'saas') return 'SaaS';
      if (low === 'ecommerce' || low === 'e-commerce') return 'E-Commerce';
      if (/^(and|or|of|for|to|in|on|with|by|the|a|an)$/.test(low)) return low;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ')
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

/**
 * Extracts explicit user-requested modules/features from clauses like
 * "with student records, attendance, fees, examinations, and administration".
 */
export function extractRequestedModules(prompt: string): string[] {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  const clauseMatch = cleaned.match(
    /\b(?:with|including|featuring|covering|supporting|that has|containing|consisting of)\s+([^.!?\n]{4,240})/i,
  );
  if (!clauseMatch?.[1]) return [];

  const rawClause = clauseMatch[1]
    .replace(/\b(?:using|built in|in|for my|for our|deployed on|on top of)\b[\s\S]*$/i, '')
    .trim();

  const items = rawClause
    .split(/,\s*|\s+\band\b\s+|\s*&\s*|\s*\+\s*/i)
    .map((s) =>
      s
        .replace(/^(?:a|an|the|full|complete|basic|simple|smart|real-time|live)\s+/i, '')
        .replace(/[.!?;:]+$/g, '')
        .trim(),
    )
    .filter((s) => s.length >= 3 && s.length <= 42 && !/^(more|etc|others?)$/i.test(s));

  return Array.from(new Set(items.map((i) => titleCase(i)))).slice(0, 8);
}

/**
 * Derives a clean, readable project title directly from the user instruction.
 */
export function deriveProjectTitle(prompt: string): string {
  const cleaned = prompt
    .replace(/\[Preferred layout:[^\]]*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const named = cleaned.match(/\b(?:called|named)\s+["']?([^"'\n.,!?]{2,56})["']?/i);
  if (named?.[1]) {
    const trimmedName = named[1]
      .replace(/\s+(?:with|featuring|including|that|having|which|for|where)\b[\s\S]*$/i, '')
      .trim();
    if (trimmedName.length >= 2) return titleCase(trimmedName);
  }

  const stripped = cleaned
    .replace(
      /^(?:please\s+)?(?:can you\s+|could you\s+|i want you to\s+|help me\s+)?(?:create|build|make|develop|design|implement|plan|architect|set up|setup|launch|write|prepare|change|switch|migrate|replace)\s+(?:me\s+|us\s+)?(?:a|an|the|our|my)?\s*/i,
      '',
    )
    .replace(/\s+(?:with|featuring|including|covering|using|in our existing|for our existing|that has|to the project)\b[\s\S]*$/i, '')
    .replace(/[.!?;:]+$/g, '')
    .trim()
    .slice(0, 64);

  if (stripped.length >= 3) return titleCase(stripped);
  return 'Project Execution Plan';
}

export function assessTaskComplexity(
  prompt: string,
  options?: { hasExistingPlan?: boolean },
): {
  complexity: TaskPlanComplexity;
  shouldPlan: boolean;
  mode: TaskPlanIntentMode;
  exceedsNormalScope: boolean;
  reason: string;
} {
  const q = prompt.trim();
  if (!q) {
    return {
      complexity: 'simple',
      shouldPlan: false,
      mode: 'direct_answer',
      exceedsNormalScope: false,
      reason: 'Empty prompt.',
    };
  }

  if (options?.hasExistingPlan && SKIP_PHASE_PATTERN.test(q)) {
    return {
      complexity: 'moderate',
      shouldPlan: true,
      mode: 'skip_and_advance',
      exceedsNormalScope: false,
      reason: 'User requested skipping the current phase and proceeding to the next independent task.',
    };
  }

  if (options?.hasExistingPlan && PROGRESS_QUERY_PATTERN.test(q)) {
    return {
      complexity: 'moderate',
      shouldPlan: true,
      mode: 'progress_query',
      exceedsNormalScope: false,
      reason: 'User asked for current execution progress against an active plan.',
    };
  }

  if (SPECIALIZED_LARGE_SCOPE_PATTERN.test(q)) {
    return {
      complexity: 'specialized_exceeds_scope',
      shouldPlan: true,
      mode: 'create_plan',
      exceedsNormalScope: true,
      reason:
        'Task involves specialized large-scale distributed/systems engineering beyond Vesper standard single-session planning.',
    };
  }

  if (MIGRATION_PATTERN.test(q)) {
    return {
      complexity: 'large',
      shouldPlan: true,
      mode: 'migration_plan',
      exceedsNormalScope: false,
      reason: 'Technology or database change requires dependency mapping, migration, and validation phases.',
    };
  }

  if (options?.hasExistingPlan && CONTEXT_UPDATE_PATTERN.test(q)) {
    return {
      complexity: 'moderate',
      shouldPlan: true,
      mode: 'update_plan',
      exceedsNormalScope: false,
      reason: 'Follow-up modification extends the active project plan without restarting from zero.',
    };
  }

  // Keep straightforward factual/explanatory questions fast & direct with zero plan overhead
  const isBuildRequest = BUILD_ACTION_PATTERN.test(q);
  const explicitModules = extractRequestedModules(q);
  const wordCount = q.split(/\s+/).length;

  if (
    SIMPLE_QUESTION_PATTERN.test(q) &&
    !isBuildRequest &&
    explicitModules.length === 0 &&
    wordCount <= 28
  ) {
    return {
      complexity: 'simple',
      shouldPlan: false,
      mode: 'direct_answer',
      exceedsNormalScope: false,
      reason: 'Direct factual or explanatory question; answered directly without unnecessary phases.',
    };
  }

  if (!isBuildRequest && wordCount <= 16 && explicitModules.length === 0 && !/\n/.test(q)) {
    return {
      complexity: 'simple',
      shouldPlan: false,
      mode: 'direct_answer',
      exceedsNormalScope: false,
      reason: 'Short everyday instruction; answered directly.',
    };
  }

  // Large multi-module or full-stack task
  if (
    (isBuildRequest && (COMPLEXITY_LARGE_HINT_PATTERN.test(q) || explicitModules.length >= 3)) ||
    (isBuildRequest && wordCount >= 32)
  ) {
    return {
      complexity: 'large',
      shouldPlan: true,
      mode: 'create_plan',
      exceedsNormalScope: false,
      reason: 'Multi-module or full-scope objective benefits from 4–6 structured execution phases.',
    };
  }

  // Moderate build/planning task (e.g., "Create a personal portfolio website.")
  if (isBuildRequest && (MODERATE_HINT_PATTERN.test(q) || explicitModules.length >= 1 || wordCount >= 5)) {
    return {
      complexity: 'moderate',
      shouldPlan: true,
      mode: 'create_plan',
      exceedsNormalScope: false,
      reason: 'Focused multi-step deliverable organized into 3–4 concise execution phases.',
    };
  }

  // Multi-sentence or bulleted non-build tasks
  if (wordCount >= 45 || (q.match(/[.!?]\s+/g)?.length ?? 0) >= 3) {
    return {
      complexity: 'moderate',
      shouldPlan: true,
      mode: 'create_plan',
      exceedsNormalScope: false,
      reason: 'Detailed multi-part instruction structured into actionable phases.',
    };
  }

  return {
    complexity: 'normal',
    shouldPlan: false,
    mode: 'direct_answer',
    exceedsNormalScope: false,
    reason: 'Normal single-turn instruction; executed directly without unnecessary phase scaffolding.',
  };
}

function makeTask(
  phaseIndex: number,
  taskIndex: number,
  label: string,
  dependsOn: string[] = [],
  note?: string,
): StructuredPlanTask {
  return {
    id: `t-${phaseIndex}.${taskIndex}`,
    label,
    status: 'pending',
    dependsOn,
    ...(note ? { note } : {}),
  };
}

export function recalculatePlanProgress(plan: StructuredTaskPlan): StructuredTaskPlan {
  let completedPhases = 0;
  let pendingPhases = 0;
  let totalTasks = 0;
  let completedTasks = 0;
  let pendingTasks = 0;
  let blockedTasks = 0;
  let failedTasks = 0;
  let skippedTasks = 0;
  let currentPhaseId: string | null = null;

  const updatedPhases = plan.phases.map((phase) => {
    const tasks = phase.tasks;
    totalTasks += tasks.length;

    let pDone = 0;
    let pInProg = 0;
    let pFailed = 0;
    let pBlocked = 0;
    let pSkipped = 0;

    for (const t of tasks) {
      if (t.status === 'completed') {
        completedTasks += 1;
        pDone += 1;
      } else if (t.status === 'in_progress') {
        pendingTasks += 1;
        pInProg += 1;
      } else if (t.status === 'failed') {
        failedTasks += 1;
        pFailed += 1;
      } else if (t.status === 'blocked') {
        blockedTasks += 1;
        pBlocked += 1;
      } else if (t.status === 'skipped') {
        skippedTasks += 1;
        pSkipped += 1;
      } else {
        pendingTasks += 1;
      }
    }

    let phaseStatus: TaskExecutionStatus = phase.status;
    if (tasks.length > 0) {
      if (pFailed > 0) {
        phaseStatus = 'failed';
      } else if (pDone === tasks.length) {
        phaseStatus = 'completed';
      } else if (pSkipped === tasks.length) {
        phaseStatus = 'skipped';
      } else if (pDone + pSkipped === tasks.length && pDone > 0) {
        phaseStatus = 'completed';
      } else if (pInProg > 0 || (pDone > 0 && pDone < tasks.length)) {
        phaseStatus = 'in_progress';
      } else if (pBlocked === tasks.length) {
        phaseStatus = 'blocked';
      } else if (phaseStatus !== 'skipped') {
        phaseStatus = 'pending';
      }
    }

    if (phaseStatus === 'completed') {
      completedPhases += 1;
    } else if (phaseStatus !== 'skipped') {
      pendingPhases += 1;
    }

    if (
      currentPhaseId === null &&
      (phaseStatus === 'in_progress' || phaseStatus === 'pending' || phaseStatus === 'failed')
    ) {
      currentPhaseId = phase.id;
    }

    return {
      ...phase,
      status: phaseStatus,
    };
  });

  const denom = Math.max(1, totalTasks - skippedTasks);
  const percentComplete = Math.min(100, Math.round((completedTasks / denom) * 100));

  return {
    ...plan,
    phases: updatedPhases,
    currentPhaseId,
    progress: {
      totalPhases: updatedPhases.length,
      completedPhases,
      pendingPhases,
      totalTasks,
      completedTasks,
      pendingTasks,
      blockedTasks,
      failedTasks,
      skippedTasks,
      percentComplete,
    },
    updatedAt: new Date().toISOString(),
  };
}

function buildMigrationPhases(prompt: string): StructuredPlanPhase[] {
  const isDb = /\b(database|db|postgres|postgresql|mysql|sqlite|mongo|mongodb|supabase|firebase|orm|prisma|drizzle)\b/i.test(prompt);
  const targetLabel = isDb ? 'Target Database' : 'Target Technology';

  return [
    {
      id: 'p-1',
      index: 1,
      title: 'Existing Architecture & Dependency Audit',
      objective: 'Map every file, schema, query, and environment dependency tied to the current stack.',
      status: 'pending',
      dependsOnPhaseIds: [],
      tasks: [
        makeTask(1, 1, 'Inventory current configuration, connection layers, and environment variables'),
        makeTask(1, 2, 'Identify all data models, queries, and API routes coupled to the existing implementation', ['t-1.1']),
        makeTask(1, 3, 'Document compatibility gaps, downtime risk, and rollback checkpoints', ['t-1.2']),
      ],
    },
    {
      id: 'p-2',
      index: 2,
      title: `${targetLabel} Schema & Adapter Design`,
      objective: 'Prepare the replacement schema and compatibility layer before switching active callers.',
      status: 'pending',
      dependsOnPhaseIds: ['p-1'],
      tasks: [
        makeTask(2, 1, `Define the ${targetLabel.toLowerCase()} schema, indexes, and constraints preserving existing fields`, ['t-1.2']),
        makeTask(2, 2, 'Build an isolated adapter/repository layer so switching providers stays reversible', ['t-2.1']),
        makeTask(2, 3, 'Prepare data backfill / conversion script and dry-run verification checks', ['t-2.1']),
      ],
    },
    {
      id: 'p-3',
      index: 3,
      title: 'Incremental Cutover & Consumer Updates',
      objective: 'Update dependent backend routes and services to read/write through the new layer.',
      status: 'pending',
      dependsOnPhaseIds: ['p-2'],
      tasks: [
        makeTask(3, 1, 'Migrate data access calls and transaction logic to the new adapter', ['t-2.2']),
        makeTask(3, 2, 'Update automated config, startup checks, and error handling for the new technology', ['t-3.1']),
        makeTask(3, 3, 'Verify auth, persistence, and read/write parity on sample records', ['t-3.1', 't-2.3']),
      ],
    },
    {
      id: 'p-4',
      index: 4,
      title: 'Validation, Cleanup & Rollback Readiness',
      objective: 'Confirm zero regressions across core workflows and keep a clean handover note.',
      status: 'pending',
      dependsOnPhaseIds: ['p-3'],
      tasks: [
        makeTask(4, 1, 'Run unit/integration checks against critical read, write, and failure paths', ['t-3.3']),
        makeTask(4, 2, 'Remove obsolete drivers only after parity verification passes', ['t-4.1']),
        makeTask(4, 3, 'Summarize migration steps performed, remaining manual actions, and rollback procedure', ['t-4.2']),
      ],
    },
  ];
}

function buildDynamicSoftwareOrWebPhases(
  prompt: string,
  title: string,
  complexity: TaskPlanComplexity,
  modules: string[],
): StructuredPlanPhase[] {
  const q = prompt.toLowerCase();
  const wantsBackend =
    /\b(backend|server|database|db|sql|postgres|sqlite|auth|authentication|login|users?|roles?|payments?|checkout|api|full[- ]stack|administration|admin|fees|payroll|e-?commerce|marketplace|management system|cmms|erp|crm|hrms)\b/i.test(
      q,
    );
  const isPortfolioOrShowcase =
    /\b(portfolio|personal website|resume|landing page|showcase|blog|brochure|menu|gallery)\b/i.test(q) &&
    !wantsBackend;

  const effectiveModules =
    modules.length > 0
      ? modules
      : /\b(e-?commerce|storefront|marketplace|online shop)\b/i.test(q)
        ? ['Product Catalog', 'Shopping Cart', 'Checkout Flow', 'Order Management']
        : /\b(cmms|maintenance)\b/i.test(q)
          ? ['Work Orders', 'Assets Registry', 'Preventive Maintenance', 'Spare Parts Inventory', 'Technicians']
          : /\b(school|student)\b/i.test(q)
            ? ['Student Records', 'Attendance', 'Fees & Billing', 'Examinations', 'Administration']
            : /\b(hospital|clinic|patient)\b/i.test(q)
              ? ['Patient Records', 'Appointments', 'Departments & Wards', 'Physicians', 'Billing']
              : /\b(crm|sales pipeline)\b/i.test(q)
                ? ['Leads & Contacts', 'Sales Pipeline', 'Accounts', 'Activity Tracking']
                : /\b(kanban|task manager|project tracker)\b/i.test(q)
                  ? ['Board & Columns', 'Task Cards & Priorities', 'Search & Filters', 'Progress Metrics']
                  : [];

  if (complexity === 'moderate' && !wantsBackend) {
    return [
      {
        id: 'p-1',
        index: 1,
        title: 'Scope & Structure Definition',
        objective: `Clarify the core sections, content, and user flows for ${title}.`,
        status: 'pending',
        dependsOnPhaseIds: [],
        tasks: [
          makeTask(1, 1, `Define core sections and primary user journey for ${title}`),
          makeTask(1, 2, 'Select visual system, typography hierarchy, and responsive layout breakpoints', ['t-1.1']),
        ],
      },
      {
        id: 'p-2',
        index: 2,
        title: isPortfolioOrShowcase ? 'Interface & Content Build' : 'Interactive UI & Logic Build',
        objective: 'Create responsive layouts and working interactive elements.',
        status: 'pending',
        dependsOnPhaseIds: ['p-1'],
        tasks: [
          makeTask(2, 1, `Build responsive layout, navigation, and hero presentation for ${title}`, ['t-1.2']),
          ...effectiveModules.slice(0, 2).map((mod, idx) =>
            makeTask(2, idx + 2, `Implement the ${mod} section with interactive controls`, ['t-2.1']),
          ),
          makeTask(
            2,
            effectiveModules.slice(0, 2).length + 2,
            isPortfolioOrShowcase
              ? 'Add interactive filtering, detail preview, and validated contact form'
              : 'Wire client-side state updates, filtering, and error/empty states',
            ['t-2.1'],
          ),
        ],
      },
      {
        id: 'p-3',
        index: 3,
        title: 'Validation & Final Delivery',
        objective: 'Check scripts, responsiveness, and summarize what is delivered.',
        status: 'pending',
        dependsOnPhaseIds: ['p-2'],
        tasks: [
          makeTask(3, 1, 'Verify JavaScript syntax, layout responsiveness, and zero broken controls', ['t-2.2']),
          makeTask(3, 2, 'Deliver live preview with a concise summary and next-step suggestions', ['t-3.1']),
        ],
      },
    ];
  }

  // Large / multi-module system: 4 to 6 dynamic phases based on requested scope
  const phases: StructuredPlanPhase[] = [
    {
      id: 'p-1',
      index: 1,
      title: 'Requirements & Domain Architecture',
      objective: `Define modules, data entities, and workflow dependencies for ${title}.`,
      status: 'pending',
      dependsOnPhaseIds: [],
      tasks: [
        makeTask(
          1,
          1,
          effectiveModules.length > 0
            ? `Break down requirements across ${effectiveModules.slice(0, 5).join(', ')}`
            : `Capture core goals, target users, and primary workflows for ${title}`,
        ),
        makeTask(1, 2, 'Define data models, record statuses, and key KPIs/metrics', ['t-1.1']),
        makeTask(1, 3, 'Map frontend, storage/API, and module dependency order', ['t-1.2']),
      ],
    },
    {
      id: 'p-2',
      index: 2,
      title: 'UI Shell & Core Frontend',
      objective: 'Build responsive workspace navigation, overview metrics, and shared UI patterns.',
      status: 'pending',
      dependsOnPhaseIds: ['p-1'],
      tasks: [
        makeTask(2, 1, 'Build responsive layout shell, module navigation, and theme support', ['t-1.3']),
        makeTask(2, 2, 'Create KPI summary cards, visual status chart, and empty/loading states', ['t-2.1']),
        makeTask(2, 3, 'Implement reusable table, search, filter, and record-entry modal components', ['t-2.1']),
      ],
    },
  ];

  // Phase 3: Domain Modules (directly derived from the user's named modules!)
  const moduleTasks: StructuredPlanTask[] =
    effectiveModules.length > 0
      ? effectiveModules.slice(0, 5).map((mod, idx) =>
          makeTask(3, idx + 1, `Build ${mod} module with CRUD actions, status tracking, and validation`, ['t-2.3']),
        )
      : [
          makeTask(3, 1, `Implement primary record registry for ${title} with add/edit/delete`, ['t-2.3']),
          makeTask(3, 2, 'Add status workflow transitions, search, and category filters', ['t-3.1']),
        ];

  phases.push({
    id: 'p-3',
    index: 3,
    title: effectiveModules.length > 0 ? 'Core Module Implementation' : 'Core Feature Implementation',
    objective: 'Implement the requested operational modules and interactive workflows.',
    status: 'pending',
    dependsOnPhaseIds: ['p-2'],
    tasks: moduleTasks,
  });

  if (wantsBackend) {
    phases.push({
      id: 'p-4',
      index: 4,
      title: 'Data Persistence & Backend Integration',
      objective: 'Define storage/API integration boundaries and persist records reliably.',
      status: 'pending',
      dependsOnPhaseIds: ['p-3'],
      tasks: [
        makeTask(4, 1, 'Wire interactive client-side persistence (localStorage + CSV export) with sample data', ['t-3.1']),
        makeTask(
          4,
          2,
          'Implement server-side REST APIs and persistent database backing',
          ['t-1.2', 't-3.1'],
          'Requires a hosted backend/database runtime beyond single-file live preview.',
        ),
        makeTask(
          4,
          3,
          'Connect role-based authentication and production environment secrets',
          ['t-4.2'],
          'Requires user-configured auth credentials and deployment setup.',
        ),
      ],
    });
  }

  const qaIndex = phases.length + 1;
  const qaPrevPhaseId = `p-${phases.length}`;
  const qaPrevTaskId = wantsBackend ? 't-4.1' : moduleTasks[0].id;
  phases.push({
    id: `p-${qaIndex}`,
    index: qaIndex,
    title: 'Testing & Quality Verification',
    objective: 'Validate script correctness, domain alignment, and responsive usability.',
    status: 'pending',
    dependsOnPhaseIds: [qaPrevPhaseId],
    tasks: [
      makeTask(qaIndex, 1, 'Check generated script syntax and DOM element bindings', [qaPrevTaskId]),
      makeTask(qaIndex, 2, 'Verify responsive layout, wrapping navigation, and zero horizontal overflow', [qaPrevTaskId]),
      makeTask(qaIndex, 3, 'Validate search, filters, status updates, and add/delete record flows', [`t-${qaIndex}.1`]),
    ],
  });

  const deliveryIndex = phases.length + 1;
  phases.push({
    id: `p-${deliveryIndex}`,
    index: deliveryIndex,
    title: 'Delivery & Handover',
    objective: 'Present the completed deliverable, state assumptions clearly, and outline next steps.',
    status: 'pending',
    dependsOnPhaseIds: [`p-${qaIndex}`],
    tasks: [
      makeTask(deliveryIndex, 1, 'Deliver working preview/output and summarize completed modules', [`t-${qaIndex}.3`]),
      makeTask(deliveryIndex, 2, 'Document sample data, remaining limitations, and suggested next step', [`t-${deliveryIndex}.1`]),
    ],
  });

  return phases;
}

function buildGeneralMultiStepPhases(prompt: string, title: string): StructuredPlanPhase[] {
  const sentences = prompt
    .split(/(?:\n+|;\s+|\.\s+)/)
    .map((s) => s.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 12)
    .slice(0, 4);

  return [
    {
      id: 'p-1',
      index: 1,
      title: 'Understand & Scope Objective',
      objective: `Clarify goals, constraints, and success criteria for ${title}.`,
      status: 'pending',
      dependsOnPhaseIds: [],
      tasks: [
        makeTask(1, 1, `Identify core deliverables and constraints for ${title}`),
        makeTask(1, 2, 'Surface missing information or key assumptions before executing', ['t-1.1']),
      ],
    },
    {
      id: 'p-2',
      index: 2,
      title: 'Structured Execution',
      objective: 'Work through each actionable component in logical dependency order.',
      status: 'pending',
      dependsOnPhaseIds: ['p-1'],
      tasks:
        sentences.length >= 2
          ? sentences.map((s, idx) =>
              makeTask(2, idx + 1, s.slice(0, 120), idx === 0 ? ['t-1.2'] : [`t-2.${idx}`]),
            )
          : [
              makeTask(2, 1, `Produce the primary structured output for ${title}`, ['t-1.2']),
              makeTask(2, 2, 'Add concrete examples, edge cases, and practical details', ['t-2.1']),
            ],
    },
    {
      id: 'p-3',
      index: 3,
      title: 'Review & Final Summary',
      objective: 'Check completeness and clearly state any remaining limitations or follow-ups.',
      status: 'pending',
      dependsOnPhaseIds: ['p-2'],
      tasks: [
        makeTask(3, 1, 'Verify all parts of the original request are addressed consistently', ['t-2.1']),
        makeTask(3, 2, 'Summarize completed outcomes and note any unverified items or next steps', ['t-3.1']),
      ],
    },
  ];
}

export function createStructuredTaskPlan(
  prompt: string,
  complexity: TaskPlanComplexity,
  mode: TaskPlanIntentMode = 'create_plan',
): StructuredTaskPlan {
  const projectTitle = deriveProjectTitle(prompt);
  const modules = extractRequestedModules(prompt);

  const phases =
    mode === 'migration_plan'
      ? buildMigrationPhases(prompt)
      : BUILD_ACTION_PATTERN.test(prompt)
        ? buildDynamicSoftwareOrWebPhases(prompt, projectTitle, complexity, modules)
        : buildGeneralMultiStepPhases(prompt, projectTitle);

  const exceedsNormalScope = complexity === 'specialized_exceeds_scope';
  const scopeNote = exceedsNormalScope
    ? 'This request involves large-scale specialized systems engineering beyond standard single-session planning. Vesper will deliver a realistic scoped plan and starter architecture without claiming autonomous multi-system deployment.'
    : undefined;

  const base: StructuredTaskPlan = {
    id: `plan-${crypto.randomUUID().slice(0, 8)}`,
    projectTitle,
    objective: prompt.trim().slice(0, 260),
    complexity,
    ...(exceedsNormalScope ? { exceedsNormalScope: true, scopeNote } : {}),
    planAction: 'created',
    revision: 1,
    currentPhaseId: phases[0]?.id ?? null,
    phases,
    progress: {
      totalPhases: phases.length,
      completedPhases: 0,
      pendingPhases: phases.length,
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      blockedTasks: 0,
      failedTasks: 0,
      skippedTasks: 0,
      percentComplete: 0,
    },
    decisions: modules.length > 0 ? [`Modules scoped: ${modules.join(', ')}`] : [],
    limitations: [],
    errors: [],
    updatedAt: new Date().toISOString(),
  };

  return recalculatePlanProgress(base);
}

/**
 * Preserves an existing plan's completed work, decisions, and objective while
 * adding or adjusting tasks for a follow-up feature/change request.
 */
export function updateExistingTaskPlan(
  previous: StructuredTaskPlan,
  prompt: string,
  mode: TaskPlanIntentMode = 'update_plan',
): StructuredTaskPlan {
  const nextModules = extractRequestedModules(prompt);
  const cleanReq = prompt
    .replace(/^(?:please\s+)?(?:add|also add|include|update|extend|modify|change)\s+/i, '')
    .replace(/\s+to (?:the |our )?(?:project|app|site|system)(?:\s+we were working on)?\.?$/i, '')
    .replace(/[.!?;:]+$/g, '')
    .trim()
    .slice(0, 110);

  const phases = previous.phases.map((p) => ({
    ...p,
    tasks: p.tasks.map((t) => ({ ...t, dependsOn: [...t.dependsOn] })),
  }));

  if (mode === 'migration_plan') {
    const migPhases = buildMigrationPhases(prompt);
    const startIdx = phases.length;
    const remapped = migPhases.map((mp, i) => {
      const pNum = startIdx + i + 1;
      const oldToNew = new Map<string, string>();
      mp.tasks.forEach((t, j) => oldToNew.set(t.id, `t-${pNum}.${j + 1}`));
      return {
        ...mp,
        id: `p-${pNum}`,
        index: pNum,
        dependsOnPhaseIds:
          i === 0
            ? phases.length > 0
              ? [phases[phases.length - 1].id]
              : []
            : [`p-${pNum - 1}`],
        tasks: mp.tasks.map((t, j) => ({
          ...t,
          id: `t-${pNum}.${j + 1}`,
          dependsOn: t.dependsOn
            .map((d) => oldToNew.get(d))
            .filter((d): d is string => Boolean(d)),
        })),
      };
    });
    phases.push(...remapped);
  } else {
    // Attach new actionable task(s) into the core module/feature phase without losing completed history
    const targetPhase =
      phases.find((p) => /module|feature|execution|interface|frontend/i.test(p.title)) ??
      phases[Math.min(1, Math.max(0, phases.length - 1))];

    if (targetPhase) {
      const nextTaskIdx = targetPhase.tasks.length + 1;
      const anchorDep = targetPhase.tasks[0]?.dependsOn ?? [];
      if (nextModules.length > 0) {
        nextModules.forEach((mod, i) => {
          targetPhase.tasks.push(
            makeTask(
              targetPhase.index,
              nextTaskIdx + i,
              `Add ${mod} module/feature integrated with existing ${previous.projectTitle} state`,
              anchorDep,
            ),
          );
        });
      } else {
        targetPhase.tasks.push(
          makeTask(
            targetPhase.index,
            nextTaskIdx,
            `Implement requested update: ${cleanReq || prompt.trim().slice(0, 90)}`,
            anchorDep,
          ),
        );
      }

      // Mark QA/Delivery phases back to pending only if they were previously completed
      for (const p of phases) {
        if (/test|verify|qa|delivery|handover/i.test(p.title) && p.status === 'completed') {
          p.status = 'pending';
          p.tasks = p.tasks.map((t) =>
            t.status === 'completed'
              ? { ...t, status: 'pending', note: 'Re-verify after new requirement added.' }
              : t,
          );
        }
      }
    }
  }

  const nextDecision = `Updated plan (rev ${previous.revision + 1}): ${cleanReq || prompt.trim().slice(0, 90)}`;
  const updated: StructuredTaskPlan = {
    ...previous,
    planAction: 'updated',
    revision: previous.revision + 1,
    phases,
    decisions: [...previous.decisions.slice(-7), nextDecision],
  };

  return recalculatePlanProgress(updated);
}

/**
 * Safely skips the current phase ONLY when jumping forward respects task dependencies.
 * Tasks with satisfied (or no) prerequisites become eligible (`in_progress`); tasks that
 * depend on unfinished skipped tasks are honestly marked `blocked`.
 */
export function skipCurrentPhaseSafely(previous: StructuredTaskPlan): {
  plan: StructuredTaskPlan;
  note: string;
} {
  const phases = previous.phases.map((p) => ({
    ...p,
    tasks: p.tasks.map((t) => ({ ...t, dependsOn: [...t.dependsOn] })),
  }));

  const currentIdx = phases.findIndex(
    (p) => p.id === previous.currentPhaseId || p.status === 'in_progress' || p.status === 'pending',
  );
  if (currentIdx === -1) {
    return {
      plan: recalculatePlanProgress({ ...previous, planAction: 'progress_report' }),
      note: 'All phases are already completed or skipped.',
    };
  }

  const skippedPhase = phases[currentIdx];
  const skippedTaskIds = new Set<string>();
  skippedPhase.status = 'skipped';
  skippedPhase.tasks = skippedPhase.tasks.map((t) => {
    if (t.status !== 'completed') {
      skippedTaskIds.add(t.id);
      return { ...t, status: 'skipped', note: 'Skipped by user request.' };
    }
    return t;
  });

  const completedTaskIds = new Set<string>();
  for (const p of phases) {
    for (const t of p.tasks) {
      if (t.status === 'completed') completedTaskIds.add(t.id);
    }
  }

  const independentStarted: string[] = [];
  const blockedLabels: string[] = [];

  for (let i = currentIdx + 1; i < phases.length; i++) {
    const phase = phases[i];
    for (const task of phase.tasks) {
      if (task.status !== 'pending' && task.status !== 'blocked') continue;
      const unmetDeps = task.dependsOn.filter((d) => !completedTaskIds.has(d));
      const dependsOnSkipped = unmetDeps.some((d) => skippedTaskIds.has(d));

      if (unmetDeps.length === 0) {
        if (independentStarted.length === 0) {
          task.status = 'in_progress';
          independentStarted.push(`${task.id} (${task.label})`);
        }
      } else if (dependsOnSkipped) {
        task.status = 'blocked';
        task.note = `Blocked: depends on skipped prerequisite (${unmetDeps.join(', ')}).`;
        blockedLabels.push(`${task.id} (${task.label})`);
      }
    }
  }

  const note =
    independentStarted.length > 0
      ? `Skipped **Phase ${skippedPhase.index} (${skippedPhase.title})**. Started independent task: **${independentStarted[0]}**.${
          blockedLabels.length > 0
            ? ` Kept ${blockedLabels.length} dependent task(s) **blocked** until prerequisites are finished.`
            : ''
        }`
      : `Skipped **Phase ${skippedPhase.index} (${skippedPhase.title})**. Remaining tasks depend on skipped prerequisites (${blockedLabels.slice(0, 3).join('; ') || 'see plan'}) and are marked **blocked** until those dependencies are resolved.`;

  const updated = recalculatePlanProgress({
    ...previous,
    planAction: 'skipped_independent',
    revision: previous.revision + 1,
    phases,
    decisions: [...previous.decisions.slice(-7), `Skipped Phase ${skippedPhase.index}: ${skippedPhase.title}`],
  });

  return { plan: updated, note };
}

/**
 * Honestly marks execution outcomes for a website/software builder turn:
 * - Completed: requirements/domain analysis, frontend UI shell, client-side modules,
 *   automated script/overflow validation, and live preview delivery.
 * - Left pending: real backend API, database server, or external auth/payment setup
 *   when running as a single-file interactive preview.
 */
export function applyWebsiteBuildExecutionOutcome(
  plan: StructuredTaskPlan,
  outcome: {
    passedValidation: boolean;
    errorText?: string;
    isSingleFilePreview: boolean;
  },
): StructuredTaskPlan {
  const limitations = new Set(plan.limitations);
  const errors = [...plan.errors];

  const phases = plan.phases.map((phase) => {
    const isBackendPhase = /data persistence & backend|backend development/i.test(phase.title);
    const isQaPhase = /testing|quality|validation/i.test(phase.title);
    const isDeliveryPhase = /delivery|handover/i.test(phase.title);

    const tasks = phase.tasks.map((task): StructuredPlanTask => {
      if (isBackendPhase) {
        if (/localstorage|client-side|csv/i.test(task.label)) {
          return { ...task, status: 'completed', note: 'Working in browser via localStorage + CSV export.' };
        }
        limitations.add(
          'Live preview runs as a self-contained client-side app with clearly labeled sample data and localStorage persistence; hosted server APIs, production database, and real auth/payments require backend deployment.',
        );
        return {
          ...task,
          status: 'pending',
          note: task.note || 'Not executed inside single-file preview; requires backend/database setup.',
        };
      }
      if (isQaPhase) {
        if (outcome.passedValidation) {
          return { ...task, status: 'completed', note: 'Automated syntax, DOM & domain checks passed.' };
        }
        if (outcome.errorText) {
          errors.push(`${task.id}: ${outcome.errorText}`);
        }
        return {
          ...task,
          status: 'failed',
          errorText: outcome.errorText || 'Validation check reported issues.',
          recoveryNote: 'Review flagged issues and regenerate or refine.',
        };
      }
      if (isDeliveryPhase) {
        return {
          ...task,
          status: outcome.passedValidation ? 'completed' : 'pending',
          note: outcome.passedValidation
            ? 'Live interactive preview opened in the workspace panel.'
            : 'Waiting on validation pass before marking complete.',
        };
      }
      return { ...task, status: 'completed' };
    });

    return { ...phase, tasks };
  });

  if (outcome.isSingleFilePreview) {
    limitations.add(
      'Generated output uses clearly labeled sample data stored locally in your browser.',
    );
  }

  return recalculatePlanProgress({
    ...plan,
    planAction: 'advanced',
    phases,
    limitations: Array.from(limitations),
    errors: Array.from(new Set(errors)).slice(-6),
  });
}

/**
 * Records a task failure and optional recovery note without hiding errors.
 */
export function recordTaskExecutionError(
  plan: StructuredTaskPlan,
  taskId: string,
  errorText: string,
  recoveryNote?: string,
): StructuredTaskPlan {
  const phases = plan.phases.map((p) => ({
    ...p,
    tasks: p.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status: 'failed' as const,
            errorText,
            ...(recoveryNote ? { recoveryNote } : {}),
          }
        : t,
    ),
  }));
  return recalculatePlanProgress({
    ...plan,
    phases,
    errors: [...plan.errors.slice(-5), `${taskId}: ${errorText}`],
  });
}

/**
 * Main turn-level entrypoint invoked from chatOrchestrator.ts (0ms, zero extra LLM calls).
 */
export function evaluateTaskPlanForTurn(input: {
  userText: string;
  previousPlan?: StructuredTaskPlan | null;
  hasExistingArtifact?: boolean;
}): TaskPlanEvaluation {
  const previous = input.previousPlan ?? null;
  const assessment = assessTaskComplexity(input.userText, {
    hasExistingPlan: Boolean(previous),
  });

  if (!assessment.shouldPlan) {
    return {
      shouldPlan: false,
      mode: 'direct_answer',
      complexity: assessment.complexity,
      exceedsNormalScope: false,
      reason: assessment.reason,
      activePlan: null,
    };
  }

  if (assessment.mode === 'progress_query' && previous) {
    return {
      shouldPlan: true,
      mode: 'progress_query',
      complexity: previous.complexity,
      exceedsNormalScope: Boolean(previous.exceedsNormalScope),
      reason: assessment.reason,
      activePlan: recalculatePlanProgress({ ...previous, planAction: 'progress_report' }),
    };
  }

  if (assessment.mode === 'skip_and_advance' && previous) {
    const skipped = skipCurrentPhaseSafely(previous);
    return {
      shouldPlan: true,
      mode: 'skip_and_advance',
      complexity: skipped.plan.complexity,
      exceedsNormalScope: Boolean(skipped.plan.exceedsNormalScope),
      reason: assessment.reason,
      activePlan: skipped.plan,
      skipOutcomeNote: skipped.note,
    };
  }

  if ((assessment.mode === 'update_plan' || assessment.mode === 'migration_plan') && previous) {
    return {
      shouldPlan: true,
      mode: assessment.mode,
      complexity: previous.complexity === 'large' || assessment.mode === 'migration_plan' ? 'large' : 'moderate',
      exceedsNormalScope: Boolean(previous.exceedsNormalScope),
      reason: assessment.reason,
      activePlan: updateExistingTaskPlan(previous, input.userText, assessment.mode),
    };
  }

  return {
    shouldPlan: true,
    mode: assessment.mode,
    complexity: assessment.complexity,
    exceedsNormalScope: assessment.exceedsNormalScope,
    reason: assessment.reason,
    activePlan: createStructuredTaskPlan(input.userText, assessment.complexity, assessment.mode),
  };
}

export function findLatestTaskPlanInHistory(
  history: Array<{ taskPlan?: StructuredTaskPlan | null }>,
): StructuredTaskPlan | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const p = history[i]?.taskPlan;
    if (p && Array.isArray(p.phases) && p.phases.length > 0) {
      return p;
    }
  }
  return null;
}

export function formatTaskPlanProgressReport(plan: StructuredTaskPlan): string {
  const statusLabel = (s: TaskExecutionStatus) => s.replace('_', ' ').toUpperCase();
  const phaseLines = plan.phases.map(
    (p) => `- **Phase ${p.index}: ${p.title}** — \`${statusLabel(p.status)}\` (${p.tasks.filter((t) => t.status === 'completed').length}/${p.tasks.length} tasks done)`,
  );

  const lines = [
    `### Project Progress: ${plan.projectTitle}`,
    `**Completed Phases:** ${plan.progress.completedPhases}/${plan.progress.totalPhases} · **Tasks:** ${plan.progress.completedTasks}/${plan.progress.totalTasks} (${plan.progress.percentComplete}%)`,
    '',
    ...phaseLines,
  ];

  if (plan.progress.blockedTasks > 0) {
    lines.push('', `**Blocked Tasks:** ${plan.progress.blockedTasks} task(s) are waiting on unfinished prerequisites.`);
  }
  if (plan.errors.length > 0) {
    lines.push('', `**Identified Issues:**\n${plan.errors.map((e) => `- ${e}`).join('\n')}`);
  }
  if (plan.limitations.length > 0) {
    lines.push('', `**Remaining Limitations:**\n${plan.limitations.map((l) => `- ${l}`).join('\n')}`);
  }
  return lines.join('\n');
}

export function formatTaskPlanSystemDirective(plan: StructuredTaskPlan): string {
  const lines = [
    `[VESPER STRUCTURED TASK PLAN — ${plan.projectTitle.toUpperCase()} (${plan.complexity.toUpperCase()})]`,
    `Objective: ${plan.objective}`,
    `Progress: ${plan.progress.completedPhases}/${plan.progress.totalPhases} phases complete (${plan.progress.percentComplete}%), Action: ${plan.planAction}`,
  ];
  if (plan.exceedsNormalScope && plan.scopeNote) {
    lines.push(`Scope Notice: ${plan.scopeNote}`);
  }
  for (const p of plan.phases) {
    const depStr = p.dependsOnPhaseIds.length > 0 ? ` (after ${p.dependsOnPhaseIds.join(', ')})` : '';
    lines.push(`Phase ${p.index}: ${p.title} [${p.status}]${depStr}`);
    for (const t of p.tasks) {
      const tDep = t.dependsOn.length > 0 ? ` (deps: ${t.dependsOn.join(', ')})` : '';
      lines.push(`  - ${t.id} [${t.status}]: ${t.label}${tDep}`);
    }
  }
  if (plan.decisions.length > 0) {
    lines.push(`Preserved Context / Decisions: ${plan.decisions.join(' | ')}`);
  }
  lines.push(
    'EXECUTION RULES: Follow the phase & dependency order. Deliver the actual first actionable work right now rather than only repeating the plan. Never mark unexecuted, backend-only, or blocked tasks as completed. Clearly state any limitations, missing info, or errors.',
  );
  return lines.join('\n');
}

export const taskPlannerModule: VesperCoreModule = {
  id: 'vesper-task-planner',
  name: 'Vesper Structured Task Planner',
  version: '1.0.0',
  category: 'reasoning',
  capabilities: [
    'adaptive_complexity_assessment',
    'dynamic_phase_decomposition',
    'dependency_tracking',
    'context_preserving_plan_updates',
    'progress_and_error_tracking',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: 'Lightweight structured task planner ready (0 extra API calls, no multi-agent overhead).',
    checkedAt: new Date().toISOString(),
  }),
};
