"use client";

/**
 * Browser WebSocket client with auto-reconnect and pub/sub.
 * Connects to the same origin at /ws.
 */
import type { ClientMsg, ServerMsg } from "@/realtime/protocol";

type Handler = (msg: ServerMsg) => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private handlers = new Set<Handler>();
  private openHandlers = new Set<() => void>();
  private queue: ClientMsg[] = [];
  private reconnectDelay = 500;
  private closedByUser = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  status: "idle" | "connecting" | "open" | "closed" = "idle";

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedByUser = false;
    this.status = "connecting";
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.status = "closed";
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.status = "open";
      this.reconnectDelay = 500;
      for (const m of this.queue.splice(0)) ws.send(JSON.stringify(m));
      for (const fn of this.openHandlers) fn();
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "ping" }));
      }, 20_000);
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMsg;
        for (const fn of this.handlers) fn(msg);
      } catch {
        /* ignore malformed */
      }
    };
    ws.onclose = () => {
      this.status = "closed";
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = null;
      if (!this.closedByUser) this.scheduleReconnect();
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  }

  private scheduleReconnect(): void {
    setTimeout(() => {
      if (!this.closedByUser) this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(8000, this.reconnectDelay * 1.7);
  }

  send(msg: ClientMsg): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    this.queue.push(msg);
    this.connect();
    return false;
  }

  subscribe(fn: Handler): () => void {
    this.handlers.add(fn);
    this.connect();
    return () => this.handlers.delete(fn);
  }

  onOpen(fn: () => void): () => void {
    this.openHandlers.add(fn);
    if (this.status === "open") fn();
    this.connect();
    return () => this.openHandlers.delete(fn);
  }

  disconnect(): void {
    this.closedByUser = true;
    this.ws?.close();
    this.ws = null;
  }
}

export const realtime = new RealtimeClient();
