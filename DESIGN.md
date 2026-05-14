# Design notes

Decisions worth knowing, both for your own reference and because interviewers ask.

## Why a custom CRDT instead of Yjs

The hard part of this project is conflict resolution. Importing Yjs hides exactly the part that's interesting to talk about. The cost of writing my own:

- Only works for the shape model here, not generic structured data
- No undo/redo out of the box (would need to extend ops with inverse generation)
- No garbage collection of tombstones yet

What I get:

- Per-field last-write-wins with hybrid logical clocks. Concurrent edits to different fields of the same shape merge cleanly without one user's drag overwriting another's color change.
- A small, readable codebase I can walk through on a whiteboard

## Why HLCs over Lamport timestamps

Lamport gives correct ordering but the numbers drift far from wall-clock time. HLC preserves causality and stays close to physical time, which makes log inspection much easier when something goes wrong. The format is `ms:counter:actor`, three components compared lexicographically.

## Why per-field HLCs instead of per-shape

Two users dragging different attributes of the same shape (one moving, one recoloring) should not stomp on each other. Per-field clocks make that a non-issue. The memory cost is small at our scale.

## Why HTML5 Canvas instead of SVG

A board with 500 shapes is uneventful in canvas, sluggish in SVG once you start animating cursors. Trade-off is no per-shape DOM, so hit-testing is manual, but that's a few lines of math.

## Why server-authoritative ops over pure P2P

Persistence, auth, and snapshot replay all live on the server already. Going P2P would mean either WebRTC (NAT pain) or trusting clients with the log. Not worth it for this scope.

## Why Aurora Serverless v2 over RDS

The point of this deploy is "spin up for a demo, tear down after." Aurora v2 scales down to 0.5 ACU when idle, which is cheaper if you leave it up briefly between demos. For a single t4g.micro RDS instance, swap it in `rds.tf`; saves about $30/month if you run it always-on.

## Why ALB sticky sessions plus Redis pub/sub

ALB stickiness keeps a client pinned to one ECS task so the WebSocket connection stays put. But ops still need to fan out to clients on other tasks, so each task subscribes to a Redis channel per document. Belt-and-braces, but it's the standard pattern and lets the cluster scale horizontally.

## What I'd add next

1. Image uploads via S3 presigned URLs (already planned in `types.ts`)
2. Tombstone GC and op log pruning after snapshot
3. Undo/redo with inverse op generation
4. Pan/zoom with viewport-aware rendering
5. Shape grouping and multi-select drag

## What I deliberately did not add

- Freehand drawing (smoothing + sync compression is its own project)
- Rich text inside shapes (would need a proper text CRDT)
- Real-time chat (separate Redis pub/sub channel, easy but distracting from the demo)
