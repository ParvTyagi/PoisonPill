import { readFile } from "node:fs/promises";
import type { Connect, Plugin } from "vite";
import type { Series } from "../scripts/build-dataset.ts";

// Keep the full local feed archive outside Vite's public directory.
function attach(server: { middlewares: Connect.Server }) {
  server.middlewares.use("/api/series", async (req, res) => {
    const id = new URL(req.url ?? "/", "http://localhost").searchParams.get(
      "team",
    );
    res.setHeader("Content-Type", "application/json");
    if (!id) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: "A team ID is required" }));
      return;
    }
    try {
      const archive: Series[] = JSON.parse(
        await readFile("grid-data/games.json", "utf8"),
      );
      const matches = archive.filter((s) =>
        s.games.some((g) => g.teams.some((t) => t.id === id)),
      );
      res.end(JSON.stringify(matches));
    } catch {
      res.statusCode = 503;
      res.end(
        JSON.stringify({
          error: "Run npm run dataset to generate the game archive",
        }),
      );
    }
  });
}
export const seriesApi: Plugin = {
  name: "poisonpill-series",
  configureServer: attach,
  configurePreviewServer: attach,
};
