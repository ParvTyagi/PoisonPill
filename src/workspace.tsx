import portraits from "./portraits.json";
import type { aggregate } from "../scripts/aggregate";
import { buildGraph, measure, type Role } from "./engine/poolCollapse";
import {
  turnOrder,
  type FearlessState,
  type Side,
} from "./engine/fearlessState";
import type { solve } from "./engine/poisonPillSearch";
export type Data = ReturnType<typeof aggregate>;
export type Result = ReturnType<typeof solve>;
export type Context = {
  data: Data;
  s: FearlessState;
  r?: Result;
  history: FearlessState[];
};
export const sides = ["blue", "red"] as const;
export const signed = (v: number, d = 2) => (v > 0 ? "+" : "") + v.toFixed(d);
export const pct = (v: number) => (v * 100).toFixed(1) + "%";
export function Portrait({ name }: { name: string }) {
  const [file, x, y] =
    (portraits as unknown as Record<string, [string, number, number]>)[name] ??
    [];
  return (
    <span
      aria-hidden
      className="portrait"
      style={
        file
          ? {
              backgroundImage: "url(/champs/" + file + ")",
              backgroundPosition: (x / 432) * 100 + "% " + (y / 96) * 100 + "%",
            }
          : {}
      }
    >
      {!file && name.slice(0, 2)}
    </span>
  );
}
const paths = {
  Top: "M2 2H22L17 7H7V17L2 22Z M10 10H14V14H10Z",
  Jungle:
    "M3 1L10 10L12 16L14 10L21 1L16 14L22 9L18 18L12 23L6 18L2 9L8 14Z M10 2L14 6L12 11Z",
  Mid: "M2 17L17 2H22V7L7 22H2Z M2 2H11L8 5H5V8L2 11Z M22 22H13L16 19H19V16L22 13Z",
  Bot: "M22 22H2L7 17H17V7L22 2Z M10 10H14V14H10Z",
  Support:
    "M8 3H16L12 8Z M1 6L10 9L8 15L4 12L6 11Z M23 6L14 9L16 15L20 12L18 11Z M12 9L15 19L12 23L9 19Z",
};
export function Lane({ role }: { role: Role }) {
  return (
    <svg className="lane" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d={paths[role]} />
    </svg>
  );
}
export function roster({ s, r, data }: Context, side: Side) {
  const id = side === "blue" ? s.blueTeam : s.redTeam;
  const team = data.teams.find((t) => t.id === id)!;
  const graph = buildGraph(data, id);
  const blocked = new Set(
    [...s.lockedChampions, ...s.bans, ...s.picks].filter(
      (n): n is string => !!n,
    ),
  );
  const players = graph.map((pool) => {
    const player = data.players.find((p) => p.id === pool.player);
    const pick = r?.draft
      .slice(0, s.turn)
      .find(
        (m) => m.side === side && m.action === "pick" && m.role === pool.role,
      )?.champion;
    return {
      pool,
      name: player?.name ?? pool.role,
      pick,
      player,
      score: measure(pool, blocked).score,
      left: pool.edges.filter((e) => !blocked.has(e.name)),
    };
  });
  const bans = s.bans.filter(
    (_, i) => turnOrder.filter((t) => t.action === "ban")[i].side === side,
  );
  return {
    team,
    players,
    bans,
    score: players.reduce((a, p) => a + p.score, 0) / 5,
  };
}
export function Meter({ value: raw }: { value: number }) {
  const value = Number(raw.toFixed(1));
  return (
    <span
      className="meter"
      title={"Pool collapse " + value.toFixed(1) + " / 100"}
    >
      <span>
        <i style={{ width: value + "%" }} />
      </span>
      {Math.round(value)}%
    </span>
  );
}
