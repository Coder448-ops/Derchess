/** Shared WebSocket protocol types (client & server). */

export type ClientMsg =
  | { t: "ping" }
  | { t: "queue"; timeControl: string; rated?: boolean }
  | { t: "dequeue" }
  | { t: "move"; gameId: string; from: string; to: string; promotion?: string }
  | { t: "resign"; gameId: string }
  | { t: "draw"; gameId: string; action: "offer" | "accept" | "decline" }
  | { t: "takeback"; gameId: string }
  | { t: "chat"; gameId: string; body: string }
  | { t: "subscribe"; gameId: string }
  | { t: "unsubscribe"; gameId: string }
  | {
      t: "botGame";
      timeControl: string;
      /** 1–6 engine tiers (preferred) */
      level?: number;
      /** 1–20 strength slider (mapped to tiers) */
      strength?: number;
      color?: "w" | "b" | "random";
      asColor?: "w" | "b" | "random";
      rated?: boolean;
    }
  | { t: "challenge"; toUsername: string; timeControl: string; rated: boolean; type: "live" | "daily" }
  | { t: "respondChallenge"; challengeId: string; accept: boolean };

export interface ClockSync {
  whiteMs: number | null;
  blackMs: number | null;
  turn: "w" | "b";
  at: number;
}

export interface MovePayload {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  fen: string;
  ply: number;
}

export type ServerMsg =
  | { t: "hello"; userId: string | null; online: number }
  | { t: "pong"; serverTime: number }
  | { t: "queued"; timeControl: string }
  | { t: "dequeued" }
  | { t: "matched"; gameId: string }
  | {
      t: "state";
      gameId: string;
      fen: string;
      turn: "w" | "b";
      status: string;
      moves: MovePayload[];
      whiteId: string | null;
      blackId: string | null;
      whiteName: string;
      blackName: string;
      whiteRating: number | null;
      blackRating: number | null;
      clocks: ClockSync;
      rated: boolean;
      type: string;
      timeControl: string;
      youPlay: "w" | "b" | null;
      drawOffered: boolean;
      result?: { result: string; winner: "w" | "b" | null; reason: string };
      ratingChanges?: { white: number | null; black: number | null };
    }
  | { t: "move"; gameId: string; move: MovePayload; turn: "w" | "b"; clocks: ClockSync }
  | { t: "clock"; gameId: string; clocks: ClockSync }
  | {
      t: "gameover";
      gameId: string;
      result: string;
      winner: "w" | "b" | null;
      reason: string;
      ratingChanges?: { white: number | null; black: number | null };
      whiteRating?: number | null;
      blackRating?: number | null;
    }
  | { t: "chat"; gameId: string; from: string; body: string; at: number }
  | { t: "drawOffered"; gameId: string; by: "w" | "b" }
  | { t: "drawDeclined"; gameId: string }
  | { t: "error"; message: string; code?: string }
  | { t: "challenge"; id: string; from: string; to: string; timeControl: string; rated: boolean; type: string }
  | { t: "challengeResponse"; id: string; accepted: boolean; gameId?: string }
  | { t: "presence"; username: string; online: boolean }
  | { t: "botThinking"; gameId: string; thinking: boolean };
