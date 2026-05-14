// Domain types shared by client and server.

export type ShapeType = "rect" | "ellipse" | "arrow" | "line" | "text" | "image" | "sticky";

export interface BaseShape {
  id: string;
  type: ShapeType;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  zIndex: number;
  createdBy: string;
  createdAt: number;
}

export interface RectShape extends BaseShape {
  type: "rect";
  cornerRadius: number;
}

export interface EllipseShape extends BaseShape {
  type: "ellipse";
}

export interface ArrowShape extends BaseShape {
  type: "arrow";
  // Endpoints are stored as offsets from (x, y) so the bounding box
  // contains the whole arrow. Lets us reuse selection logic.
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TextShape extends BaseShape {
  type: "text";
  text: string;
  fontSize: number;
  fontFamily: string;
}

export interface ImageShape extends BaseShape {
  type: "image";
  s3Key: string;
  naturalW: number;
  naturalH: number;
}

export interface StickyShape extends BaseShape {
  type: "sticky";
  text: string;
  fontSize: number;
}

export interface LineShape extends BaseShape {
  type: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type Shape = RectShape | EllipseShape | ArrowShape | TextShape | ImageShape | StickyShape | LineShape;

// Per-user presence. Lives in Redis, not Postgres. Ephemeral.
export interface Presence {
  userId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
  selection: string[]; // shape ids
  lastSeen: number;
}

export interface DocumentMeta {
  id: string;
  title: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}
