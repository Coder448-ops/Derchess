/** Entry: attach the WebSocket hub + background jobs to an HTTP server. */
import type { Server } from "node:http";
import { WebSocketServer } from "ws";
import { handleConnection, startBackgroundJobs, stopBackgroundJobs } from "./hub";

export function attachRealtime(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });

  wss.on("connection", (ws, req) => {
    try {
      handleConnection(ws, req as unknown as { headers: Record<string, unknown> });
    } catch (err) {
      console.error("[ws] connection error", err);
      ws.close();
    }
  });

  startBackgroundJobs();

  const shutdown = () => {
    stopBackgroundJobs();
    try {
      wss.close();
    } catch {
      /* ignore */
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  console.log("[realtime] WebSocket hub attached at /ws");
  return wss;
}
