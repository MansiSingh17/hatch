// Floating textarea positioned over a shape for inline text editing.
// Used by both "text" and "sticky" shapes.

import { useEffect, useRef } from "react";
import type { Shape } from "@whiteboard/shared";

interface Props {
  shape: Shape;
  onChange: (text: string) => void;
  onCommit: (text: string) => void;
}

export function InlineTextEditor({ shape, onChange, onCommit }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  if (shape.type !== "text" && shape.type !== "sticky") return null;

  const isSticky = shape.type === "sticky";
  const fontSize = shape.fontSize;
  const initial = shape.text;

  return (
    <textarea
      ref={ref}
      className="absolute resize-none outline-none rounded"
      style={{
        left: shape.x,
        top: shape.y,
        width: shape.w,
        height: shape.h,
        fontSize,
        fontFamily: isSticky ? "sans-serif" : "fontFamily" in shape ? shape.fontFamily : "sans-serif",
        backgroundColor: isSticky ? shape.fill : "white",
        color: isSticky ? "#1f2937" : shape.fill,
        padding: isSticky ? 10 : 4,
        border: "2px solid #3b82f6",
        boxSizing: "border-box",
        lineHeight: 1.3,
        boxShadow: isSticky ? "0 2px 4px rgba(0,0,0,0.12)" : undefined,
      }}
      defaultValue={initial}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          (e.target as HTMLTextAreaElement).blur();
        }
        e.stopPropagation();
      }}
    />
  );
}
