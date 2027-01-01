import type { Series } from "./build-dataset.ts";
import { demo, roles, tags, typicalRole } from "./catalog.ts";

type Game = Series["games"][number];
type Player = Game["teams"][number]["players"][number];
type Counts = Record<string, number>;
function get<T>(map: Map<string, T>, key: string, init: () => T) {
  if (!map.has(key)) map.set(key, init());
  return map.get(key)!;
}
function increment(counts: Counts, key: string) {
  counts[key] = (counts[key] ?? 0) + 1;
}
function main(counts: Counts) {
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
}
function participants(team: Game["teams"][number]) {
  return team.players.filter(
    (p): p is Player & { champion: string } => !!p.champion,
  );
}
function usable(g: Game) {
  return (
    g.valid !== false &&
    g.finished !== false &&
    !!g.winner &&
    g.teams.some((t) => t.id === g.winner) &&
    g.teams.length === 2 &&
    g.teams.every((t) => participants(t).length === 5) &&
    new Set(g.teams.flatMap((t) => participants(t).map((p) => p.champion)))
      .size === 10
  );
}
function permutations(list: string[]): string[][] {
  if (!list.length) return [[]];
  return list.flatMap((r) =>
    permutations(list.filter((x) => x !== r)).map((rest) => [r, ...rest]),
  );
}
const assignments = permutations(roles);

// Score all 120 legal lineups. Repeated champion preferences help resolve flex picks.
function infer(games: Game[]) {
  const history = new Map<string, Counts>();
  for (const game of games.filter(usable))
    for (const team of game.teams) {
      for (const p of participants(team)) {
        increment(
          get(history, p.id, () => ({})),
          p.role || typicalRole(p.champion),
        );
      }
    }
  let inferred = 0;
  for (const game of games)
    for (const team of game.teams) {
      const players = participants(team);
      const weights = players.map((p) => {
        const counts = history.get(p.id) ?? {};
        const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
        return Object.fromEntries(
          roles.map((r) => [
            r,
            (p.role === r ? 100 : 0) +
              (3 * (counts[r] ?? 0)) / total +
              Number(typicalRole(p.champion) === r),
          ]),
        );
      });
      let best = -1,
        lineup = roles;
      if (players.length === 5)
        for (const option of assignments) {
          const score = option.reduce((sum, r, i) => sum + weights[i][r], 0);
          if (score > best) {
            best = score;
            lineup = option;
          }
        }
      players.forEach((p, i) => {
        if (!p.role) {
          inferred++;
          p.role = players.length === 5 ? lineup[i] : typicalRole(p.champion);
        }
      });
    }
  return inferred;
}
const stats = () => ({ games: 0, wins: 0, roles: {} as Counts });
function record(s: ReturnType<typeof stats>, won: boolean, role: string) {
  s.games++;
  s.wins += Number(won);
  increment(s.roles, role);
}
const round = (n: number) => Number(n.toFixed(4));
const rate = (wins: number, games: number) =>
  games ? round(wins / games) : null;
function summary(name: string, s: ReturnType<typeof stats>) {
  const role = main(s.roles) ?? typicalRole(name);
  return {
    name,
    ...s,
    winRate: rate(s.wins, s.games),
    role,
    tags: tags(name, role),
  };
}

export function aggregate(input: Series[]) {
  const raw = input.flatMap((s) => s.games);
  const fallback = !raw.some(usable);
  const series: Series[] = fallback ? demo() : input;
  const games = series.flatMap((s) => s.games);
  const inferredRoles = infer(games);
  const teams = new Map<
    string,
    {
      name: string;
      roster: Set<string>;
      series: Set<string>;
      games: number;
      wins: number;
    }
  >();
  const players = new Map<
    string,
    { name: string; roles: Counts; pool: Map<string, ReturnType<typeof stats>> }
  >();
  const champions = new Map<
    string,
    ReturnType<typeof stats> & { bans: number }
  >();
  const champ = (name: string) =>
    get(champions, name, () => ({ ...stats(), bans: 0 }));
  const pairs = new Map<
    string,
    { a: string; b: string; ally: boolean; games: number; wins: number }
  >();
  let counted = 0,
    missingBans = 0;
  for (const seriesRow of series)
    for (const game of seriesRow.games) {
      if (!usable(game)) continue;
      counted++;
      const bans = new Set(
        game.draft
          .filter((a) => a.type === "ban" && a.champion)
          .map((a) => a.champion!),
      );
      missingBans += Math.max(0, 10 - bans.size);
      for (const ban of bans) champ(ban).bans++;
      const names = seriesRow.teams?.split(/\s+vs\s+/i) ?? [];
      for (const [index, team] of game.teams.entries()) {
        const won = team.id === game.winner;
        const club = get(teams, team.id, () => ({
          name: team.name,
          roster: new Set<string>(),
          series: new Set<string>(),
          games: 0,
          wins: 0,
        }));
        const opponent = game.teams[1 - index].name?.trim();
        const csvName = names.includes(opponent)
          ? names.find((name) => name !== opponent)
          : names[index];
        club.name =
          team.name?.trim() || club.name?.trim() || csvName || team.id;
        club.series.add(seriesRow.id);
        club.games++;
        club.wins += Number(won);
        for (const p of participants(team)) {
          club.roster.add(p.id);
          const player = get(players, p.id, () => ({
            name: p.name,
            roles: {},
            pool: new Map(),
          }));
          player.name = p.name?.trim() || player.name?.trim() || p.id;
          const role = p.role!;
          increment(player.roles, role);
          record(get(player.pool, p.champion, stats), won, role);
          record(champ(p.champion), won, role);
          for (const other of game.teams)
            for (const q of participants(other)) {
              const ally = team === other,
                a = p.champion,
                b = q.champion;
              if (a === b || (ally && a > b)) continue;
              const pair = get(pairs, [a, b, ally].join("|"), () => ({
                a,
                b,
                ally,
                games: 0,
                wins: 0,
              }));
              pair.games++;
              pair.wins += Number(won);
            }
        }
      }
    }
  const baseline = (name: string) => champ(name).wins / champ(name).games;
  const matchups = {
    columns: ["a", "b", "games", "wins", "winRate", "delta"],
    synergy: [] as (string | number)[][],
    counters: [] as (string | number)[][],
  };
  for (const { a, b, ally, games, wins } of pairs.values()) {
    const base = ally ? (baseline(a) + baseline(b)) / 2 : baseline(a);
    matchups[ally ? "synergy" : "counters"].push([
      a,
      b,
      games,
      wins,
      round(wins / games),
      round(wins / games - base),
    ]);
  }
  return {
    meta: {
      source: fallback ? "demo" : "GRID",
      series: series.length,
      games: counted,
      inferredRoles,
      missingBans,
      sourceSeries: input.length,
      sourceGames: raw.length,
      missingSeries: input.filter((s) => !s.games.length).length,
      excludedGames: raw.filter((g) => !usable(g)).length,
      unknownWinners: raw.filter((g) => !g.winner).length,
    },
    teams: Array.from(teams, ([id, t]) => ({
      id,
      name: t.name,
      roster: [...t.roster],
      seriesCount: t.series.size,
      games: t.games,
      wins: t.wins,
      winRate: rate(t.wins, t.games),
    })).sort((a, b) => b.games - a.games),
    players: Array.from(players, ([id, p]) => ({
      id,
      name: p.name,
      role: main(p.roles),
      pool: Array.from(p.pool, ([name, s]) => summary(name, s)).sort(
        (a, b) => b.games - a.games,
      ),
    })),
    champions: Array.from(champions, ([name, s]) => ({
      ...summary(name, s),
      picks: s.games,
      bans: s.bans,
      pickRate: round(s.games / counted),
      banRate: round(s.bans / counted),
      presence: round((s.games + s.bans) / counted),
    })).sort((a, b) => b.presence - a.presence),
    matchups,
  };
}
