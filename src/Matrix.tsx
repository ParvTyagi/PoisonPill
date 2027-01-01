import { useState } from "react";
import {
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { Crosshair, ChartNoAxesCombined } from "lucide-react";
import { Lane, Portrait, Meter, roster, pct, type Context } from "./workspace";
import type { Role } from "./engine/poolCollapse";
export default function Matrix({ ctx }: { ctx: Context }) {
  const { s, r, data, history } = ctx;
  const [role, select] = useState<Role>("Top");
  const blue = roster(ctx, "blue"),
    red = roster(ctx, "red");
  const rows = [1, 2, 3, 4, 5].map((game) => {
    const blocked =
      game < s.currentGame
        ? history[game - 1].lockedChampions
        : game === s.currentGame
          ? new Set([...s.lockedChampions, ...s.picks, ...s.bans])
          : new Set(r?.projections.find((p) => p.game === game)?.locked);
    function rate(team: typeof blue) {
      const pool = team.players.find((p) => p.pool.role === role)!.pool;
      return Number(
        (
          (pool.edges.find((e) => !blocked.has(e.name))?.weight ?? 0) * 100
        ).toFixed(1),
      );
    }
    return { game: "G" + game, blue: rate(blue), red: rate(red) };
  });
  const reliance = new Map<string, number>(),
    targets = new Map<string, number>();
  let total = 0;
  for (const p of red.players)
    for (const c of p.player?.pool ?? []) {
      total += c.games;
      for (const tag of c.tags)
        reliance.set(tag, (reliance.get(tag) ?? 0) + c.games);
      if (p.left.some((e) => e.name === c.name))
        targets.set(
          c.name,
          (targets.get(c.name) ?? 0) + (c.games * (c.wins + 4)) / (c.games + 8),
        );
    }
  const rank = (map: Map<string, number>) =>
    [...map].sort((a, b) => b[1] - a[1]);
  return (
    <div className="matrix">
      <section className="panel pools">
        <div className="line">
          <h2>
            <ChartNoAxesCombined size={20} />
            Pool Collapse Matrix
          </h2>
          <span className="muted">Select a player to compare lanes</span>
        </div>
        {[blue, red].map((team, i) => (
          <div key={team.team.id} className={i ? "red" : "blue"}>
            <div className="matrixrow">
              <b>{team.team.name}</b>
              <small>Comfort picks</small>
              <small>Left</small>
              <small>Collapse</small>
            </div>
            {team.players.map((p) => (
              <button
                className="matrixrow"
                key={p.pool.role}
                aria-pressed={role === p.pool.role}
                onClick={() => select(p.pool.role)}
              >
                <span className="inline">
                  <Lane role={p.pool.role} />
                  <b>{p.name}</b>
                </span>
                <span className="inline choices">
                  {p.left.length
                    ? p.left.map((e) => (
                        <span
                          key={e.name}
                          title={e.name + " · " + pct(e.weight)}
                        >
                          <Portrait name={e.name} />
                        </span>
                      ))
                    : "Exhausted"}
                </span>
                <span>
                  {p.left.length} / {p.pool.edges.length}
                </span>
                <Meter value={p.score} />
              </button>
            ))}
          </div>
        ))}
      </section>
      <div className="analytics">
        <section className="panel">
          <h2>{role} · Comfort win rate</h2>
          <div className="line legend">
            <b className="blue">
              {blue.players.find((p) => p.pool.role === role)?.name}
            </b>
            <b className="red">
              {red.players.find((p) => p.pool.role === role)?.name}
            </b>
          </div>
          <div className="plot">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={1}
              minHeight={1}
            >
              <LineChart
                data={rows}
                margin={{ top: 10, right: 16, left: -15, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#232A35" />
                <XAxis dataKey="game" stroke="#939baa" tickLine={false} />
                <YAxis
                  unit="%"
                  domain={[0, 100]}
                  tickLine={false}
                  axisLine={false}
                  stroke="#939baa"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#13171D",
                    borderColor: "#232A35",
                  }}
                />
                {(["blue", "red"] as const).map((side) => (
                  <Line
                    key={side}
                    dataKey={side}
                    unit="%"
                    strokeWidth={2.5}
                    stroke={side === "blue" ? "#3B82F6" : "#EF4444"}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <span className="muted">
            Best available pick · Future games projected
          </span>
        </section>
        <section className="panel scouting">
          <h2>
            <Crosshair size={18} />
            {red.team.name} · Scouting
          </h2>
          <small>Archetype reliance</small>
          {rank(reliance)
            .slice(0, 3)
            .map(([tag, n]) => (
              <div key={tag} className="reliance">
                {tag}
                <span>
                  <i style={{ width: (n / total) * 100 + "%" }} />
                </span>
                {pct(n / total)}
              </div>
            ))}
          <small>Top ban targets</small>
          <div className="targets">
            {rank(targets)
              .slice(0, 4)
              .map(([name]) => (
                <div key={name}>
                  <Portrait name={name} />
                  {name}
                  <span className="muted">
                    {pct(data.champions.find((c) => c.name === name)!.banRate)}{" "}
                    bans
                  </span>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
