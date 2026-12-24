/**
 * Runs once per Node.js server instance (next start, dev, and serverless
 * cold starts). Seeds achievements, lessons, tournaments and puzzles from
 * the committed puzzle cache — idempotent and fast (<1s with the cache).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DER_CHESS_SKIP_SEED === "1") return;
  try {
    const { seedAll } = await import("./lib/seed");
    const res = await seedAll();
    console.log(
      `[seed] achievements +${res.achievements}, lessons +${res.lessons}, tournaments +${res.tournaments} (puzzles in db: ${res.puzzles})`
    );
  } catch (err) {
    console.error("[seed] failed:", err);
  }
}
