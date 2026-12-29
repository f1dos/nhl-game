import { ageOnDate, careerDate } from "./playerAge";
import {aiReleaseClause,setClause} from "./releaseClauses";
import {divisionWages, localCover, roundMoney} from "./europePay";
import {
  emptyStats,
  emptyRecord,
  type Game,
  type Team,
  type Series,
  type Result,
} from "./types";
import { stableHash } from "./potential";
import { RNG } from "./random";
import { calibrateLeague, teamOverall } from "./ratings";
import { standings } from "./season";
import { autoLines, createPlayer } from "./database";
import {
  knownPlayers,
  leagueTeams,
  worldClub,
  worldClubs,
} from "./worldDatabase";
import { ensureFranchiseWorld } from "./franchiseWorld";
import {
  divisionGames,
  leagueCalendar,
  leagueFirstRound,
  leagueNextRound,
  leagues,
  playingLeague,
  seriesFormat,
  type LeagueId,
} from "./worldRules";

export const paths = [
  { upper: "SHL", lower: "HA" },
  { upper: "ELH", lower: "MAXA" },
  { upper: "NL", lower: "SL" },
  { upper: "DEL", lower: "DEL2" },
  { upper: "SVK", lower: "SHL2" },
  { upper: "LIIGA", lower: "MESTIS" },
] as const;
type Path = (typeof paths)[number];
export const pathway = (id?: LeagueId) =>
  paths.find((p) => p.upper === id || p.lower === id);
type Stage = "survival" | "challenge" | "group" | "qualifier";
type Fixture = { home: string; away: string; stage: Stage };
type Score = Pick<Result, "goals" | "ot">;
type Match = Fixture & Score;
type PoolRow = { id: string; pts: number; gf: number; ga: number; w: number };
type Decision = {
  year: number;
  seed: number;
  upperOrder: string[];
  lowerOrder: string[];
  finalists: string[];
  upperChampion: string;
  games: Match[];
  pending?: Fixture;
  group?: PoolRow[];
  unlicensed?: string;
  up: string[];
  down: string[];
  outside: string[];
  job?: string;
};
type Movement = Pick<Decision, "year" | "up" | "down" | "outside">;
export type Pyramid = Path & {
  other: Team[];
  history: Movement[];
  outside: string[];
  current?: Decision;
};

const applicants: Partial<Record<LeagueId, string[]>> = {
  DEL2: ["DRE", "ECK", "SBR", "EVL", "DEG", "RVT"],
  SL: ["VIS", "HCC"],
};
export function eligible(g: Game, id: string) {
  const pair = pathway(g.competition);
  if (!pair || id === "PDB" || id === "GCK") return false;
  const licensed = applicants[pair.lower];
  if (
    !licensed ||
    licensed.includes(id) ||
    worldClub(id)?.league === pair.upper
  )
    return true;
  // Venue works must have been completed before the application season.
  if(id===g.user && g.operations?.club===id && g.operations.levels.arena>0 &&
     g.operations.venueYear!==undefined && g.operations.venueYear<g.year)return true;
  // Later applications are simulated before the season; never reroll on winning the title.
  return (
    g.year > 2026 &&
    (g.pyramid?.history.some((h) => h.down.includes(id)) ||
      stableHash([g.marketSeed, g.year, id, "licence"].join("/")) % 100 <
        Math.min(75, 30 + (g.year - 2027) * 5))
  );
}
function score(home: Team, away: Team, r: RNG): Score {
  const edge = Math.tanh(
    (teamOverall(home) - teamOverall(away)) * 0.053 + 0.08,
  );
  const poisson = (rate: number) => {
    const limit = Math.exp(-rate);
    let x = 1,
      n = 0;
    while ((x *= r.next()) > limit) n++;
    return n;
  };
  const goals: [number, number] = [
    poisson(2.85 + 1.5 * edge),
    poisson(2.85 - 1.5 * edge),
  ];
  const ot = goals[0] === goals[1];
  if (ot) goals[r.next() < 0.5 + edge * 0.28 ? 0 : 1]++;
  return { goals, ot };
}
function tableGame(rows: PoolRow[], m: Match) {
  [m.home, m.away].forEach((id, i) => {
    const row = rows.find((x) => x.id === id)!;
    const gf = m.goals[i],
      ga = m.goals[1 - i];
    row.gf += gf;
    row.ga += ga;
    if (gf > ga) {
      row.w++;
      row.pts += m.ot ? 2 : 3;
    } else if (m.ot) row.pts++;
  });
}
function rankPool(rows: PoolRow[], games: Match[]) {
  // Head-to-head mini-table for clubs level on points.
  const direct = rows.map(({ id }) => ({ id, pts: 0, w: 0, gf: 0, ga: 0 }));
  const find = (id: string) => rows.find((t) => t.id === id)!;
  for (const m of games)
    if (find(m.home).pts === find(m.away).pts) tableGame(direct, m);
  const h = (row: PoolRow) => direct.find((t) => t.id === row.id)!;
  const diff = (t: PoolRow) => t.gf - t.ga;
  return rows.sort(
    (a, b) =>
      b.pts - a.pts ||
      h(b).pts - h(a).pts ||
      diff(h(b)) - diff(h(a)) ||
      h(b).gf - h(a).gf ||
      diff(b) - diff(a) ||
      b.gf - a.gf ||
      b.w - a.w ||
      a.id.localeCompare(b.id),
  );
}

// Run the partner competition over its own calendar and seeded bracket.
// The active league's real results are never re-simulated here.
function partnerSeason(teams: Team[], id: LeagueId, year: number, r: RNG) {
  const byId = new Map(teams.map((t) => [t.id, t]));
  for (const t of teams) t.record = emptyRecord();
  for (const f of leagueCalendar(id, teams, year)) {
    const pair = [byId.get(f.home)!, byId.get(f.away)!];
    const { goals, ot } = score(pair[0], pair[1], r);
    pair.forEach(({ record: s }, i) => {
      const gf = goals[i],
        ga = goals[1 - i];
      s.gp++;
      s.gf += gf;
      s.ga += ga;
      if (gf > ga) {
        s.w++;
        if (!ot) s.rw++;
        s.pts += ot ? 2 : 3;
      } else if (ot) {
        s.otl++;
        s.pts++;
      } else s.l++;
    });
  }
  const ranked = standings(teams);
  const bracket: Series[][] = [leagueFirstRound(id, ranked)];
  for (;;) {
    const fmt = seriesFormat(id, bracket.length - 1);
    for (const s of bracket.at(-1)!) {
      const a = byId.get(s.a)!,
        b = byId.get(s.b)!;
      for (let n = 0; !s.winner; n++) {
        const first =
          fmt === "points"
            ? n === 1
            : fmt === 2
              ? n !== 1
              : fmt === 3
                ? n % 2 === 0
                : [0, 1, 4, 6].includes(n);
        const { goals } = first ? score(a, b, r) : score(b, a, r);
        const i = goals[0] > goals[1] === first ? 0 : 1;
        s.wins[i]++;
        if (fmt === "points" && n === 1) {
          s.winner =
            s.wins[0] === s.wins[1]
              ? r.next() < 0.53
                ? s.a
                : s.b
              : s.wins[0]
                ? s.a
                : s.b;
        } else if (s.wins[i] === fmt) s.winner = i ? s.b : s.a;
      }
    }
    const next = leagueNextRound(id, ranked, bracket);
    if (!next) break;
    bracket.push(next);
  }
  return { ranked, final: bracket.at(-1)![0] };
}
export function promotionTeams(g: Game) {
  return new Map(
    [...g.teams, ...(g.pyramid?.other ?? [])].map((t) => [t.id, t]),
  );
}

// An active player signed from the partner league cannot also play against himself.
function reconcilePartner(g: Game, other: Team[]) {
  const known = knownPlayers(g);
  for (const t of other) {
    const farm = (t.farm = (t.farm ?? []).filter((p) => !known(p)));
    t.prospects = (t.prospects ?? []).filter((p) => !known(p));
    t.players = t.players.map((p, i) => {
      if (!known(p)) return p;
      const sub = farm.findIndex((q) => q.pos === p.pos);
      if (sub >= 0) return farm.splice(sub, 1)[0];
      const id = t.id + "-cover-" + g.year + "-" + i;
      const q = createPlayer(
        new RNG(stableHash(id)),
        id,
        p.pos,
        Math.max(46, p.ovr - 5),
      );
      q.number = p.number;
      q.identitySource = "generated";
      q.league = playingLeague(t.competition!);
      localCover(q,t.competition!,leagues[t.competition!].level);
      q.contractExpiryYear = g.year + q.years;
      return q;
    });
    autoLines(t);
  }
}
export function preparePromotion(g: Game) {
  const pair = pathway(g.competition);
  if (!pair || g.phase !== "offseason" || g.pyramid?.current?.year === g.year)
    return;
  const activeUpper = pair.upper === g.competition;
  const id = activeUpper ? pair.lower : pair.upper;
  const p = (g.pyramid ??= {
    ...pair,
    other: leagueTeams(id),
    history: [],
    outside: [],
  });
  if (!p.history.length) {
    const date = careerDate(g);
    for (const t of p.other)
      for (const q of [...t.players, ...(t.farm ?? [])])
        q.age = ageOnDate(q, date, q.age + g.year - 2026);
  }
  reconcilePartner(g, p.other);
  const seed = stableHash(
    [g.marketSeed ?? g.seed, pair.upper, g.year, "promotion"].join("/"),
  );
  const other = partnerSeason(p.other, id, g.year, new RNG(seed));
  const order = standings(g.teams);
  const final = g.bracket.at(-1)?.[0];
  const activeWinner =
    final?.winner ?? g.history.at(-1)?.champion ?? order[0].id;
  const upperOrder = (activeUpper ? order : other.ranked).map((t) => t.id);
  const lowerOrder = (activeUpper ? other.ranked : order).map((t) => t.id);
  const winner = activeUpper ? other.final.winner! : activeWinner;
  const f = activeUpper ? other.final : final;
  const runner = [f?.a, f?.b, ...lowerOrder].find((c) => c && c !== winner)!;
  const upperChampion = activeUpper ? activeWinner : other.final.winner!;
  p.current = {
    year: g.year,
    seed,
    upperOrder,
    lowerOrder,
    finalists: [winner, runner],
    upperChampion,
    games: [],
    up: [],
    down: [],
    outside: [],
  };
  advancePromotion(g);
}

export function advancePromotion(
  g: Game,
  mode: "pause" | "one" | "all" = "pause",
  live?: Score,
) {
  const p = g.pyramid,
    d = p?.current;
  if (!p || !d || d.year !== g.year || g.phase !== "offseason") return;
  if (
    live &&
    (!d.pending ||
      live.goals.length !== 2 ||
      live.goals[0] === live.goals[1] ||
      !live.goals.every((n) => Number.isInteger(n) && n >= 0))
  )
    throw Error("Invalid playoff score");
  const teams = promotionTeams(g);
  const { upperOrder: top, lowerOrder: low, finalists } = d;
  const last = top.at(-1)!,
    penultimate = top.at(-2)!,
    champ = finalists[0];
  let cursor = 0;
  d.pending = undefined;
  const play = (stage: Stage, home: string, away: string) => {
    const index = cursor++;
    if (d.games[index]) return d.games[index];
    const mine = home === g.user || away === g.user;
    if (mine && mode === "pause") {
      d.pending = { stage, home, away };
      return;
    }
    const result =
      mine && live
        ? live
        : score(
            teams.get(home)!,
            teams.get(away)!,
            new RNG(stableHash(d.seed + "/" + index)),
          );
    if (mine) {
      live = undefined;
      if (mode === "one") mode = "pause";
    }
    const game: Match = {
      stage,
      home,
      away,
      goals: [result.goals[0], result.goals[1]],
      ot: !!result.ot,
    };
    d.games.push(game);
    return game;
  };
  const series = (stage: Stage, a: string, b: string) => {
    let x = 0,
      y = 0;
    for (let i = 0; x < 4 && y < 4; i++) {
      const first = p.upper === "NL" ? i % 2 === 0 : [0, 1, 4, 6].includes(i);
      const m = first ? play(stage, a, b) : play(stage, b, a);
      if (!m) return;
      if (m.goals[0] > m.goals[1] === (m.home === a)) x++;
      else y++;
    }
    return x === 4 ? { winner: a, loser: b } : { winner: b, loser: a };
  };
  const replace = (id: string) => {
    d.up = [champ];
    d.down = [id];
  };
  if (p.upper === "LIIGA" && top.length === 17) {
    d.down = top.slice(14);
    const a = series("qualifier", low[4], low[7]);
    if (!a) return;
    const b = series("qualifier", low[5], low[6]);
    if (!b) return;
    const losers = [a.loser, b.loser].sort(
      (x, y) => low.indexOf(x) - low.indexOf(y),
    );
    const c = series("survival", losers[0], losers[1]);
    if (!c) return;
    d.outside = [c.loser, low[8]];
  } else if (p.upper === "SVK") {
    const ids = [penultimate, last, ...finalists];
    const rows = ids.map((id) => ({ id, w: 0, pts: 0, gf: 0, ga: 0 }));
    // Three rounds, reversed return legs, twice. Each club plays 6 home and 6 away.
    for (let block = 0; block < 4; block++)
      for (const [a, b] of [
        [0, 3],
        [1, 2],
        [2, 0],
        [3, 1],
        [0, 1],
        [2, 3],
      ]) {
        const m = play("group", ids[block % 2 ? b : a], ids[block % 2 ? a : b]);
        if (!m) {
          d.group = rankPool(rows, d.games);
          return;
        }
        tableGame(rows, m);
      }
    d.group = rankPool(rows, d.games);
    d.up = d.group
      .slice(0, 2)
      .map((t) => t.id)
      .filter((id) => low.includes(id));
    d.down = d.group
      .slice(2)
      .map((t) => t.id)
      .filter((id) => top.includes(id));
  } else if (!eligible(g, champ)) {
    if (
      p.upper === "NL" &&
      eligible(g, finalists[1]) &&
      !series("survival", penultimate, last)
    )
      return;
    d.unlicensed = champ;
  } else if (p.upper === "SHL" || p.upper === "NL") {
    const out = series("survival", penultimate, last);
    if (!out) return;
    if (p.upper === "SHL") replace(out.loser);
    else if (series("challenge", out.loser, champ)?.winner === champ)
      replace(out.loser);
  } else if (p.upper === "ELH") {
    if (series("challenge", last, champ)?.winner === champ) replace(last);
  } else replace(last);
}

export function nextDivision(p: Pyramid, id: string) {
  const d = p.current!;
  if (d.outside.includes(id)) return;
  if (d.up.includes(id)) return p.upper;
  if (d.down.includes(id)) return p.lower;
  return d.upperOrder.includes(id) ? p.upper : p.lower;
}

function refreshPartner(g: Game, team: Team) {
  team.record = emptyRecord();
  const r = new RNG(stableHash(team.id + "/" + g.year + "/partner"));
  for (const list of [team.players, team.farm ?? [], team.prospects ?? []]) {
    for (const [i, q] of list.entries()) {
      if (q.stats.gp > 0)
        q.history.push({
          year: g.year,
          ovr: q.ovr,
          stats: q.stats,
          ...(q.history.some((h) => h.year === g.year)
            ? { stage: "playoffs" as const }
            : {}),
        });
      q.age = ageOnDate(q, (g.year + 1) + "-09-15", q.age + 1);
      q.stats = emptyStats();
      q.injury = q.fatigue = q.performanceForm = 0;
      if (q.age >= 40 || (q.age >= 36 && r.next() < 0.14)) {
        delete q.releaseClause;
        (g.retired ??= []).push({ year: g.year + 1, player: q });
        const id =
          team.id + "-youth-" + g.year + "-" + q.id.slice(-5) + "-" + q.number;
        const sub = createPlayer(
          r,
          id,
          q.pos,
          Math.max(46, q.ovr - r.int(1, 5)),
        );
        sub.identitySource = "generated";
        sub.age = r.int(18, 23);
        sub.number = q.number;
        sub.nation = leagues[team.competition!].nation;
        sub.league = playingLeague(team.competition!);
        localCover(sub,team.competition!,leagues[team.competition!].level);
          sub.contractExpiryYear = g.year + 1 + sub.years;
        list[i] = sub;
      } else {
        if(q.extension && q.extension.start===g.year+1){
          q.years=q.extension.years;
          delete q.euroOpening;
          q.salary=q.extension.salary;
          q.firstPaidSeason=g.year+1;
          q.contractSource="generated";
          setClause(q,q.extension.releaseClause);
          delete q.extension;
        }else if(q.firstPaidSeason!==g.year+1){
          if(q.years>1)q.years--;
          else{
            q.years=r.int(1,3);
            q.contractSource="generated";
            setClause(q,aiReleaseClause(g,team,q,q.years,q.salary));
          }
        }
        q.contractExpiryYear = g.year + 1 + q.years;
        q.contractRemainingValue = roundMoney(q.salary * q.years);
      }
    }
  }
  autoLines(team);
}

// Do this on the rollover clone. A failed roster check cannot leave a half-swapped save.
export function moveDivisions(g: Game) {
  preparePromotion(g);
  const p = g.pyramid,
    d = p?.current;
  if (!p || !d) return;
  if (d.pending) advancePromotion(g, "all");
  const clubs = promotionTeams(g);
  const before = g.competition;
  if (d.outside.includes(g.user)) {
    // Two Finnish clubs leave the modelled divisions in the 2027 reform.
    const options = d.lowerOrder.filter((id) => !d.outside.includes(id));
    g.user = d.job && options.includes(d.job) ? d.job : options.at(-1)!;
    g.clubTenure = undefined;
    g.playerRequests = undefined;
    g.roleTrials = [];
    g.iceAgreements = [];
    g.freeAgentOffers = [];
    g.internationalOffers = [];
    g.developmentPlans = [];
    g.franchiseObjectives = undefined;
    g.managerEmployment = undefined;
  }
  const id = nextDivision(p, g.user)!;
  const order = [...d.upperOrder, ...d.lowerOrder];
  const roster = (league: LeagueId) => {
    const list = order.filter((c) => nextDivision(p, c) === league);
    return list.map((c) => {
      const t = clubs.get(c)!;
      divisionWages(t,league);
      t.competition = league;
      t.conference = t.division =
        league === "MESTIS" ? "Liiga II" : leagues[league].en;
      t.domesticGames = divisionGames(league, list.length);
      for (const player of [
        ...t.players,
        ...(t.farm ?? []),
        ...(t.prospects ?? []),
      ])
        player.league = playingLeague(league);
      return t;
    });
  };
  reconcilePartner(g, p.other);
  g.teams = roster(id);
  p.other = roster(id === p.upper ? p.lower : p.upper);
  g.competition = id;
  g.rules.cap = leagues[id].cap;
  for (const t of p.other) refreshPartner(g, t);
  calibrateLeague(p.other);
  const active = new Set(g.teams.map((t) => t.id));
  const signed = knownPlayers(g);
  g.internationalMarket = g.internationalMarket?.filter(
    (c) => (c.departedTo || !signed(c.player)) && c.league !== playingLeague(id),
  );
  g.freeAgentOffers = g.freeAgentOffers?.filter(
    (o) =>
      active.has(o.teamId) &&
      (!o.competingTeamId || active.has(o.competingTeamId)),
  );
  g.netBookings = [];
  g.matchPreparation = undefined;
  g.matchCoverage = undefined;
  const fans = g.fans;
  g.fans = undefined;
  g.teamNeeds = undefined;
  g.rivalries = undefined;
  ensureFranchiseWorld(g);
  for (const t of g.teams) if (fans?.[t.id]) g.fans![t.id] = fans[t.id];
  p.outside.push(...d.outside);
  p.history.unshift({
    year: g.year,
    up: d.up,
    down: d.down,
    outside: d.outside,
  });
  if (before !== id)
    g.news.unshift(
      g.user + " · " + leagues[before!].en + " → " + leagues[id].en,
    );
  if (id === p.lower) g.europe = undefined;
  p.current = undefined;
  // A promoted champion doesn't steal a CHL place from the top-flight champion.
  return [
    d.upperChampion,
    ...d.upperOrder.filter((c) => c !== d.upperChampion),
    ...d.up,
  ].filter((c) => active.has(c));
}

export function validDivisions(g: Game) {
  const p = g.pyramid,
    pair = pathway(g.competition);
  if (!p)
    return g.teams.every(
      (t) =>
        t.competition === g.competition &&
        worldClub(t.id)?.league === g.competition &&
        t.domesticGames === undefined,
    );
  if (
    !pair ||
    pair.upper !== p.upper ||
    pair.lower !== p.lower ||
    !Array.isArray(p.other) ||
    !Array.isArray(p.outside) ||
    !Array.isArray(p.history)
  )
    return false;
  if (
    p.history.some(
      (h, i) =>
        !h ||
        h.year !== g.year - 1 - i ||
        ![h.up, h.down, h.outside].every(
          (ids) =>
            Array.isArray(ids) &&
            ids.every((id) => {
              const league = worldClub(id)?.league;
              return league === p.upper || league === p.lower;
            }),
        ),
    )
  )
    return false;
  const reduced = p.upper === "LIIGA" && p.history.length > 0;
  const size = (id: LeagueId) =>
    reduced ? (id === p.upper ? 14 : 10) : leagues[id].clubs;
  const other = g.competition === p.upper ? p.lower : p.upper;
  if (
    p.outside.length !== (reduced ? 2 : 0) ||
    p.other.length !== size(other) ||
    g.teams.length !== size(g.competition!)
  )
    return false;
  const expected = new Set(
    worldClubs
      .filter((c) => c.league === p.upper || c.league === p.lower)
      .map((c) => c.id),
  );
  for (const [list, id] of [
    [g.teams, g.competition!],
    [p.other, other],
  ] as const) {
    for (const t of list) {
      if (
        !t ||
        !expected.delete(t.id) ||
        t.competition !== id ||
        !Array.isArray(t.players) ||
        !t.players.length ||
        (t.domesticGames !== undefined &&
          t.domesticGames !== divisionGames(id, list.length))
      )
        return false;
    }
  }
  if (!p.outside.every((c) => expected.delete(c)) || expected.size)
    return false;
  const d = p.current;
  if (!d) return true;
  if (
    g.phase !== "offseason" ||
    d.year !== g.year ||
    !Number.isInteger(d.seed) ||
    !Array.isArray(d.games) ||
    d.games.length > 24
  )
    return false;
  const teams = promotionTeams(g);
  for (const [list, id] of [
    [d.upperOrder, p.upper],
    [d.lowerOrder, p.lower],
  ] as const) {
    if (
      !Array.isArray(list) ||
      list.length !== size(id) ||
      new Set(list).size !== list.length ||
      list.some((c) => teams.get(c)?.competition !== id)
    )
      return false;
  }
  if (
    !Array.isArray(d.finalists) ||
    d.finalists.length !== 2 ||
    d.finalists.some((c) => !d.lowerOrder.includes(c)) ||
    !d.upperOrder.includes(d.upperChampion)
  )
    return false;
  const matchOK = (m: Fixture) =>
    m && teams.has(m.home) && teams.has(m.away) && m.home !== m.away;
  if (
    d.pending &&
    (!matchOK(d.pending) || ![d.pending.home, d.pending.away].includes(g.user))
  )
    return false;
  if (
    !d.games.every(
      (m) =>
        matchOK(m) &&
        Array.isArray(m.goals) &&
        m.goals.length === 2 &&
        m.goals[0] !== m.goals[1] &&
        m.goals.every((n) => Number.isInteger(n) && n >= 0) &&
        typeof m.ot === "boolean",
    )
  )
    return false;
  if (
    d.job !== undefined &&
    (!d.outside.includes(g.user) ||
      !d.lowerOrder.includes(d.job) ||
      d.outside.includes(d.job))
  )
    return false;
  // Rebuild movement from the saved games rather than accepting arbitrary moves.
  const check: Decision = {
    year: d.year,
    seed: d.seed,
    upperOrder: d.upperOrder,
    lowerOrder: d.lowerOrder,
    finalists: d.finalists,
    upperChampion: d.upperChampion,
    games: [],
    up: [],
    down: [],
    outside: [],
  };
  const replay = { ...g, pyramid: { ...p, current: check } };
  advancePromotion(replay);
  while (check.pending && check.games.length < d.games.length)
    advancePromotion(replay, "one", d.games[check.games.length]);
  return (
    [
      "games",
      "pending",
      "group",
      "up",
      "down",
      "outside",
      "unlicensed",
    ] as const
  ).every((k) => JSON.stringify(d[k]) === JSON.stringify(check[k]));
}
