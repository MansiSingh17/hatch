// Public viewer page. URL: /v/<token>
//
// Resolves the token to a document id, then renders the board content
// in read-only mode. The visitor's cursor is still broadcast to other
// users, so the owner can see them moving around.
//
// Edit access requires sign-in. The "Request edit access" button takes
// the visitor through login, then files a request the owner can approve.

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import type { Shape } from "@whiteboard/shared";
import { Canvas } from "../components/Canvas";
import { HatchMark } from "../components/Icons";
import { ThemeToggle } from "../components/ThemeToggle";
import { useAuth } from "../lib/auth";
import { useBoard } from "../hooks/useBoard";
import { api } from "../lib/api";

const CANVAS_W = 3000;
const CANVAS_H = 2000;

export function ViewerPage() {
  const { token = "" } = useParams();
  const nav = useNavigate();
  const auth = useAuth();

  const [docId, setDocId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const [requesting, setRequesting] = useState(false);

  // Resolve token -> docId.
  useEffect(() => {
    api<{ documentId: string; role: "viewer" | "editor" }>(`/share-tokens/${token}`)
      .then((r) => setDocId(r.documentId))
      .catch((e) => setErr(String(e)));
  }, [token]);

  // A per-tab guest actor id for the HLC. Server doesn't trust this
  // for auth; only for ordering ops (which guests can't send anyway).
  const actorId = useMemo(() => "guest_" + crypto.randomUUID(), []);

  // Only wire up the board once we have docId.
  const ready = !!docId;

  // Hooks must always be called; we feed sentinel docId until ready
  // and rely on the ws never connecting until docId is real.
  const board = useBoard(docId ?? "00000000-0000-0000-0000-000000000000", actorId, token);

  const lastPresenceSent = useRef(0);
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const pos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const now = performance.now();
    if (now - lastPresenceSent.current < 40) return;
    lastPresenceSent.current = now;
    board.sendPresence(pos, []);
  }

  async function requestEdit() {
    if (!docId) return;
    // If not logged in, save the intent and send to login.
    if (!auth.user) {
      sessionStorage.setItem("post_login_redirect", `/v/${token}`);
      sessionStorage.setItem("post_login_request_edit", docId);
      nav("/login");
      return;
    }
    setRequesting(true);
    try {
      await api(`/documents/${docId}/request-edit`, { method: "POST", body: JSON.stringify({}) });
      setRequested(true);
    } catch (e) {
      const msg = String(e);
      if (msg.includes("owner_already_has_access") || msg.includes("already_member")) {
        // They already have access. Send them to the editor view.
        nav(`/b/${docId}`);
        return;
      }
      alert("Request failed: " + msg);
    } finally {
      setRequesting(false);
    }
  }

  // If a user logs in after clicking "Request edit access", auto-fire the
  // request when they land back here.
  useEffect(() => {
    if (!auth.user || !docId) return;
    const pending = sessionStorage.getItem("post_login_request_edit");
    if (pending === docId) {
      sessionStorage.removeItem("post_login_request_edit");
      requestEdit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.user, docId]);

  if (err) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <h1 className="text-lg font-semibold mb-2">Can't open this board</h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">{err}</p>
          <Link to="/" className="text-sm text-stone-500 dark:text-stone-400 underline mt-3 inline-block">
            Home
          </Link>
        </div>
      </div>
    );
  }

  if (!ready) {
    return <div className="p-8 text-sm text-stone-500 dark:text-stone-400">Loading…</div>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-stone-700 dark:text-stone-300">
              <HatchMark size={18} />
            </span>
            <span className="text-sm font-medium text-stone-900 dark:text-stone-100">Hatch</span>
          </div>
          <span className="w-px h-5 bg-stone-200 dark:bg-stone-700" />
          <span className="px-2 py-0.5 rounded text-xs font-medium bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">View only</span>
          {auth.user ? (
            <span className="text-xs text-stone-500 dark:text-stone-400">Signed in as {auth.user.name}</span>
          ) : (
            <span className="text-xs text-stone-500 dark:text-stone-400">Not signed in</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {[...board.presence.values()].map((p) => (
              <div
                key={p.userId}
                className="w-7 h-7 rounded-full border-2 border-white dark:border-stone-900 text-xs flex items-center justify-center text-white"
                style={{ backgroundColor: p.color }}
                title={p.name}
              >
                {p.name[0]?.toUpperCase()}
              </div>
            ))}
          </div>
          <ThemeToggle />
          {requested ? (
            <span className="text-sm text-green-700">Request sent. Wait for the owner to approve.</span>
          ) : (
            <button
              onClick={requestEdit}
              disabled={requesting}
              className="bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-sm rounded px-3 py-1.5 disabled:opacity-50"
            >
              {requesting ? "…" : "Request edit access"}
            </button>
          )}
        </div>
      </header>
      <div className="flex-1 overflow-auto p-4 flex justify-center">
        <Canvas
          shapes={board.shapes as Shape[]}
          presence={board.presence}
          selfId={actorId}
          selectedIds={[]}
          editingId={null}
          selectionBand={null}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={() => undefined}
          onPointerMove={onPointerMove}
          onPointerUp={() => undefined}
          onDoubleClick={() => undefined}
        />
      </div>
    </div>
  );
}
