// Icons. All 24x24 viewBox, outline style, stroke-currentColor.
// Use the `size` prop (default 18px for toolbar) to scale.
// Color is inherited via `currentColor`, set with Tailwind text-* classes.

import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {children}
    </svg>
  );
}

// ---- Brand ----
// Three parallel diagonal strokes — crosshatching, the drawing technique
// Hatch is named for.
export function HatchMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      aria-hidden
    >
      <line x1="4" y1="13" x2="13" y2="4" />
      <line x1="8" y1="17" x2="17" y2="8" />
      <line x1="12" y1="21" x2="21" y2="12" />
    </svg>
  );
}

// ---- Tools ----
export const CursorIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5.5 4l4.5 14 2.4-6.4L18.5 9.5 5.5 4z" />
  </Svg>
);

export const SquareIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
  </Svg>
);

export const CircleIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
  </Svg>
);

export const ArrowToolIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 19L19 5" />
    <path d="M11 5h8v8" />
  </Svg>
);

export const LineIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 19L19 5" />
  </Svg>
);

export const TextIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 6h14" />
    <path d="M12 6v13" />
  </Svg>
);

export const StickyIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 4h11l3 3v13H5V4z" />
    <path d="M16 4v3h3" />
  </Svg>
);

export const ImageIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <circle cx="9" cy="10" r="1.5" />
    <path d="M21 16l-4.5-4.5L8 20" />
  </Svg>
);

// ---- Actions ----
export const UndoIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 14l-4-4 4-4" />
    <path d="M5 10h9a5 5 0 010 10h-3" />
  </Svg>
);

export const RedoIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 14l4-4-4-4" />
    <path d="M19 10h-9a5 5 0 100 10h3" />
  </Svg>
);

export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="8" y="8" width="12" height="12" rx="1.5" />
    <path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" />
  </Svg>
);

export const ToFrontIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="8" y="3" width="13" height="13" rx="1.5" fill="currentColor" fillOpacity="0.12" />
    <rect x="3" y="8" width="13" height="13" rx="1.5" />
  </Svg>
);

export const ToBackIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="13" height="13" rx="1.5" />
    <rect x="8" y="8" width="13" height="13" rx="1.5" fill="currentColor" fillOpacity="0.12" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16" />
    <path d="M10 11v6M14 11v6" />
    <path d="M5 7l1 13a1 1 0 001 1h10a1 1 0 001-1l1-13" />
    <path d="M9 7V4h6v3" />
  </Svg>
);

// ---- Misc ----
export const KeyboardIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12l4 4 10-10" />
  </Svg>
);

export const SpinnerIcon = ({ size = 14, className }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={["animate-spin", className].filter(Boolean).join(" ")}
    aria-hidden
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
    <path
      d="M21 12a9 9 0 00-9-9"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const ShareIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="M8 11l8-5M8 13l8 5" />
  </Svg>
);

export const SunIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
  </Svg>
);

export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </Svg>
);
