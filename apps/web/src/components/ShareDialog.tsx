import { useState, useEffect } from "react";
import { api } from "../lib/api";

interface Props {
  docId: string;
  onClose: () => void;
}

interface Member {
  id: string;
  email: string;
  name: string;
  color: string;
  role: string;
}

export function ShareDialog({ docId, onClose }: Props) {
  const [tab, setTab] = useState<"email" | "link">("email");
  const [email, setEmail] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    try {
      const m = await api<{ members: Member[] }>(`/documents/${docId}/members`);
      setMembers(m.members);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    refresh();
  }, [docId]);

  async function invite() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await api(`/documents/${docId}/invite`, {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      await refresh();
      setEmail("");
      setMsg("Invited.");
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function makeViewerLink() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await api<{ token: string }>(`/documents/${docId}/share-token`, {
        method: "POST",
        body: JSON.stringify({ role: "viewer" }),
      });
      setLink(`${location.origin}/v/${r.token}`);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function makeLink() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await api<{ token: string }>(`/documents/${docId}/share-token`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setLink(`${location.origin}/join/${r.token}`);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  function copy() {
    if (!link) return;
    navigator.clipboard.writeText(link);
    setMsg("Copied to clipboard.");
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Share board</h2>
          <button onClick={onClose} className="text-stone-500 hover:text-stone-900 text-xl">
            ×
          </button>
        </div>

        <div className="flex gap-1 mb-4 text-sm">
          <button
            onClick={() => setTab("email")}
            className={`px-3 py-1.5 rounded ${
              tab === "email" ? "bg-stone-900 text-white" : "hover:bg-stone-100"
            }`}
          >
            Invite by email
          </button>
          <button
            onClick={() => setTab("link")}
            className={`px-3 py-1.5 rounded ${
              tab === "link" ? "bg-stone-900 text-white" : "hover:bg-stone-100"
            }`}
          >
            Shareable link
          </button>
        </div>

        {tab === "email" && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                className="flex-1 border border-stone-300 rounded px-3 py-2 text-sm"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button
                onClick={invite}
                disabled={busy || !email}
                className="bg-stone-900 text-white text-sm rounded px-3 py-2 disabled:opacity-50"
              >
                Invite
              </button>
            </div>
            <p className="text-xs text-stone-500">The person needs an account first.</p>
          </div>
        )}

        {tab === "link" && (
          <div className="space-y-2">
            {!link ? (
              <>
                <button
                  onClick={makeLink}
                  disabled={busy}
                  className="w-full bg-stone-900 text-white text-sm rounded px-3 py-2 disabled:opacity-50"
                >
                  Create editor link
                </button>
                <button
                  onClick={makeViewerLink}
                  disabled={busy}
                  className="w-full bg-white border border-stone-300 text-stone-900 text-sm rounded px-3 py-2 disabled:opacity-50 mt-2"
                >
                  Create view-only link
                </button>
              </>
            ) : (
              <div className="flex gap-2">
                <input
                  readOnly
                  className="flex-1 border border-stone-300 rounded px-3 py-2 text-sm bg-stone-50"
                  value={link}
                />
                <button
                  onClick={copy}
                  className="bg-stone-900 text-white text-sm rounded px-3 py-2"
                >
                  Copy
                </button>
              </div>
            )}
            <p className="text-xs text-stone-500">Expires in 7 days. Anyone with the link can join.</p>
          </div>
        )}

        {err && <div className="text-sm text-red-600 mt-3">{err}</div>}
        {msg && <div className="text-sm text-green-700 mt-3">{msg}</div>}

        <div className="mt-5 pt-4 border-t border-stone-200">
          <h3 className="text-sm font-medium mb-2">People with access</h3>
          <ul className="space-y-1.5 max-h-40 overflow-auto">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-sm">
                <span
                  className="w-6 h-6 rounded-full text-xs flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: m.color }}
                >
                  {m.name[0]?.toUpperCase()}
                </span>
                <span className="flex-1 truncate">
                  {m.name} <span className="text-stone-400">({m.email})</span>
                </span>
                <span className="text-xs text-stone-500">{m.role}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
