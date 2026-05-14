import type { Tool } from "../pages/BoardPage";
import {
  CursorIcon,
  SquareIcon,
  CircleIcon,
  ArrowToolIcon,
  LineIcon,
  TextIcon,
  StickyIcon,
  ImageIcon,
  UndoIcon,
  RedoIcon,
  CopyIcon,
  ToFrontIcon,
  ToBackIcon,
  TrashIcon,
  SpinnerIcon,
  KeyboardIcon,
} from "./Icons";

interface Props {
  tool: Tool;
  setTool: (t: Tool) => void;
  fill: string;
  setFill: (c: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  hasSelection: boolean;
  onDuplicate: () => void;
  onBringFront: () => void;
  onSendBack: () => void;
  onDelete: () => void;
  onAddImage: () => void;
  uploadingImage: boolean;
  onShowShortcuts: () => void;
}

const TOOLS: { id: Tool; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "select", label: "Select (V)", Icon: CursorIcon },
  { id: "rect", label: "Rectangle (R)", Icon: SquareIcon },
  { id: "ellipse", label: "Ellipse (E)", Icon: CircleIcon },
  { id: "arrow", label: "Arrow (A)", Icon: ArrowToolIcon },
  { id: "line", label: "Line (L)", Icon: LineIcon },
  { id: "text", label: "Text (T)", Icon: TextIcon },
  { id: "sticky", label: "Sticky note (S)", Icon: StickyIcon },
];

const COLORS = ["#111827", "#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];

export function Toolbar(props: Props) {
  const { tool, setTool, fill, setFill } = props;
  return (
    <div className="flex items-center gap-1.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg shadow-sm px-2 py-1.5 flex-wrap">
      {/* Tools */}
      <div className="flex gap-0.5">
        {TOOLS.map(({ id, label, Icon }) => {
          const active = tool === id;
          return (
            <button
              key={id}
              onClick={() => setTool(id)}
              title={label}
              aria-label={label}
              aria-pressed={active}
              className={`w-9 h-9 inline-flex items-center justify-center rounded-md transition-colors ${
                active
                  ? "bg-stone-900 text-white"
                  : "text-stone-700 hover:bg-stone-100"
              }`}
            >
              <Icon size={18} />
            </button>
          );
        })}
        <button
          onClick={props.onAddImage}
          disabled={props.uploadingImage}
          title="Upload an image"
          aria-label="Upload an image"
          className="w-9 h-9 inline-flex items-center justify-center rounded-md text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {props.uploadingImage ? <SpinnerIcon size={16} /> : <ImageIcon size={18} />}
        </button>
      </div>

      <Divider />

      {/* Colors */}
      <div className="flex gap-1 px-1">
        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setFill(c)}
            className={`w-5 h-5 rounded-full transition-transform ${
              fill === c ? "ring-2 ring-offset-1 ring-stone-900 scale-110" : "hover:scale-110"
            }`}
            style={{ backgroundColor: c }}
            aria-label={`Fill color ${c}`}
          />
        ))}
      </div>

      <Divider />

      {/* Undo / Redo */}
      <div className="flex gap-0.5">
        <IconBtn
          title="Undo (⌘Z)"
          onClick={props.onUndo}
          disabled={!props.canUndo}
        >
          <UndoIcon size={18} />
        </IconBtn>
        <IconBtn
          title="Redo (⌘⇧Z)"
          onClick={props.onRedo}
          disabled={!props.canRedo}
        >
          <RedoIcon size={18} />
        </IconBtn>
      </div>

      <Divider />

      {/* Selection actions */}
      <div className="flex gap-0.5">
        <IconBtn
          title="Duplicate (⌘D)"
          onClick={props.onDuplicate}
          disabled={!props.hasSelection}
        >
          <CopyIcon size={18} />
        </IconBtn>
        <IconBtn
          title="Bring to front"
          onClick={props.onBringFront}
          disabled={!props.hasSelection}
        >
          <ToFrontIcon size={18} />
        </IconBtn>
        <IconBtn
          title="Send to back"
          onClick={props.onSendBack}
          disabled={!props.hasSelection}
        >
          <ToBackIcon size={18} />
        </IconBtn>
        <IconBtn
          title="Delete (⌫)"
          onClick={props.onDelete}
          disabled={!props.hasSelection}
          danger
        >
          <TrashIcon size={18} />
        </IconBtn>
      </div>

      <Divider />

      <IconBtn title="Keyboard shortcuts (?)" onClick={props.onShowShortcuts}>
        <KeyboardIcon size={18} />
      </IconBtn>
    </div>
  );
}

function Divider() {
  return <div className="w-px h-6 bg-stone-200 dark:bg-stone-700 mx-0.5" />;
}

function IconBtn({
  children,
  onClick,
  disabled,
  title,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`w-9 h-9 inline-flex items-center justify-center rounded-md transition-colors ${
        disabled
          ? "text-stone-300 cursor-not-allowed"
          : danger
          ? "text-stone-700 hover:bg-red-50 hover:text-red-700"
          : "text-stone-700 hover:bg-stone-100"
      }`}
    >
      {children}
    </button>
  );
}
