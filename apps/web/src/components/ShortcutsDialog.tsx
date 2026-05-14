import { CloseIcon } from "./Icons";

interface Props {
  onClose: () => void;
}

const GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: "Tools",
    items: [
      { keys: ["V"], label: "Select" },
      { keys: ["R"], label: "Rectangle" },
      { keys: ["E"], label: "Ellipse" },
      { keys: ["A"], label: "Arrow" },
      { keys: ["L"], label: "Line" },
      { keys: ["T"], label: "Text" },
      { keys: ["S"], label: "Sticky" },
    ],
  },
  {
    title: "Edit",
    items: [
      { keys: ["⌘", "Z"], label: "Undo" },
      { keys: ["⌘", "⇧", "Z"], label: "Redo" },
      { keys: ["⌘", "D"], label: "Duplicate" },
      { keys: ["⌫"], label: "Delete selection" },
      { keys: ["Esc"], label: "Clear selection" },
    ],
  },
  {
    title: "Selection",
    items: [
      { keys: ["⇧", "click"], label: "Add to selection" },
      { keys: ["drag empty"], label: "Rubber-band select" },
      { keys: ["double-click"], label: "Edit text or sticky" },
    ],
  },
];

export function ShortcutsDialog({ onClose }: Props) {
  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-stone-900 rounded-xl shadow-xl w-full max-w-md p-5 mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">Keyboard shortcuts</h2>
          <button
            onClick={onClose}
            className="text-stone-400 dark:text-stone-500 hover:text-stone-700 dark:hover:text-stone-300"
            aria-label="Close"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <div className="space-y-5">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h3 className="text-[11px] font-medium text-stone-500 dark:text-stone-400 uppercase tracking-wider mb-2">
                {g.title}
              </h3>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {g.items.map((s) => (
                  <li
                    key={s.label}
                    className="flex items-center justify-between py-2"
                  >
                    <span className="text-sm text-stone-700 dark:text-stone-300">{s.label}</span>
                    <span className="flex gap-1">
                      {s.keys.map((k, i) => (
                        <kbd
                          key={i}
                          className="px-1.5 py-0.5 text-[11px] font-medium bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-800 rounded"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="text-xs text-stone-400 dark:text-stone-500 mt-5">
          Use Ctrl instead of ⌘ on Windows and Linux.
        </p>
      </div>
    </div>
  );
}
