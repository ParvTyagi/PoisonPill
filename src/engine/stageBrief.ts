import type { Side, Action } from "./fearlessState.ts";

export interface StageBrief {
  currentGame: number;
  lockedChampions: string[];
  topMove: { side: Side; action: Action; champion: string };
  trap: { champion: string; game: number; drop: number } | null;
  poolCollapseDeltas: Record<Side, number>;
}

// All values are inserted locally, including when Gemini chooses the wording.
export function callouts({
  currentGame,
  topMove: m,
  trap,
  poolCollapseDeltas: d,
}: StageBrief) {
  const side = m.side === "blue" ? "Blue" : "Red";
  const enemy = m.side === "blue" ? "Red" : "Blue";
  const delta = enemy === "Blue" ? d.blue : d.red;
  const points = (delta > 0 ? "+" : "") + delta.toFixed(2);
  const loss = trap ? (100 * trap.drop).toFixed(2) : "";
  const first = side + ", " + m.action + " " + m.champion + ". ";
  const second = trap
    ? "Bait " +
      trap.champion +
      " for −" +
      loss +
      " pp enemy WR in G" +
      trap.game +
      "."
    : enemy + " pool collapse " + points + " pts.";
  return [
    first + second,
    "G" +
      currentGame +
      " " +
      side +
      " " +
      m.action +
      " — " +
      m.champion +
      ". " +
      second,
    first +
      (trap
        ? "Leave " +
          trap.champion +
          " open — " +
          enemy +
          " WR −" +
          loss +
          " pp in G" +
          trap.game +
          "."
        : enemy + " collapse shifts " + points + " points."),
  ];
}
