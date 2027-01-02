import { syncPlayingStyle } from "./playingStyle";
import { emptyRecord, type Game, type Result, type Team } from "./types";
import { visitingClub, worldClub, openingClubOverall } from "./worldDatabase";
import { createPlayer, autoLines } from "./database";
import { stableHash } from "./potential";
import { teamOverall } from "./ratings";
import { RNG } from "./random";
import { simulateMatch } from "./match";

// Opening field and bracket: https://www.spenglercup.ch/en/tournament/games-standing
// Tournament regulations 2026 §§3.2–3.5. Local time in Davos, independent of league rounds.
export interface DavosGame {
  day: number;
  time: string;
  home: string;
  away: string;
  goals?: [number, number];
  shots?: [number, number];
  pim?: [number, number];
  ot?: boolean;
  so?: boolean;
}
export interface Spengler {
  year: number;
  groups: [string[], string[]];
  games: DavosGame[];
  champion?: string;
  history: { year: number; winner: string; runner: string; score: string }[];
}
export const davosName = (id: string) =>
  id === "USC" ? "U.S. Collegiate Selects" : (worldClub(id)?.name ?? id);
export const davosDay = (year: number, day: number) => year + "-12-" + day;
export const davosTitle = (ru: boolean) =>
  ru ? "Кубок Шпенглера" : "Spengler Cup";
const winner = (f: DavosGame) => (f.goals![0] > f.goals![1] ? f.home : f.away);
const loser = (f: DavosGame) => (winner(f) === f.home ? f.away : f.home);
export function newSpengler(
  year: number,
  seed: number,
  qualified: string[],
  old?: Spengler,
): Spengler {
  const history = old?.history.slice(-39) ?? [];
  if (old?.champion) {
    const game = old.games[10];
    history.push({
      year: old.year,
      winner: old.champion,
      runner: loser(game),
      score: game
        .goals!.slice()
        .sort((a, b) => b - a)
        .join("–"),
    });
  }
  let groups: Spengler["groups"] = [
    ["SCL", "MAN", "ILV"],
    ["FHC", "USC", "HCD"],
  ];
  if (year !== 2026) {
    // Davos hosts. Invitations favour strong clubs from different leagues and rotate each year.
    const rng = new RNG(stableHash("davos/" + seed));
    const pool = qualified
      .filter((id) => id !== "HCD")
      .map((id) => ({
        id,
        league: worldClub(id)!.league,
        score:
          openingClubOverall(id) +
          rng.next() * 13 +
          (id === old?.champion ? 5 : old?.groups.flat().includes(id) ? -6 : 0),
      }))
      .sort((a, b) => b.score - a.score);
    const seen = new Set<string>(),
      picks: string[] = [];
    for (const entry of pool)
      if (!seen.has(entry.league)) {
        picks.push(entry.id);
        seen.add(entry.league);
        if (picks.length === 4) break;
      }
    groups = [
      [picks[0], picks[2], picks[3]],
      [picks[1], "USC", "HCD"],
    ];
  }
  const cup: Spengler = { year, groups, history, games: [] };
  makeDay(cup);
  return cup;
}
export function davosTable(c: Spengler, i: number) {
  const pool = c.groups[i];
  const fixtures = c.games.filter(
    (f) => f.goals && f.day <= 28 && pool.includes(f.home),
  );
  function line(id: string, include: string[]) {
    let pts = 0,
      gf = 0,
      ga = 0,
      pim = 0,
      gp = 0;
    for (const f of fixtures) {
      const s: number = f.home === id ? 0 : f.away === id ? 1 : -1;
      if (s === -1 || !include.includes(s ? f.home : f.away)) continue;
      gp++;
      gf += f.goals![s];
      ga += f.goals![1 - s];
      pim += f.pim?.[s] ?? 0;
      const extra = f.ot || f.so;
      pts += winner(f) === id ? (extra ? 2 : 3) : extra ? 1 : 0;
    }
    return { id, gp, pts, gf, ga, gd: gf - ga, pim };
  }
  const rows = pool.map((id) => line(id, pool));
  const keys = (r: (typeof rows)[number]) => {
    const tied = rows.filter((b) => b.pts === r.pts).map((b) => b.id),
      d = line(r.id, tied);
    return [
      r.pts,
      d.pts,
      r.gd,
      r.gf,
      d.gd,
      d.gf,
      -r.pim,
      stableHash("lot/" + c.year + r.id),
    ];
  };
  return rows.sort((a, b) => {
    const x = keys(a),
      y = keys(b);
    for (let n = 0; n < x.length; n++) if (x[n] !== y[n]) return y[n] - x[n];
    return 0;
  });
}
function makeDay(c: Spengler) {
  const f = c.games;
  if (f.some((game) => !game.goals)) return;
  const day = 26 + f.length / 2;
  const add = (home: string, away: string) =>
    f.push({
      day,
      time: day === 31 ? "12:10" : f.length % 2 ? "20:15" : "15:10",
      home,
      away,
    });
  if (day <= 28)
    c.groups.forEach(([a, b, d], i) => {
      if (day === 26) add(a, b);
      else if (day === 27) add(d, loser(f[i]));
      else add(winner(f[i]), d);
    });
  else if (day === 29 || day === 30) {
    const [t, k] = [0, 1].map((i) => davosTable(c, i).map((r) => r.id));
    if (day === 29) {
      add(t[1], k[2]);
      add(k[1], t[2]);
    } else {
      add(k[0], winner(f[6]));
      add(t[0], winner(f[7]));
    }
  } else if (day === 31) add(winner(f[9]), winner(f[8]));
  else c.champion = winner(f[10]);
}

// Active tournament roster excluding injury withdrawals. Skills and deployment are simulated.
// https://www.eliteprospects.com/team/45391/u-s-collegiate-selects/2026-2027
const students = [
  [30, "J.J. Cataldo", "G", "USA", 23, 183, 83],
  [70, "Emmett Croteau", "G", "CAN", 23, 192, 95],
  [31, "Mathis Langevin", "G", "CAN", 20, 193, 91],
  [21, "Tyler Dunbar", "D", "USA", 23, 185, 92],
  [7, "Elliott Groenewold", "D", "USA", 20, 188, 98],
  [2, "Ty Hanson", "D", "USA", 21, 175, 86],
  [9, "Hayden Hennen", "D", "USA", 24, 190, 82],
  [16, "Logan Hensler", "D", "USA", 20, 188, 90],
  [8, "Evan Murr", "D", "USA", 23, 183, 84],
  [4, "Xavier Veilleux", "D", "CAN", 20, 185, 87],
  [72, "Joona Väisänen", "D", "FIN", 22, 183, 80],
  [19, "Michael Hage", "C", "CAN", 20, 185, 90],
  [3, "Amine Hajibi", "LW", "CAN", 21, 185, 84],
  [6, "Martins Lavins", "C", "LAT", 23, 186, 88],
  [11, "Gavin Morrissey", "RW", "USA", 23, 180, 86],
  [28, "Chris Pelosi", "LW", "USA", 21, 188, 92],
  [18, "Jayden Perron", "RW", "CAN", 21, 175, 81],
  [27, "Zam Plante", "C", "USA", 22, 175, 83],
  [37, "Nick Ring", "LW", "USA", 23, 178, 84],
  [17, "Jayson Shaugabay", "C", "USA", 21, 178, 79],
  [10, "Hayden Stavroff", "LW", "USA", 22, 180, 86],
  [44, "Teddy Stiga", "LW", "USA", 20, 177, 81],
  [13, "Lucas Van Vliet", "RW", "USA", 20, 187, 82],
  [14, "Ryan Walsh", "RW", "USA", 23, 185, 88],
  [74, "Brodie Ziemer", "RW", "USA", 20, 180, 91],
] as const;
function collegiate(g: Game) {
  const rng = new RNG(stableHash("USC/" + g.europe!.seed));
  const players = students.map(
    ([number, name, pos, nation, age, heightCm, weightKg]) => {
      const p = createPlayer(rng, "USC-" + g.year + "-" + number, pos, 69);
      p.number = number;
      p.age = rng.int(19, 23);
      p.nation = "USA";
      if (
        g.year === 2026 &&
        !g.teams.some((t) => t.players.some((x) => x.name === name))
      )
        Object.assign(p, {
          name,
          nation,
          age,
          heightCm,
          weightKg,
          identitySource: "league-roster",
        });
      syncPlayingStyle(p);
      return p;
    },
  );
  const t: Team = {
    id: "USC",
    name: davosName("USC"),
    city: "USA",
    conference: "NCAA",
    division: "NCAA",
    color: "#142946",
    accent: "#cc3347",
    lines: [],
    defense: [],
    goalie: "",
    players,
    tactics: { forecheck: "1-2-2", pace: 69, physical: 48, shooting: 55 },
    record: emptyRecord(),
  };
  autoLines(t);
  return t;
}

export function davosTeams(g: Game, f: DavosGame): [Team, Team] {
  function side(id: string) {
    const local = g.teams.find((t) => t.id === id);
    const t = local
      ? structuredClone(local)
      : id === "USC"
        ? collegiate(g)
        : visitingClub(g, id);
    if (!local) {
      const previous = g.europe!.spengler!.games.filter(
        (m) => m.goals && (m.home === id || m.away === id),
      );
      const load = previous.reduce(
        (a, m) => a + Math.max(0, 14 - 5 * (f.day - m.day)),
        0,
      );
      for (const p of t.players) p.fatigue = Math.min(100, p.fatigue + load);
    }
    t.strengthRating = teamOverall(t);
    return t;
  }
  return [side(f.home), side(f.away)];
}
export const davosSeed = (g: Game, f: DavosGame) =>
  stableHash(["spengler", g.europe!.seed, f.day, f.home, f.away].join("/"));
const owns = (f: DavosGame, id: string) => f.home === id || f.away === id;
export function pendingSpengler(g: Game) {
  if (g.phase !== "regular" || !g.calendar) return;
  return g.europe?.spengler?.games.find(
    (f) =>
      !f.goals &&
      davosDay(g.year, f.day) === g.calendar!.date &&
      owns(f, g.user),
  );
}
function settle(g: Game, f: DavosGame, result?: Result) {
  const c = g.europe!.spengler!;
  const date = davosDay(c.year, f.day),
    ru = g.language === "ru";
  const r =
    result ??
    simulateMatch(...davosTeams(g, f), new RNG(davosSeed(g, f)), false, date);
  if (
    r.home !== f.home ||
    r.away !== f.away ||
    r.goals[0] === r.goals[1] ||
    (r.date && r.date !== date) ||
    !r.goals.every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    throw Error("Invalid Spengler Cup result");
  f.goals = [r.goals[0], r.goals[1]];
  f.shots = [r.shots[0], r.shots[1]];
  f.ot = !!r.ot;
  f.so = !!r.so;
  const minutes = (id: string) =>
    r.events.reduce(
      (sum, e) =>
        sum +
        (e.type === "penalty" && e.team === id
          ? e.infraction === "fighting"
            ? 5
            : 2
          : 0),
      0,
    );
  f.pim = [minutes(f.home), minutes(f.away)];
  for (const t of g.teams)
    if (owns(f, t.id)) {
      for (const p of t.players) {
        if (p.injury || (r.ratings && r.ratings[p.id] === undefined)) continue;
        p.fatigue = Math.min(
          100,
          p.fatigue + 10 + Math.round((r.iceMinutes?.[p.id] ?? 15) / 5),
        );
        p.morale = Math.min(
          100,
          Math.max(
            0,
            p.morale + (winner(f) === t.id ? (f.day === 31 ? 6 : 1) : -1),
          ),
        );
      }
    }
  makeDay(c);
  if (owns(f, g.user) || c.champion) {
    const label = c.champion ? "🏆 " + davosName(c.champion) + " · " : "";
    g.news.unshift(
      davosTitle(ru) +
        " · " +
        label +
        f.home +
        " " +
        f.goals.join(" – ") +
        " " +
        f.away +
        (f.so ? " SO" : f.ot ? " OT" : ""),
    );
    g.news.length = Math.min(80, g.news.length);
  }
}
// Stop on a human fixture when entering the day. Whole-round simulation plays it automatically.
export function advanceSpengler(g: Game, date: string, stop = false) {
  const c = g.europe?.spengler;
  if (!c || c.year !== g.year || date < davosDay(g.year, 26) || c.champion)
    return;
  for (const f of c.games) {
    if (f.goals) continue;
    const when = davosDay(c.year, f.day);
    if (when > date || (stop && when === date && owns(f, g.user))) break;
    settle(g, f);
  }
}
export function playSpengler(g: Game, expected: DavosGame, result?: Result) {
  const f = pendingSpengler(g);
  if (
    !f ||
    f.home !== expected.home ||
    f.away !== expected.away ||
    f.day !== expected.day ||
    g.strategySeason !== g.year ||
    g.managerEmployment?.status === "fired"
  )
    throw Error(
      g.language === "ru" ? "Матч недоступен" : "Fixture not available",
    );
  settle(g, f, result);
  advanceSpengler(g, g.calendar!.date, true);
}
export function validateSpengler(g: Game) {
  const c = g.europe?.spengler;
  if (c === undefined) return;
  const valid = (id: string) => id === "USC" || !!worldClub(id);
  const fail = () => {
    throw Error("Invalid Spengler Cup");
  };
  if (
    !c ||
    c.year !== g.year ||
    !Array.isArray(c.groups) ||
    c.groups.length !== 2 ||
    c.groups.some(
      (a) => !Array.isArray(a) || a.length !== 3 || !a.every(valid),
    ) ||
    new Set(c.groups.flat()).size !== 6 ||
    c.groups[1][2] !== "HCD" ||
    c.groups[1][1] !== "USC" ||
    !Array.isArray(c.history) ||
    c.history.length > 40 ||
    c.history.some(
      (h) =>
        !h ||
        !Number.isInteger(h.year) ||
        h.year >= c.year ||
        !valid(h.winner) ||
        !valid(h.runner) ||
        h.winner === h.runner ||
        !/^\d+–\d+$/.test(h.score),
    ) ||
    !Array.isArray(c.games) ||
    c.games.length > 11
  )
    fail();
  const copy: Spengler = { ...c, champion: undefined, games: [] };
  makeDay(copy);
  for (const [i, f] of c.games.entries()) {
    const m = copy.games[i];
    if (
      !m ||
      !f ||
      m.day !== f.day ||
      f.home !== m.home ||
      f.away !== m.away ||
      f.time !== m.time
    )
      fail();
    if (f.goals !== undefined) {
      if (
        [f.goals, f.shots, f.pim].some(
          (a) =>
            !Array.isArray(a) ||
            a.length !== 2 ||
            a.some((n) => !Number.isSafeInteger(n) || n < 0),
        ) ||
        f.goals[0] === f.goals[1] ||
        typeof f.ot !== "boolean" ||
        typeof f.so !== "boolean"
      )
        fail();
      Object.assign(m, f);
      makeDay(copy);
    }
  }
  if (copy.games.length !== c.games.length || copy.champion !== c.champion)
    fail();
}
