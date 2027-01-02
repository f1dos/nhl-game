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
  FRA:cap(10,{basis:"trained",goalies:1,local:10}),
  FRA2:cap(7,{basis:"trained",goalies:1,local:13}),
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
  MAXA: cap(3, { basis: "trained" }),
  NL: cap(6, { season: 10, basis: "trained" }),
  SL: cap(2, { basis: "trained" }),
  DEL: template(9, { season: 11, youth:2 }),
  DEL2: template(4, { season: 6, youth:1 }),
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
  if(t.competition==="OBER")return template(3,{youth:year>=2027?8:7});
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
// The overall roster counts registrations, including players who have since
// left. The match sheet has its own import limit. Affiliated players come
// from the farm/school in this simulation, not from ordinary transfer deals.
export function seasonPlaces(t:Team){
  return t.competition==="ICE"?26:t.competition==="EIHL"?25:undefined;
}
const ageInAugust=(p:Player,y:number)=>age(p,y)-Number(!!p.birthDate&&p.birthDate.slice(5)>"08-01");
const onRecord=(t:Team,y:number)=>t.registrations?.year===y?t.registrations:undefined;
function countsAsSenior(t:Team,y:number,p:Player,affiliate:boolean){
  if(isImport(t,p))return true;
  const games=onRecord(t,y)?.guests[p.id]??0;
  if(t.competition==="ICE")return age(p,y)>=24&&(!affiliate||games>=5);
  const a=ageInAugust(p,y);
  return !affiliate||a>=25||(a>=20&&games>=20);
}
export function annualRoster(t:Team,y:number){
  const max=seasonPlaces(t);
  const ids=new Set(onRecord(t,y)?.ids);
  if(max!==undefined){
    const first=new Set([...t.lines.flat(),...t.defense.flat(),t.goalie]);
    const priority=(p:Player)=>Number(first.has(p.id))*200+Number(p.pos==="G")*100+p.ovr;
    for(const p of [...t.players].sort((a,b)=>priority(b)-priority(a))){
      if(ids.size>=max)break;
      if(countsAsSenior(t,y,p,false))ids.add(p.id);
    }
  }
  return ids;
}
function seasonBlock(g:Game,t:Team,players:Player[]){
  const max=seasonPlaces(t);
  if(!max||g.phase==="offseason"||!players.length)return "";
  const ids=annualRoster(t,g.year);
  for(const p of players)if(countsAsSenior(t,g.year,p,false))ids.add(p.id);
  if(ids.size>max)return tx(g,"Исчерпаны места в сезонной заявке","Season roster is full")+" · "+max;
  if(t.competition==="EIHL"){
    const imports=new Set(t.importLog?.year===g.year?t.importLog.ids:[]);
    for(const p of [...t.players,...players])if(isImport(t,p))imports.add(p.id);
    if(imports.size>20)return tx(g,"Лимит легионеров за сезон","Season import limit")+" · 20";
  }
  return "";
}
export function importOnReserve(t:Team,p:Player){
  return t.competition==="EIHL"&&p.injury>0&&p.injuryStatus==="LTIR";
}
// French AS §8.3, rows for 11–21 (Magnus) and 11–20 (D1).
export function frenchMinimum(t:Club,size:number){
  const rows=t.competition==="FRA2"?[8,8,9,10,10,11,12,12,13,13]:
    t.competition==="FRA"?[6,6,7,7,8,8,9,9,10,10,11]:undefined;
  return rows?rows[Math.max(0,Math.min(rows.length-1,size-11))]:0;
}
function youthCriteria(t:Team,y:number,rule:Limits){
  const u=(n:number)=>(p:Player)=>!isImport(t,p)&&age(p,y)<n;
  const field=(n:number)=>(p:Player)=>p.pos!=="G"&&u(n)(p);
  const count=rule.youth??0;
  if(!count)return [];
  // 16 unrestricted skaters in DEL. One of the development places may
  // be held by a returning U24 who was eligible here all last season.
  const returning=t.delYouth?.year===y?t.delYouth.retained:[];
  const del=(p:Player)=>field(23)(p)||(field(24)(p)&&returning.includes(p.id));
  const tests:[number,(p:Player)=>boolean][] =
    t.competition==="DEL"?[[1,field(23)],[2,del]]:
    t.competition==="DEL2"?[[1,field(21)]]:
    t.competition==="OBER"?[[count,u(23)]]:
    t.competition==="ERSTE"?[[1,field(21)],[count,field(24)]]:
    t.competition==="ALPS"?[[1,u(20)],[count,u(22)]]:[[count,u(24)]];
  return tests;
}
export function licenceBlock(
  g: Game,
  t: Team,
  p: Player,
  leaving: Player[] = [],
) {
  if (!t.competition) return "";
  const reason=seasonBlock(g,t,[p]);
  if(reason)return reason;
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
        !importOnReserve(t,x),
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
export function sheetFor(t: Team, y: number, swissDuel=false) {
  const ordinary=limits(t,y);
  let rule = swissDuel&&(t.competition==="NL"||t.competition==="SL")?{...ordinary,match:4}:ordinary;
  const last = t.importLog?.year === y ? t.importLog.ids : [];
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
  const max=seasonPlaces(t),licensed=annualRoster(t,y);
  const senior=new Set(t.players.map(p=>p.id));
  const fits=(p:Player)=>!max||licensed.has(p.id)||!countsAsSenior(t,y,p,!senior.has(p.id))||
    new Set([...licensed,...selected.filter(q=>q!==p&&!senior.has(q.id)&&countsAsSenior(t,y,q,true)).map(q=>q.id),p.id]).size<=max;
  const swap = (out: Player, candidates: Player[], junior = false,accept:(p:Player)=>boolean=()=>true) => {
    let cover = candidates.find(
      (p) =>
        !p.injury &&
        unit(p) === unit(out) &&
        !selected.includes(p) &&
        !excluded.has(p.id)&&fits(p)&&accept(p),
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
        .sort((a, b) => b.ovr - a.ovr)
        .find(j=>{
          const candidate=promote(t,j,y);
          return !isImport(t,candidate)&&fits(candidate)&&accept(candidate);
        });
      if (u) {
        cover = promote(t,u,y);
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
  for (const p of original) if (p.injury||!fits(p)) swap(p, pool, true);
  const minTrained=frenchMinimum(t,selected.length);
  if(minTrained)rule={...rule,match:Math.max(0,selected.length-minTrained)};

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
  const skaterLimit=t.competition==="EIHL"&&!t.players.some(p=>p.pos==="G"&&!isImport(t,p)&&licensed.has(p.id))?13:Infinity;
  if(Number.isFinite(skaterLimit)){
    const foreign=imports().filter(p=>p.pos!=="G");
    for(const p of foreign.slice(0,Math.max(0,foreign.length-skaterLimit)))swap(p,locals,true);
  }
  // In the Oberliga the limit applies to senior/import players. An
  // already shortened team does not have to replace an extra skater.
  if(t.competition==="OBER")rule={...rule,youth:Math.max(0,selected.length-(y>=2027?12:13))};
  const criteria=youthCriteria(t,y,rule);
  for (const [count,localYoung] of criteria) {
    for (const p of selected.slice().sort((a, b) => score(a) - score(b))) {
      if (selected.filter(localYoung).length >= count) break;
      if (!localYoung(p)&&(!["DEL","DEL2","ERSTE"].includes(t.competition??"")||p.pos!=="G"))
        swap(p,locals.filter(localYoung),true,localYoung);
    }
  }
  const newIDs = selected.filter((p) => isImport(t, p) && !last.includes(p.id));
  const goalieCount = selected.filter(
    (p) => p.pos === "G" && isImport(t, p),
  ).length;
  const excess =
    (Number.isFinite(skaterLimit)&&imports().filter(p=>p.pos!=="G").length>skaterLimit)||
    selected.some(p=>p.injury||!fits(p))||
    criteria.some(([n,test])=>selected.filter(test).length<n)||
    fieldExcess()>0 ||
    used() > (rule.match ?? Infinity) ||
    goalieCount > (rule.goalies ?? Infinity) ||
    last.length + newIDs.length > (rule.season ?? Infinity);
  return {
    rule,
    original,
    selected,
    skaterLimit,
    unavailable:selected.filter(p=>p.injury||!fits(p)),
    used: used(),
    last,
    newIDs,
    excluded,
    excess,
  };
}
export function eligibleLineup(t: Team, year: number, swissDuel=false) {
  if (!t.competition || limits(t, year).basis === "open") return t;
  const s = sheetFor(t, year,swissDuel);
  // A depleted team plays short. Empty positions reuse a legal substitute
  // from another unit; the engines select unique skaters on every shift.
  const allowed = s.selected.filter(p=>!s.unavailable.includes(p));
  if (s.excess) {
    if(Number.isFinite(s.skaterLimit)){
      const field=allowed.filter(p=>p.pos!=="G"&&isImport(t,p)).sort((a,b)=>b.ovr-a.ovr);
      for (const p of field.slice(s.skaterLimit))allowed.splice(allowed.indexOf(p),1);
    }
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
  // Do not fill a reserved development slot with a veteran when no
  // eligible junior exists. A club may play with fewer skaters.
  if(t.competition==="OBER"){
    const veterans=allowed.filter(p=>isImport(t,p)||age(p,year)>=23)
      .sort((a,b)=>Number(b.id===t.goalie)-Number(a.id===t.goalie)||b.ovr-a.ovr);
    for(const p of veterans.slice(year>=2027?12:13))allowed.splice(allowed.indexOf(p),1);
  }
  if(t.competition==="DEL"||t.competition==="DEL2"){
    for(const [n,test] of youthCriteria(t,year,s.rule)){
      const skaters=allowed.filter(p=>p.pos!=="G");
      let short=skaters.length-(18-n)-skaters.filter(test).length;
      for(const p of skaters.filter(p=>!test(p)).sort((a,b)=>a.ovr-b.ovr)){
        if(short--<=0)break;
        allowed.splice(allowed.indexOf(p),1);
      }
    }
  }
  const trained=allowed.filter(p=>!isImport(t,p)).length;
  if(trained<frenchMinimum(t,allowed.length)){
    for(const p of allowed.filter(p=>isImport(t,p)).reverse()){
      if(trained>=frenchMinimum(t,allowed.length))break;
      allowed.splice(allowed.indexOf(p),1);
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
  if(t.competition==="OBER"){
    const current=t.oberDevelopment;
    if(current?.year!==year)t.oberDevelopment={...current,year,matches:0,maxForeign:0};
    const book=t.oberDevelopment!;
    book.matches++;
    book.maxForeign=Math.max(book.maxForeign,players.filter(p=>isImport(t,p)).length);
  }
  if (t.school)
    for (const p of players) {
      if (!p.id.startsWith("school-")) continue;
      const junior = t.school.players.find((x) => x.id === p.id);
      if (junior) junior.seniorGames = (junior.seniorGames ?? 0) + 1;
    }
  if (t.competition==="DEL"){
    const opening=t.players.filter(p=>p.pos!=="G"&&!isImport(t,p)&&age(p,year)<23).map(p=>p.id);
    if(t.delYouth?.year!==year)t.delYouth={year,opening,retained:t.delYouth?.year===year-1?t.delYouth.opening:[]};
    else t.delYouth.opening=t.delYouth.opening.filter(id=>opening.includes(id));
  }
  const max=seasonPlaces(t);
  if(max){
    const registered=annualRoster(t,year);
    const guests=onRecord(t,year)?.guests??{};
    for(const p of players){
      if(t.players.some(q=>q.id===p.id))continue;
      if(countsAsSenior(t,year,p,true)){
        if(registered.size<max)registered.add(p.id);
      }else guests[p.id]=(guests[p.id]??0)+1;
    }
    t.registrations={year,ids:[...registered],guests};
  }
  if (!t.competition || !limits(t, year).season) return;
  if (t.importLog?.year !== year) t.importLog = { year, ids: [] };
  for (const p of t.competition==="EIHL"?[...players,...t.players]:players)
    if (isImport(t, p) && !t.importLog.ids.includes(p.id)&&t.importLog.ids.length<(limits(t,year).season??Infinity))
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
  if(t.delYouth&&out.length){
    const keep=(id:string)=>!out.some(p=>p.id===id);
    t.delYouth.opening=t.delYouth.opening.filter(keep);
    t.delYouth.retained=t.delYouth.retained.filter(keep);
  }
  if(g.phase==="regular"&&seasonPlaces(t)&&incoming.length){
    const book=onRecord(t,g.year);
    const ids=annualRoster(t,g.year);
    for (const p of incoming) if(countsAsSenior(t,g.year,p,false)&&ids.size<seasonPlaces(t)!)ids.add(p.id);
    t.registrations={year:g.year,ids:[...ids],guests:book?.guests??{}};
    if(t.competition==="EIHL"){
      const registered=t.importLog?.year===g.year?t.importLog.ids:[];
      t.importLog={year:g.year,ids:[...new Set([...registered,...incoming.filter(p=>isImport(t,p)).map(p=>p.id)])].slice(0,20)};
    }
  }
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
    (t.competition === "NL"||t.competition==="SL") &&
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
  if(t.competition==="ICE"&&date&&date>g.year+"-12-30"&&isImport(t,p)&&
      g.teams.some(s=>s.id!==t.id&&(s.players.some(q=>q.id===p.id)||s.farm?.some(q=>q.id===p.id))))
    return tx(g,"Переходы легионеров внутри ICE закрыты с 31 декабря","ICE import transfers between member clubs closed on 30 December");
  return netBlock(g, t, leaving, [p], date);
}
export function groupBlock(
  g: Game,
  t: Team,
  out: Player[],
  incoming: Player[],
) {
  const reason=seasonBlock(g,t,incoming);
  if(reason)return reason;
  for(const p of incoming){
    const issue=movementBlock(g,t,p,out);
    if(issue)return issue;
  }
  const cap = limits(t, g.year).registered;
  const total = [...t.players.filter((p) => !out.includes(p)), ...incoming];
  if (
    cap &&
    total.filter(
      (p) =>
        isImport(t, p) &&
        !importOnReserve(t,p),
    ).length > cap
  )
    return tx(g, "Превышен лимит заявки", "Registration limit exceeded");
  return netBlock(g, t, out, incoming) || localBlock(g, t, out, incoming);
}
