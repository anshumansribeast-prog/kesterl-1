import { useCallback, useEffect, useState } from 'react';
import { FolderGit2, Plus } from 'lucide-react';
import type {
  CategorizedMemoryRecord,
  ProjectRecord,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';

interface ProjectCentreViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

export function ProjectCentreView({ authFetch }: ProjectCentreViewProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [memories, setMemories] = useState<CategorizedMemoryRecord[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [techSpecs, setTechSpecs] = useState('');
  const [decisions, setDecisions] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/projects/overview');
      const data = await safeParseJsonResponse<{
        sqlProjects?: ProjectRecord[];
        projectMemories?: CategorizedMemoryRecord[];
        error?: string;
      }>(res, 'Failed to load projects.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load projects.');
      }
      setProjects(data.sqlProjects || []);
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

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/projects/sql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          techSpecs: techSpecs.trim(),
          architectureDecisions: decisions.trim(),
        }),
      });
      const data = await safeParseJsonResponse<{ error?: string }>(
        res,
        'Failed to save project spec.',
      );
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save project spec.');
      }
      setName('');
      setDescription('');
      setTechSpecs('');
      setDecisions('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project spec.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="border-b border-[#E6E3DA] pb-5 dark:border-[#3A3832]">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#1A1918] dark:text-[#F0EEE6]">
            Projects
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#A39F95]">
            Technical specifications, architecture decisions, and project-linked Memory Notes saved inside your Vesper workspace.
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

        {loading && projects.length === 0 && (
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
              Summary Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Core scope, audience, and key goals"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Technical Specs &amp; Stack
            </label>
            <textarea
              rows={2}
              value={techSpecs}
              onChange={(e) => setTechSpecs(e.target.value)}
              placeholder="PostgreSQL, React 19, Express API, semantic retrieval"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Decision Log (ADRs)
            </label>
            <textarea
              rows={2}
              value={decisions}
              onChange={(e) => setDecisions(e.target.value)}
              placeholder="Key choices, trade-offs, and rationale"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97757] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C66242] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Project Spec'}</span>
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-[#E6E3DA] bg-white p-8 text-center text-xs text-[#6E6B63] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#A39F95]">
              <FolderGit2 className="mx-auto h-6 w-6 text-[#6E6B63] dark:text-[#A39F95]" />
              <p className="mt-2 font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                No project records yet
              </p>
              <p className="mt-1">
                Add a project specification above to organize research notes and architecture decisions for Vesper.
              </p>
            </div>
          ) : (
            projects.map((proj) => {
              const projMem = memories.filter((m) => m.projectId === proj.id);
              return (
                <article
                  key={proj.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between text-xs">
                    <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                      {proj.name}
                    </h2>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {projMem.length} memories
                    </span>
                  </div>
                  {proj.description && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      {proj.description}
                    </p>
                  )}
                  {proj.techSpecs && (
                    <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">Specs:</span> {proj.techSpecs}
                    </div>
                  )}
                  {proj.architectureDecisions && (
                    <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">ADRs:</span>{' '}
                      {proj.architectureDecisions}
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
