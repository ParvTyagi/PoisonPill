import {
  opposite,
  turnOrder,
  type FearlessState,
  type Side,
} from "./fearlessState.ts";
import {
  buildGraph,
  poolCollapse,
  type Dataset,
  type Graph,
  type Role,
} from "./poolCollapse.ts";
import type { Node, Edge as FlowEdge } from "@xyflow/react";

type Move = {
  side: Side;
  action: "ban" | "pick";
  champion: string;
  role: Role;
  weight: number;
};
type Board = {
  game: number;
  locked: Set<string>;
  used: Set<string>;
  blue: Set<Role>;
  red: Set<Role>;
  moves: Move[];
};
export type Projection = {
  locked: string[];
  game: number;
  blueWinRate: number;
  blueCollapse: number;
  redCollapse: number;
  cliff: number;
};
type Line = {
  immediate: number;
  future: number;
  score: number;
  games: Projection[];
  draft: Board;
};
const sides = ["blue", "red"] as const;
const sign = (side: Side) => (side === "blue" ? 1 : -1);
const opening = (game: number, locked: Set<string>): Board => ({
  game,
  locked,
  used: new Set(locked),
  blue: new Set(),
  red: new Set(),
  moves: [],
});
function clone(b: Board): Board {
  return {
    ...b,
    used: new Set(b.used),
    blue: new Set(b.blue),
    red: new Set(b.red),
    moves: b.moves.slice(),
  };
}
function apply(b: Board, m: Move) {
  b.used.add(m.champion);
  b.moves.push(m);
  if (m.action === "pick") b[m.side].add(m.role);
}
function advance(b: Board) {
  const locked = new Set(b.locked);
  for (const m of b.moves) if (m.action === "pick") locked.add(m.champion);
  return opening(b.game + 1, locked);
}
export function solve(state: FearlessState, data: Dataset, review = false) {
  if (state.turn >= 20 && !review) throw Error("Draft complete");
  const graph = {
    blue: buildGraph(data, state.blueTeam),
    red: buildGraph(data, state.redTeam),
  };
  function expand(team: Graph) {
    return team.map((pool) => {
      const seen = new Set(pool.edges.map((e) => e.name));
      const emergency = data.champions
        .filter((c) => c.role === pool.role && !seen.has(c.name))
        .map((c) => ({
          name: c.name,
          tags: c.tags,
          weight: 0.25 + 0.15 * (c.winRate ?? 0.5),
        }));
      return {
        role: pool.role,
        edges: [...pool.edges, ...emergency].sort(
          (a, b) => b.weight - a.weight,
        ),
      };
    });
  }
  const pools = { blue: expand(graph.blue), red: expand(graph.red) };
  const comfort = (team: Graph) => {
    const best = new Map<string, number>();
    for (const pool of team)
      for (const e of pool.edges)
        best.set(e.name, Math.max(best.get(e.name) ?? 0, e.weight - 0.5));
    return best;
  };
  const priority = { blue: comfort(graph.blue), red: comfort(graph.red) };
  const root = opening(state.currentGame, new Set(state.lockedChampions));
  let pick = 0,
    ban = 0;
  for (const t of turnOrder.slice(0, state.turn)) {
    const name = t.action === "pick" ? state.picks[pick++] : state.bans[ban++];
    if (!name || root.used.has(name)) throw Error("Invalid draft history");
    const candidates = pools[t.side].filter((p) => !root[t.side].has(p.role));
    const best = candidates
      .map((p) => ({
        role: p.role,
        edge: p.edges.find((e) => e.name === name),
      }))
      .sort((a, b) => (b.edge?.weight ?? 0) - (a.edge?.weight ?? 0))[0];
    apply(root, {
      ...t,
      champion: name,
      role: best.role,
      weight: best.edge?.weight ?? 0.25,
    });
  }
  // Bans attack the highest remaining comfort edges of unfilled enemy roles.
  function choices(b: Board, width: number) {
    const t = turnOrder[b.moves.length];
    const target = t.action === "pick" ? t.side : opposite(t.side);
    if (width === 1) {
      let best: Move | undefined;
      for (const pool of pools[target]) {
        if (b[target].has(pool.role)) continue;
        for (const e of pool.edges) {
          if (best && e.weight <= best.weight) break;
          if (b.used.has(e.name)) continue;
          best = {
            side: t.side,
            action: t.action,
            role: pool.role,
            champion: e.name,
            weight: e.weight,
          };
          break;
        }
      }
      if (best) return [best];
    }
    const result: Move[] = [];
    for (const pool of pools[target]) {
      if (b[target].has(pool.role)) continue;
      let n = 0;
      for (const e of pool.edges) {
        if (b.used.has(e.name)) continue;
        result.push({
          ...t,
          role: pool.role,
          champion: e.name,
          weight: e.weight,
        });
        if (++n === width) break;
      }
    }
    result.sort((a, b) => b.weight - a.weight);
    const moves: Move[] = [];
    for (const m of result) {
      if (!moves.some((x) => x.champion === m.champion)) moves.push(m);
      if (moves.length === width) break;
    }
    while (moves.length < width) {
      const spare = data.champions.find(
        (c) => !b.used.has(c.name) && !moves.some((m) => m.champion === c.name),
      );
      if (!spare && moves.length) break;
      if (!spare) throw Error("Insufficient champions for a Bo5 projection");
      moves.push({
        ...t,
        champion: spare.name,
        role: pools[target].find((p) => !b[target].has(p.role))!.role,
        weight: 0.2,
      });
    }
    return moves;
  }
  function complete(b: Board) {
    while (b.moves.length < 20) apply(b, choices(b, 1)[0]);
    return b;
  }
  function probability(b: Board) {
    let diff = 0;
    for (const [i, m] of b.moves.entries()) {
      if (m.action === "pick") diff += sign(m.side) * m.weight;
      // A contested pick secures our comfort and denies theirs. A ban
      // costs both sides. Discount priority as the draft fills up.
      const own = priority[m.side].get(m.champion) ?? 0;
      const denial = priority[opposite(m.side)].get(m.champion) ?? 0;
      const value = denial + (m.action === "pick" ? own : -own);
      diff += sign(m.side) * 0.25 * (1 - i / turnOrder.length) * value;
    }
    return 1 / (1 + Math.exp(-1.6 * diff));
  }
  // After the explicit beam, let both teams optimize the next game's
  // opening picks against one another. Finish the remaining turns greedily.
  const continuations = new Map<string, Board>();
  function futureDraft(b: Board) {
    const key = [...b.locked].sort().join("|");
    const cached = continuations.get(key);
    if (cached) return cached;
    while (b.moves.length < 6) apply(b, choices(b, 1)[0]);
    let best: Board | undefined,
      high = -Infinity;
    for (const blue of choices(b, 2)) {
      const first = clone(b);
      apply(first, blue);
      let low = Infinity,
        worst: Board | undefined;
      for (const red of choices(first, 2)) {
        const reply = clone(first);
        apply(reply, red);
        complete(reply);
        const value = probability(reply);
        if (value < low) {
          worst = reply;
          if (low <= high) break; // Red already refutes this Blue choice.
          low = value;
        }
      }
      if (low > high) {
        best = worst;
        high = low;
      }
    }
    continuations.set(key, best!);
    return best!;
  }
  const risks = new Map<string, number[]>();
  // Neutral reach odds avoid giving extra credit for deliberately prolonging
  // the match. All branches share the same denominator at this series score.
  function reach(blue: number, red: number, steps: number): number {
    if (blue >= 3 || red >= 3) return 0;
    if (!steps) return 1;
    return (
      (reach(blue + 1, red, steps - 1) + reach(blue, red + 1, steps - 1)) / 2
    );
  }
  const weights = Array.from(
    { length: 6 - state.currentGame },
    (_, i) => 0.85 ** i * reach(state.wins.blue, state.wins.red, i),
  );
  function project(draft: Board): Line {
    const games: Projection[] = [];
    let b = draft,
      previous = probability(b),
      total = 0,
      weight = 0,
      immediate = 0;
    for (;;) {
      const key = [...b.locked].sort().join("|");
      let risk = risks.get(key);
      if (!risk) {
        risk = sides.map((s) => poolCollapse(graph[s], b.locked).score);
        risks.set(key, risk);
      }
      const blueWinRate = probability(b);
      games.push({
        locked: [...b.locked],
        game: b.game,
        blueWinRate,
        blueCollapse: risk[0],
        redCollapse: risk[1],
        cliff: blueWinRate - previous,
      });
      const w = weights[b.game - state.currentGame];
      const value = 20 * (blueWinRate - 0.5);
      if (b === draft) immediate = value;
      else total += w * (0.7 * value + 0.03 * (risk[1] - risk[0]));
      weight += w;
      if (b.game === 5) break;
      previous = blueWinRate;
      b = futureDraft(advance(b));
    }
    const future = total / weight;
    immediate /= weight;
    return { immediate, future, score: immediate + future, games, draft };
  }
  const actor = turnOrder[state.turn]?.side ?? "blue";
  const nodes: Node[] = [],
    edges: FlowEdge[] = [];
  let row = 0;
  function visit(b: Board, depth: number, id: string, label: string): Line {
    const turn = turnOrder[b.moves.length];
    let best: Line | undefined;
    if (depth === 3 || !turn) best = project(complete(clone(b)));
    else {
      for (const [i, m] of choices(b, 2).entries()) {
        const child = clone(b);
        apply(child, m);
        const line = visit(
          child,
          depth + 1,
          id + "-" + i,
          m.side + " " + m.action + " " + m.champion,
        );
        if (!best || sign(turn.side) * (line.score - best.score) > 0)
          best = line;
      }
    }
    const line = best!;
    addNode(id, label, depth, line);
    return line;
  }
  function addNode(id: string, label: string, depth: number, line: Line) {
    const children = nodes.filter(
      (n) => n.id.slice(0, n.id.lastIndexOf("-")) === id,
    );
    const y = children.length
      ? children.reduce((s, n) => s + n.position.y, 0) / children.length
      : row++ * 110;
    nodes.push({
      id,
      position: { x: depth * 270, y },
      data: {
        label,
        seriesEval: line.score,
        games: line.games,
        cliffs: line.games.filter((g) => g.game >= 3),
      },
    });
    if (depth)
      edges.push({
        id: "e" + id,
        source: id.slice(0, id.lastIndexOf("-")),
        target: id,
      });
  }
  // Test the opponent's projected pick against its best unused same-role
  // replacement. Report a bait only when the lockout hurts them later.
  function trap(line: Line) {
    if (state.currentGame === 5) return null;
    let strongest = null;
    const enemy = opposite(actor);
    const draft = line.draft;
    for (let i = state.turn + 1; i < 20; i++) {
      const m = draft.moves[i];
      if (m.action !== "pick" || m.side !== enemy) continue;
      const pool = graph[enemy].find((p) => p.role === m.role)!;
      if (!pool.edges.some((e) => e.name === m.champion)) continue;
      const alt = pools[enemy]
        .find((p) => p.role === m.role)!
        .edges.find((e) => !draft.used.has(e.name));
      if (!alt || alt.weight >= m.weight) continue;
      const other = clone(draft);
      other.moves[i] = { ...m, champion: alt.name, weight: alt.weight };
      const saved = project(other);
      const benefit = sign(actor) * (line.future - saved.future);
      const cliff = line.games.find(
        (g, j) =>
          j > 0 &&
          g.game >= 3 &&
          (enemy === "red"
            ? g.redCollapse - saved.games[j].redCollapse
            : g.blueCollapse - saved.games[j].blueCollapse) > 0 &&
          sign(actor) * (g.blueWinRate - saved.games[j].blueWinRate) > 0,
      );
      if (
        cliff &&
        benefit > (strongest?.benefit ?? 0) &&
        sign(actor) * (line.score - saved.score) > 0
      )
        strongest = {
          champion: m.champion,
          role: m.role,
          alternative: alt.name,
          drop:
            sign(actor) *
            (cliff.blueWinRate -
              saved.games[cliff.game - state.currentGame].blueWinRate),
          game: cliff.game,
          benefit,
        };
    }
    return strongest;
  }
  const branches = (state.turn === 20 ? [] : choices(root, 6))
    .map((move, i) => {
      const b = clone(root);
      apply(b, move);
      return {
        move,
        id: "root-" + i,
        line: visit(
          b,
          1,
          "root-" + i,
          move.side + " " + move.action + " " + move.champion,
        ),
      };
    })
    .sort((a, b) => sign(actor) * (b.line.score - a.line.score));
  const best = branches[0]?.line ?? project(root);
  // Compare against an uncommitted choice across the same searched lines.
  const mean = (key: "immediate" | "future") =>
    branches.length
      ? branches.reduce((sum, b) => sum + b.line[key], 0) / branches.length
      : best[key];
  const baseline = { immediate: mean("immediate"), future: mean("future") };
  addNode("root", "Game " + state.currentGame, 0, best);
  const topRecommendations = branches.slice(0, 5).map(({ move, line, id }) => {
    const bait = trap(line);
    const immediateDelta = line.immediate - baseline.immediate,
      futureDelta = line.future - baseline.future;
    return {
      ...move,
      id,
      seriesEval: line.score,
      blueWinRate: line.games[0].blueWinRate,
      immediateDelta,
      futureDelta,
      delta: immediateDelta + futureDelta,
      isPoisonPill: false,
      bait,
      projections: line.games,
    };
  });
  const strongest = topRecommendations.reduce<
    (typeof topRecommendations)[number] | undefined
  >(
    (best, m) =>
      (m.bait?.benefit ?? 0) > (best?.bait?.benefit ?? 0) ? m : best,
    undefined,
  );
  if (strongest) strongest.isPoisonPill = true;
  // Compare both comfort graphs immediately before and after the top move.
  const move = topRecommendations[0];
  const after = new Set(root.used);
  if (move) after.add(move.champion);
  const change = (side: Side) =>
    poolCollapse(graph[side], after).score -
    poolCollapse(graph[side], root.used).score;
  const stageBrief = move
    ? {
        currentGame: state.currentGame,
        lockedChampions: [...state.lockedChampions],
        topMove: {
          side: move.side,
          action: move.action,
          champion: move.champion,
        },
        trap: move.bait
          ? {
              champion: move.bait.champion,
              game: move.bait.game,
              drop: move.bait.drop,
            }
          : null,
        poolCollapseDeltas: { blue: change("blue"), red: change("red") },
      }
    : null;
  return {
    stageBrief,
    draft: best.draft.moves,
    projections: best.games,
    seriesEval: best.score,
    weights,
    baseline: baseline.immediate + baseline.future,
    topRecommendations,
    decisionTree: { nodes, edges },
  };
}
