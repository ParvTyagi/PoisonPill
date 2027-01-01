import { it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { aggregate } from "../../scripts/aggregate.ts";
import { buildGraph, type Dataset } from "./poolCollapse.ts";
import { createSeries, play, finishGame, available } from "./fearlessState.ts";
import { solve } from "./poisonPillSearch.ts";

const demo = aggregate([]);
const path = "public/data/pro-draft-data.json";
const data: Dataset = existsSync(path)
  ? JSON.parse(readFileSync(path, "utf8"))
  : demo;
const state = createSeries(data.teams[1].id, data.teams[2].id);
it("distinguishes opening bans and picks and highlights the strongest future trap", () => {
  for (const dataset of [demo, data]) {
    const team = (name: string) =>
      dataset.teams.find((t) => "name" in t && t.name === name);
    const blue = team("Cloud9 Kia"),
      red = team("T1");
    if (!blue || !red) continue;
    let s = createSeries(blue.id, red.id);
    for (let turn = 0; turn <= 6; turn++) {
      const moves = solve(s, dataset).topRecommendations;
      if (turn === 0 || turn === 6) {
        const deltas = moves.map((m) => m.delta.toFixed(4));
        expect(new Set(deltas).size).toBeGreaterThanOrEqual(4);
        expect(moves.every((m) => Math.abs(m.delta) >= 0.00005)).toBe(true);
        const pills = moves.filter((m) => m.isPoisonPill);
        expect(pills).toHaveLength(1);
        expect(pills[0].bait?.benefit).toBe(
          Math.max(...moves.map((m) => m.bait?.benefit ?? 0)),
        );
      }
      s = play(s, moves[0].champion);
    }
  }
});
it("solves opening drafts in under 150 ms per call", () => {
  const times = [];
  for (let i = 0; i < 6; i++) {
    const s = createSeries(data.teams[1].id, data.teams[(i % 4) + 2].id);
    const start = performance.now();
    const r = solve(s, data);
    times.push(performance.now() - start);
    expect(r.topRecommendations).toHaveLength(5);
  }
  console.log(
    data.champions.length,
    "champions, solver ms:",
    times.map((x) => x.toFixed(1)),
  );
  expect(Math.max(...times)).toBeLessThan(150);
});
it("builds five role graphs with shrunk observed weights", () => {
  const graph = buildGraph(demo, demo.teams[0].id);
  expect(graph).toHaveLength(5);
  const p = demo.players.find((p) => p.id === graph[0].player)!;
  const edge = graph[0].edges[0];
  const c = p.pool.find((c) => c.name === edge.name)!;
  expect(edge.weight).toBe((c.wins + 4) / (c.games + 8));
  expect(() => buildGraph(demo, "missing")).toThrow();
});
it("propagates blue maxima and red minima at every internal tree node", () => {
  const r = solve(state, data);
  const { nodes, edges } = r.decisionTree;
  expect(edges.length).toBe(nodes.length - 1);
  expect(Math.max(...nodes.map((n) => n.id.split("-").length - 1))).toBe(3);
  for (const node of nodes) {
    const children = edges
      .filter((e) => e.source === node.id)
      .map((e) =>
        Number(nodes.find((n) => n.id === e.target)!.data.seriesEval),
      );
    if (children.length)
      expect(node.data.seriesEval).toBe(
        (node.id.split("-").length === 2 ? Math.min : Math.max)(...children),
      );
  }
  expect(r.seriesEval).toBe(r.topRecommendations[0].seriesEval);
  for (const m of r.topRecommendations) {
    expect(m.action).toBe("ban");
    expect(m.seriesEval).toBeCloseTo(
      r.baseline + m.immediateDelta + m.futureDelta,
      10,
    );
    expect(m.delta).toBe(m.immediateDelta + m.futureDelta);
    expect(Math.abs(m.seriesEval)).toBeLessThanOrEqual(10);
    expect(m.projections.map((g) => g.game)).toEqual([1, 2, 3, 4, 5]);
  }
});
it("handles demo data, a red pick, duplicate prevention and deterministic output", () => {
  let s = createSeries(demo.teams[0].id, demo.teams[1].id);
  for (const c of demo.champions.slice(0, 7)) s = play(s, c.name);
  const r = solve(s, demo);
  expect(solve(s, demo)).toEqual(r);
  expect(r.topRecommendations.map((m) => m.seriesEval)).toEqual(
    r.topRecommendations.map((m) => m.seriesEval).sort((a, b) => a - b),
  );
  for (const m of r.topRecommendations) {
    expect(m.side).toBe("red");
    expect(m.action).toBe("pick");
    expect(available(s, m.champion)).toBe(true);
  }
});
it("requires a real opportunity cost before flagging a bait", () => {
  const candidates = demo.teams
    .slice(1)
    .flatMap(
      (t) =>
        solve(createSeries(demo.teams[0].id, t.id), demo).topRecommendations,
    );
  const traps = candidates.filter((m) => m.isPoisonPill);
  expect(traps.length).toBeGreaterThan(0);
  for (const m of traps) {
    expect(m.bait!.champion).not.toBe(m.champion);
    expect(m.bait!.benefit).toBeGreaterThan(0);
    expect(m.bait!.game).toBeGreaterThanOrEqual(3);
  }
});
it("reaches Game 5 with no future term, no traps and no illegal recommendations", () => {
  let s = createSeries(demo.teams[0].id, demo.teams[1].id);
  for (let g = 1; g <= 4; g++) {
    for (let i = 0; i < 20; i++)
      s = play(s, demo.champions.find((c) => available(s, c.name))!.name);
    expect(() => solve(s, demo)).toThrow("complete");
    s = finishGame(s, g % 2 ? "blue" : "red").next!;
  }
  const r = solve(s, demo);
  for (const m of r.topRecommendations) {
    expect(available(s, m.champion)).toBe(true);
    expect(m.futureDelta).toBe(0);
    expect(m.isPoisonPill).toBe(false);
    expect(m.seriesEval).toBeCloseTo(20 * (m.blueWinRate - 0.5));
  }
});
it("downweights conditional games from match point", () => {
  const base = { ...state, currentGame: 3 as const };
  expect(solve({ ...base, wins: { blue: 2, red: 0 } }, data).weights).toEqual([
    1,
    0.85 / 2,
    0.85 ** 2 / 4,
  ]);
  expect(solve({ ...base, wins: { blue: 1, red: 1 } }, data).weights).toEqual([
    1,
    0.85,
    0.85 ** 2 / 2,
  ]);
});
