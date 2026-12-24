/** CLI entry: full seed (achievements, lessons, tournaments, puzzles). */
import { seedAll, startSeeding } from "@/lib/seed";

export { startSeeding, seedAll };

// Only run when executed directly (not when required by the server bundle).
const isMain =
  typeof require !== "undefined" &&
  typeof module !== "undefined" &&
  require.main === module;

if (isMain) {
  void seedAll()
    .then((res) => {
      console.log("[seed] done:", JSON.stringify(res));
      process.exit(0);
    })
    .catch((err) => {
      console.error("[seed] failed:", err);
      process.exit(1);
    });
}
