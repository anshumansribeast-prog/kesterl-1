import { useMemo, useState } from 'react';
import {
  Brain,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { MemoryCategory, MemoryNote } from '../types/assistant';

interface MemoryNotesViewProps {
  notes: MemoryNote[];
  onCreateNote: (content: string, category: MemoryCategory) => Promise<void>;
  onUpdateNote: (
    id: string,
    content: string,
    category: MemoryCategory,
  ) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

const CATEGORIES: { value: MemoryCategory; label: string }[] = [
  { value: 'identity', label: 'Identity' },
  { value: 'project', label: 'Project' },
  { value: 'preference', label: 'Preference' },
  { value: 'goal', label: 'Goal' },
  { value: 'note', label: 'General Note' },
];

const CATEGORY_STYLES: Record<MemoryCategory, string> = {
  identity:
    'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-950/40 dark:text-teal-300',
  project:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300',
  preference:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300',
  goal:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300',
  note:
    'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

export function MemoryNotesView({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: MemoryNotesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | MemoryCategory>(
    'all',
  );
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('note');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('note');

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (filterCategory !== 'all' && n.category !== filterCategory) {
        return false;
      }
      if (q && !n.content.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [notes, searchQuery, filterCategory]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newContent.trim();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters for a memory note.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onCreateNote(trimmed, newCategory);
      setNewContent('');
      setNewCategory('note');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save memory note.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const startEdit = (note: MemoryNote) => {
    setEditingId(note.id);
    setEditContent(note.content);
    setEditCategory(note.category);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editContent.trim();
    if (trimmed.length < 2) {
      setError('Memory note cannot be empty.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onUpdateNote(id, trimmed, editCategory);
      setEditingId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update memory note.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-4xl space-y-6 animate-kestrel-in">
        <div className="border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
              <Brain className="h-4 w-4" />
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Memory Notes
            </h1>
          </div>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Facts Kestrel remembers about you across chats—like your name, projects, preferences, and goals. Add, edit, or delete notes anytime.
          </p>
        </div>

        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Add Memory Note
            </span>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
              {newContent.length}/300
            </span>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g., User's name is Alex, or User prefers concise TypeScript answers"
              aria-label="New memory note content"
              maxLength={300}
              className="flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              aria-label="New memory note category"
              className="rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isSaving || !newContent.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-teal-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Save Memory</span>
            </button>
          </div>
          {error && (
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </form>

        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search memory notes..."
              aria-label="Search memory notes"
              className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setFilterCategory('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                filterCategory === 'all'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              All ({notes.length})
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setFilterCategory(cat.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  filterCategory === cat.value
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {notes.length === 0
                ? 'No memory notes saved yet.'
                : 'No memory notes match your filter.'}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Tell Kestrel your name, preferences, or what you are working on in chat—or add one manually above.
            </p>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Saved memory notes">
            {filteredNotes.map((note) => {
              const isEditing = editingId === note.id;
              return (
                <li
                  key={note.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        aria-label="Edit memory note content"
                        maxLength={300}
                        className="flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) =>
                          setEditCategory(e.target.value as MemoryCategory)
                        }
                        aria-label="Edit memory note category"
                        className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveEdit(note.id)}
                          aria-label="Save edited memory note"
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel editing memory note"
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${
                              CATEGORY_STYLES[note.category]
                            }`}
                          >
                            {note.category}
                          </span>
                          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                            Updated {new Date(note.updatedAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-900 dark:text-zinc-100">
                          {note.content}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(note)}
                          aria-label={`Edit memory: ${note.content}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label={`Delete memory: ${note.content}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
