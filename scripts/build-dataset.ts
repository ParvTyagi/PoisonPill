import {
  readdirSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { join, basename } from "node:path";
import { createZstdDecompress } from "node:zlib";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { aggregate } from "./aggregate.ts";
import { parse } from "csv-parse/sync";

const root =
  process.env.STL_DATA_DIR ??
  (existsSync("../grid-starter-data/lol/series.csv")
    ? "../grid-starter-data"
    : "../stl-hackathon-2026-grid-starter");
type Row = Record<string, string>;
function csv(file: string): Row[] {
  const path = join(root, file);
  return existsSync(path)
    ? parse(readFileSync(path), {
        columns: true,
        bom: true,
        skip_empty_lines: true,
      })
    : [];
}
type State = {
  valid?: boolean;
  games?: {
    id: string;
    sequenceNumber: number;
    finished: boolean;
    teams?: {
      id: string;
      name: string;
      side: string;
      won: boolean;
      players?: {
        id: string;
        name: string;
        role?: string;
        character?: { name: string };
      }[];
    }[];
    draftActions?: {
      sequenceNumber: number;
      type: string;
      drafter?: { id: string };
      draftable?: { name: string };
    }[];
  }[];
};

async function sessions(file: string) {
  const result: State[] = [];
  const decoder = createZstdDecompress();
  const lines = createInterface({ input: decoder, crlfDelay: Infinity });
  let last = "",
    failed: unknown;
  const done = pipeline(createReadStream(file), decoder).catch((error) => {
    failed = error;
    lines.close();
  });
  function flush() {
    if (last) {
      const { events } = JSON.parse(last);
      result.push(
        events.findLast(
          (e: { includesFullState: boolean; seriesState?: State }) =>
            e.includesFullState && e.seriesState,
        ).seriesState,
      );
      last = "";
    }
  }
  // Retain just the latest complete snapshot, skipping high-volume telemetry.
  for await (const line of lines) {
    if (/"type":\s*"grid-started-feed"/.test(line)) flush();
    if (
      /"includesFullState":\s*true/.test(line) &&
      line.includes('"seriesState"')
    ) {
      const { events } = JSON.parse(line);
      if (
        events.some(
          (e: { includesFullState: boolean; seriesState?: State }) =>
            e.includesFullState && e.seriesState,
        )
      )
        last = line;
    }
  }
  await done;
  if (failed) throw failed;
  flush();
  return result;
}

const demoOnly = process.argv.includes("--demo");
const index = demoOnly ? [] : csv("lol/series.csv");
const dir = join(root, "lol");
const known = new Set(index.map((row) => row.series_id));
for (const file of !demoOnly && existsSync(dir) ? readdirSync(dir) : []) {
  const id = /^events_(.+)_grid\.jsonl\.zst$/.exec(file)?.[1];
  if (id && !known.has(id)) index.push({ series_id: id, file });
}
async function extract(row: Row) {
  const file = join(
    root,
    "lol",
    basename(row.file || "events_" + row.series_id + "_grid.jsonl.zst"),
  );
  let states: State[] = [];
  try {
    states = await sessions(file);
  } catch (error) {
    console.warn("Could not decode", file, String(error));
  }
  return {
    id: row.series_id,
    event: row.event,
    stage: row.stage,
    date: row.scheduled_start,
    teams: row.teams,
    games: states.flatMap((s, i) =>
      (s.games ?? []).map((g) => ({
        id: g.id,
        number: g.sequenceNumber,
        session: i + 1,
        valid: s.valid,
        finished: g.finished,
        winner: g.teams?.find((t) => t.won)?.id,
        teams: (g.teams ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          side: t.side,
          players: (t.players ?? []).map((p) => ({
            id: p.id,
            name: p.name,
            role: p.role,
            champion: p.character?.name,
          })),
        })),
        draft: (g.draftActions ?? []).map((a) => ({
          order: a.sequenceNumber,
          type: a.type,
          team: a.drafter?.id,
          champion: a.draftable?.name,
        })),
      })),
    ),
  };
}
export type Series = Awaited<ReturnType<typeof extract>>;
const cached =
  !demoOnly &&
  (process.argv.includes("--from-cache") ||
    (!index.length && existsSync("grid-data/raw.json")));
const series: Series[] = cached
  ? JSON.parse(readFileSync("grid-data/raw.json", "utf8"))
  : [];
if (!cached && !demoOnly) {
  for (let i = 0; i < index.length; i += 4) {
    series.push(...(await Promise.all(index.slice(i, i + 4).map(extract))));
    if (i % 100 === 0) console.log("Read", series.length, "of", index.length);
  }
}

const raw = cached || demoOnly ? undefined : JSON.stringify(series);
const data = aggregate(series);
if (!demoOnly) {
  if (data.meta.source !== "GRID")
    throw Error(
      "No usable GRID games. Existing cache and dataset preserved. Check STL_DATA_DIR or run npm run dataset -- --from-cache.",
    );
  mkdirSync("grid-data", { recursive: true });
  if (raw) writeFileSync("grid-data/raw.json", raw);
  writeFileSync("grid-data/games.json", JSON.stringify(series));
}
mkdirSync("public/data", { recursive: true });
const target = "public/data/pro-draft-data.json";
writeFileSync(target + ".tmp", JSON.stringify(data));
renameSync(target + ".tmp", target);
console.log(
  data.meta,
  data.teams.length,
  "teams",
  data.players.length,
  "players",
  data.champions.length,
  "champions",
);
