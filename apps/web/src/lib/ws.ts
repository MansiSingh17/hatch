// Minimal WebSocket client with reconnect and a small send queue.

import type { ClientMsg, ServerMsg } from "@whiteboard/shared";
import { PROTOCOL_VERSION } from "@whiteboard/shared";

export type WSHandler = (msg: ServerMsg) => void;
export type WSStateHandler = (connected: boolean) => void;

export class WSClient {
  private ws: WebSocket | null = null;
  private queue: ClientMsg[] = [];
  private retries = 0;
  private closed = false;
  private docId: string;
  private url: string;
  private onMsg: WSHandler;
  private onState?: WSStateHandler;

  constructor(url: string, docId: string, onMsg: WSHandler, onState?: WSStateHandler) {
    this.url = url;
    this.docId = docId;
    this.onMsg = onMsg;
    this.onState = onState;
    this.connect();
  }

  private connect() {
    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.onopen = () => {
      this.retries = 0;
      this.send({ t: "hello", v: PROTOCOL_VERSION, docId: this.docId, token: "" });
      const q = this.queue;
      this.queue = [];
      for (const m of q) this.send(m);
      this.onState?.(true);
    };

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as ServerMsg;
        this.onMsg(msg);
      } catch {
        /* ignore */
      }
    };

    ws.onclose = () => {
      this.ws = null;
      this.onState?.(false);
      if (this.closed) return;
      const delay = Math.min(1000 * 2 ** this.retries, 10000);
      this.retries += 1;
      setTimeout(() => this.connect(), delay);
    };

    ws.onerror = () => {
      // close handler will retry
    };
  }

  send(msg: ClientMsg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      this.queue.push(msg);
    }
  }

  close() {
    this.closed = true;
    this.ws?.close();
  }
}
