// WebSocket wire protocol.
//
// All messages are JSON. Each has a `t` (type) discriminator.
// Versioned via PROTOCOL_VERSION; bump when shape changes.

import type { Presence, Shape } from "./types";
import type { Op } from "./crdt";

export const PROTOCOL_VERSION = 1;

// Client -> Server
export type ClientMsg =
  | { t: "hello"; v: number; docId: string; token: string }
  | { t: "op"; op: Op }
  | { t: "presence"; cursor: { x: number; y: number } | null; selection: string[] }
  | { t: "ping" };

// Server -> Client
export type ServerMsg =
  | { t: "welcome"; userId: string; snapshot: { shapes: Shape[]; clock: number } }
  | { t: "op"; op: Op; from: string }
  | { t: "presence"; presence: Presence }
  | { t: "presence_leave"; userId: string }
  | { t: "error"; code: string; message: string }
  | { t: "pong" };
