export type Side = "blue" | "red";
export type Game = 1 | 2 | 3 | 4 | 5;
export type Action = "ban" | "pick";
export const opposite = (side: Side): Side =>
  side === "blue" ? "red" : "blue";
export const turnOrder: readonly Readonly<{ side: Side; action: Action }>[] = [
  ...("brbrbr" + "brrbbr" + "rbrb" + "rbbr"),
].map((letter, i) => ({
  side: letter === "b" ? "blue" : "red",
  action: i < 6 || (i >= 12 && i < 16) ? "ban" : "pick",
}));
export interface FearlessState {
  readonly currentGame: Game;
  readonly blueTeam: string;
  readonly redTeam: string;
  readonly lockedChampions: ReadonlySet<string>;
  readonly bans: readonly (string | null)[];
  readonly picks: readonly (string | null)[];
  readonly turn: number;
  readonly wins: Readonly<Record<Side, number>>;
}
export function createSeries(blueTeam: string, redTeam: string): FearlessState {
  if (!blueTeam || !redTeam || blueTeam === redTeam)
    throw Error("Choose two different teams");
  return {
    blueTeam,
    redTeam,
    currentGame: 1,
    lockedChampions: new Set(),
    bans: Array(10).fill(null),
    picks: Array(10).fill(null),
    turn: 0,
    wins: { blue: 0, red: 0 },
  };
}
export function nextTurn(state: FearlessState) {
  return turnOrder[state.turn] ?? null;
}
export function available(s: FearlessState, name: string) {
  return (
    !!name.trim() &&
    !s.lockedChampions.has(name) &&
    !s.picks.includes(name) &&
    !s.bans.includes(name)
  );
}
export function play(
  s: FearlessState,
  champion: string,
  side = nextTurn(s)?.side,
): FearlessState {
  const turn = nextTurn(s);
  if (!turn || side !== turn.side) throw Error("Out of turn");
  if (!available(s, champion) || champion.trim() !== champion)
    throw Error("Unavailable champion");
  const key = turn.action === "ban" ? "bans" : "picks";
  const slots = [...s[key]];
  slots[slots.indexOf(null)] = champion;
  return { ...s, [key]: slots, turn: s.turn + 1 };
}
export function finishGame(s: FearlessState, winner: Side) {
  if (nextTurn(s)) throw Error("Draft incomplete");
  const wins = { ...s.wins, [winner]: s.wins[winner] + 1 };
  const lockedChampions = new Set(s.lockedChampions);
  for (const name of s.picks) if (name) lockedChampions.add(name);
  const next: FearlessState | null =
    wins[winner] === 3 || s.currentGame === 5
      ? null
      : {
          ...createSeries(s.blueTeam, s.redTeam),
          currentGame: (s.currentGame + 1) as Game,
          lockedChampions,
          wins,
        };
  return { wins, lockedChampions, next };
}
