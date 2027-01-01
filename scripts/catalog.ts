export const roles = ["Top", "Jungle", "Mid", "Bot", "Support"];
const groups = {
  Engage:
    "Alistar Amumu Ambessa Annie Diana Fiddlesticks Galio Gnar Gragas Hecarim JarvanIV Kennen Kled Leona Lissandra Malphite Maokai Nautilus Neeko Nocturne Ornn Rakan Rammus Rell Sejuani Sett Sion Skarner Vi Volibear Wukong Zac Yone XinZhao",
  Poke: "Ashe Brand Caitlyn Corki Ezreal Hwei Jayce Jhin Karma Lux Mel MissFortune Nidalee Rumble Senna Seraphine Varus Velkoz Xerath Ziggs Zoe Zyra Gangplank Viktor Smolder",
  Scaling:
    "Anivia Aphelios AurelionSol Azir Cassiopeia Chogath DrMundo Gangplank Gwen Jax Jinx Kaisa Karthus Kassadin Kayle Kindred Kogmaw Lillia Nasus Nilah Orianna Ryze Senna Shyvana Sivir Smolder Sona Swain Syndra Tristana Twitch Vayne Veigar Viego Viktor Vladimir Xayah Yasuo Yone Yunara Zeri",
  Peel: "Alistar Anivia Bard Braum Galio Gragas Ivern Janna Karma Ksante Lulu Milio Morgana Nami Orianna Poppy RenataGlasc Seraphine Shen Sona Soraka TahmKench Taric Thresh Xayah Yuumi Zilean",
  Pick: "Ahri Akali Ashe Bard Blitzcrank Camille Draven Ekko Elise Evelynn Jhin Kalista Khazix LeBlanc LeeSin Lissandra Lucian Lux Malzahar Maokai Morgana Naafiri Nautilus Neeko Nocturne Pantheon Pyke Qiyana Quinn RekSai Rengar Skarner Sylas Syndra Taliyah Talon Thresh TwistedFate Varus Vex Vi Warwick Zed Zoe",
  Split:
    "Aatrox Ambessa Camille Darius Fiora Garen Gwen Illaoi Irelia Jax Kled Mordekaiser Nasus Olaf Quinn Renekton Riven Shen Singed Trundle Tryndamere Udyr Urgot Volibear Yone Yorick Zaahen",
};
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const catalog = Object.entries(groups).map(([tag, list]) => ({
  tag,
  names: new Set(list.split(" ").map(normalize)),
}));
export function tags(name: string, role: string) {
  const found = catalog
    .filter((c) => c.names.has(normalize(name)))
    .map((c) => c.tag);
  return found.length
    ? found
    : [
        role === "Support"
          ? "Peel"
          : role === "Jungle"
            ? "Engage"
            : role === "Top"
              ? "Split"
              : "Scaling",
      ];
}

const pools = [
  [
    "Gnar",
    "Renekton",
    "K\'Sante",
    "Jax",
    "Rumble",
    "Ambessa",
    "Jayce",
    "Gwen",
    "Sion",
    "Aatrox",
    "Ornn",
    "Kennen",
    "Fiora",
    "Camille",
  ],
  [
    "Vi",
    "Sejuani",
    "Skarner",
    "Wukong",
    "Maokai",
    "Viego",
    "Lee Sin",
    "Xin Zhao",
    "Jarvan IV",
    "Ivern",
    "Nocturne",
    "Diana",
    "Zac",
    "Lillia",
  ],
  [
    "Ahri",
    "Azir",
    "Orianna",
    "Syndra",
    "Taliyah",
    "Yone",
    "Sylas",
    "Viktor",
    "Hwei",
    "Annie",
    "Akali",
    "Aurora",
    "Galio",
    "Ryze",
  ],
  [
    "Varus",
    "Ashe",
    "Ezreal",
    "Kai'Sa",
    "Jinx",
    "Kalista",
    "Corki",
    "Xayah",
    "Jhin",
    "Sivir",
    "Lucian",
    "Aphelios",
    "Zeri",
    "Draven",
  ],
  [
    "Rell",
    "Nautilus",
    "Leona",
    "Rakan",
    "Braum",
    "Alistar",
    "Lulu",
    "Nami",
    "Milio",
    "Karma",
    "Poppy",
    "Bard",
    "Thresh",
    "Neeko",
  ],
];
// Deterministic best-of-three fixtures. A picked champion leaves both teams' pools.
export function demo() {
  let seed = 73;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Names only, in role order. All demo picks and outcomes are synthetic.
  const starters: Record<string, string[]> = {
    T1: ["Doran", "Oner", "Faker", "Gumayusi", "Keria"],
    "G2 Esports": ["BrokenBlade", "SkewMond", "Caps", "Hans Sama", "Labrov"],
    "Gen.G Esports": ["Kiin", "Canyon", "Chovy", "Ruler", "Duro"],
    "Dplus KIA": ["Siwoo", "Lucid", "ShowMaker", "Aiming", "BeryL"],
    "Karmine Corp": ["Canna", "Yike", "Vladi", "Caliste", "Busio"],
    "Cloud9 Kia": ["Thanatos", "Blaber", "APA", "Zven", "Vulcan"],
  };
  const clubs = Object.keys(starters);
  return Array.from({ length: 30 }, (_, i) => {
    const ids = [clubs[i % 6], clubs[(i + 1 + Math.floor(i / 6)) % 6]];
    const available = pools.map((p) => [...p]);
    const wins = [0, 0];
    const games = [];
    while (Math.max(...wins) < 2) {
      const number: number = games.length + 1;
      const draw = (pool: string[]) =>
        pool.splice(Math.floor(random() * pool.length), 1)[0];
      const teams = ids.map((id, j) => ({
        id,
        name: id,
        side: (j + number) % 2 ? "blue" : "red",
        players: roles.map((role, k) => ({
          id: id + k,
          name: starters[id][k],
          role,
          champion: draw(available[k]),
        })),
      }));
      const bans = available.map((p) => [...p]);
      const draft = teams.flatMap((t) =>
        bans.map((p) => ({ type: "ban", team: t.id, champion: draw(p) })),
      );
      draft.push(
        ...teams.flatMap((t) =>
          t.players.map((p) => ({
            type: "pick",
            team: t.id,
            champion: p.champion,
          })),
        ),
      );
      const win = random() < 0.54 ? 0 : 1;
      wins[win]++;
      games.push({
        id: "demo-" + i + "-" + number,
        number,
        session: 1,
        valid: true,
        finished: true,
        winner: ids[win],
        teams,
        draft: draft.map((a, k) => ({ ...a, order: k + 1 })),
      });
    }
    return {
      id: "demo-" + i,
      event: "Practice league",
      stage: "Demo",
      date: "",
      teams: ids.join(" vs "),
      games,
    };
  });
}

const lanes = [
  "Aatrox Ambessa Camille Chogath Darius DrMundo Fiora Gangplank Garen Gnar Gragas Gwen Irelia Jax Jayce Kennen Kled Ksante Malphite Mordekaiser Nasus Olaf Ornn Quinn Renekton Riven Rumble Sett Shen Singed Sion Tryndamere Urgot Volibear Warwick Yorick Zaahen",
  "Amumu Brand Diana Ekko Elise Fiddlesticks Graves Hecarim Ivern JarvanIV Karthus Khazix Kindred LeeSin Lillia Locke Maokai Naafiri Nidalee Nocturne Pantheon Qiyana Rammus RekSai Sejuani Shyvana Skarner Talon Trundle Udyr Vi Viego Wukong XinZhao Zac Zyra",
  "Ahri Akali Anivia Annie AurelionSol Aurora Azir Cassiopeia Galio Hwei Kassadin LeBlanc Lissandra Malzahar Mel Orianna Ryze Swain Sylas Syndra Taliyah TwistedFate Veigar Vex Viktor Vladimir Xerath Yasuo Yone Zed Zoe",
  "Aphelios Ashe Caitlyn Corki Draven Ezreal Jhin Jinx Kaisa Kalista Kogmaw Lucian MissFortune Nilah Senna Sivir Smolder Tristana Twitch Varus Vayne Xayah Yunara Zeri Ziggs",
  "Alistar Bard Blitzcrank Braum Janna Karma Leona Lulu Lux Milio Morgana Nami Nautilus Neeko Poppy Pyke Rakan Rell RenataGlasc Seraphine Sona Soraka TahmKench Taric Thresh Yuumi Zilean",
].map((list) => new Set(list.split(" ").map(normalize)));
export function typicalRole(name: string) {
  return roles[lanes.findIndex((l) => l.has(normalize(name)))] ?? "Unknown";
}
