import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { HatchMark, PlusIcon } from "../components/Icons";
import { ThemeToggle } from "../components/ThemeToggle";

interface Doc {
  id: string;
  title: string;
  owner_id: string;
  updated_at: string;
}

export function DocumentsPage() {
  const auth = useAuth();
  const nav = useNavigate();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.user) {
      nav("/login");
      return;
    }
    refresh();
  }, [auth.user, auth.loading, nav]);

  async function refresh() {
    setLoading(true);
    try {
      const d = await api<{ documents: Doc[] }>("/documents");
      setDocs(d.documents);
    } finally {
      setLoading(false);
    }
  }

  async function create() {
    const r = await api<{ document: Doc }>("/documents", { method: "POST", body: JSON.stringify({}) });
    nav(`/b/${r.document.id}`);
  }

  function startRename(d: Doc) {
    setEditingId(d.id);
    setDraftTitle(d.title);
  }

  async function commitRename(id: string) {
    const title = draftTitle.trim();
    setEditingId(null);
    if (!title) return;
    const orig = docs.find((d) => d.id === id);
    if (orig && orig.title === title) return;
    try {
      const r = await api<{ document: Doc }>(`/documents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      setDocs((prev) => prev.map((d) => (d.id === id ? r.document : d)));
    } catch (e) {
      alert("Rename failed: " + String(e));
    }
  }

  async function remove(id: string) {
    try {
      await api(`/documents/${id}`, { method: "DELETE" });
      setDocs((prev) => prev.filter((d) => d.id !== id));
      setConfirmDeleteId(null);
    } catch (e) {
      alert("Delete failed: " + String(e));
    }
  }

  if (auth.loading || loading) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center">
        <p className="text-sm text-stone-500 dark:text-stone-400">Loading…</p>
      </div>
    );
  }

  // Group by recency for cleaner scanning.
  const grouped = groupByRecency(docs);

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950">
      {/* Top header */}
      <header className="bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-stone-700 dark:text-stone-300">
              <HatchMark size={22} />
            </span>
            <span className="font-semibold tracking-tight text-stone-900 dark:text-stone-100">Hatch</span>
          </div>
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <span className="text-sm text-stone-600 dark:text-stone-400">{auth.user?.name}</span>
            <button
              onClick={auth.logout}
              className="text-sm text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">Your boards</h1>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
              {docs.length === 0
                ? "Start with a blank board."
                : `${docs.length} board${docs.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <button
            onClick={create}
            className="inline-flex items-center gap-1.5 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-sm font-medium rounded-md px-3.5 py-2 hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors"
          >
            <PlusIcon size={16} />
            New board
          </button>
        </div>

        {docs.length === 0 ? (
          <EmptyState onCreate={create} />
        ) : (
          <div className="space-y-6">
            {grouped.map(({ label, items }) => (
              <section key={label}>
                <h2 className="text-xs font-medium text-stone-500 dark:text-stone-400 uppercase tracking-wider mb-2 px-1">
                  {label}
                </h2>
                <ul className="bg-white dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden">
                  {items.map((d) => {
                    const isOwner = d.owner_id === auth.user?.id;
                    const isEditing = editingId === d.id;
                    return (
                      <li
                        key={d.id}
                        className="group flex items-center justify-between px-4 py-3 hover:bg-stone-50 dark:hover:bg-stone-900/50 transition-colors"
                      >
                        {isEditing ? (
                          <input
                            autoFocus
                            className="flex-1 text-sm font-medium border border-stone-300 dark:border-stone-700 rounded px-2 py-1 mr-3 focus:outline-none focus:ring-2 focus:ring-stone-900 dark:focus:ring-stone-100"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onBlur={() => commitRename(d.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                              if (e.key === "Escape") setEditingId(null);
                            }}
                          />
                        ) : (
                          <button
                            onClick={() => nav(`/b/${d.id}`)}
                            className="text-left text-sm font-medium text-stone-900 dark:text-stone-100 flex-1 truncate hover:underline"
                          >
                            {d.title}
                            {!isOwner && (
                              <span className="ml-2 text-xs font-normal text-stone-400 dark:text-stone-500">
                                Shared
                              </span>
                            )}
                          </button>
                        )}

                        <div className="flex items-center gap-3 ml-3">
                          <span className="text-xs text-stone-400 dark:text-stone-500 hidden sm:block">
                            {relativeTime(d.updated_at)}
                          </span>
                          {isOwner && !isEditing && (
                            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => startRename(d)}
                                className="text-xs text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                              >
                                Rename
                              </button>
                              {confirmDeleteId === d.id ? (
                                <>
                                  <button
                                    onClick={() => remove(d.id)}
                                    className="text-xs text-red-600 dark:text-red-400 font-medium"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-xs text-stone-500 dark:text-stone-400"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(d.id)}
                                  className="text-xs text-red-600 dark:text-red-400 hover:text-red-700"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 border-dashed rounded-xl p-12 text-center">
      <div className="inline-flex w-12 h-12 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 items-center justify-center mb-3">
        <HatchMark size={24} />
      </div>
      <h2 className="text-base font-medium text-stone-900 dark:text-stone-100">No boards yet</h2>
      <p className="text-sm text-stone-500 dark:text-stone-400 mt-1 mb-4">
        Create your first board to start sketching, planning, or jamming with your team.
      </p>
      <button
        onClick={onCreate}
        className="inline-flex items-center gap-1.5 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-sm font-medium rounded-md px-3.5 py-2 hover:bg-stone-800 dark:hover:bg-stone-200"
      >
        <PlusIcon size={16} />
        Create your first board
      </button>
    </div>
  );
}

// Group docs by how recently they were updated.
function groupByRecency(docs: Doc[]): { label: string; items: Doc[] }[] {
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const today: Doc[] = [];
  const yesterday: Doc[] = [];
  const thisWeek: Doc[] = [];
  const earlier: Doc[] = [];
  for (const d of docs) {
    const t = new Date(d.updated_at).getTime();
    const age = now - t;
    if (t >= startOfToday.getTime()) today.push(d);
    else if (age < 2 * oneDay) yesterday.push(d);
    else if (age < 7 * oneDay) thisWeek.push(d);
    else earlier.push(d);
  }
  const out: { label: string; items: Doc[] }[] = [];
  if (today.length) out.push({ label: "Today", items: today });
  if (yesterday.length) out.push({ label: "Yesterday", items: yesterday });
  if (thisWeek.length) out.push({ label: "Earlier this week", items: thisWeek });
  if (earlier.length) out.push({ label: "Older", items: earlier });
  return out;
}

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = (Date.now() - t) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return Math.floor(diff / 60) + "m ago";
  if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
  if (diff < 604800) return Math.floor(diff / 86400) + "d ago";
  return new Date(t).toLocaleDateString();
}
