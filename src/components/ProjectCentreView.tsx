import { useCallback, useEffect, useState } from 'react';
import { FolderGit2, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type {
  CategorizedMemoryRecord,
  PredictiveProblemFinding,
  ProjectContinuityState,
  ProjectRecord,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface ProjectCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function ProjectCentreView({ authFetch }: ProjectCentreViewProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [continuities, setContinuities] = useState<ProjectContinuityState[]>([]);
  const [memories, setMemories] = useState<CategorizedMemoryRecord[]>([]);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [architecture, setArchitecture] = useState('');
  const [stackText, setStackText] = useState('');
  const [componentsText, setComponentsText] = useState('');
  const [pendingTasksText, setPendingTasksText] = useState('');
  const [knownBugsText, setKnownBugsText] = useState('');
  const [decisions, setDecisions] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanningProjectId, setScanningProjectId] = useState<string | null>(null);
  const [risksByProject, setRisksByProject] = useState<Record<string, PredictiveProblemFinding[]>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/projects/overview');
      const data = await safeParseJsonResponse<{
        sqlProjects?: ProjectRecord[];
        projectContinuity?: ProjectContinuityState[];
        projectMemories?: CategorizedMemoryRecord[];
        error?: string;
      }>(res, 'Failed to load projects.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load projects.');
      }
      setProjects(data.sqlProjects || []);
      setContinuities(data.projectContinuity || []);
      setMemories(data.projectMemories || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Projects.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const resetForm = () => {
    setEditingId(undefined);
    setName('');
    setObjective('');
    setArchitecture('');
    setStackText('');
    setComponentsText('');
    setPendingTasksText('');
    setKnownBugsText('');
    setDecisions('');
  };

  const handleEditContinuity = (cont: ProjectContinuityState) => {
    setEditingId(cont.projectId);
    setName(cont.projectName);
    setObjective(cont.objective);
    setArchitecture(cont.architecture);
    setStackText(cont.stack.join(', '));
    setComponentsText(cont.components.join(', '));
    setPendingTasksText(cont.pendingTasks.join('\n'));
    setKnownBugsText(cont.knownBugs.join('\n'));
    setDecisions(cont.decisions.join('\n'));
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/projects/continuity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: editingId,
          projectName: name.trim(),
          objective: objective.trim(),
          architecture: architecture.trim(),
          stack: stackText,
          components: componentsText,
          pendingTasks: pendingTasksText,
          knownBugs: knownBugsText,
          decisions,
        }),
      });
      const data = await safeParseJsonResponse<{ error?: string }>(
        res,
        'Failed to save project continuity.',
      );
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save project continuity.');
      }
      resetForm();
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project continuity.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (deletingId) return;
    setDeletingId(projectId);
    setError(null);
    try {
      const res = await authFetch(`/api/projects/sql/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
      });
      const data = await safeParseJsonResponse<{ error?: string }>(
        res,
        'Failed to delete project.',
      );
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete project.');
      }
      if (editingId === projectId) {
        resetForm();
      }
      setConfirmDeleteId(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setDeletingId(null);
    }
  };

  const cards: ProjectContinuityState[] =
    continuities.length > 0
      ? continuities
      : projects.map((p) => ({
          projectId: p.id,
          projectName: p.name,
          objective: p.description,
          architecture: '',
          stack: p.techSpecs ? p.techSpecs.split(',').map((s) => s.trim()).filter(Boolean) : [],
          components: [],
          knownBugs: [],
          completedTasks: [],
          pendingTasks: [],
          decisions: p.architectureDecisions ? [p.architectureDecisions] : [],
          updatedAt: p.updatedAt,
        }));

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="border-b border-[#D8E0EE] pb-5 dark:border-[#252D40]">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F5F7FF]">
            Projects &amp; Continuity Engine
          </h1>
          <p className="mt-1 text-sm text-[#526079] dark:text-[#929AAF]">
            Persistent objectives, tech stacks, components, open tasks, known issues, and architecture decisions recovered across sessions.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {loading && cards.length === 0 && (
          <div className="py-4 text-xs text-zinc-500">Loading project specifications...</div>
        )}

        <form
          onSubmit={handleSaveProject}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200 bg-white p-5 md:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Project Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Research Knowledge Base"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Core Objective
            </label>
            <input
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="Primary product goal and scope"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Tech Stack (comma-separated)
            </label>
            <input
              type="text"
              value={stackText}
              onChange={(e) => setStackText(e.target.value)}
              placeholder="TypeScript, React 19, Express, SQLite"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Built Components (comma-separated)
            </label>
            <input
              type="text"
              value={componentsText}
              onChange={(e) => setComponentsText(e.target.value)}
              placeholder="Auth, Document Parser, Export Engine"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Pending Tasks
            </label>
            <textarea
              rows={2}
              value={pendingTasksText}
              onChange={(e) => setPendingTasksText(e.target.value)}
              placeholder="One task per line"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Architecture &amp; Decisions (ADRs)
            </label>
            <textarea
              rows={2}
              value={decisions}
              onChange={(e) => setDecisions(e.target.value)}
              placeholder="Key architectural decisions and rationale"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={knownBugsText}
              onChange={(e) => setKnownBugsText(e.target.value)}
              placeholder="Known bugs or blockers (optional, comma-separated)"
              className="min-w-[240px] flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="flex items-center gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7C3AED] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : editingId ? 'Update Project State' : 'Save Project State'}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cards.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-[#D8E0EE] bg-white p-8 text-center text-xs text-[#526079] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF]">
              <FolderGit2 className="mx-auto h-6 w-6 text-[#526079] dark:text-[#929AAF]" />
              <p className="mt-2 font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                No project continuity records yet
              </p>
              <p className="mt-1">
                Save a project above so Vesper preserves your stack, tasks, known bugs, and decisions across sessions.
              </p>
            </div>
          ) : (
            cards.map((proj) => {
              const projMem = memories.filter((m) => m.projectId === proj.projectId);
              return (
                <article
                  key={proj.projectId}
                  className="space-y-2.5 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                      {proj.projectName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        {projMem.length} memories
                      </span>
                      <button
                        type="button"
                        disabled={scanningProjectId === proj.projectId}
                        onClick={async () => {
                          setScanningProjectId(proj.projectId);
                          try {
                            const res = await authFetch('/api/platform/problems/scan', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                projectId: proj.projectId,
                                targetLabel: proj.projectName,
                              }),
                            });
                            const data = await safeParseJsonResponse<{ findings?: PredictiveProblemFinding[] }>(
                              res,
                              'Risk scan failed.',
                            );
                            if (res.ok) {
                              setRisksByProject((prev) => ({
                                ...prev,
                                [proj.projectId]: data.findings ?? [],
                              }));
                            }
                          } finally {
                            setScanningProjectId(null);
                          }
                        }}
                        aria-label={`Scan risks for ${proj.projectName}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/10 disabled:opacity-50 dark:text-amber-300"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        <span>{scanningProjectId === proj.projectId ? 'Scanning…' : 'Risk Scan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditContinuity(proj)}
                        aria-label={`Edit project continuity: ${proj.projectName}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#7C3AED] hover:bg-[#8B5CF6]/10 dark:text-[#B9A2FF]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      {confirmDeleteId === proj.projectId ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === proj.projectId}
                            onClick={() => void handleDeleteProject(proj.projectId)}
                            aria-label={`Confirm delete project: ${proj.projectName}`}
                            className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {deletingId === proj.projectId ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-zinc-300 px-2 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proj.projectId)}
                          aria-label={`Delete project: ${proj.projectName}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {proj.objective && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      {proj.objective}
                    </p>
                  )}
                  {proj.stack.length > 0 && (
                    <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">Stack:</span> {proj.stack.join(', ')}
                    </div>
                  )}
                  {proj.components.length > 0 && (
                    <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">Components:</span> {proj.components.join(', ')}
                    </div>
                  )}
                  {proj.pendingTasks.length > 0 && (
                    <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">Pending Tasks:</span>{' '}
                      {proj.pendingTasks.join(' · ')}
                    </div>
                  )}
                  {proj.knownBugs.length > 0 && (
                    <div className="rounded-xl bg-amber-50/70 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                      <span className="font-semibold">Known Bugs:</span> {proj.knownBugs.join(' · ')}
                    </div>
                  )}
                  {proj.decisions.length > 0 && (
                    <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">Decisions (ADRs):</span>{' '}
                      {proj.decisions.join(' · ')}
                    </div>
                  )}
                  {risksByProject[proj.projectId] && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 p-3 text-xs text-amber-950 dark:bg-amber-950/25 dark:text-amber-100">
                      <p className="font-semibold">
                        Predictive Risk Scan ({risksByProject[proj.projectId].length} potential issue(s))
                      </p>
                      {risksByProject[proj.projectId].length === 0 ? (
                        <p className="mt-1 text-[11px] opacity-80">No obvious architectural risks detected in current metadata.</p>
                      ) : (
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
                          {risksByProject[proj.projectId].map((risk) => (
                            <li key={risk.id}>
                              <strong className="uppercase">[{risk.severity} · potential]</strong> {risk.title} — {risk.mitigation}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
