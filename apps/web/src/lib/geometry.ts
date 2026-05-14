// Shared geometry helpers used by Canvas (drawing) and BoardPage (hit-testing).

import type { Shape } from "@whiteboard/shared";

export type HandleName = "tl" | "t" | "tr" | "l" | "r" | "bl" | "b" | "br";

export interface HandleSpec {
  name: HandleName;
  x: number;
  y: number;
  cursor: string;
}

const HANDLE_HIT_RADIUS = 8;
const MIN_SIZE = 10;

export function handlePositions(s: Shape): HandleSpec[] {
  return [
    { name: "tl", x: s.x, y: s.y, cursor: "nwse-resize" },
    { name: "t", x: s.x + s.w / 2, y: s.y, cursor: "ns-resize" },
    { name: "tr", x: s.x + s.w, y: s.y, cursor: "nesw-resize" },
    { name: "l", x: s.x, y: s.y + s.h / 2, cursor: "ew-resize" },
    { name: "r", x: s.x + s.w, y: s.y + s.h / 2, cursor: "ew-resize" },
    { name: "bl", x: s.x, y: s.y + s.h, cursor: "nesw-resize" },
    { name: "b", x: s.x + s.w / 2, y: s.y + s.h, cursor: "ns-resize" },
    { name: "br", x: s.x + s.w, y: s.y + s.h, cursor: "nwse-resize" },
  ];
}

// Axis-aligned bounding box intersection test. Used by rubber band selection.
export function intersectsBox(
  s: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return !(s.x + s.w < b.x || s.x > b.x + b.w || s.y + s.h < b.y || s.y > b.y + b.h);
}

export function hitHandle(pos: { x: number; y: number }, shape: Shape): HandleName | null {
  for (const h of handlePositions(shape)) {
    if (Math.abs(pos.x - h.x) <= HANDLE_HIT_RADIUS && Math.abs(pos.y - h.y) <= HANDLE_HIT_RADIUS) {
      return h.name;
    }
  }
  return null;
}

// Given a handle being dragged to `pos`, compute the new bounding box.
// Clamps to MIN_SIZE so shapes can't collapse.
export function resizeBox(
  handle: HandleName,
  pos: { x: number; y: number },
  start: { x: number; y: number; w: number; h: number },
): { x: number; y: number; w: number; h: number } {
  let x = start.x;
  let y = start.y;
  let w = start.w;
  let h = start.h;

  if (handle.includes("l")) {
    w = start.x + start.w - pos.x;
    x = pos.x;
  }
  if (handle.includes("r")) {
    w = pos.x - start.x;
  }
  if (handle === "tl" || handle === "t" || handle === "tr") {
    h = start.y + start.h - pos.y;
    y = pos.y;
  }
  if (handle === "bl" || handle === "b" || handle === "br") {
    h = pos.y - start.y;
  }

  if (w < MIN_SIZE) {
    if (handle.includes("l")) x = start.x + start.w - MIN_SIZE;
    w = MIN_SIZE;
  }
  if (h < MIN_SIZE) {
    if (handle === "tl" || handle === "t" || handle === "tr") {
      y = start.y + start.h - MIN_SIZE;
    }
    h = MIN_SIZE;
  }
  return { x, y, w, h };
}
