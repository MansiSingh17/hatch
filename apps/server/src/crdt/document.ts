// Server-side document state.
//
// We keep a Map of shapeId -> ShapeState. ShapeState carries per-field
// HLCs so we can merge concurrent partial updates correctly.
//
// On op apply:
//   - create: if id unseen or current is a tombstone with older HLC, insert
//   - update: per-field LWW by HLC
//   - delete: tombstone with HLC; later creates with lower HLC are ignored
//
// We never throw out tombstones in memory; in a real system they'd be
// GC'd after enough time has passed that no client can have older ops.

import { compareHLC, type Op, type Shape } from "@whiteboard/shared";

interface ShapeState {
  shape: Shape;
  fieldHLC: Record<string, string>; // field name -> HLC that last set it
  deleted: boolean;
  deletedHLC: string | null;
  createHLC: string;
}

export class Document {
  private shapes = new Map<string, ShapeState>();

  apply(op: Op): { applied: boolean; effect: Op | null } {
    switch (op.t) {
      case "create":
        return this.applyCreate(op.shape, op.hlc);
      case "update":
        return this.applyUpdate(op.id, op.patch);
      case "delete":
        return this.applyDelete(op.id, op.hlc);
    }
  }

  private applyCreate(shape: Shape, hlc: string) {
    const existing = this.shapes.get(shape.id);
    if (existing && !existing.deleted) {
      // Already exists. Idempotent: ignore.
      return { applied: false, effect: null };
    }
    if (existing?.deleted && compareHLC(hlc, existing.deletedHLC!) <= 0) {
      // Resurrect attempt with stale clock. Ignore.
      return { applied: false, effect: null };
    }
    const fieldHLC: Record<string, string> = {};
    for (const k of Object.keys(shape)) fieldHLC[k] = hlc;
    this.shapes.set(shape.id, { shape, fieldHLC, deleted: false, deletedHLC: null, createHLC: hlc });
    return { applied: true, effect: { t: "create", shape, hlc } as Op };
  }

  private applyUpdate(id: string, patch: Record<string, { value: unknown; hlc: string }>) {
    const state = this.shapes.get(id);
    if (!state || state.deleted) return { applied: false, effect: null };

    const accepted: Record<string, { value: unknown; hlc: string }> = {};
    for (const [field, entry] of Object.entries(patch)) {
      const current = state.fieldHLC[field];
      if (!current || compareHLC(entry.hlc, current) > 0) {
        (state.shape as unknown as Record<string, unknown>)[field] = entry.value;
        state.fieldHLC[field] = entry.hlc;
        accepted[field] = entry;
      }
    }
    if (Object.keys(accepted).length === 0) return { applied: false, effect: null };
    return { applied: true, effect: { t: "update", id, patch: accepted } as Op };
  }

  private applyDelete(id: string, hlc: string) {
    const state = this.shapes.get(id);
    if (!state) {
      // Tombstone for an unknown shape. Record it so a late create can't win.
      this.shapes.set(id, {
        shape: { id } as Shape,
        fieldHLC: {},
        deleted: true,
        deletedHLC: hlc,
        createHLC: "",
      });
      return { applied: true, effect: { t: "delete", id, hlc } as Op };
    }
    if (state.deleted) return { applied: false, effect: null };
    state.deleted = true;
    state.deletedHLC = hlc;
    return { applied: true, effect: { t: "delete", id, hlc } as Op };
  }

  snapshot(): Shape[] {
    const out: Shape[] = [];
    for (const s of this.shapes.values()) if (!s.deleted) out.push(s.shape);
    out.sort((a, b) => a.zIndex - b.zIndex);
    return out;
  }

  static fromSnapshot(shapes: Shape[], hlc: string): Document {
    const d = new Document();
    for (const shape of shapes) {
      d.applyCreate(shape, hlc);
    }
    return d;
  }
}
