// Canvas renderer.
//
// Renders the grid, all shapes, selection outlines, resize handles,
// and remote user cursors. Uses HTML5 canvas for headroom on shape count.

import { useEffect, useRef, useState } from "react";
import type { Presence, Shape } from "@whiteboard/shared";
import { handlePositions } from "../lib/geometry";
import { useTheme } from "../lib/theme";

interface Props {
  shapes: Shape[];
  presence: Map<string, Presence>;
  selfId: string;
  selectedIds: string[];
  editingId: string | null;
  selectionBand: { x: number; y: number; w: number; h: number } | null;
  width: number;
  height: number;
  onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>, pos: { x: number; y: number }) => void;
  onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>, pos: { x: number; y: number }) => void;
  onPointerUp: (e: React.PointerEvent<HTMLCanvasElement>, pos: { x: number; y: number }) => void;
  onDoubleClick: (e: React.MouseEvent<HTMLCanvasElement>, pos: { x: number; y: number }) => void;
}

export function Canvas(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const dark = theme === "dark";

  // Image cache: s3Key -> loaded HTMLImageElement, or "loading" sentinel
  // while we wait for the fetch. We bump imageVersion when a new image
  // finishes loading to force the redraw effect to run again.
  const imageCache = useRef<Map<string, HTMLImageElement | "loading">>(new Map());
  const [imageVersion, setImageVersion] = useState(0);

  function getImage(s3Key: string): HTMLImageElement | null {
    const cached = imageCache.current.get(s3Key);
    if (cached === "loading") return null;
    if (cached) return cached;

    imageCache.current.set(s3Key, "loading");
    const img = new Image();
    img.onload = () => {
      imageCache.current.set(s3Key, img);
      setImageVersion((v) => v + 1);
    };
    img.onerror = () => {
      imageCache.current.delete(s3Key); // allow retry
    };
    img.src = `/${s3Key}`;
    return null;
  }

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = props.width * dpr;
    canvas.height = props.height * dpr;
    canvas.style.width = props.width + "px";
    canvas.style.height = props.height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, props.width, props.height);

    // Background grid (theme-aware)
    ctx.fillStyle = dark ? "#1c1917" : "#fafafa";
    ctx.fillRect(0, 0, props.width, props.height);
    ctx.strokeStyle = dark ? "#292524" : "#eee";
    ctx.lineWidth = 1;
    for (let x = 0; x < props.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, props.height);
      ctx.stroke();
    }
    for (let y = 0; y < props.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(props.width, y);
      ctx.stroke();
    }

    // Shapes (skip the one being edited; the textarea overlay covers it)
    for (const s of props.shapes) {
      if (s.id === props.editingId) continue;
      drawShape(ctx, s, getImage);
    }

    // Selection outline + resize handles
    const selected = new Set(props.selectedIds);
    const showHandles = props.selectedIds.length === 1;
    for (const s of props.shapes) {
      if (!selected.has(s.id)) continue;
      if (s.id === props.editingId) continue;
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(s.x - 1, s.y - 1, s.w + 2, s.h + 2);
      ctx.setLineDash([]);
      if (showHandles) {
        for (const h of handlePositions(s)) {
          ctx.fillStyle = dark ? "#1c1917" : "white";
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 1.5;
          ctx.fillRect(h.x - 4, h.y - 4, 8, 8);
          ctx.strokeRect(h.x - 4, h.y - 4, 8, 8);
        }
      }
    }

    // Rubber band selection rectangle
    if (props.selectionBand) {
      const b = props.selectionBand;
      ctx.fillStyle = "rgba(59,130,246,0.1)";
      ctx.strokeStyle = "rgba(59,130,246,0.6)";
      ctx.lineWidth = 1;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }

    // Other users' cursors
    for (const [userId, p] of props.presence) {
      if (userId === props.selfId) continue;
      if (!p.cursor) continue;
      drawCursor(ctx, p.cursor.x, p.cursor.y, p.color, p.name);
    }
  }, [
    props.shapes,
    props.presence,
    props.selectedIds,
    props.editingId,
    props.selectionBand,
    props.width,
    props.height,
    props.selfId,
    imageVersion,
    dark,
  ]);

  function toLocal(e: React.PointerEvent | React.MouseEvent): { x: number; y: number } {
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  return (
    <canvas
      ref={ref}
      className="block rounded shadow-sm bg-white dark:bg-stone-900"
      onPointerDown={(e) => {
        (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
        props.onPointerDown(e, toLocal(e));
      }}
      onPointerMove={(e) => props.onPointerMove(e, toLocal(e))}
      onPointerUp={(e) => {
        (e.target as HTMLCanvasElement).releasePointerCapture(e.pointerId);
        props.onPointerUp(e, toLocal(e));
      }}
      onDoubleClick={(e) => props.onDoubleClick(e, toLocal(e))}
    />
  );
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  s: Shape,
  getImage: (s3Key: string) => HTMLImageElement | null,
) {
  ctx.fillStyle = s.fill;
  ctx.strokeStyle = s.stroke;
  ctx.lineWidth = s.strokeWidth;
  switch (s.type) {
    case "rect": {
      const r = s.cornerRadius;
      ctx.beginPath();
      if (r > 0) roundedRect(ctx, s.x, s.y, s.w, s.h, r);
      else ctx.rect(s.x, s.y, s.w, s.h);
      ctx.fill();
      if (s.strokeWidth > 0) ctx.stroke();
      break;
    }
    case "ellipse": {
      ctx.beginPath();
      ctx.ellipse(s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (s.strokeWidth > 0) ctx.stroke();
      break;
    }
    case "arrow": {
      const fromX = s.x + s.x1;
      const fromY = s.y + s.y1;
      const toX = s.x + s.x2;
      const toY = s.y + s.y2;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(toX, toY);
      ctx.stroke();
      const ang = Math.atan2(toY - fromY, toX - fromX);
      const head = 10;
      ctx.beginPath();
      ctx.moveTo(toX, toY);
      ctx.lineTo(toX - head * Math.cos(ang - Math.PI / 6), toY - head * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(toX - head * Math.cos(ang + Math.PI / 6), toY - head * Math.sin(ang + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = s.stroke;
      ctx.fill();
      break;
    }
    case "line": {
      ctx.beginPath();
      ctx.moveTo(s.x + s.x1, s.y + s.y1);
      ctx.lineTo(s.x + s.x2, s.y + s.y2);
      ctx.stroke();
      break;
    }
    case "text": {
      ctx.fillStyle = s.fill;
      ctx.font = `${s.fontSize}px ${s.fontFamily}`;
      ctx.textBaseline = "top";
      wrapText(ctx, s.text, s.x, s.y, s.w, s.fontSize * 1.3);
      break;
    }
    case "sticky": {
      // Subtle drop shadow so it reads as a paper note.
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(s.x + 2, s.y + 3, s.w, s.h);
      ctx.fillStyle = s.fill;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = "#1f2937";
      ctx.font = `${s.fontSize}px sans-serif`;
      ctx.textBaseline = "top";
      wrapText(ctx, s.text, s.x + 10, s.y + 10, s.w - 20, s.fontSize * 1.3);
      break;
    }
    case "image": {
      const img = getImage(s.s3Key);
      if (img) {
        ctx.drawImage(img, s.x, s.y, s.w, s.h);
      } else {
        ctx.fillStyle = "#f3f4f6";
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = "#9ca3af";
        ctx.font = "12px sans-serif";
        ctx.textBaseline = "top";
        ctx.fillText("Loading…", s.x + 8, s.y + 8);
      }
      break;
    }
  }
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const lines = text.split("\n");
  let cy = y;
  for (const line of lines) {
    const words = line.split(" ");
    let current = "";
    for (const word of words) {
      const test = current ? current + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        ctx.fillText(current, x, cy);
        cy += lineHeight;
        current = word;
      } else {
        current = test;
      }
    }
    if (current) {
      ctx.fillText(current, x, cy);
      cy += lineHeight;
    } else if (line === "") {
      cy += lineHeight;
    }
  }
}

function drawCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  name: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 16);
  ctx.lineTo(4, 12);
  ctx.lineTo(10, 16);
  ctx.lineTo(12, 14);
  ctx.lineTo(6, 8);
  ctx.lineTo(12, 4);
  ctx.closePath();
  ctx.fill();

  ctx.font = "12px sans-serif";
  const padding = 4;
  const textW = ctx.measureText(name).width;
  ctx.fillRect(14, 14, textW + padding * 2, 16);
  ctx.fillStyle = "white";
  ctx.textBaseline = "middle";
  ctx.fillText(name, 14 + padding, 22);
  ctx.restore();
}
