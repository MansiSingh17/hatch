// Client copy of the CRDT. Same semantics as the server.
//
// Why duplicate? We apply locally first for instant feedback,
// then send the op over WS. When the server echoes ops from
// other users, we apply them. Same merge logic on both ends
// means we converge.

import { compareHLC, type Op, type Shape } from "@whiteboard/shared";

interface ShapeState {
  shape: Shape;
  fieldHLC: Record<string, string>;
  deleted: boolean;
  deletedHLC: string | null;
}

export class ClientDocument {
  shapes = new Map<string, ShapeState>();

  // Cached materialized list. Required so useSyncExternalStore gets a
  // stable reference between mutations; otherwise React re-renders forever.
  private cachedList: Shape[] = [];
  private cacheValid = false;

  // For change notifications
  private listeners = new Set<() => void>();
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private notify() {
    this.cacheValid = false;
    for (const fn of this.listeners) fn();
  }

  apply(op: Op): boolean {
    let applied = false;
    switch (op.t) {
      case "create": {
        const existing = this.shapes.get(op.shape.id);
        if (existing && !existing.deleted) break;
        if (existing?.deleted && compareHLC(op.hlc, existing.deletedHLC!) <= 0) break;
        const fieldHLC: Record<string, string> = {};
        for (const k of Object.keys(op.shape)) fieldHLC[k] = op.hlc;
        this.shapes.set(op.shape.id, { shape: op.shape, fieldHLC, deleted: false, deletedHLC: null });
        applied = true;
        break;
      }
      case "update": {
        const state = this.shapes.get(op.id);
        if (!state || state.deleted) break;
        for (const [field, entry] of Object.entries(op.patch)) {
          const cur = state.fieldHLC[field];
          if (!cur || compareHLC(entry.hlc, cur) > 0) {
            (state.shape as unknown as Record<string, unknown>)[field] = entry.value;
            state.fieldHLC[field] = entry.hlc;
            applied = true;
          }
        }
        break;
      }
      case "delete": {
        const state = this.shapes.get(op.id);
        if (state?.deleted) break;
        if (!state) {
          this.shapes.set(op.id, {
            shape: { id: op.id } as Shape,
            fieldHLC: {},
            deleted: true,
            deletedHLC: op.hlc,
          });
        } else {
          state.deleted = true;
          state.deletedHLC = op.hlc;
        }
        applied = true;
        break;
      }
    }
    if (applied) this.notify();
    return applied;
  }

  list(): Shape[] {
    if (this.cacheValid) return this.cachedList;
    const out: Shape[] = [];
    for (const s of this.shapes.values()) if (!s.deleted) out.push(s.shape);
    out.sort((a, b) => a.zIndex - b.zIndex);
    this.cachedList = out;
    this.cacheValid = true;
    return out;
  }

  get(id: string): Shape | null {
    const s = this.shapes.get(id);
    return s && !s.deleted ? s.shape : null;
  }

  loadSnapshot(shapes: Shape[]) {
    this.shapes.clear();
    const baseHLC = "0:0:bootstrap";
    for (const shape of shapes) {
      const fieldHLC: Record<string, string> = {};
      for (const k of Object.keys(shape)) fieldHLC[k] = baseHLC;
      this.shapes.set(shape.id, { shape, fieldHLC, deleted: false, deletedHLC: null });
    }
    this.notify();
  }
}

// Hybrid logical clock generator. Monotonic per actor.
export class HLCGen {
  private lastMs = 0;
  private counter = 0;
  constructor(private actor: string) {}
  next(): string {
    const now = Date.now();
    if (now > this.lastMs) {
      this.lastMs = now;
      this.counter = 0;
    } else {
      this.counter += 1;
    }
    return `${this.lastMs}:${this.counter}:${this.actor}`;
  }
}
