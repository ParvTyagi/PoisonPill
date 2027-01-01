import Copilot from "./Copilot";
import { useState } from "react";
import {
  Ban,
  LockKeyhole,
  Search,
  Cpu,
  Pill,
  Undo2,
  LayoutGrid,
  X,
  Shield,
  ChevronRight,
} from "lucide-react";
import { roles, type Role } from "./engine/poolCollapse";
import { available, nextTurn, type Side } from "./engine/fearlessState";
import {
  Lane,
  Meter,
  Portrait,
  roster,
  signed,
  type Context,
} from "./workspace";
function Rail({ ctx, side }: { ctx: Context; side: Side }) {
  const { team, players, bans, score } = roster(ctx, side);
  const turn = nextTurn(ctx.s);
  return (
    <aside className={"panel rail " + side}>
      <div className="teamhead">
        <Shield size={24} />
        <div>
          <small>{side} side</small>
          <h2>{team.name}</h2>
        </div>
      </div>
      <div className="bans">
        <small>Bans</small>
        <div>
          {bans.map((name, i) => (
            <span
              title={name ?? "Open ban"}
              key={i}
              className={
                !name &&
                i === bans.indexOf(null) &&
                turn?.side === side &&
                turn.action === "ban"
                  ? "activeSlot"
                  : ""
              }
            >
              {name ? <Portrait name={name} /> : <Ban size={17} />}
            </span>
          ))}
        </div>
      </div>
      <div className="line captions">
        <small>Roster</small>
        <small>Collapse</small>
      </div>
      <div className="players">
        {players.map(({ name, pick, pool, score, left }) => (
          <div
            className="player"
            key={pool.role}
            title={left.length + " comfort picks available"}
          >
            <div className="avatar">
              {pick ? <Portrait name={pick} /> : <Lane role={pool.role} />}
            </div>
            <div className="who">
              <span>
                {pool.role}
                {pick ? " · " + pick : ""}
              </span>
              <b>{name}</b>
            </div>
            <Meter value={score} />
          </div>
        ))}
      </div>
      <footer className="line">
        Team collapse <b>{score.toFixed(1)}%</b>
      </footer>
    </aside>
  );
}
export default function Draft({
  ctx,
  choose,
  undo,
}: {
  ctx: Context;
  choose: (n: string) => void;
  undo: () => void;
}) {
  const { s, r, data } = ctx;
  const [search, q] = useState("");
  const [role, filter] = useState<Role | "All">("All");
  const turn = nextTurn(s);
  const champs = data.champions.filter(
    (c) =>
      (role === "All" || role === c.role) &&
      c.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="draft">
      <Copilot snapshot={r?.stageBrief} />
      <Rail ctx={ctx} side="blue" />
      <div className="stage">
        <section className="panel gridbox">
          <div className="line">
            <h2>Champion Pool</h2>
            <div className="inline">
              {turn ? (
                <strong className={"status " + turn.side}>
                  <i />
                  {turn.side} {turn.action}
                </strong>
              ) : (
                <b>Draft complete</b>
              )}
              <span className="count">{s.turn}/20</span>
              <button
                className="icon"
                title="Undo last move"
                disabled={!s.turn}
                onClick={undo}
              >
                <Undo2 size={16} />
              </button>
            </div>
          </div>
          <div className="tools">
            <label>
              <Search size={16} />
              <input
                type="search"
                value={search}
                onChange={(e) => q(e.target.value)}
                placeholder="Search champions"
                aria-label="Search champions"
              />
              {search && (
                <button aria-label="Clear search" onClick={() => q("")}>
                  <X size={14} />
                </button>
              )}
            </label>
            <div className="filters">
              {(["All", ...roles] as const).map((l) => (
                <button
                  key={l}
                  title={l}
                  aria-label={l}
                  aria-pressed={role === l}
                  onClick={() => filter(l)}
                >
                  {l === "All" ? <LayoutGrid size={17} /> : <Lane role={l} />}
                </button>
              ))}
            </div>
          </div>
          <div className="champgrid" key={search + role}>
            {champs.map((c) => {
              const locked = s.lockedChampions.has(c.name),
                out = !available(s, c.name);
              return (
                <button
                  key={c.name}
                  title={
                    c.name +
                    " · " +
                    (locked
                      ? "Fearless locked"
                      : out
                        ? "Used this game"
                        : c.role)
                  }
                  disabled={out || !turn}
                  onClick={() => {
                    choose(c.name);
                    q("");
                  }}
                >
                  <div>
                    <Portrait name={c.name} />
                    {out &&
                      (locked ? <LockKeyhole size={18} /> : <Ban size={18} />)}
                  </div>
                  <span>{c.name}</span>
                </button>
              );
            })}
            {!champs.length && <p>No champions found</p>}
          </div>
        </section>
        <section className="panel engine">
          <div className="line">
            <h2>
              <Cpu size={18} />
              Top Engine Moves
            </h2>
            <span className="inline muted">
              <LockKeyhole size={13} />
              {s.lockedChampions.size} locked
            </span>
          </div>
          <div className="move labels">
            <small>Move</small>
            <small>Projection</small>
            <small>Eval</small>
            <small title="Blue evaluation relative to the mean of all searched moves">
              Δ Eval
            </small>
          </div>
          {!r ? (
            <p>Analyzing draft…</p>
          ) : !turn ? (
            <p>All picks locked in. Simulate to commit this draft.</p>
          ) : (
            r.topRecommendations.map((m, i) => (
              <button
                className="move"
                key={m.id}
                onClick={() => choose(m.champion)}
              >
                <span className="inline">
                  <em>{i + 1}</em>
                  <Portrait name={m.champion} />
                  <b>{m.champion}</b>
                </span>
                {m.isPoisonPill && m.bait ? (
                  <span
                    className="trap"
                    title={
                      "Leave " +
                      m.bait.champion +
                      " open instead of " +
                      m.bait.alternative +
                      " for a " +
                      (m.bait.drop * 100).toFixed(2) +
                      " pp opponent win-rate drop"
                    }
                  >
                    <Pill size={14} />
                    POISON PILL
                    <span>
                      {m.bait.champion} · G{m.bait.game} −
                      {(m.bait.drop * 100).toFixed(2)} pp
                    </span>
                  </span>
                ) : (
                  <span className="muted">
                    {(m.blueWinRate * 100).toFixed(1)}% Blue WR
                  </span>
                )}
                <b className={m.seriesEval >= 0 ? "blue" : "red"}>
                  {signed(m.seriesEval)}
                </b>
                <span className="muted">{signed(m.delta, 4)}</span>
                <ChevronRight size={14} />
              </button>
            ))
          )}
        </section>
      </div>
      <Rail ctx={ctx} side="red" />
    </div>
  );
}
