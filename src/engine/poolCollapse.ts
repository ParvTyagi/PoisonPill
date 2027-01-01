export const roles = ["Top", "Jungle", "Mid", "Bot", "Support"] as const;
export type Role = (typeof roles)[number];
export interface Edge {
  name: string;
  weight: number;
  tags: readonly string[];
}
export interface Pool {
  player: string;
  role: Role;
  edges: readonly Edge[];
}
export type Graph = readonly Pool[];
export interface Dataset {
  teams: readonly { id: string; roster: readonly string[] }[];
  players: readonly {
    id: string;
    role: string;
    pool: readonly {
      name: string;
      games: number;
      wins: number;
      tags: readonly string[];
    }[];
  }[];
  champions: readonly {
    name: string;
    role: string;
    tags: readonly string[];
    winRate: number | null;
  }[];
}
// Use the most played starter per role. Unseen champions supply a conservative
// emergency option for rollouts, outside the observed comfort graph.
export function buildGraph(data: Dataset, id: string): Graph {
  const roster = data.teams.find((t) => t.id === id)?.roster;
  if (!roster) throw Error("Unknown team");
  const players = data.players.filter((p) => roster.includes(p.id));
  const games = (p: (typeof players)[number]) =>
    p.pool.reduce((n, c) => n + c.games, 0);
  return roles.map((role) => {
    const p = players
      .filter((x) => x.role === role)
      .sort((a, b) => games(b) - games(a))[0];
    return {
      role,
      player: p?.id ?? id + "-" + role,
      edges: (p?.pool ?? [])
        .map((c) => ({
          name: c.name,
          tags: c.tags,
          weight: (c.wins + 4) / (c.games + 8),
        }))
        .sort((a, b) => b.weight - a.weight),
    };
  });
}
export function measure(
  pool: Pool,
  blocked: ReadonlySet<string>,
  remove: 2 | 3 = 2,
) {
  const edges = pool.edges
    .filter((e) => !blocked.has(e.name))
    .sort((a, b) => b.weight - a.weight);
  const after = edges.slice(remove);
  const tags = new Set<string>();
  for (const edge of after) for (const tag of edge.tags) tags.add(tag);
  const retained = tags.size;
  for (let i = 0; i < Math.min(remove, edges.length); i++)
    for (const tag of edges[i].tags) tags.add(tag);
  const coverage = tags.size;
  const beforeRate = edges[0]?.weight ?? 0;
  const afterRate = after[0]?.weight ?? 0;
  const rateLoss = beforeRate ? (beforeRate - afterRate) / beforeRate : 1;
  const coverageLoss = coverage ? 1 - retained / coverage : 0;
  const score = after.length
    ? 100 * (0.7 * rateLoss + 0.3 * coverageLoss)
    : 100;
  return {
    role: pool.role,
    player: pool.player,
    score,
    beforeRate,
    afterRate,
    coverage,
    retained,
    removed: edges.slice(0, remove).map((e) => e.name),
  };
}
export function poolCollapse(
  graph: Graph,
  blocked: ReadonlySet<string>,
  remove: 2 | 3 = 2,
) {
  const results = graph.map((p) => measure(p, blocked, remove));
  return {
    roles: results,
    score: results.length
      ? results.reduce((a, b) => a + b.score, 0) / results.length
      : 100,
  };
}
