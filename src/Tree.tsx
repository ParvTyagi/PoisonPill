import { useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Position,
  Handle,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Pill, GitBranch } from "lucide-react";
import { type Result, Portrait, pct, signed } from "./workspace";
import type { Projection } from "./engine/poisonPillSearch";
function Card({ data, selected }: NodeProps) {
  const [side, action, ...name] = String(data.label).split(" ");
  const title = name.join(" ");
  return (
    <div
      className={
        "branch " +
        (selected ? "chosen " : "") +
        (data.trap ? "poison " : "") +
        side
      }
    >
      <Handle type="target" position={Position.Left} />
      {title && <Portrait name={title} />}
      <div>
        <small>{title ? side + " " + action : "Series"}</small>
        <b>{title || String(data.label)}</b>
      </div>
      <strong>{signed(Number(data.seriesEval))}</strong>
      {!!data.trap && <Pill size={14} />}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const nodeTypes = { branch: Card };
export default function Tree({ r }: { r: Result }) {
  const { nodes, edges } = r.decisionTree;
  const [id, select] = useState(r.topRecommendations[0]?.id ?? "root");
  const selected = nodes.find((n) => n.id === id)!;
  const parent = id.split("-").slice(0, 2).join("-");
  const rec = r.topRecommendations.find((m) => m.id === parent);
  const games = selected.data.games as Projection[];
  const visible = nodes.filter(
    (n) =>
      n.id.split("-").length <= 2 ||
      (n.id.startsWith(parent + "-") && parent !== "root"),
  );
  const laid = visible.map((n) => {
    const depth = n.id.split("-").length - 1;
    const level = visible.filter((x) => x.id.split("-").length === depth + 1);
    const trap = r.topRecommendations.find((m) => m.id === n.id)?.bait;
    return {
      ...n,
      type: "branch",
      selected: n.id === id,
      data: { ...n.data, trap },
      position: {
        x: depth * 266,
        y: ((level.indexOf(n) + 0.5) * 650) / level.length,
      },
    };
  });
  const lines = edges
    .filter((e) => visible.some((n) => n.id === e.target))
    .map((e) => ({
      ...e,
      style: {
        stroke: r.topRecommendations.some((m) => m.id === e.target && m.bait)
          ? "#F59E0B"
          : id.startsWith(e.target)
            ? "#3B82F6"
            : "#384353",
        strokeWidth: 2,
      },
    }));
  return (
    <div className="tree">
      <section className="panel">
        <div className="line">
          <h2>
            <GitBranch size={18} />
            Series Decision Tree
          </h2>
          <span className="muted">Depth 3 · Select a branch</span>
        </div>
        <div className="flow">
          <ReactFlow
            forceColorMode="dark"
            nodes={laid}
            edges={lines}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.2}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
            onNodeClick={(_, n) => select(n.id)}
          >
            <Background color="#29303a" gap={20} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </section>
      <aside className="panel drawer">
        <small>Branch analysis</small>
        <h2>{String(selected.data.label)}</h2>
        <div className="line">
          Series eval <b>{signed(Number(selected.data.seriesEval))}</b>
        </div>
        {rec?.bait && id === parent && (
          <div className="callout">
            <b>
              <Pill size={16} /> Poison Pill · {rec.bait.champion}
            </b>
            <p>
              Leave {rec.bait.champion} open. Against {rec.bait.alternative},
              the opponent loses {(100 * rec.bait.drop).toFixed(2)} pp of
              projected win rate in Game {rec.bait.game}.
            </p>
          </div>
        )}
        <h3>Late-game cliffs</h3>
        {games
          .filter((g) => g.game >= 3)
          .map((g) => (
            <div className="cliff" key={g.game}>
              <div className="line">
                <b>Game {g.game}</b>
                <span className="muted">Blue WR {pct(g.blueWinRate)}</span>
              </div>
              <div className="line">
                Change vs prior game{" "}
                <b className={g.cliff >= 0 ? "blue" : "red"}>
                  {g === games[0] ? "—" : signed(g.cliff * 100) + " pp"}
                </b>
              </div>
              <div className="line">
                Pool collapse{" "}
                <span>
                  <b className="blue">{g.blueCollapse.toFixed(1)}%</b> /{" "}
                  <b className="red">{g.redCollapse.toFixed(1)}%</b>
                </span>
              </div>
            </div>
          ))}
      </aside>
    </div>
  );
}
