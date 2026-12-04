import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuditRecommendationFocus,
  ProjectWebsiteProfile,
} from '../types/assistant';

const FOCUS_OPTIONS: {
  id: AuditRecommendationFocus;
  label: string;
}[] = [
  { id: 'seo', label: 'SEO & Metadata' },
  { id: 'security', label: 'Security & Headers' },
  { id: 'performance', label: 'Performance & Speed' },
  { id: 'accessibility', label: 'Accessibility & Mobile' },
  { id: 'design_ux', label: 'UI/UX & Structure' },
  { id: 'content', label: 'Content & Fed Goals' },
];

interface ProjectAuditsTabProps {
  projects: ProjectWebsiteProfile[];
  onSaveProject: (input: {
    id?: string;
    name: string;
    url: string;
    description: string;
    fedData: string;
    recommendationChoices: AuditRecommendationFocus[];
    customGuidance: string;
  }) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onAuditProjects: (projectId?: string) => Promise<void>;
}

interface ProjectCardProps {
  project: ProjectWebsiteProfile;
  onSaveProject: ProjectAuditsTabProps['onSaveProject'];
  onDeleteProject: ProjectAuditsTabProps['onDeleteProject'];
  onAuditOne: (id: string) => Promise<void>;
  auditingId: string | null;
}

function ProjectCard({
  project,
  onSaveProject,
  onDeleteProject,
  onAuditOne,
  auditingId,
}: ProjectCardProps) {
  const [fedData, setFedData] = useState(project.fedData);
  const [customGuidance, setCustomGuidance] = useState(project.customGuidance);
  const [choices, setChoices] = useState<AuditRecommendationFocus[]>(
    project.recommendationChoices,
  );
  const [checkFilter, setCheckFilter] = useState<'all' | 'pass' | 'warn' | 'fail'>('all');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

  const choicesKey = project.recommendationChoices.join(',');
  useEffect(() => {
    setFedData(project.fedData);
    setCustomGuidance(project.customGuidance);
    setChoices(project.recommendationChoices);
  }, [project.id, project.fedData, project.customGuidance, choicesKey]);

  const toggleChoice = (choiceId: AuditRecommendationFocus) => {
    setChoices((prev) => {
      if (prev.includes(choiceId)) {
        return prev.length > 1 ? prev.filter((c) => c !== choiceId) : prev;
      }
      return [...prev, choiceId];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setCardError(null);
    setSavedFlag(false);
    try {
      await onSaveProject({
        id: project.id,
        name: project.name,
        url: project.url,
        description: project.description,
        fedData,
        recommendationChoices: choices,
        customGuidance,
      });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2000);
    } catch (err) {
      setCardError(
        err instanceof Error ? err.message : 'Unable to save project settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  const isAuditingThis = auditingId === project.id || auditingId === 'ALL';
  const report = project.lastAudit;

  const filteredChecks = useMemo(() => {
    if (!report?.checks) return [];
    if (checkFilter === 'all') return report.checks;
    return report.checks.filter((c) => c.status === checkFilter);
  }, [report?.checks, checkFilter]);

  return (
    <section
      aria-label={`Project ${project.domain}`}
      className="rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {project.name}
              </h2>
              <a
                href={project.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline dark:text-teal-400"
              >
                <span>{project.domain}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {project.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isAuditingThis}
            onClick={() => onAuditOne(project.id)}
            aria-label={`Audit '${project.domain}' now`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition-all hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 whitespace-nowrap"
          >
            {isAuditingThis ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-500" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            )}
            <span>{isAuditingThis ? 'Auditing...' : 'Audit Now'}</span>
          </button>

          {project.id !== 'proj-cosmso-punah-pro' &&
            project.id !== 'proj-semicolon-punah-pro' && (
              <button
                type="button"
                onClick={() => onDeleteProject(project.id)}
                aria-label={`Delete project '${project.domain}'`}
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
        </div>
      </div>

      {cardError && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {cardError}
        </div>
      )}

      <div className="mt-4 space-y-4">
        <div>
          <div className="mb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Recommendation Focus Priorities
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {FOCUS_OPTIONS.map((opt) => {
              const checked = choices.includes(opt.id);
              const inputId = `${project.id}-choice-${opt.id}`;
              return (
                <label
                  key={opt.id}
                  htmlFor={inputId}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-all ${
                    checked
                      ? 'border-teal-600/60 bg-teal-50/70 font-medium text-zinc-900 dark:border-teal-500/60 dark:bg-teal-950/35 dark:text-zinc-100'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700'
                  }`}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleChoice(opt.id)}
                    className="h-3.5 w-3.5 rounded accent-teal-600"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${project.id}-guidance`}
            className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Custom Priority / Recommendation Instruction (Optional)
          </label>
          <input
            id={`${project.id}-guidance`}
            type="text"
            maxLength={1000}
            value={customGuidance}
            onChange={(e) => setCustomGuidance(e.target.value)}
            placeholder="e.g., Focus on mobile signup speed, clean dark-mode typography, and strong SEO headings"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <div>
          <label
            htmlFor={`${project.id}-fed-data`}
            className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Feed Project Data for Kestrel ({project.domain})
          </label>
          <textarea
            id={`${project.id}-fed-data`}
            rows={4}
            maxLength={12000}
            value={fedData}
            onChange={(e) => setFedData(e.target.value)}
            placeholder={`Paste project overview, features, tech stack, target users, routes, or audit notes for ${project.domain}...`}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
            Updated {new Date(project.updatedAt).toLocaleString()}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-all hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {saving
                ? 'Saving...'
                : savedFlag
                  ? 'Saved!'
                  : 'Save Data & Choices'}
            </span>
          </button>
        </div>

        {report && (
          <div className="mt-3 space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-950/70">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                {report.reachable ? (
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                )}
                <span className="tabular-nums">
                  {report.reachable
                    ? `Live HTTP ${report.httpStatus} · ${report.latencyMs}ms · Score ${report.score}/100`
                    : `Unreachable (${report.error || 'Connection failed'})`}
                </span>
              </div>
              <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
                Last audited {new Date(report.auditedAt).toLocaleString()}
              </span>
            </div>

            {report.reachable && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-300 dark:bg-teal-500"
                  style={{ width: `${Math.max(4, Math.min(100, report.score))}%` }}
                />
              </div>
            )}

            {report.checks && report.checks.length > 0 && (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    Audit Checks ({report.checks.length})
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-900">
                    {(['all', 'pass', 'warn', 'fail'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setCheckFilter(status)}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                          checkFilter === status
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {filteredChecks.map((check, i) => (
                    <div
                      key={`${check.label}-${i}`}
                      className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      {check.status === 'pass' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : check.status === 'warn' ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {check.label}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {check.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {report.recommendations.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-medium text-zinc-800 dark:text-zinc-200">
                  Prioritized Recommendations
                </div>
                <ul className="list-disc space-y-1 pl-4 text-zinc-600 dark:text-zinc-400">
                  {report.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function ProjectAuditsTab({
  projects,
  onSaveProject,
  onDeleteProject,
  onAuditProjects,
}: ProjectAuditsTabProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [auditingId, setAuditingId] = useState<string | null>(null);

  const auditedProjects = useMemo(
    () => projects.filter((p) => Boolean(p.lastAudit)),
    [projects],
  );
  const averageScore = useMemo(() => {
    if (auditedProjects.length === 0) return null;
    const sum = auditedProjects.reduce((acc, p) => acc + (p.lastAudit?.score ?? 0), 0);
    return Math.round(sum / auditedProjects.length);
  }, [auditedProjects]);

  const handleAuditAll = async () => {
    setAuditingId('ALL');
    try {
      await onAuditProjects();
    } finally {
      setAuditingId(null);
    }
  };

  const handleAuditSingle = async (id: string) => {
    setAuditingId(id);
    try {
      await onAuditProjects(id);
    } finally {
      setAuditingId(null);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) {
      setAddError('Enter a project domain or HTTPS URL.');
      return;
    }
    setAdding(true);
    setAddError(null);
    try {
      await onSaveProject({
        name: newName.trim() || newUrl.trim(),
        url: newUrl.trim(),
        description: newDesc.trim() || `Owner web project at ${newUrl.trim()}`,
        fedData: '',
        recommendationChoices: [
          'seo',
          'design_ux',
          'performance',
          'security',
          'accessibility',
        ],
        customGuidance: '',
      });
      setNewName('');
      setNewUrl('');
      setNewDesc('');
      setAddOpen(false);
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Unable to add project website.',
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-5xl space-y-6 animate-kestrel-in">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
                <Globe className="h-4 w-4" />
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Website Audits
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              Ask Kestrel in chat to &ldquo;audit my websites&rdquo; anytime to scan{' '}
              <code className="font-mono text-teal-700 dark:text-teal-400">
                cosmso.punah.pro
              </code>{' '}
              and{' '}
              <code className="font-mono text-teal-700 dark:text-teal-400">
                semicolon.punah.pro
              </code>{' '}
              using your fed project briefs and priority choices.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setAddOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Website</span>
            </button>

            <button
              type="button"
              disabled={auditingId !== null || projects.length === 0}
              onClick={handleAuditAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-all hover:-translate-y-0.5 hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
            >
              {auditingId === 'ALL' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>
                {auditingId === 'ALL'
                  ? 'Auditing Websites...'
                  : 'Audit All Websites Now'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Registered Projects
            </div>
            <div className="mt-1 font-display text-2xl font-semibold text-zinc-900 tabular-nums dark:text-zinc-50">
              {projects.length}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Average Audit Score
            </div>
            <div className="mt-1 font-display text-2xl font-semibold text-teal-700 tabular-nums dark:text-teal-400">
              {averageScore !== null ? `${averageScore}/100` : 'Not Run'}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Fed Project Briefs
            </div>
            <div className="mt-1 font-display text-2xl font-semibold text-zinc-900 tabular-nums dark:text-zinc-50">
              {projects.filter((p) => p.fedData.trim().length > 0).length}
            </div>
          </div>
        </div>

        {addOpen && (
          <form
            onSubmit={handleCreateProject}
            className="animate-kestrel-in rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Register Additional Project Website
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close add project form"
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {addError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {addError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-proj-name"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Project Name
                </label>
                <input
                  id="new-proj-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Punah Docs"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="new-proj-url"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Domain or HTTPS URL
                </label>
                <input
                  id="new-proj-url"
                  type="text"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://example.punah.pro"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="new-proj-desc"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Short Description
              </label>
              <input
                id="new-proj-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="What does this website do?"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adding}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {adding ? 'Adding...' : 'Save Website'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onSaveProject={onSaveProject}
              onDeleteProject={onDeleteProject}
              onAuditOne={handleAuditSingle}
              auditingId={auditingId}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
