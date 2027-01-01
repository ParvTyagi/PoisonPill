import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelsTopLeft,
  Network,
  ChartNoAxesCombined,
  ChevronsRight,
  ChevronDown,
  RotateCcw,
  Check,
} from "lucide-react";
import {
  createSeries,
  play,
  finishGame,
  turnOrder,
  type FearlessState,
} from "./engine/fearlessState";
import type { Reply, Request } from "./engine/solver.worker";
import { signed, sides, type Data, type Result } from "./workspace";
import Draft from "./Draft";
import "@fontsource-variable/inter";
import "./style.css";
const Tree = lazy(() => import("./Tree"));
const Matrix = lazy(() => import("./Matrix"));
const views = [
  "Draft & Solver",
  "Series Decision Tree",
  "Pool Collapse Matrix",
];
const icons = [PanelsTopLeft, Network, ChartNoAxesCombined];
function App({ data }: { data: Data }) {
  const [s, set] = useState(() =>
    createSeries(
      (data.teams.find((t) => t.name.startsWith("Cloud9")) ?? data.teams[0]).id,
      (data.teams.find((t) => t.name === "T1") ?? data.teams[1]).id,
    ),
  );
  const [history, save] = useState<FearlessState[]>([]);
  const [tab, view] = useState(0);
  const [reply, receive] = useState<{
    state: FearlessState;
    result?: Result;
    error?: string;
  }>();
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const r = reply?.state === s ? reply.result : undefined;
  useEffect(() => {
    const w = new Worker(
      new URL("./engine/solver.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.current = w;
    return () => w.terminate();
  }, []);
  useEffect(() => {
    const id = ++seq.current,
      w = worker.current!;
    w.onmessage = (e: MessageEvent<Reply>) => {
      if (e.data.id === id) receive({ ...e.data, state: s });
    };
    w.onerror = () =>
      receive({ state: s, error: "Worker unavailable. Reload the workspace." });
    w.postMessage({
      id,
      state: s,
      data:
        id === 1
          ? {
              teams: data.teams,
              players: data.players,
              champions: data.champions,
            }
          : undefined,
    } satisfies Request);
  }, [s, data]);
  function reset(blue = s.blueTeam, red = s.redTeam) {
    save([]);
    set(createSeries(blue, red));
  }
  const done = history.length === 5;
  function simulate() {
    if (!r || done) return;
    let game = s;
    for (const m of r.draft.slice(s.turn)) game = play(game, m.champion);
    const winner =
      s.currentGame === 5
        ? r.projections[0].blueWinRate >= 0.5
          ? "blue"
          : "red"
        : s.currentGame % 2
          ? "blue"
          : "red";
    const result = finishGame(game, winner);
    save([...history, game]);
    set(result.next ?? game);
  }
  function undo() {
    const key = turnOrder[s.turn - 1].action === "ban" ? "bans" : "picks";
    const slots = [...s[key]];
    slots[slots.filter(Boolean).length - 1] = null;
    if (done) save(history.slice(0, 4));
    set({ ...s, turn: s.turn - 1, [key]: slots });
  }
  const ctx = { s, data, r, history };
  const score = r?.seriesEval ?? 0;
  return (
    <>
      <header>
        <div className="top wrap">
          <h1>
            <svg width="31" height="31" viewBox="0 0 32 32" fill="none">
              <g transform="rotate(43 16 16)">
                <path fill="#3B82F6" d="M7 14V10a9 9 0 1 1 18 0v4z" />
                <path fill="white" d="M7 17H25v5a9 9 0 0 1-18 0z" />
                <path stroke="#0B0D10" strokeWidth="2.6" d="M12 21v4m8-4v4" />
              </g>
            </svg>
            PoisonPill
          </h1>
          <div className="match">
            {sides.map((side) => (
              <div className={"inline " + side} key={side}>
                {side === "red" && <small>vs</small>}
                <label>
                  <i />
                  <select
                    aria-label={side + " team"}
                    value={side === "blue" ? s.blueTeam : s.redTeam}
                    onChange={(e) =>
                      side === "blue"
                        ? reset(e.target.value, s.redTeam)
                        : reset(s.blueTeam, e.target.value)
                    }
                  >
                    {data.teams.map((t) => (
                      <option
                        disabled={
                          t.id === (side === "blue" ? s.redTeam : s.blueTeam)
                        }
                        key={t.id}
                        value={t.id}
                      >
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={15} />
                </label>
              </div>
            ))}
          </div>
          <div className="steps">
            <small>Bo5</small>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                aria-label={"Game " + n}
                aria-current={s.currentGame === n ? "step" : undefined}
                title={
                  n < s.currentGame
                    ? "Reopen game " + n + " and discard later drafts"
                    : "Game " + n
                }
                disabled={n > s.currentGame}
                onClick={() => {
                  if (n < s.currentGame) {
                    set(history[n - 1]);
                    save(history.slice(0, n - 1));
                  }
                }}
              >
                {n < s.currentGame ? <Check size={15} /> : n}
              </button>
            ))}
          </div>
          <div className="eval" title="Series advantage · +10 Blue / −10 Red">
            <div className="line">
              <small>Series Eval</small>
              <b className={score >= 0 ? "blue" : "red"}>
                {r ? signed(score) : "…"}
              </b>
            </div>
            <div>
              <span style={{ width: 50 + 5 * score + "%" }} />
            </div>
          </div>
        </div>
      </header>
      <div className="navigation">
        <div className="wrap line">
          <nav>
            {views.map((name, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={name}
                  aria-pressed={tab === i}
                  onClick={() => view(i)}
                >
                  <Icon size={17} />
                  {name}
                </button>
              );
            })}
          </nav>
          <div className="inline actions">
            <button
              className="icon"
              aria-label="Reset series"
              title="Reset series"
              onClick={() => reset()}
            >
              <RotateCcw size={17} />
            </button>
            <button
              className="primary"
              disabled={!r}
              onClick={done ? () => reset() : simulate}
              title="Fill remaining slots using the engine. Wins alternate through Game 4. Game 5 uses projected win rate."
            >
              {done
                ? "New Series"
                : s.currentGame === 5
                  ? "Finish Series"
                  : "Simulate Next Game"}
              <ChevronsRight size={18} />
            </button>
          </div>
        </div>
      </div>
      <main className="wrap">
        {done && r && (
          <p className="banner">
            Series complete ·{" "}
            {r.projections[0].blueWinRate >= 0.5 ? "Blue" : "Red"} wins 3–2
          </p>
        )}
        {reply?.state === s && reply.error ? (
          <p role="alert">{reply.error}</p>
        ) : (
          <Suspense fallback={<p>Loading workspace…</p>}>
            {tab === 0 ? (
              <Draft ctx={ctx} choose={(n) => set(play(s, n))} undo={undo} />
            ) : tab === 1 ? (
              r ? (
                <Tree key={seq.current} r={r} />
              ) : (
                <p>Analyzing…</p>
              )
            ) : (
              <Matrix ctx={ctx} />
            )}
          </Suspense>
        )}
        <div className="notes">
          <span>
            {data.meta.source} · {data.meta.games.toLocaleString()} games ·
            Estimated roles
          </span>
          <span>Bo5 simulation · Alternating wins through Game 4</span>
        </div>
      </main>
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
fetch("/data/pro-draft-data.json")
  .then((res) => res.json())
  .then((data) => root.render(<App data={data} />))
  .catch(() =>
    root.render(<p>Run npm run dataset and reload to open PoisonPill.</p>),
  );
