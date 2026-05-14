// Board page.
//
// State machines:
//   tool        = "select" | "rect" | "ellipse" | "arrow" | "line" | "text" | "sticky"
//   drag        = null | { mode: "draw" | "move" | "resize" | "band"; ... }
//   editingId   = id of a shape whose text is being inline-edited
//
// Undo/redo (per-user):
//   beginEdit() captures the start of a user action
//   captureBefore(id) snapshots a shape's fields
//   endEdit() diffs current state against snapshots, builds inverse ops,
//     pushes to history. Remote ops never enter history.

import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import type { Op, Shape } from "@whiteboard/shared";
import { Canvas } from "../components/Canvas";
import { Toolbar } from "../components/Toolbar";
import { ShareDialog } from "../components/ShareDialog";
import { ShortcutsDialog } from "../components/ShortcutsDialog";
import { SaveIndicator } from "../components/SaveIndicator";
import { InlineTextEditor } from "../components/InlineTextEditor";
import { HatchMark, ArrowLeftIcon } from "../components/Icons";
import { ThemeToggle } from "../components/ThemeToggle";
import { useAuth } from "../lib/auth";
import { useBoard } from "../hooks/useBoard";
import { hitHandle, resizeBox, intersectsBox, type HandleName } from "../lib/geometry";
import { api } from "../lib/api";

export type Tool = "select" | "rect" | "ellipse" | "arrow" | "line" | "text" | "sticky";

const CANVAS_W = 3000;
const CANVAS_H = 2000;
const STICKY_FILL = "#fef9c3";
const HISTORY_CAP = 50;

interface HistoryEntry {
  undo: Op[];
  redo: Op[];
}

interface PendingEdit {
  before: Map<string, Shape>;
  createdIds: Set<string>;
  deletedIds: Set<string>;
}

export function BoardPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const auth = useAuth();

  useEffect(() => {
    if (!auth.loading && !auth.user) nav("/login");
  }, [auth.loading, auth.user, nav]);

  const actorId = auth.user?.id ?? "anon";
  const { ready, connected, shapes, presence, sendOp: rawSendOp, sendPresence, newHLC } = useBoard(id, actorId);
  function sendOp(op: Op) {
    rawSendOp(op);
    setSavePulse((n) => n + 1);
  }

  const [tool, setTool] = useState<Tool>("select");
  const [fill, setFill] = useState("#3b82f6");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [savePulse, setSavePulse] = useState(0);
  const [selectionBand, setSelectionBand] = useState<
    { x: number; y: number; w: number; h: number } | null
  >(null);
  const [historyVersion, setHistoryVersion] = useState(0); // re-render to update undo/redo button states
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pending edit-access requests. Only the owner gets back rows here;
  // for non-owners the API returns 403 and we leave the list null.
  interface EditReq {
    id: string;
    email: string;
    name: string;
    color: string;
    created_at: string;
  }
  const [pendingReqs, setPendingReqs] = useState<EditReq[] | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function refresh() {
      try {
        const r = await api<{ requests: EditReq[] }>(`/documents/${id}/edit-requests`);
        if (!cancelled) setPendingReqs(r.requests);
      } catch {
        if (!cancelled) setPendingReqs(null);
      }
    }
    refresh();
    const t = setInterval(refresh, 30000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [id]);

  async function approveRequest(userId: string) {
    try {
      await api(`/documents/${id}/edit-requests/${userId}/approve`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setPendingReqs((prev) => prev?.filter((r) => r.id !== userId) ?? null);
    } catch (e) {
      alert("Approve failed: " + String(e));
    }
  }

  async function denyRequest(userId: string) {
    try {
      await api(`/documents/${id}/edit-requests/${userId}/deny`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setPendingReqs((prev) => prev?.filter((r) => r.id !== userId) ?? null);
    } catch (e) {
      alert("Deny failed: " + String(e));
    }
  }

  const dragRef = useRef<
    | null
    | { mode: "draw"; start: { x: number; y: number }; shape: Shape }
    | { mode: "move"; ids: string[]; last: { x: number; y: number } }
    | {
        mode: "resize";
        id: string;
        handle: HandleName;
        start: { x: number; y: number; w: number; h: number };
      }
    | { mode: "band"; start: { x: number; y: number }; shiftAdd: boolean }
  >(null);

  // Throttle presence sends.
  const lastPresenceSent = useRef(0);
  function maybeSendPresence(pos: { x: number; y: number } | null, sel: string[]) {
    const now = performance.now();
    if (now - lastPresenceSent.current < 40) return;
    lastPresenceSent.current = now;
    sendPresence(pos, sel);
  }

  // ---- History ----
  const pastRef = useRef<HistoryEntry[]>([]);
  const futureRef = useRef<HistoryEntry[]>([]);
  const editRef = useRef<PendingEdit | null>(null);

  function beginEdit() {
    editRef.current = {
      before: new Map(),
      createdIds: new Set(),
      deletedIds: new Set(),
    };
  }

  function captureBefore(shapeId: string) {
    const edit = editRef.current;
    if (!edit) return;
    if (edit.before.has(shapeId)) return;
    const s = shapes.find((x) => x.id === shapeId);
    if (!s) return;
    edit.before.set(shapeId, structuredClone(s));
  }

  function trackCreate(shapeId: string) {
    editRef.current?.createdIds.add(shapeId);
  }

  function trackDelete(shapeId: string) {
    if (!editRef.current) return;
    captureBefore(shapeId); // need full before to recreate on undo
    editRef.current.deletedIds.add(shapeId);
  }

  function endEdit() {
    const edit = editRef.current;
    editRef.current = null;
    if (!edit) return;

    const undoOps: Op[] = [];
    const redoOps: Op[] = [];

    // Creations: undo deletes, redo recreates with final state.
    for (const sid of edit.createdIds) {
      if (edit.deletedIds.has(sid)) continue; // created then deleted in same action: no-op
      const after = shapes.find((x) => x.id === sid);
      if (!after) continue;
      undoOps.push({ t: "delete", id: sid, hlc: newHLC() });
      redoOps.push({ t: "create", shape: structuredClone(after), hlc: newHLC() });
    }

    // Deletions: undo recreates from before, redo deletes.
    for (const sid of edit.deletedIds) {
      if (edit.createdIds.has(sid)) continue;
      const before = edit.before.get(sid);
      if (!before) continue;
      undoOps.push({ t: "create", shape: before, hlc: newHLC() });
      redoOps.push({ t: "delete", id: sid, hlc: newHLC() });
    }

    // Modifications: per-field diff.
    for (const [sid, before] of edit.before) {
      if (edit.createdIds.has(sid) || edit.deletedIds.has(sid)) continue;
      const after = shapes.find((x) => x.id === sid);
      if (!after) continue;
      const undoPatch: Record<string, { value: unknown; hlc: string }> = {};
      const redoPatch: Record<string, { value: unknown; hlc: string }> = {};
      for (const field of Object.keys(before)) {
        const b = (before as unknown as Record<string, unknown>)[field];
        const a = (after as unknown as Record<string, unknown>)[field];
        if (JSON.stringify(b) !== JSON.stringify(a)) {
          undoPatch[field] = { value: b, hlc: newHLC() };
          redoPatch[field] = { value: a, hlc: newHLC() };
        }
      }
      if (Object.keys(undoPatch).length > 0) {
        undoOps.push({ t: "update", id: sid, patch: undoPatch });
        redoOps.push({ t: "update", id: sid, patch: redoPatch });
      }
    }

    if (undoOps.length === 0 && redoOps.length === 0) return;

    pastRef.current.push({ undo: undoOps, redo: redoOps });
    if (pastRef.current.length > HISTORY_CAP) pastRef.current.shift();
    futureRef.current = [];
    setHistoryVersion((v) => v + 1);
  }

  function doUndo() {
    const entry = pastRef.current.pop();
    if (!entry) return;
    for (const op of entry.undo) sendOp(op);
    futureRef.current.push(entry);
    setHistoryVersion((v) => v + 1);
  }

  function doRedo() {
    const entry = futureRef.current.pop();
    if (!entry) return;
    for (const op of entry.redo) sendOp(op);
    pastRef.current.push(entry);
    setHistoryVersion((v) => v + 1);
  }

  // ---- Hit testing ----
  function hitTest(pos: { x: number; y: number }): Shape | null {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      if (pos.x >= s.x && pos.x <= s.x + s.w && pos.y >= s.y && pos.y <= s.y + s.h) return s;
    }
    return null;
  }

  // ---- Pointer events ----
  function onPointerDown(e: React.PointerEvent, pos: { x: number; y: number }) {
    if (tool === "select") {
      // Resize handles first (only when exactly one selected).
      if (selectedIds.length === 1) {
        const sel = shapes.find((s) => s.id === selectedIds[0]);
        if (sel) {
          const handle = hitHandle(pos, sel);
          if (handle) {
            beginEdit();
            captureBefore(sel.id);
            dragRef.current = {
              mode: "resize",
              id: sel.id,
              handle,
              start: { x: sel.x, y: sel.y, w: sel.w, h: sel.h },
            };
            return;
          }
        }
      }

      const hit = hitTest(pos);
      if (hit) {
        let nextSelection: string[];
        if (e.shiftKey) {
          nextSelection = selectedIds.includes(hit.id)
            ? selectedIds.filter((sid) => sid !== hit.id)
            : [...selectedIds, hit.id];
        } else {
          nextSelection = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        }
        setSelectedIds(nextSelection);
        if (nextSelection.includes(hit.id)) {
          beginEdit();
          for (const sid of nextSelection) captureBefore(sid);
          dragRef.current = { mode: "move", ids: nextSelection, last: pos };
        }
      } else {
        if (!e.shiftKey) setSelectedIds([]);
        setSelectionBand({ x: pos.x, y: pos.y, w: 0, h: 0 });
        dragRef.current = { mode: "band", start: pos, shiftAdd: e.shiftKey };
      }
      return;
    }

    if (tool === "sticky" || tool === "text") {
      const id = crypto.randomUUID();
      const isText = tool === "text";
      const w = isText ? 200 : 180;
      const h = isText ? 40 : 180;
      const base = {
        id,
        x: pos.x,
        y: pos.y,
        w,
        h,
        rotation: 0,
        fill: isText ? fill : STICKY_FILL,
        stroke: "#1f2937",
        strokeWidth: 0,
        zIndex: shapes.length,
        createdBy: actorId,
        createdAt: Date.now(),
      };
      const shape: Shape = isText
        ? { ...base, type: "text", text: "", fontSize: 16, fontFamily: "sans-serif" }
        : { ...base, type: "sticky", text: "", fontSize: 16 };
      beginEdit();
      trackCreate(id);
      sendOp({ t: "create", shape, hlc: newHLC() });
      endEdit();
      setTool("select");
      setSelectedIds([id]);
      setEditingId(id);
      return;
    }

    // Drag-to-create for rect/ellipse/arrow/line
    const id = crypto.randomUUID();
    const base = {
      id,
      x: pos.x,
      y: pos.y,
      w: 0,
      h: 0,
      rotation: 0,
      fill,
      stroke: "#111827",
      strokeWidth: 2,
      zIndex: shapes.length,
      createdBy: actorId,
      createdAt: Date.now(),
    } as const;

    let shape: Shape;
    if (tool === "rect") shape = { ...base, type: "rect", cornerRadius: 4 };
    else if (tool === "ellipse") shape = { ...base, type: "ellipse" };
    else if (tool === "line") shape = { ...base, type: "line", x1: 0, y1: 0, x2: 0, y2: 0, fill: "#111827" };
    else shape = { ...base, type: "arrow", x1: 0, y1: 0, x2: 0, y2: 0, fill: "#111827" };

    beginEdit();
    trackCreate(id);
    sendOp({ t: "create", shape, hlc: newHLC() });
    dragRef.current = { mode: "draw", start: pos, shape };
  }

  function onPointerMove(_: React.PointerEvent, pos: { x: number; y: number }) {
    maybeSendPresence(pos, selectedIds);
    const d = dragRef.current;
    if (!d) return;

    if (d.mode === "draw") {
      const w = pos.x - d.start.x;
      const h = pos.y - d.start.y;
      const patch: Record<string, { value: unknown; hlc: string }> = {
        x: { value: Math.min(d.start.x, pos.x), hlc: newHLC() },
        y: { value: Math.min(d.start.y, pos.y), hlc: newHLC() },
        w: { value: Math.abs(w), hlc: newHLC() },
        h: { value: Math.abs(h), hlc: newHLC() },
      };
      if (d.shape.type === "arrow" || d.shape.type === "line") {
        patch.x1 = { value: 0, hlc: newHLC() };
        patch.y1 = { value: 0, hlc: newHLC() };
        patch.x2 = { value: w, hlc: newHLC() };
        patch.y2 = { value: h, hlc: newHLC() };
      }
      sendOp({ t: "update", id: d.shape.id, patch });
      return;
    }

    if (d.mode === "move") {
      const dx = pos.x - d.last.x;
      const dy = pos.y - d.last.y;
      for (const sid of d.ids) {
        const cur = shapes.find((s) => s.id === sid);
        if (!cur) continue;
        sendOp({
          t: "update",
          id: sid,
          patch: {
            x: { value: cur.x + dx, hlc: newHLC() },
            y: { value: cur.y + dy, hlc: newHLC() },
          },
        });
      }
      d.last = pos;
      return;
    }

    if (d.mode === "resize") {
      const box = resizeBox(d.handle, pos, d.start);
      sendOp({
        t: "update",
        id: d.id,
        patch: {
          x: { value: box.x, hlc: newHLC() },
          y: { value: box.y, hlc: newHLC() },
          w: { value: box.w, hlc: newHLC() },
          h: { value: box.h, hlc: newHLC() },
        },
      });
      return;
    }

    if (d.mode === "band") {
      setSelectionBand({
        x: Math.min(d.start.x, pos.x),
        y: Math.min(d.start.y, pos.y),
        w: Math.abs(pos.x - d.start.x),
        h: Math.abs(pos.y - d.start.y),
      });
      return;
    }
  }

  function onPointerUp() {
    const d = dragRef.current;
    if (d?.mode === "draw") {
      const shape = shapes.find((s) => s.id === d.shape.id);
      if (shape && shape.w < 4 && shape.h < 4) {
        // Tiny click — discard. Don't record in history.
        editRef.current = null;
        sendOp({ t: "delete", id: d.shape.id, hlc: newHLC() });
      } else {
        endEdit();
        setTool("select");
        setSelectedIds([d.shape.id]);
      }
    } else if (d?.mode === "move" || d?.mode === "resize") {
      endEdit();
    } else if (d?.mode === "band") {
      const band = selectionBand;
      if (band && (band.w > 4 || band.h > 4)) {
        const hits = shapes.filter((s) => intersectsBox(s, band));
        if (d.shiftAdd) {
          const existing = new Set(selectedIds);
          for (const s of hits) existing.add(s.id);
          setSelectedIds([...existing]);
        } else {
          setSelectedIds(hits.map((s) => s.id));
        }
      }
      setSelectionBand(null);
    }
    dragRef.current = null;
  }

  function onDoubleClick(_: React.MouseEvent, pos: { x: number; y: number }) {
    const hit = hitTest(pos);
    if (!hit) return;
    if (hit.type === "text" || hit.type === "sticky") {
      setSelectedIds([hit.id]);
      setEditingId(hit.id);
    }
  }

  // ---- Inline text editing ----
  const textUpdateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onEditingChange(text: string) {
    if (!editingId) return;
    if (textUpdateTimer.current) clearTimeout(textUpdateTimer.current);
    const targetId = editingId;
    textUpdateTimer.current = setTimeout(() => {
      sendOp({
        t: "update",
        id: targetId,
        patch: { text: { value: text, hlc: newHLC() } },
      });
    }, 120);
  }

  function onEditingCommit(finalText: string) {
    if (textUpdateTimer.current) clearTimeout(textUpdateTimer.current);
    if (editingId) {
      sendOp({
        t: "update",
        id: editingId,
        patch: { text: { value: finalText, hlc: newHLC() } },
      });
    }
    setEditingId(null);
  }

  // History bracket around the entire inline editing session.
  useEffect(() => {
    if (!editingId) return;
    beginEdit();
    captureBefore(editingId);
    return () => endEdit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  // ---- Actions ----
  function deleteSelected() {
    if (selectedIds.length === 0) return;
    beginEdit();
    for (const sid of selectedIds) {
      trackDelete(sid);
      sendOp({ t: "delete", id: sid, hlc: newHLC() });
    }
    endEdit();
    setSelectedIds([]);
  }

  function duplicate() {
    if (selectedIds.length === 0) return;
    beginEdit();
    const newIds: string[] = [];
    let z = shapes.length;
    for (const sid of selectedIds) {
      const orig = shapes.find((s) => s.id === sid);
      if (!orig) continue;
      const copy = structuredClone(orig) as Shape;
      copy.id = crypto.randomUUID();
      copy.x += 20;
      copy.y += 20;
      copy.zIndex = z++;
      trackCreate(copy.id);
      sendOp({ t: "create", shape: copy, hlc: newHLC() });
      newIds.push(copy.id);
    }
    endEdit();
    setSelectedIds(newIds);
  }

  function bringToFront() {
    if (selectedIds.length === 0) return;
    beginEdit();
    const maxZ = shapes.reduce((m, s) => Math.max(m, s.zIndex), 0);
    let z = maxZ + 1;
    for (const sid of selectedIds) {
      captureBefore(sid);
      sendOp({
        t: "update",
        id: sid,
        patch: { zIndex: { value: z++, hlc: newHLC() } },
      });
    }
    endEdit();
  }

  function sendToBack() {
    if (selectedIds.length === 0) return;
    beginEdit();
    const minZ = shapes.reduce((m, s) => Math.min(m, s.zIndex), 0);
    let z = minZ - selectedIds.length;
    for (const sid of selectedIds) {
      captureBefore(sid);
      sendOp({
        t: "update",
        id: sid,
        patch: { zIndex: { value: z++, hlc: newHLC() } },
      });
    }
    endEdit();
  }

  // ---- Image upload ----
  function triggerImageUpload() {
    fileInputRef.current?.click();
  }

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset early so the same file can be selected again later.
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;

    setUploadingImage(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Image too large (max 5MB)");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        throw new Error("Unsupported format. Use PNG, JPEG, or WebP.");
      }

      // Read natural dimensions before uploading so the shape has correct aspect.
      const bitmap = await createImageBitmap(file);
      const naturalW = bitmap.width;
      const naturalH = bitmap.height;
      bitmap.close();

      const presigned = await api<{ url: string; s3Key: string }>(
        `/documents/${id}/upload-url`,
        {
          method: "POST",
          body: JSON.stringify({ contentType: file.type, contentLength: file.size }),
        },
      );

      setUploadProgress(0);
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", presigned.url);
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setUploadProgress(Math.round((e.loaded / e.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed: ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error("Upload failed: network error"));
        xhr.send(file);
      });

      // Initial display size, capped so big images don't take over the canvas.
      const MAX_DIM = 400;
      const scale = Math.min(1, MAX_DIM / Math.max(naturalW, naturalH));
      const w = Math.round(naturalW * scale);
      const h = Math.round(naturalH * scale);

      const newId = crypto.randomUUID();
      const shape: Shape = {
        id: newId,
        type: "image",
        x: 200,
        y: 200,
        w,
        h,
        rotation: 0,
        fill: "transparent",
        stroke: "transparent",
        strokeWidth: 0,
        zIndex: shapes.length,
        createdBy: actorId,
        createdAt: Date.now(),
        s3Key: presigned.s3Key,
        naturalW,
        naturalH,
      };

      beginEdit();
      trackCreate(newId);
      sendOp({ t: "create", shape, hlc: newHLC() });
      endEdit();
      setSelectedIds([newId]);
    } catch (err) {
      alert("Upload failed: " + String(err));
    } finally {
      setUploadingImage(false);
      setUploadProgress(0);
    }
  }

  // ---- Keyboard shortcuts ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ae = document.activeElement;
      if (ae && (ae.tagName === "TEXTAREA" || ae.tagName === "INPUT")) return;

      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        doUndo();
        return;
      }
      if (mod && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y")) {
        e.preventDefault();
        doRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicate();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (editingId) return;
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (e.key === "Escape") {
        setSelectedIds([]);
        return;
      }

      // Help (? requires shift)
      if (e.key === "?") {
        setShortcutsOpen(true);
        return;
      }

      // Tool shortcuts (only when no modifier, not while editing text)
      if (mod || e.shiftKey || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case "v": setTool("select"); break;
        case "r": setTool("rect"); break;
        case "e": setTool("ellipse"); break;
        case "a": setTool("arrow"); break;
        case "l": setTool("line"); break;
        case "t": setTool("text"); break;
        case "s": setTool("sticky"); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, editingId, shapes]);

  const editingShape = editingId ? shapes.find((s) => s.id === editingId) ?? null : null;
  void historyVersion; // referenced just to re-render on change

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 dark:bg-stone-950">
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
        <div className="flex items-center gap-3">
          <button
            onClick={() => nav("/docs")}
            className="inline-flex items-center gap-1.5 text-sm text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            title="Back to boards"
          >
            <ArrowLeftIcon size={16} />
            <span className="hidden sm:inline">Boards</span>
          </button>
          <span className="w-px h-5 bg-stone-200 dark:bg-stone-700" />
          <div className="flex items-center gap-1.5">
            <span className="text-stone-700 dark:text-stone-300">
              <HatchMark size={18} />
            </span>
            <span className="text-sm font-medium text-stone-900 dark:text-stone-100">Hatch</span>
          </div>
          <span className="w-px h-5 bg-stone-200 dark:bg-stone-700" />
          <SaveIndicator pulseKey={savePulse} connected={connected} />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {[...presence.values()].map((p) => (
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
          <button
            onClick={() => setShareOpen(true)}
            className="bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-sm font-medium rounded-md px-3 py-1.5 hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors"
          >
            Share
          </button>
        </div>
      </header>
      {shareOpen && <ShareDialog docId={id} onClose={() => setShareOpen(false)} />}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {pendingReqs && pendingReqs.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 px-4 py-3">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200 mb-2">
            {pendingReqs.length} request{pendingReqs.length === 1 ? "" : "s"} to edit this board
          </p>
          <ul className="space-y-1.5">
            {pendingReqs.map((r) => (
              <li key={r.id} className="flex items-center gap-3 text-sm">
                <span
                  className="w-6 h-6 rounded-full text-xs flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: r.color }}
                >
                  {r.name[0]?.toUpperCase()}
                </span>
                <span className="flex-1">
                  {r.name} <span className="text-amber-700 dark:text-amber-400">({r.email})</span>
                </span>
                <button
                  onClick={() => approveRequest(r.id)}
                  className="text-xs bg-green-700 dark:bg-green-600 text-white rounded px-2.5 py-1 hover:bg-green-800 dark:hover:bg-green-500"
                >
                  Approve
                </button>
                <button
                  onClick={() => denyRequest(r.id)}
                  className="text-xs bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 rounded px-2.5 py-1 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Deny
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="p-3 flex justify-center">
        <Toolbar
          tool={tool}
          setTool={setTool}
          fill={fill}
          setFill={setFill}
          canUndo={pastRef.current.length > 0}
          canRedo={futureRef.current.length > 0}
          onUndo={doUndo}
          onRedo={doRedo}
          hasSelection={selectedIds.length > 0}
          onDuplicate={duplicate}
          onBringFront={bringToFront}
          onSendBack={sendToBack}
          onDelete={deleteSelected}
          onAddImage={triggerImageUpload}
          uploadingImage={uploadingImage}
          onShowShortcuts={() => setShortcutsOpen(true)}
        />
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={onFileSelected}
      />
      <div className="flex-1 overflow-auto p-4 flex justify-center">
        {!ready ? (
          <div className="text-sm text-stone-500 dark:text-stone-400">Connecting...</div>
        ) : (
          <div className="relative">
            <Canvas
              shapes={shapes}
              presence={presence}
              selfId={actorId}
              selectedIds={selectedIds}
              editingId={editingId}
              selectionBand={selectionBand}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onDoubleClick={onDoubleClick}
            />
            {editingShape && (
              <InlineTextEditor
                key={editingShape.id}
                shape={editingShape}
                onChange={onEditingChange}
                onCommit={onEditingCommit}
              />
            )}
            {shapes.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="text-center text-stone-500 dark:text-stone-400 max-w-xs">
                  <p className="text-base font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                    Empty canvas
                  </p>
                  <p className="text-sm">
                    Pick a tool from the toolbar, or press{" "}
                    <kbd className="px-1.5 py-0.5 text-[11px] bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded font-mono">R</kbd>
                    {" "}for rectangle,{" "}
                    <kbd className="px-1.5 py-0.5 text-[11px] bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded font-mono">T</kbd>
                    {" "}for text,{" "}
                    <kbd className="px-1.5 py-0.5 text-[11px] bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded font-mono">?</kbd>
                    {" "}for all shortcuts.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {uploadingImage && (
        <div className="fixed bottom-6 right-6 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg shadow-lg px-4 py-3 min-w-[220px] z-40">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-stone-900 dark:text-stone-100">Uploading image</span>
            <span className="text-xs text-stone-500 dark:text-stone-400 font-mono">{uploadProgress}%</span>
          </div>
          <div className="h-1.5 bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-stone-900 dark:bg-stone-100 transition-[width] duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
