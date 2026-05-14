// Operation types for the shape CRDT.
//
// Semantics: last-write-wins per field, ordered by a hybrid logical
// clock (HLC). Same shape, same field, higher HLC wins. Ties broken
// by lexicographic comparison of actor id.
//
// HLC string format: "<ms>:<counter>:<actor>"
// - ms: physical clock millis
// - counter: monotonic counter per actor within the same ms
// - actor: stable client id (uuid)

import type { Shape } from "./types";

export type HLC = string;

export interface CreateOp {
  t: "create";
  shape: Shape;
  hlc: HLC;
}

export interface UpdateOp {
  t: "update";
  id: string;
  // Partial patch. Each field carries its own HLC so updates can
  // arrive interleaved and still merge correctly.
  patch: Record<string, { value: unknown; hlc: HLC }>;
}

export interface DeleteOp {
  t: "delete";
  id: string;
  hlc: HLC;
}

export type Op = CreateOp | UpdateOp | DeleteOp;

// Compare two HLCs. Returns positive if a > b, negative if a < b, 0 if equal.
export function compareHLC(a: HLC, b: HLC): number {
  if (a === b) return 0;
  const [aMs, aCtr, aActor] = a.split(":");
  const [bMs, bCtr, bActor] = b.split(":");
  const ms = Number(aMs) - Number(bMs);
  if (ms !== 0) return ms;
  const ctr = Number(aCtr) - Number(bCtr);
  if (ctr !== 0) return ctr;
  return aActor < bActor ? -1 : aActor > bActor ? 1 : 0;
}
