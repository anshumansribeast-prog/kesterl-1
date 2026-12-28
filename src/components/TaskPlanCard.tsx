import { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  GitBranch,
  ListChecks,
  SkipForward,
  XCircle,
} from 'lucide-react';
import type {
  StructuredPlanPhase,
  StructuredTaskPlan,
  TaskExecutionStatus,
} from '../types/assistant';

interface TaskPlanCardProps {
  plan: StructuredTaskPlan;
}

const STATUS_STYLE: Record<
  TaskExecutionStatus,
  { label: string; badgeClass: string; iconClass: string }
> = {
  completed: {
    label: 'Completed',
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    iconClass: 'text-emerald-500 dark:text-emerald-400',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass:
      'border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#B9A2FF]',
    iconClass: 'text-[#8B5CF6] dark:text-[#A78BFA]',
  },
  pending: {
    label: 'Pending',
    badgeClass:
      'border-[#D8E0EE] bg-[#EEF2F9] text-[#526079] dark:border-[#252D40] dark:bg-[#151B2C] dark:text-[#929AAF]',
    iconClass: 'text-[#64748B] dark:text-[#64748B]',
  },
  blocked: {
    label: 'Blocked',
    badgeClass:
      'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
    iconClass: 'text-amber-500 dark:text-amber-400',
  },
  failed: {
    label: 'Failed',
    badgeClass:
      'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    iconClass: 'text-rose-500 dark:text-rose-400',
  },
  skipped: {
    label: 'Skipped',
    badgeClass:
      'border-[#CBD5E1] bg-[#F1F5F9] text-[#64748B] dark:border-[#252D40] dark:bg-[#0D111C] dark:text-[#64748B]',
    iconClass: 'text-[#94A3B8] dark:text-[#64748B]',
  },
};

function StatusIcon({ status }: { status: TaskExecutionStatus }) {
  const cls = `h-3.5 w-3.5 shrink-0 ${STATUS_STYLE[status].iconClass}`;
  switch (status) {
    case 'completed':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'in_progress':
      return <Clock className={cls} aria-hidden="true" />;
    case 'blocked':
      return <Ban className={cls} aria-hidden="true" />;
    case 'failed':
      return <XCircle className={cls} aria-hidden="true" />;
    case 'skipped':
      return <SkipForward className={cls} aria-hidden="true" />;
    default:
      return <Circle className={cls} aria-hidden="true" />;
  }
}

function PhaseRow({
  phase,
  defaultOpen,
}: {
  phase: StructuredPlanPhase;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const doneCount = phase.tasks.filter((t) => t.status === 'completed').length;
  const meta = STATUS_STYLE[phase.status];

  return (
    <div className="border-t border-[#D8E0EE]/80 first:border-t-0 dark:border-[#252D40]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-[#EEF2F9]/70 dark:hover:bg-[#141A2C]"
      >
        <div className="flex min-w-0 items-center gap-2">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#929AAF]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#929AAF]" />
          )}
          <StatusIcon status={phase.status} />
          <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
            Phase {phase.index} — {phase.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[11px] tabular-nums text-[#526079] dark:text-[#929AAF]">
            {doneCount}/{phase.tasks.length}
          </span>
          <span
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
        </div>
      </button>

      {open && (
        <div className="space-y-1.5 bg-[#F8FAFD]/70 px-3 pt-1 pb-2.5 pl-9 dark:bg-[#0B0E17]/70">
          {phase.dependsOnPhaseIds.length > 0 && (
            <div className="flex items-center gap-1 text-[10px] text-[#64748B] dark:text-[#929AAF]">
              <GitBranch className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Depends on: {phase.dependsOnPhaseIds.join(', ').toUpperCase()}</span>
            </div>
          )}
          <ul className="space-y-1">
            {phase.tasks.map((task) => (
              <li
                key={task.id}
                className="flex flex-col gap-0.5 text-[11px] leading-snug text-[#334155] dark:text-[#CBD5E1]"
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5">
                    <StatusIcon status={task.status} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-mono text-[10px] text-[#64748B] dark:text-[#929AAF]">
                      {task.id.replace('t-', '')}
                    </span>{' '}
                    {task.label}
                    {task.dependsOn.length > 0 && (
                      <span className="ml-1.5 text-[10px] text-[#64748B] dark:text-[#64748B]">
                        (req: {task.dependsOn.map((d) => d.replace('t-', '')).join(', ')})
                      </span>
                    )}
                  </span>
                </div>
                {task.note && (
                  <p className="pl-5 text-[10px] text-[#64748B] dark:text-[#929AAF]">
                    {task.note}
                  </p>
                )}
                {task.errorText && (
                  <p className="pl-5 text-[10px] text-rose-600 dark:text-rose-400">
                    Error: {task.errorText}
                    {task.recoveryNote ? ` — Recovery: ${task.recoveryNote}` : ''}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function TaskPlanCard({ plan }: TaskPlanCardProps) {
  const [expanded, setExpanded] = useState(
    plan.planAction === 'created' ||
      plan.planAction === 'updated' ||
      plan.planAction === 'progress_report' ||
      plan.planAction === 'skipped_independent' ||
      plan.progress.failedTasks > 0 ||
      plan.progress.blockedTasks > 0,
  );

  const actionLabel =
    plan.planAction === 'updated'
      ? `Updated · Rev ${plan.revision}`
      : plan.planAction === 'progress_report'
        ? 'Progress Report'
        : plan.planAction === 'skipped_independent'
          ? 'Skipped / Advanced'
          : plan.progress.percentComplete === 100
            ? 'Complete'
            : `${plan.progress.completedPhases}/${plan.progress.totalPhases} Phases`;

  return (
    <section
      aria-label={`Execution plan for ${plan.projectTitle}`}
      className="rounded-xl border border-[#D8E0EE] bg-white/90 dark:border-[#252D40] dark:bg-[#101525]"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#B9A2FF]">
            <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                {plan.projectTitle}
              </span>
              <span className="shrink-0 rounded-md border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#6D28D9] dark:text-[#B9A2FF]">
                {actionLabel}
              </span>
            </div>
            <p className="truncate text-[11px] text-[#526079] dark:text-[#929AAF]">
              {plan.progress.completedTasks}/{plan.progress.totalTasks} tasks complete ·{' '}
              {plan.progress.percentComplete}%
              {plan.progress.blockedTasks > 0 ? ` · ${plan.progress.blockedTasks} blocked` : ''}
              {plan.progress.failedTasks > 0 ? ` · ${plan.progress.failedTasks} failed` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div
            className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[#E2E8F0] sm:block dark:bg-[#1E2538]"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE] transition-all duration-300"
              style={{ width: `${Math.max(4, plan.progress.percentComplete)}%` }}
            />
          </div>
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-[#64748B] dark:text-[#929AAF]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#64748B] dark:text-[#929AAF]" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[#D8E0EE] dark:border-[#252D40]">
          {plan.exceedsNormalScope && plan.scopeNote && (
            <div className="flex items-start gap-2 border-b border-amber-500/25 bg-amber-500/8 px-3.5 py-2 text-[11px] text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{plan.scopeNote}</span>
            </div>
          )}

          <div>
            {plan.phases.map((phase) => (
              <PhaseRow
                key={phase.id}
                phase={phase}
                defaultOpen={
                  phase.status === 'in_progress' ||
                  phase.status === 'failed' ||
                  phase.status === 'blocked' ||
                  phase.id === plan.currentPhaseId ||
                  (plan.phases.length <= 3 && phase.index === 1)
                }
              />
            ))}
          </div>

          {(plan.limitations.length > 0 || plan.errors.length > 0) && (
            <div className="space-y-1 border-t border-[#D8E0EE] bg-[#F8FAFD] px-3.5 py-2 text-[11px] text-[#526079] dark:border-[#252D40] dark:bg-[#0D111C] dark:text-[#929AAF]">
              {plan.errors.map((err, i) => (
                <p key={`err-${i}`} className="text-rose-600 dark:text-rose-400">
                  Issue: {err}
                </p>
              ))}
              {plan.limitations.map((lim, i) => (
                <p key={`lim-${i}`}>Note: {lim}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
