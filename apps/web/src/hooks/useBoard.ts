import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Op, Presence, Shape } from "@whiteboard/shared";
import { ClientDocument, HLCGen } from "../lib/crdt";
import { WSClient } from "../lib/ws";
import { wsUrl } from "../lib/api";

export function useBoard(docId: string, actorId: string, viewToken?: string) {
  const docRef = useRef<ClientDocument | null>(null);
  if (!docRef.current) docRef.current = new ClientDocument();
  const doc = docRef.current;

  const hlcRef = useRef<HLCGen | null>(null);
  if (!hlcRef.current) hlcRef.current = new HLCGen(actorId);
  const hlc = hlcRef.current;

  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<Map<string, Presence>>(new Map());
  const wsRef = useRef<WSClient | null>(null);

  useEffect(() => {
    const base = wsUrl(docId);
    const url = viewToken ? `${base}&token=${encodeURIComponent(viewToken)}` : base;
    const ws = new WSClient(
      url,
      docId,
      (msg) => {
        switch (msg.t) {
          case "welcome":
            doc.loadSnapshot(msg.snapshot.shapes);
            setReady(true);
            break;
          case "op":
            doc.apply(msg.op);
            break;
          case "presence":
            setPresence((m) => new Map(m).set(msg.presence.userId, msg.presence));
            break;
          case "presence_leave":
            setPresence((m) => {
              const n = new Map(m);
              n.delete(msg.userId);
              return n;
            });
            break;
        }
      },
      (isConnected) => setConnected(isConnected),
    );
    wsRef.current = ws;
    return () => ws.close();
  }, [docId, doc, viewToken]);

  const shapes = useSyncExternalStore(
    (cb) => doc.subscribe(cb),
    () => doc.list(),
  );

  const api = useMemo(
    () => ({
      sendOp(op: Op) {
        doc.apply(op);
        wsRef.current?.send({ t: "op", op });
      },
      newHLC: () => hlc.next(),
      sendPresence(cursor: { x: number; y: number } | null, selection: string[]) {
        wsRef.current?.send({ t: "presence", cursor, selection });
      },
    }),
    [doc, hlc],
  );

  return { ready, connected, shapes: shapes as Shape[], presence, ...api };
}
