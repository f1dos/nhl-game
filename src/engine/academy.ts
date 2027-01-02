import { entryIdentity } from "./prospectIndex";
import {openingNhlRecord} from "./nhlReserve";
import {localPlayerName} from "./names";
import { ageOnDate } from "./playerAge";
import {funds} from "./europePay";
import {localPay, roundMoney} from "./europePay";
import type { Game, Player, Team, Position } from "./types";
import { clubs, createPlayer } from "./database";
import { nationalName, seeded } from "./names";
import { RNG, clamp } from "./random";
import { homeNation } from "./registration";
import { leagues, playingLeague, ratingShift } from "./worldRules";
import { northCareer, developmentAge } from "./expandedRules";
import { setPlayerOverall } from "./ratings";
import { assignPotential } from "./potential";
import { recordContract } from "./contractLedger";
import { closedForSeason } from "./leagueMarket";
import { tx } from "./text";

export const levels = [16, 18, 20] as const;
export type Level = (typeof levels)[number];
export type Rights = { year: number; pick: number; nhl: string };
export type Selection = Rights & {
  club: string;
  playerId: string;
  name: string;
  pos: Position;
};
export type Junior = {
  id: string;
  name: string;
  nation: string;
  age: number;
  birthDate: string;
  pos: Position;
  level: Level;
  ovr: number;
  potential: number;
  gp: number;
  g: number;
  a: number;
  ga: number;
  sa: number;
  seniorGames?: number; // times dressed (including the unused backup)
  seniorAppearances?: number;
  seniorSeconds?: number;
  focus?: "skill" | "speed" | "defence";
  improved: number;
  nhlRights?: Rights;
};
type Table = { gp: number; w: number; pts: number; gf: number; ga: number };
export type School = {
  year: number;
  players: Junior[];
  table: Record<Level, Table>;
  last?: string[];
};
const reset = (): Table => ({ gp: 0, w: 0, pts: 0, gf: 0, ga: 0 });
const table = () => ({ 16: reset(), 18: reset(), 20: reset() });
const roster: Position[] = [
  "G",
  "D",
  "D",
  "D",
  "D",
  "LW",
  "C",
  "RW",
  "LW",
  "C",
  "RW",
  "C",
];
const band = (age: number): Level => (age < 16 ? 16 : age < 18 ? 18 : 20);
const r2 = (n: number) => String(n).padStart(2, "0");
// In these senior divisions many opening line-ups double as a development
// squad. A recruitment preference, never an age cap or a registration rule.
export const academyPath=(id?:string)=>id==="LAT2"||id==="DIV1"||id==="POL2"||id==="HUN2";
export function intake(
  t: Pick<Team, "id" | "competition" | "leagueRatingOffset">,
  year: number,
  age: number,
  seed: number,
) {
  const nation = homeNation(t);
  const league = t.competition!;
  const base = leagues[league].level - ratingShift(league);
  const shift = ratingShift(league,t.id);
  const pathway=academyPath(league);
  const senior=!northCareer(league)&&!developmentAge(league);
  // Keep the new class on the scale of its own league as a career evolves.
  // Bound the offset to avoid a feedback loop between prospects and veterans.
  // A league-wide rebase is not an increase in the talent pool. Correct
  // only part of the gap so that an entire stronger class does not retire
  // the established players together six years later.
  const adjustment=senior?clamp(Math.round(-(t.leagueRatingOffset??0)*.32),-1,pathway?3:2):0;
  const used = new Set<string>();
  return roster.map((pos, i): Junior => {
    const id = "school-" + t.id + "-" + (year - age) + "-" + i;
    const key = id + "-" + seed;
    const r = new RNG(seeded(key));
    const tail = r.int(0, 99);
    const potential = clamp(
      base + adjustment + r.int(-7, 6) + (tail === 99 ? 10 : tail > 92 ? 5 : 0),
      42,
      91,
    );
    // At 14 the usual 17–24 point gap put nearly the whole class at 32.
    // Scale the unlearned portion with the available range above that floor.
    const gap=(21-age)*2+r.int(3,10);
    const distance=senior?Math.min(gap,Math.round(gap*Math.min(1,(potential-32)/26))):gap;
    const ovr = clamp(potential - distance,32,70);
    return {
      id,
      name: localPlayerName(league,nation, key, used),
      nation,
      pos,
      age,
      birthDate: year - age + "-" + r2(r.int(1, 12)) + "-" + r2(r.int(1, 28)),
      level: band(age),
      ovr: ovr + shift,
      potential: potential + shift,
      gp: 0,
      g: 0,
      a: 0,
      ga: 0,
      sa: 0,
      improved: 0,
    };
  });
}
export function ensureSchools(g: Game) {
  if (!g.competition) return;
  for (const t of g.teams) {
    if (t.school) continue;
    t.school = {
      year: g.year,
      players: [14, 15, 16, 17, 18, 19].flatMap((a) =>
        intake(t, g.year, a, g.marketSeed ?? 0),
      ),
      table: table(),
    };
  }
}
export function validateSchools(g: Game) {
  if (!g.competition) return;
  if (g.europeanDraft !== undefined) {
    const used = new Set<string>(),
      players = new Set<string>();
    if (!Array.isArray(g.europeanDraft)) throw Error("Invalid European draft");
    for (const entry of g.europeanDraft) {
      const key = entry.year + "/" + entry.pick;
      if (
        used.has(key) ||
        players.has(entry.playerId) ||
        !Number.isInteger(entry.year) ||
        entry.year > g.year + 1 ||
        !Number.isInteger(entry.pick) ||
        entry.pick < 1 ||
        entry.pick > 224 ||
        !clubs.some((c) => c[0] === entry.nhl) ||
        !entry.name
      )
        throw Error("Invalid European draft pick");
      used.add(key);
      players.add(entry.playerId);
    }
  }
  const migrated = g.teams.every((t) => !t.school);
  ensureSchools(g);
  if (migrated)
    for (
      let round = 0;
      round < Math.min(g.round, (g.schedule.at(-1)?.round ?? 0) + 1);
      round++
    )
      youthRound({ ...g, round });
  const ids = new Set(
    g.teams.flatMap((t) => [...t.players, ...(t.farm ?? [])].map((p) => p.id)),
  );
  const num = (v: number) => Number.isInteger(v) && v >= 0;
  for (const t of g.teams) {
    const s = t.school!;
    if (
      s.year !== g.year ||
      !Array.isArray(s.players) ||
      s.players.length > 100 ||
      !levels.every((l) => {
        const x = s.table?.[l];
        return x && [x.gp, x.w, x.pts, x.gf, x.ga].every(num) && x.w <= x.gp;
      })
    )
      throw Error("Invalid youth team");
    for (const p of s.players) {
      if (
        ids.has(p.id) ||
        !p.id.startsWith("school-") ||
        !/^\d{4}-\d{2}-\d{2}$/.test(p.birthDate) ||
        !p.nation ||
        (p.seniorGames !== undefined && !num(p.seniorGames)) ||
        (p.seniorAppearances!==undefined&&(!num(p.seniorAppearances)||p.seniorAppearances>(p.seniorGames??0))) ||
        (p.seniorSeconds!==undefined&&(!num(p.seniorSeconds)||!Number.isSafeInteger(p.seniorSeconds))) ||
        !p.name ||
        !levels.includes(p.level) ||
        !roster.includes(p.pos) ||
        ![
          p.age,
          p.g,
          p.a,
          p.gp,
          p.sa,
          p.ga,
          p.ovr,
          p.potential,
          p.improved,
        ].every(num) ||
        // Cohorts stay together until graduation, even after a birthday.
        p.age < 13 ||
        p.age > p.level ||
        s.year - Number(p.birthDate.slice(0, 4)) < 14 ||
        s.year - Number(p.birthDate.slice(0, 4)) >= p.level ||
        p.ovr > p.potential ||
        p.potential > 99 ||
        (p.focus && !["skill", "speed", "defence"].includes(p.focus))
      )
        throw Error("Invalid youth player");
      ids.add(p.id);
    }
  }
}
const unit = (p: Junior) => (p.pos === "G" ? "G" : p.pos === "D" ? "D" : "F");
export function youthAction(
  g: Game,
  id: string,
  action: "up" | "skill" | "speed" | "defence" | "contract" | "normal",
) {
  const t = g.teams.find((x) => x.id === g.user)!;
  const s = t.school!,
    p = s.players.find((x) => x.id === id);
  if (!p || !g.competition) throw Error("Unknown junior");
  if (action === "contract") {
    if (
      p.age < 16 ||
      closedForSeason(g) ||
      g.phase !== "regular" ||
      (t.farm ?? []).length >= 50
    )
      throw Error(
        tx(
          g,
          "Нельзя зарегистрировать контракт",
          "Cannot register this contract",
        ),
      );
    const player = promote(t, p, g.year);
    s.players = s.players.filter((x) => x !== p);
    (t.farm ??= []).push(player);
    recordContract(g, t.id, player, "sign");
    g.news.unshift(
      p.name +
        " · " +
        tx(g, "Первый контракт, резерв", "First contract, reserves") +
        " · 3 × " + funds(player.salary,g),
    );
    return;
  }
  if (action === "up") {
    if (
      p.level === 20 ||
      p.age < p.level - 1 ||
      s.players.filter((x) => x.level === p.level && unit(x) === unit(p))
        .length <= { F: 12, D: 6, G: 1 }[unit(p)]
    )
      throw Error(
        tx(
          g,
          "Недостаточно игроков или слишком рано",
          "Insufficient depth or too young",
        ),
      );
    p.level = p.level === 16 ? 18 : 20;
    return;
  }
  if (action === "normal") delete p.focus;
  else {
    if (
      !p.focus &&
      s.players.filter((x) => x.focus).length >=
        3 + (g.operations?.levels.academy ?? 0)
    )
      throw Error(
        tx(
          g,
          "Все индивидуальные места заняты",
          "All individual coaching slots are in use",
        ),
      );
    p.focus = action;
  }
}
export const firstWage = (j: Junior,id:NonNullable<Team["competition"]>) =>
  localPay(id,j.ovr-leagues[id].level,j.age,.72);
export function promote(t: Team, j: Junior, year: number) {
  const p = createPlayer(new RNG(seeded(j.id)), j.id, j.pos, j.ovr);
  Object.assign(p, {
    name: j.name,
    nation: j.nation,
    trainedIn: j.nation,
    age: j.age,
    birthDate: j.birthDate,
    currentClub: t.id,
    league: playingLeague(t.competition!),
    identitySource: "generated",
    contractType: "international",
    contractSource: "generated",
    salary: firstWage(j,t.competition!),
    years: 3,
    firstPaidSeason: year,
    contractExpiryYear: year + 3,
    contractRemainingValue: roundMoney(firstWage(j,t.competition!) * 3),
    contractStatus: "UFA",
    nhlRights: j.nhlRights,
    draftOverall: j.nhlRights?.pick,
  });
  const used = new Set([...t.players, ...(t.farm ?? [])].map((x) => x.number));
  p.number =
    Array.from({ length: 99 }, (_, i) => ((i + p.number) % 99) + 1).find(
      (n) => !used.has(n),
    ) ?? p.number;
  if (j.focus) {
    const key =
      p.pos === "G"
        ? (
            {
              skill: "glove",
              speed: "reflexes",
              defence: "goaliePosition",
            } as const
          )[j.focus]
        : (
            {
              skill: "passing",
              speed: "skating",
              defence: "defensivePosition",
            } as const
          )[j.focus];
    p.attributes[key] = Math.min(99, p.attributes[key] + 5);
  }
  setPlayerOverall(p, j.ovr);
  p.trainingStartOverall = p.seasonOpeningOverall = p.ovr;
  assignPotential(p);
  p.potential = Math.max(p.ovr, j.potential);
  return p;
}
export function graduateSchool(g: Game, t: Team) {
  const s = t.school!;
  const pathway=academyPath(t.competition);
  const senior=!northCareer(t.competition)&&!developmentAge(t.competition);
  const list: string[] = [];
  while (s.year < g.year) {
    s.year++;
    for (const p of s.players) {
      p.age = ageOnDate(p, s.year + (g.competition === "NED" ? "-09-01" : "-09-15"));
      p.level = band(s.year - Number(p.birthDate.slice(0, 4)));
      // A call-up with no ice time earns no development credit. Weight
      // starts and shifts, and cap the benefit at one full-school workload.
      const seniorEquivalent=Math.min(p.seniorAppearances??0,
        Math.floor((p.seniorSeconds??0)/(60*(p.pos==="G"?40:10))));
      const appearances=p.gp+seniorEquivalent;
      const gain = Math.max(
        0,
        Math.min(
          p.potential - p.ovr,
          1 +
            Number(appearances >= 10) +
            Number(senior && appearances>=(pathway?12:16) && p.potential-p.ovr>=6 &&
              (pathway||p.age===17||seniorEquivalent>=5||p.pos==="G"&&p.age===18)) +
            Number(!!p.focus) +
            Number(p.gp >= 16 && p.g + p.a > p.gp * 0.7),
        ),
      );
      p.ovr += gain;
      p.improved = gain;
      p.seniorGames = p.seniorAppearances = p.seniorSeconds = 0;
      p.g = p.a = p.gp = p.ga = p.sa = 0;
    }
    const grads = s.players
      .filter((x) => s.year - Number(x.birthDate.slice(0, 4)) >= 20)
      .sort(
        (a, b) =>
          (Number(!!b.nhlRights) - Number(!!a.nhlRights)) * 100 +
          b.ovr +
          b.potential -
          a.ovr -
          a.potential,
      );
    if (s.year === g.year)
      for (const j of grads) {
        const p = promote(t, j, s.year);
        const keep=pathway && t.id!==g.user && list.length<4 &&
          j.ovr>=leagues[t.competition!].level-3 && (t.farm?.length??0)<24;
        if (list.length < 2 || keep || p.nhlRights) {
          (t.farm ??= []).push(p);
          recordContract(g, t.id, p, "sign");
          list.push(p.name);
        } else if (
          j === grads[2] ||
          j.potential >= leagues[g.competition!].level + 3
        ) {
          p.salary = p.years = p.contractRemainingValue = 0;
          delete p.firstPaidSeason;
          delete p.currentClub;
          delete p.contractExpiryYear;
          (g.freeAgents ??= []).push(p);
        }
      }
    s.players = [
      ...s.players.filter((x) => !grads.includes(x)),
      ...intake(t, s.year, 14, g.marketSeed ?? 0),
    ];
    s.table = table();
  }
  s.last = list;
  if (t.id === g.user && list.length)
    g.news.unshift(
      tx(g, "Выпускники академии", "Academy graduates") +
        " · " +
        list.join(", "),
    );
}
function squad(t: Team, l: Level, r: RNG, senior?:ReadonlySet<string>) {
  const team = t.school!,
    stat = team.table[l];
  const pool = team.players
    .filter((p) => p.level === l && !senior?.has(p.id))
    .map((p) => ({
      p,
      rank: p.ovr + r.int(0, 8) + (p.focus ? 3 : 0) - p.gp * 0.5,
    }))
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.p);
  const goalie = pool.find((x) => x.pos === "G");
  const skaters = [
    ...pool.filter((x) => x.pos === "D").slice(0, 6),
    ...pool.filter((x) => unit(x) === "F").slice(0, 12),
  ];
  const score =
    skaters.reduce((v, p) => v + p.ovr, 0) / 18 + (goalie?.ovr ?? 0) * 0.24;
  return { stat, goalie, skaters, score };
}
function game(
  a: ReturnType<typeof squad>,
  b: ReturnType<typeof squad>,
  r: RNG,
) {
  const goals = (diff: number) =>
    Array.from(
      { length: 26 },
      () => r.next() < clamp(0.115 + diff * 0.006, 0.035, 0.23),
    ).filter(Boolean).length;
  let x = goals(a.score - b.score),
    y = goals(b.score - a.score);
  const ot = x === y;
  if (ot) {
    if (r.next() < 0.5) x++;
    else y++;
  }
  const update = (s: typeof a, gf: number, ga: number) => {
    const { stat, skaters, goalie } = s;
    stat.gp++;
    stat.gf += gf;
    stat.ga += ga;
    if (gf > ga) stat.w++;
    stat.pts += gf > ga ? (ot ? 2 : 3) : Number(ot);
    if (goalie) {
      goalie.gp++;
      goalie.sa += r.int(21, 40);
      goalie.ga += ga;
    }
    for (const p of skaters) p.gp++;
    if (skaters.length < 3) return;
    for (let i = 0; i < gf; i++) {
      const scorer = r.pick(skaters);
      scorer.g++;
      const others = skaters.filter((p) => p !== scorer);
      const helper = r.pick(others);
      if (r.next() < 0.9) {
        helper.a++;
        if (r.next() < 0.64) r.pick(others.filter((x) => x !== helper)).a++;
      }
    }
  };
  update(a, x, y);
  update(b, y, x);
}
export function youthRound(g: Game, senior?:ReadonlySet<string>) {
  if (!g.competition) return;
  ensureSchools(g);
  const list: (Team | null)[] = g.teams
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));
  if (list.length % 2) list.push(null);
  const last = (g.schedule.at(-1)?.round ?? 0) + 1;
  const days = 2 * (list.length - 1);
  const firstDay=Math.floor((g.round * days) / last);
  for (
    let d = firstDay;
    d < Math.floor(((g.round + 1) * days) / last);
    d++
  ) {
    const r = new RNG(
      seeded("academy-" + g.year + "-" + d + "-" + g.marketSeed),
    );
    const rest = list.slice(1),
      off = d % rest.length;
    const round = [list[0], ...rest.slice(off), ...rest.slice(0, off)];
    for (let i = 0; i < round.length / 2; i++) {
      const a = round[i],
        b = round[round.length - 1 - i];
      if (!a || !b) continue;
      // Some lower leagues squeeze two junior dates into one senior round.
      const unavailable=d===firstDay?senior:undefined;
      for (const l of levels) game(squad(a,l,r,unavailable),squad(b,l,r,unavailable),r);
    }
  }
}
export function eligibleDOB(date: string, year: number) {
  return date >= year - 21 + "-01-01" && date <= year - 18 + "-09-15";
}
function dob(p: Junior | Player, year: number) {
  // September 15 is a screening boundary only. Never write a fake birth date to a player's profile.
  return (
    p.birthDate ||
    (("birthYear" in p && p.birthYear) || year - p.age) + "-09-15"
  );
}
function projectedPick(score:number){
  return 206-(score-64)*8;
}
export function projectedRound(score:number){
  return score<63?0:Math.ceil(clamp(Math.round(projectedPick(score)),1,224)/32);
}

export function draftWatch(g: Game) {
  const year = g.year + 1;
  return (g.competition==="PWHL"?[]:g.teams)
    .flatMap((t) => {
      const pool: (Player | Junior)[] = [
        ...t.players,
        ...(t.farm ?? []),
        ...(t.school?.players ?? []),
      ];
      return pool
        .filter(
          (p) =>
            !p.nhlRights && ("level" in p||(!openingNhlRecord(p)&&(entryIdentity(p)?.year??year)<=year)) &&
            !("draftOverall" in p && p.draftOverall) &&
            eligibleDOB(dob(p, g.year), year) &&
            (dob(p, g.year) > "2008-09-15" || (!("level" in p)&&entryIdentity(p)?.year===year) ||
              "level" in p ||
              p.identitySource === "generated"),
        )
        .map((p) => {
          const stats = "level" in p ? p :
            p.history.find(h=>h.year===g.year && h.stage!=="playoffs")?.stats ?? p.stats;
          const impact =
            p.pos === "G"
              ? stats.sa > 100
                ? clamp((0.1 - stats.ga / stats.sa) * 50, -2, 3)
                : 0
              : clamp(((stats.g + stats.a) / Math.max(stats.gp, 10)) * 3, 0, 4);
          const assessed =
            p.ovr * 0.42 +
            p.potential * 0.58 +
            impact -
            (year - 18 - Number(dob(p, g.year).slice(0, 4))) * 2 +
            ("level" in p ? 0 : 3);
          const entry="level" in p?undefined:entryIdentity(p);
          const score=entry?Math.max(assessed,91-3*entry.band+impact):assessed;
          const parent = "loan" in p && p.loan?.parent;
          const owner = parent && g.teams.find(club=>club.id===parent);
          return { p, t:owner||t, playingClub:t, score, stats, round:projectedRound(score) };
        });
    })
    .sort((a, b) => b.score - a.score);
}
export function europeanDraft(g: Game) {
  const year = g.year + 1;
  if (!g.competition || g.europeanDraft?.some((x) => x.year === year)) return;
  const r = new RNG(seeded(g.marketSeed + "-draft-" + year));
  const taken = new Set<number>();
  for (const { p, t, score } of draftWatch(g)) {
    if (score < 63 || taken.size >= Math.ceil(g.teams.length * 0.85)) break;
    if (r.next() > clamp((score - 60) / 13, 0.14, 0.95)) continue;
    let pick = clamp(
      Math.round(projectedPick(score) + r.int(-36, 36)),
      1,
      224,
    );
    while (taken.has(pick)) pick++;
    if (pick > 224) continue;
    taken.add(pick);
    const nhl = r.pick(clubs)[0];
    const rights = { year, pick, nhl };
    p.nhlRights = rights;
    if (!("level" in p)) p.draftOverall = pick;
    (g.europeanDraft ??= []).push({
      ...rights,
      club: t.id,
      name: p.name,
      playerId: p.id,
      pos: p.pos,
    });
    if (t.id === g.user)
      g.news.unshift(
        "NHL Draft · " +
          nhl +
          " #" +
          pick +
          " · " +
          p.name +
          " · " +
          tx(g, "Контракт остаётся в силе", "Club contract remains in force"),
      );
  }
}
