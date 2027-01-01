import { expect, it, describe } from "vitest";
import {
  createSeries,
  finishGame,
  play,
  nextTurn,
  turnOrder,
  type FearlessState,
} from "./fearlessState.ts";
import { measure, poolCollapse, type Pool } from "./poolCollapse.ts";

describe("Bo5", () => {
  it("follows the standard order, enforces slots and rejects duplicates", () => {
    const s = createSeries("a", "b");
    expect(s.bans).toHaveLength(10);
    expect(s.picks).toHaveLength(10);
    expect(turnOrder.map((t) => t.side[0] + t.action[0]).join(" ")).toBe(
      "bb rb bb rb bb rb bp rp rp bp bp rp rb bb rb bb rp bp bp rp",
    );
    expect(() => play(s, "Ahri", "red")).toThrow();
    expect(() => finishGame(s, "blue")).toThrow();
    const after = play(s, "Ahri");
    expect(s.bans[0]).toBeNull();
    expect(after.bans[0]).toBe("Ahri");
    expect(() => play(after, "Ahri")).toThrow();
    expect(() => createSeries("a", "a")).toThrow();
  });
  it("locks all previous picks for both teams, resets bans and stops at 3 wins", () => {
    let s: FearlessState = createSeries("a", "b");
    for (let game = 1; game <= 5; game++) {
      expect(s.currentGame).toBe(game);
      expect(s.lockedChampions.size).toBe((game - 1) * 10);
      for (let i = 0; i < 20; i++) {
        if (game > 1)
          for (let j = 0; j < 10; j++)
            expect(() => play(s, "1-" + j)).toThrow("Unavailable");
        const t = nextTurn(s)!;
        s = play(
          s,
          t.action === "ban" ? "Ban" + i : game + "-" + s.picks.indexOf(null),
        );
      }
      expect(nextTurn(s)).toBeNull();
      expect(() => play(s, "extra")).toThrow();
      const result = finishGame(s, game % 2 ? "blue" : "red");
      expect(result.lockedChampions.size).toBe(game * 10);
      if (game === 5) expect(result.next).toBeNull();
      else s = result.next!;
    }
  });
  it("ends on a sweep", () => {
    let s: FearlessState | null = createSeries("a", "b");
    for (let g = 0; g < 3; g++) {
      for (let i = 0; i < 20; i++) s = play(s!, g + "-" + i);
      s = finishGame(s!, "red").next;
    }
    expect(s).toBeNull();
  });
});
describe("pool collapse", () => {
  const pool: Pool = {
    role: "Top",
    player: "a",
    edges: [0.4, 0.8, 0.6, 0.3].map((weight, i) => ({
      weight,
      name: String(i),
      tags: [i === 1 ? "Engage" : "Split"],
    })),
  };
  it("scores relative rate loss plus unique archetype loss", () => {
    const r = measure(pool, new Set());
    expect(r.removed).toEqual(["1", "2"]);
    expect(r.score).toBeCloseTo(50);
    expect(r.beforeRate).toBe(0.8);
    expect(r.afterRate).toBe(0.4);
    expect(measure(pool, new Set(), 3).score).toBeCloseTo(58.75);
    expect(
      poolCollapse([pool, { ...pool, edges: [] }], new Set()).score,
    ).toBeCloseTo(75);
  });
  it("removes locked or banned edges before stress testing", () => {
    expect(measure(pool, new Set(["1"])).removed).toEqual(["2", "0"]);
    expect(measure(pool, new Set(["1", "0"])).score).toBe(100);
    expect(measure({ ...pool, edges: [] }, new Set()).score).toBe(100);
    expect(
      measure(
        {
          ...pool,
          edges: pool.edges.map((e) => ({ ...e, weight: 0.5, tags: [] })),
        },
        new Set(),
      ).score,
    ).toBe(0);
  });
});
