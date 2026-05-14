// Connection + save state indicator. Three states:
//   1. WS disconnected   → "Reconnecting…" (amber dot)
//   2. WS connected, op sent in last 500ms → "Saving…" (spinner)
//   3. WS connected, idle → "Saved" (green check)
//
// `pulseKey` is bumped by the parent each time an op is sent, which triggers
// the brief "Saving…" flash. `connected` reflects real WS state from useBoard.

import { useEffect, useState } from "react";
import { CheckIcon, SpinnerIcon } from "./Icons";

interface Props {
  pulseKey: number;
  connected: boolean;
}

export function SaveIndicator({ pulseKey, connected }: Props) {
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (pulseKey === 0) return;
    setSaving(true);
    const t = setTimeout(() => setSaving(false), 500);
    return () => clearTimeout(t);
  }, [pulseKey]);

  if (!connected) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
        Reconnecting…
      </span>
    );
  }

  if (saving) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
        <SpinnerIcon size={12} />
        Saving…
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
      <CheckIcon size={14} className="text-emerald-700 dark:text-emerald-400" />
      Saved
    </span>
  );
}
