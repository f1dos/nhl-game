import { promote } from "./academy";
import registrations from "../data/europe-registration-2026-27.json";
import type { Game, Player, Team } from "./types";
import { leagues, type LeagueId } from "./worldRules";
import { tx } from "./text";
import { normalizeNation } from "./names";
import { ensureSpecialTeams } from "./tactics";

export interface Limits {
  match?: number;
  domesticSkaters?: number;
  season?: number;
  registered?: number;
  goalies?: number;
  local?: number;
  youth?: number;
  basis: "national" | "trained" | "points" | "open";
  evidence: "league" | "template" | "unconfirmed";
}
// Day limits and numbers of licences consumed during a year are different.
const cap = (match: number, other: Partial<Limits> = {}): Limits => ({
  match,
  basis: "national",
  evidence: "league",
  ...other,
});
const template = (n: number, other: Partial<Limits> = {}) =>
  cap(n, { evidence: "template", ...other });
const noCap: Limits = { basis: "open", evidence: "unconfirmed" };
const rules: Record<LeagueId, Limits> = {
  AHL:noCap,
  ECHL:noCap,
  LNAH:noCap,
  PWHL:noCap,
  QMJHL:cap(3),
  OHL:cap(3),
  WHL:cap(3),
  NCAA:noCap,
  USHL:noCap,
  NOR:template(6,{basis:"trained"}),
  NOR2:noCap,
  ERSTE:template(8,{youth:3}),
  HUN:noCap,
  HUN2:noCap,
  ROU:noCap,
  BELR:noCap,
  BLR2:noCap,
  FRA:template(10,{basis:"trained",goalies:1,local:10}),
  FRA2:template(10,{basis:"trained",goalies:1,local:10}),
  KAZ:template(5),
  KAZ2:noCap,
  POL:cap(10,{local:10,goalies:1}),
  POL2:noCap,
  HET:noCap,
  HTV:noCap,
  OBER:template(3),
  OHLV:cap(7),
  LAT2:cap(5),
  KHL: cap(5, { goalies: 1 }),
  VHL: cap(5, { registered: 5, goalies: 0 }),
  SHL: noCap,
  HA: noCap,
  LIIGA: noCap,
  MESTIS: noCap,
  ELH: { basis: "national", evidence: "league" },
  MAXA: cap(6, { basis: "trained" }),
  NL: cap(6, { season: 10, basis: "trained" }),
  SL: template(2, { basis: "trained" }),
  DEL: template(9, { season: 11 }),
  DEL2: template(4, { season: 6 }),
  ICE: cap(10, { youth: 2 }),
  ALPS: cap(16, { basis: "points", youth: 4 }),
  SVK: template(6, { goalies: 1 }),
  SHL2: template(4, { goalies: 0 }),
  EIHL: cap(15, { registered: 18, season: 20, basis: "trained" }),
  NIHL: template(4, { basis: "trained" }),
  METAL: cap(9),
  DIV1: noCap,
  NED: template(4, { basis: "trained" }),
  NED2: noCap,
};
type Club = Pick<Team, "id" | "competition">;
const foreignBase: Record<string, string> = {
  COB:"ROU",GYE:"ROU",HAA:"ROU",SCC:"ROU",
  ENE:"LTU",PAN:"EST",HOC:"LTU",KYI:"UKR",
  BAR: "KAZ",
  DMN: "BLR",
  DRG: "CHN",
  HCB: "ITA",
  HCP: "ITA",
  MHC: "ITA",
  FTC: "HUN",
  AVS: "HUN",
  OLL: "SLO",
  ASI: "ITA",
  GHE: "ITA",
  MER: "ITA",
  UNT: "ITA",
  RIT: "ITA",
  SGC: "ITA",
  WIP: "ITA",
  JES: "SLO",
  SIS: "CRO",
};
export function homeNation(t: Club) {
  if (!t.competition) return "CAN";
  const id = t.competition;
  if(t.id==="HC2"&&t.competition==="OBER")return "AUT";
  if(t.id==="TI1"&&t.competition==="OBER")return "NED";
  if(t.id==="MA3"&&t.competition==="HTV")return "FIN";
  if (["KHL", "ICE", "ALPS","ERSTE","OHLV"].includes(id) && foreignBase[t.id])
    return foreignBase[t.id];
  return leagues[id].nation;
}
export function limits(t: Club, year: number): Limits {
  if (!t.competition) return noCap;
  if (t.competition === "POL2") {
    // PZHL §7 counts skaters and goalkeepers separately. Rounding is
    // to the nearest player, including the 10.45 -> 10 case for 19 skaters.
    const domesticSkaters = [55,60,65,70,80][Math.min(4,Math.max(0,year-2026))];
    const goalies = year===2026?1:0;
    return cap(18-Math.round(18*domesticSkaters/100)+goalies,{domesticSkaters,goalies});
  }
  if (t.competition === "KHL" && homeNation(t) !== "RUS")
    return { local: 10, basis: "national", evidence: "league" };
  if (t.competition === "METAL" && year >= 2027) return cap(8);
  return rules[t.competition];
}
type Licensed = Pick<
  Player,
  | "id"
  | "nation"
  | "age"
  | "birthYear"
  | "birthDate"
  | "trainedIn"
  | "secondNation"
>;
export function isImport(t: Club, p: Licensed) {
  const home = homeNation(t);
  const nationality = normalizeNation(p.nation, home);
  if(t.competition==="OHLV"||t.competition==="LAT2")
    return ![nationality,normalizeNation(p.secondNation,"")].some(n=>["LAT","LTU","EST","UKR"].includes(n));
  if(["OHL","WHL","QMJHL"].includes(t.competition??""))
    return ![nationality,p.secondNation].some(n=>n==="CAN"||n==="USA");
  if (
    (t.competition === "NL" || t.competition === "SL" || t.competition==="NOR") &&
    (nationality === home || p.secondNation === home)
  )
    return false;
  if (p.trainedIn && t.competition && rules[t.competition].basis === "trained")
    return p.trainedIn !== home;
  if (nationality === home || p.secondNation === home) return false;
  if (t.competition === "KHL" && home !== "RUS")
    return nationality !== "RUS" && p.secondNation !== "RUS";
  if (
    (t.competition === "KHL" || t.competition === "VHL") &&
    [nationality, p.secondNation].some(
      (x) => x && ["KAZ", "BLR", "RUS", "ARM", "KGZ"].includes(x),
    )
  )
    return false;
  return true;
}
const age = (p: Licensed, y: number) =>
  p.birthDate && /^\d{4}-/.test(p.birthDate)
    ? y - Number(p.birthDate.slice(0, 4))
    : p.birthYear
      ? y - p.birthYear
      : p.age;
export function slotCost(t: Club, p: Licensed, year: number) {
  if (!isImport(t, p)) return 0;
  if (t.competition !== "ALPS") return 1;
  return age(p, year) < 20 ? 1 : age(p, year) < 22 ? 2 : 4;
}
export function licenceBlock(
  g: Game,
  t: Team,
  p: Player,
  leaving: Player[] = [],
) {
  if (!t.competition) return "";
  const r = limits(t, g.year);
  const keep = t.players.filter((x) => !leaving.includes(x) && x.id !== p.id);
  if (!isImport(t, p)) return "";
  if (r.goalies === 0 && p.pos === "G")
    return tx(g, "Вратарь должен быть местным", "Domestic goalie required");
  if (
    r.registered &&
    keep.filter(
      (x) =>
        isImport(t, x) &&
        !(t.competition === "EIHL" && x.injuryStatus && x.injury > 0),
    ).length >= r.registered
  )
    return tx(
      g,
      "Лимит зарегистрированных легионеров исчерпан",
      "Import registration limit reached",
    );
  const ids = t.importLog?.year === g.year ? t.importLog.ids : [];
  if (
    g.phase !== "offseason" &&
    r.season &&
    !ids.includes(p.id) &&
    ids.length >= r.season
  )
    return tx(
      g,
      "На этот сезон нет свободных лицензий",
      "No new import licences left this season",
    );
  return "";
}
const unit = (p: Player) => (p.pos === "G" ? "G" : p.pos === "D" ? "D" : "F");
export function sheetFor(t: Team, y: number) {
  const rule = limits(t, y),
    last = t.importLog?.year === y ? t.importLog.ids : [];
  const starters = new Set([...t.lines.flat(), ...t.defense.flat(), t.goalie]);
  const score = (p: Player) =>
    (p.injury > 0 ? -500 : 0) +
    (starters.has(p.id) ? 100 : 0) +
    (p.id === t.goalie ? 80 : 0) +
    p.ovr;
  const byRank = (a: Player, b: Player) => score(b) - score(a);
  const sorted = t.players.slice().sort(byRank);
  const original = sorted.filter((p) => starters.has(p.id));
  const second = sorted.find((p) => p.pos === "G" && !starters.has(p.id));
  if (second) original.push(second);
  const cost = (p: Player) => slotCost(t, p, y);
  const selected = original.slice(),
    excluded = new Set<string>();
  const pool = [...sorted, ...(t.farm ?? []).slice().sort(byRank)];
  const swap = (out: Player, candidates: Player[], junior = false) => {
    let cover = candidates.find(
      (p) =>
        !p.injury &&
        unit(p) === unit(out) &&
        !selected.includes(p) &&
        !excluded.has(p.id),
    );
    if (!cover && junior && t.school) {
      const u = t.school.players
        .filter(
          (j) =>
            j.age >= 16 &&
            unit(out) === (j.pos === "G" ? "G" : j.pos === "D" ? "D" : "F") &&
            !selected.some((p) => p.id === j.id) &&
            !excluded.has(j.id),
        )
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (u) {
        cover = promote(t, u, y);
        cover.number =
          Array.from({ length: 99 }, (_, i) => i + 1).find(
            (n) => !selected.some((p) => p.number === n),
          ) ?? cover.number;
      }
    }
    if (!cover) return false;
    selected[selected.indexOf(out)] = cover;
    excluded.add(out.id);
    return true;
  };
  for (const p of original) if (p.injury) swap(p, pool, true);
  const locals = pool.filter((p) => !isImport(t, p));
  const imports = () =>
    selected.filter((p) => isImport(t, p)).sort((a, b) => score(a) - score(b));
  if (rule.goalies !== undefined) {
    const goalies = imports().filter((p) => p.pos === "G");
    for (const p of goalies.slice(
      0,
      Math.max(0, goalies.length - rule.goalies),
    ))
      swap(p, locals, true);
  }
  if (rule.season) {
    const fresh = imports().filter((p) => !last.includes(p.id));
    for (const p of fresh.slice(
      0,
      Math.max(0, fresh.length + last.length - rule.season),
    ))
      swap(
        p,
        pool.filter((q) => !cost(q) || last.includes(q.id)),
        true,
      );
  }
  const fieldExcess = () => {
    if(!rule.domesticSkaters)return 0;
    const field = selected.filter(p=>p.pos!=="G");
    return Math.max(0, Math.round(field.length*rule.domesticSkaters/100)-field.filter(p=>!isImport(t,p)).length);
  };
  if(rule.domesticSkaters){
    for(const p of imports().filter(p=>p.pos!=="G")){
      if(!fieldExcess())break;
      swap(p,locals,true);
    }
  }
  const used = () => selected.reduce((sum, p) => sum + cost(p), 0);
  if (rule.match !== undefined) {
    for (const p of imports()) {
      if (used() <= rule.match) break;
      swap(p, locals) ||
        swap(
          p,
          pool.filter(
            (q) =>
              cost(q) < cost(p) &&
              (!rule.season || !cost(q) || last.includes(q.id)),
          ),
          true,
        );
    }
  }
  // The game dresses 18 skaters and two goalies. In ICE two extra places
  // in the real 22-man squad are reserved for U24s. Prioritize eligible youth.
  if (rule.youth) {
    const upper = t.competition === "ALPS" ? 22 : 24;
    for (const [limit, count] of upper === 22
      ? [
          [20, 1],
          [22, rule.youth],
        ]
      : t.competition==="ERSTE"?[[21,1],[24,rule.youth]]:[[24, rule.youth]]) {
      const localYoung = (p: Player) => (t.competition!=="ERSTE"||p.pos!=="G")&&!cost(p) && age(p, y) < limit;
      for (const p of selected.slice().sort((a, b) => score(a) - score(b))) {
        if (selected.filter(localYoung).length >= count) break;
        if (!localYoung(p)&&(t.competition!=="ERSTE"||p.pos!=="G")) swap(p, locals.filter(localYoung), true);
      }
    }
  }
  const newIDs = selected.filter((p) => isImport(t, p) && !last.includes(p.id));
  const goalieCount = selected.filter(
    (p) => p.pos === "G" && isImport(t, p),
  ).length;
  const excess =
    fieldExcess()>0 ||
    used() > (rule.match ?? Infinity) ||
    goalieCount > (rule.goalies ?? Infinity) ||
    last.length + newIDs.length > (rule.season ?? Infinity);
  return {
    rule,
    original,
    selected,
    used: used(),
    last,
    newIDs,
    excluded,
    excess,
  };
}
export function eligibleLineup(t: Team, year: number) {
  if (!t.competition || limits(t, year).basis === "open") return t;
  const s = sheetFor(t, year);
  // A depleted team plays short. Empty positions reuse a legal substitute
  // from another unit; the engines select unique skaters on every shift.
  const allowed = s.selected.slice();
  if (s.excess) {
    if(s.rule.domesticSkaters){
      const domestic=allowed.filter(p=>p.pos!=="G"&&!isImport(t,p)).length;
      const toBench=allowed.filter(p=>p.pos!=="G"&&isImport(t,p)).reverse();
      while(toBench.length && Math.round((domestic+toBench.length)*s.rule.domesticSkaters/100)>domestic){
        allowed.splice(allowed.indexOf(toBench.shift()!),1);
      }
    }
    let used = 0,
      goalies = 0,
      licences = s.last.length;
    for (const p of allowed.slice()) {
      const n = slotCost(t, p, year);
      if (!n) continue;
      if (
        used + n > (s.rule.match ?? Infinity) ||
        (p.pos === "G" && goalies >= (s.rule.goalies ?? Infinity)) ||
        (!s.last.includes(p.id) && licences >= (s.rule.season ?? Infinity))
      ) {
        allowed.splice(allowed.indexOf(p), 1);
        continue;
      }
      used += n;
      if (p.pos === "G") goalies++;
      if (!s.last.includes(p.id)) licences++;
    }
  }
  const ids = new Set(allowed.map((p) => p.id));
  const replace = (id: string) => {
    const index = s.original.findIndex((p) => p.id === id);
    return index < 0 ? id : s.selected[index].id;
  };
  const map = (row: string[]) => row.map(replace).filter((id) => ids.has(id));
  const lineup = {
    ...t,
    players: allowed,
    lines: t.lines.map(map),
    defense: t.defense.map(map),
    goalie: allowed.find((p) => p.pos === "G" && !p.injury)?.id ?? t.goalie,
    matchSelection: true,
  };
  if (t.specialTeams) {
    lineup.specialTeams = structuredClone(t.specialTeams);
    const units = lineup.specialTeams;
    for (const squad of Object.values(units)) {
      const mapped = map(squad.players);
      if (
        mapped.length !== squad.players.length ||
        new Set(mapped).size !== mapped.length
      ) {
        delete lineup.specialTeams;
        break;
      }
      squad.players = mapped;
    }
  }
  ensureSpecialTeams(lineup);
  return lineup;
}
export function recordLicences(t: Team, year: number, players: Player[]) {
  if (t.school)
    for (const p of players) {
      if (!p.id.startsWith("school-")) continue;
      const junior = t.school.players.find((x) => x.id === p.id);
      if (junior) junior.seniorGames = (junior.seniorGames ?? 0) + 1;
    }
  if (!t.competition || !limits(t, year).season) return;
  if (t.importLog?.year !== year) t.importLog = { year, ids: [] };
  for (const p of players)
    if (isImport(t, p) && !t.importLog.ids.includes(p.id))
      t.importLog.ids.push(p.id);
}

export function localBlock(
  g: Game,
  t: Team,
  out: Player[],
  incoming: Player[],
) {
  const min = limits(t, g.year).local;
  if (!min) return "";
  const count = (ps: Player[]) =>
    ps.filter((p) => !isImport(t, p) && !p.loan).length;
  if (
    count([...t.players.filter((p) => !out.includes(p)), ...incoming]) <
    Math.min(min, count(t.players))
  )
    return (
      tx(g, "Не хватает местных игроков", "Too few domestic players") +
      " · " +
      min
    );
  return "";
}

const bio = registrations as Record<string, (string | number)[]>;
export function rosterIdentity(id: string, name: string) {
  const row = bio[id.replace(/^draft-\d{4}-/, "")];
  if (!row || row[0] !== name) return;
  return {
    nation: String(row[1]),
    secondNation: row[2] ? String(row[2]) : undefined,
    year: Number(row[3]) || undefined,
  };
}
export function identify(p: Player, year: number) {
  const row = rosterIdentity(p.id, p.name);
  if (!row) return;
  if (p.estimatedNation) {
    p.nation = row.nation;
    delete p.estimatedNation;
  }
  p.secondNation ??= row.secondNation;
  if (row.year && !p.birthDate) {
    p.birthYear = row.year;
    if (p.estimatedAge) p.age = year - row.year;
  }
}

// Count senior registrations separately from game-sheet imports.
export function netChange(
  g: Game,
  t: Team,
  out: Player[],
  incoming: Player[],
  date = g.calendar?.date,
) {
  if (
    !date ||
    !["METAL", "DIV1"].includes(t.competition ?? "") ||
    g.phase !== "regular" ||
    date < g.year + "-10-01" ||
    date > g.year + 1 + "-01-31"
  )
    return 0;
  const adults = (list: Player[]) => list.filter((p) => p.age > 20).length;
  return adults(incoming) - adults(out);
}
export function netBlock(
  g: Game,
  t: Team,
  out: Player[],
  incoming: Player[],
  date = g.calendar?.date,
) {
  const net = t.movement?.year === g.year ? t.movement.net : 0;
  const delta = netChange(g, t, out, incoming, date);
  return delta > 0 && net + delta > 5
    ? tx(
        g,
        "Исчерпан лимит переходов игроков старше 20 лет",
        "Net intake limit for players over 20 reached",
      )
    : "";
}
export function noteMove(
  g: Game,
  t: Team,
  out: Player[],
  incoming: Player[],
  date = g.calendar?.date,
) {
  const delta = netChange(g, t, out, incoming, date);
  if (!delta) return;
  if (t.movement?.year !== g.year) t.movement = { year: g.year, net: 0 };
  t.movement.net += delta;
}
export function movementBlock(
  g: Game,
  t: Team,
  p: Player,
  leaving: Player[] = [],
  date = g.calendar?.date,
) {
  if (!t.competition || g.phase !== "regular") return "";
  if (
    t.competition === "NL" &&
    date &&
    date > g.year + 1 + "-02-01" &&
    !isImport(t, p)
  )
    return tx(
      g,
      "Регистрация местных игроков завершилась 1 февраля",
      "Swiss registration closed on February 1",
    );
  if (
    ["NL", "SL"].includes(t.competition) &&
    g.transactions?.some(
      (x) =>
        x.year === g.year && x.kind === "trade" && x.playerIds?.includes(p.id),
    )
  )
    return tx(
      g,
      "Уже был переход в этом сезоне",
      "One domestic transfer per season",
    );
  return netBlock(g, t, leaving, [p], date);
}
export function groupBlock(
  g: Game,
  t: Team,
  out: Player[],
  incoming: Player[],
) {
  const cap = limits(t, g.year).registered;
  const total = [...t.players.filter((p) => !out.includes(p)), ...incoming];
  if (
    cap &&
    total.filter(
      (p) =>
        isImport(t, p) &&
        !(t.competition === "EIHL" && p.injuryStatus && p.injury > 0),
    ).length > cap
  )
    return tx(g, "Превышен лимит заявки", "Registration limit exceeded");
  return netBlock(g, t, out, incoming) || localBlock(g, t, out, incoming);
}
