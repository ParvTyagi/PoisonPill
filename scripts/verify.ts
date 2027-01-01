import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aggregate } from "./aggregate.ts";
import type { Series } from "./build-dataset.ts";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const data: ReturnType<typeof aggregate> = read(
  "public/data/pro-draft-data.json",
);
const raw: Series[] = read("grid-data/raw.json");
assert.equal(data.meta.source, "GRID", "Expected a local GRID build");
assert(raw.length > 0, "Empty GRID cache");
assert.deepEqual(data, aggregate(raw));
for (const d of [data, aggregate([])]) {
  const n = d.meta.games;
  assert(n > 0);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  assert.equal(sum(d.teams.map((t) => t.games)), 2 * n);
  assert.equal(sum(d.teams.map((t) => t.wins)), n);
  assert.equal(
    sum(d.players.flatMap((p) => p.pool.map((c) => c.games))),
    10 * n,
  );
  assert.equal(sum(d.champions.map((c) => c.picks)), 10 * n);
  assert.equal(sum(d.champions.map((c) => c.wins)), 5 * n);
  assert.equal(
    sum(d.champions.map((c) => c.bans)) + d.meta.missingBans,
    10 * n,
  );
  assert.equal(sum(d.matchups.synergy.map((r) => Number(r[2]))), 20 * n);
  assert.equal(sum(d.matchups.counters.map((r) => Number(r[2]))), 50 * n);
  for (const t of d.teams)
    assert(t.roster.every((id) => d.players.some((p) => p.id === id)));
  for (const c of d.champions)
    assert(c.presence <= 1 && c.tags.length && c.role);
  console.log(d.meta.source, n, "games verified");
}
