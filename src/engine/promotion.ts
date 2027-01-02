import { ageOnDate, assignBirthday, careerDate } from "./playerAge";
import {aiReleaseClause,setClause} from "./releaseClauses";
import {clubCost, divisionWages, firstTeamTarget, localCover, localPay, roundMoney, wageMarkets, wageMin, wageRound} from "./europePay";
import {annualGrowth} from "./lifecycle";
import {clearMatchForm} from "./performance";
import {eligibleLineup,isImport,localBlock,recordLicences} from "./registration";
import {
  emptyStats,
  emptyRecord,
  type Game,
  type Team,
  type Series,
  type Result,
} from "./types";
import { assignPotential, stableHash } from "./potential";
import { localPlayerName } from "./names";
import { RNG } from "./random";
import { calibrateLeague, setPlayerOverall, teamOverall } from "./ratings";
import { standings } from "./season";
import { recordLeagueGame } from "./tableOrder";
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
  higherSeedHosts,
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
  { upper:"NOR",lower:"NOR2" },
  { upper:"FRA",lower:"FRA2" },
] as const;
type Path = (typeof paths)[number];
export const pathway = (id?: LeagueId) =>
  paths.find((p) => p.upper === id || p.lower === id || ((id==="HET"||id==="HTV")&&p.upper==="SHL") || (id==="OBER"&&p.upper==="DEL"));
type Stage = "playout" | "survival" | "challenge" | "group" | "qualifier";
type Fixture = { home: string; away: string; stage: Stage };
type Score = Pick<Result, "goals" | "ot">;
type Match = Fixture & Score;
type PoolRow = { id: string; pts: number; gf: number; ga: number; w: number };
type Decision = {
  year: number;
  seed: number;
  upperOrder: string[];
  lowerOrder: string[];
  thirdOrder?: string[];
  thirdChampion?: string;
  thirdLoser?: string;
  // A separate pool at the foot of the pyramid. Old saves gain this
  // level only after any outstanding decision has been played out.
  feeder?: { league:"HTV"|"OBER"; order:string[]; qualifiers:string[] };
  promoted?:string[];
  // Optional so an old in-progress pyramid retains its original games.
  playOut?: string[];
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
type Movement = Pick<Decision, "year" | "up" | "down" | "outside" | "playOut">;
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
function score(home: Team, away: Team, r: RNG, firstLeg=false, lead=0): Score {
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
  const ot = !firstLeg && goals[0]+lead === goals[1];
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
    const result={home:f.home,away:f.away,...score(pair[0], pair[1], r)};
    pair.forEach((t,i)=>recordLeagueGame(t,result,i,leagues[id].points));
  }
  const ranked = standings(teams);
  const bracket: Series[][] = [leagueFirstRound(id, ranked)];
  for (;;) {
    const fmt = seriesFormat(id, bracket.length - 1);
    for (const s of bracket.at(-1)!) {
      const a = byId.get(s.a)!,
        b = byId.get(s.b)!;
      let lead=0;
      for (let n = 0; !s.winner; n++) {
        const first=higherSeedHosts(id,bracket.length-1,n);
        const {goals}=score(first?a:b,first?b:a,r,fmt==="aggregate"&&n===0,first?lead:-lead);
        const i = goals[0] > goals[1] === first ? 0 : 1;
        if(goals[0]!==goals[1])s.wins[i]++;
        if (fmt === "aggregate") {
          lead+=(first?1:-1)*(goals[0]-goals[1]);
          if(n===1)s.winner=lead>0?s.a:s.b;
        } else if (s.wins[i] === fmt) s.winner = i ? s.b : s.a;
      }
    }
    const next = leagueNextRound(id, ranked, bracket);
    if (!next) break;
    bracket.push(next);
  }
  return { ranked, final: bracket.at(-1)![0], bracket };
}
export function promotionTeams(g: Game) {
  return new Map(
    [...g.teams, ...(g.pyramid?.other ?? [])].map((t) => [t.id, t]),
  );
}

// The Swiss league qualification round has its own four-import sheet
// on BOTH sides. Render and score that same selection.
export function promotionSheet(t:Team,opponent:Team,year:number){
  const swiss=(t.competition==="NL"&&opponent.competition==="SL")||
    (t.competition==="SL"&&opponent.competition==="NL");
  return swiss?eligibleLineup(t,year,true):t;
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
        Math.min(leagues[t.competition!].level - 2, Math.max(42, p.ovr - 5)),
      );
      q.number = p.number;
      q.age = 19 + stableHash(id)%5;
      partnerRecruit(q,t);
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
  const tiers:LeagueId[]=[pair.upper,pair.lower];
  if(pair.upper==="SHL")tiers.push("HET","HTV");
  if(pair.upper==="DEL")tiers.push("OBER");
  const p:Pyramid = g.pyramid ??= {...pair,other:[],history:[],outside:[]};
  const added=tiers.filter(id=>id!==g.competition&&!p.other.some(t=>t.competition===id)).flatMap(id=>leagueTeams(id,g.year));
  p.other.push(...added);
  const date = careerDate(g);
  for (const t of added)
    for (const q of [...t.players, ...(t.farm ?? [])])
      q.age = ageOnDate(q, date, q.age + g.year - 2026);
  reconcilePartner(g, p.other);
  const seed = stableHash(
    [g.marketSeed ?? g.seed, pair.upper, g.year, "promotion"].join("/"),
  );
  const season=(id:LeagueId)=>{
    if(g.competition!==id){
      const rng=new RNG(id===pair.upper||id===pair.lower?seed:stableHash(seed+(id==="HET"?"/sweden":"/"+id)));
      return partnerSeason(p.other.filter(t=>t.competition===id),id,g.year,rng);
    }
    const ranked=standings(g.teams);
    const final=g.bracket.at(-1)?.[0]??{a:ranked[0].id,b:ranked[1].id,winner:g.history.at(-1)?.champion??ranked[0].id};
    return {ranked,final,bracket:g.bracket};
  };
  const top=season(pair.upper),lower=season(pair.lower);
  const third=pair.upper==="SHL"?season("HET"):undefined;
  const feederId=pair.upper==="SHL"?"HTV":pair.upper==="DEL"?"OBER":undefined;
  const feeder=feederId?season(feederId):undefined;
  const upperOrder=top.ranked.map(t=>t.id),lowerOrder=lower.ranked.map(t=>t.id);
  const upperChampion=top.final.winner??upperOrder[0];
  const winner=lower.final.winner??lowerOrder[0];
  const runner=[lower.final.a,lower.final.b,...lowerOrder].find(c=>c!==winner)!;
  // Four regional winners in Sweden. For a manually completed or older
  // season without a full bracket, keep the champion and fill by region.
  const qualifiers:string[]=[];
  if(feeder){
    const champion=feeder.final.winner??feeder.ranked[0].id;
    const region=(id:string)=>feeder.ranked.find(t=>t.id===id)?.division.split(" ")[0];
    if(feederId==="HTV"){
      for(const area of ["Norr","Väst","Östra","Syd"]){
        const winners=feeder.bracket[1]?.map(s=>s.winner)??[];
        qualifiers.push([champion,...winners,...feeder.ranked.map(t=>t.id)].find(c=>c&&region(c)===area)!);
      }
    }else qualifiers.push(champion);
  }
  p.current = {
    year: g.year,
    seed,
    upperOrder,
    lowerOrder,
    finalists: [winner, runner],
    ...(third?{thirdOrder:third.ranked.map(t=>t.id),thirdChampion:third.final.winner??third.ranked[0].id}:{}),
    ...(feeder&&feederId?{feeder:{league:feederId,order:feeder.ranked.map(t=>t.id),qualifiers}}:{}),
    upperChampion,
    ...(pair.upper==="SHL"||pair.upper==="DEL"?{playOut:[]}:{}),
    games: [],
    up: [],
    down: [],
    outside: [],
  };
  advancePromotion(g);
}

// DEL2 playdowns grant an advantage only to the higher regular-season seed.
function playdownPairs(ids:string[]){
  return ids.length===19?[[ids[17],ids[18]]]:[[ids[16],ids[19]],[ids[17],ids[18]]];
}
export function del2WinsNeeded(pointsGap:number) {
  return pointsGap>20?2:pointsGap>10?3:4;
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
    const a=teams.get(home)!, b=teams.get(away)!;
    const hosts=promotionSheet(a,b,g.year),visitors=promotionSheet(b,a,g.year);
    if(hosts!==a)recordLicences(a,g.year,hosts.players);
    if(visitors!==b)recordLicences(b,g.year,visitors.players);
    const result =
      mine && live
        ? live
        : score(
            hosts,
            visitors,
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
  const series = (stage: Stage, a: string, b: string, firstTarget=4, secondTarget=4) => {
    let x = 0,
      y = 0;
    for (let i = 0; x < firstTarget && y < secondTarget; i++) {
      const first = p.upper === "NL" || stage==="playout" ? i % 2 === 0 : [0, 1, 4, 6].includes(i);
      const m = first ? play(stage, a, b) : play(stage, b, a);
      if (!m) return;
      if (m.goals[0] > m.goals[1] === (m.home === a)) x++;
      else y++;
    }
    return x === firstTarget ? { winner: a, loser: b } : { winner: b, loser: a };
  };
  const replace = (id: string) => {
    d.up = [champ];
    d.down = [id];
  };
  // Determine sporting outcomes at the bottom of the playable pyramid.
  // Resolve playdowns before issuing the qualifying clubs their places.
  if(d.playOut){
    d.playOut=[];
    if(p.upper==="DEL"){
      const duel=(a:string,b:string)=>series("playout",a,b,
        del2WinsNeeded(teams.get(a)!.record.pts-teams.get(b)!.record.pts),4);
      const one=duel(low[10],low[13]);
      if(!one)return;
      const two=duel(low[11],low[12]);
      if(!two)return;
      const [a,b]=[one.loser,two.loser].sort((a,b)=>low.indexOf(a)-low.indexOf(b));
      const decider=duel(a,b);
      if(!decider)return;
      d.playOut.push(decider.loser);
      // Neither foreign guest club is treated as a domestic DEL2 applicant.
      if(d.feeder)d.promoted=d.feeder.qualifiers.filter(c=>c!=="TI1"&&c!=="HC2");
    }else if(p.upper==="SHL"&&d.thirdOrder){
      const north=d.thirdOrder.filter(key=>teams.get(key)!.division==="Norra");
      const south=d.thirdOrder.filter(key=>teams.get(key)!.division!=="Norra");
      for(const [a,b] of [...playdownPairs(north),...playdownPairs(south)]){
        if(!a||!b)return;
        const result=series("playout",a,b,3,3);
        if(!result)return;
        d.playOut.push(result.loser);
      }
      if(d.feeder)d.promoted=d.feeder.qualifiers.slice();
    }
  }
  // Norway retained all nine EHL clubs for the 2026/27 expansion.
  if(p.upper==="NOR"&&top.length===9){
    d.up=[champ];
  } else if(p.upper==="NOR"){
    if(series("challenge",last,champ)?.winner===champ)replace(last);
  } else if(p.upper==="FRA"){
    const ids=top.slice(-4);
    const rows=ids.map(id=>{
      const {pts,w,gf,ga}=teams.get(id)!.record;
      return {id,w,pts,gf,ga};
    });
    for(let block=0;block<2;block++) for (const [a,b] of [[0,3],[1,2],[2,0],[3,1],[0,1],[2,3]]){
      const m=play("group",ids[block?b:a],ids[block?a:b]);
      if(!m){d.group=rankPool(rows,d.games);return}
      tableGame(rows,m);
    }
    d.group=rankPool(rows,d.games);
    replace(d.group.at(-1)!.id);
  } else if (p.upper === "LIIGA" && top.length === 17) {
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
    if (p.upper === "SHL") {
      replace(out.loser);
      if(d.thirdOrder)d.thirdLoser=series("survival",low.at(-2)!,low.at(-1)!)?.loser;
    }
    else if (series("challenge", out.loser, champ)?.winner === champ)
      replace(out.loser);
  } else if (p.upper === "ELH") {
    if (series("challenge", last, champ)?.winner === champ) replace(last);
  } else replace(last);
}

export function nextDivision(p: Pyramid, id: string) {
  const d = p.current!;
  if (d.outside.includes(id)) return;
  if(d.feeder){
    if(d.promoted?.includes(id))return d.feeder.league==="OBER"?"DEL2":"HET";
    if(d.feeder.order.includes(id)||d.promoted?.length&&d.playOut?.includes(id))return d.feeder.league;
  }
  if(d.thirdLoser===id)return "HET";
  if(d.thirdChampion===id)return "HA";
  if(d.thirdOrder?.includes(id))return "HET";
  if (d.up.includes(id)) return p.upper;
  if (d.down.includes(id)) return p.lower;
  return d.upperOrder.includes(id) ? p.upper : p.lower;
}

// Youth call-ups are local recruits. Recompute ability and headroom AFTER
// setting age and league; the generic factory uses an adult NHL range.
function partnerRecruit(p:ReturnType<typeof createPlayer>,team:Team) {
  const league=team.competition!;
  const level=leagues[league].level;
  const talent=stableHash("talent:"+p.id);
  p.identitySource="generated";
  p.nation=leagues[league].nation;
  p.name=localPlayerName(league,p.nation,p.id);
  p.league=playingLeague(league);
  setPlayerOverall(p,Math.max(32,level-6+(talent%11)+(talent%100===0?4:0)));
  p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
  assignPotential(p);
  p.potential=Math.max(p.ovr,Math.min(p.potential,level+5+(talent%100===0?7:0)));
  localCover(p,league,level);
}

// Only unsigned places are priced here. A promotion does not rewrite a live
// deal and an extension negotiated before the change of division is binding.
function partnerWages(g:Game,team:Team,renew:Team["players"]){
  if(!renew.length)return;
  const league=team.competition!,level=leagues[league].level-(team.leagueRatingOffset??0);
  const target=firstTeamTarget(team,league),min=wageMin(league);
  const max=wageMarkets[league][2]/1000;
  const first=new Set(team.players);
  const room=target-team.players.reduce((n,p)=>n+(renew.includes(p)?0:clubCost(p)),0);
  const quotes=renew.map(p=>{
    const active=first.has(p);
    const rate=localPay(league,p.ovr-level,p.age,active?1:.5);
    const previous=Math.min(max,Math.max(min,clubCost(p)));
    const ask=rate*.72+previous*.28;
    return {p,active,ask};
  });
  const needed=quotes.reduce((n,q)=>n+(q.active?q.ask-min:0),0);
  const available=room-min*quotes.filter(q=>q.active).length;
  const scale=needed>0?Math.max(0,Math.min(1.09,available/needed)):1;
  for(const {p,active,ask} of quotes){
    delete p.euroOpening;
    p.firstPaidSeason=g.year+1;
    p.salary=Math.min(max,Math.max(min,wageRound(min+(ask-min)*(active?scale:1),league)));
    p.contractRemainingValue=roundMoney(p.salary*p.years);
    setClause(p,aiReleaseClause(g,team,p,p.years,p.salary));
  }
}

// A partner club can lose an entire line (or both goalies) when the loan
// window closes. Exhaust its signed depth before graduating local juniors.
function coverVacancies(g:Game,team:Team,renew:Team["players"]){
  const league=team.competition!,farm=team.farm??[];
  const slots={G:2,D:6,C:4,LW:4,RW:4};
  const occupied=new Set([...team.players,...farm].map(p=>p.number));
  const ceiling=firstTeamTarget(team,league)*1.14;
  let cost=team.players.reduce((n,p)=>n+clubCost(p),0);
  for(const unit of ["G","D","F"]){
    const positions=unit==="G"?["G"] as const:unit==="D"?["D"] as const:["C","LW","RW"] as const;
    const count=(pos:keyof typeof slots)=>team.players.filter(p=>p.pos===pos).length;
    const missing=positions.reduce((n,pos)=>n+slots[pos]-count(pos),0);
    for(let i=0;i<missing;i++){
      const needs=(pos:keyof typeof slots)=>slots[pos]-count(pos);
      const pos=[...positions].sort((a,b)=>needs(b)-needs(a))[0];
      const signed=farm.filter(p=>positions.some(x=>x===p.pos)&&p.years>0&&!p.loan&&cost+clubCost(p)<=ceiling)
        .sort((a,b)=>Number(isImport(team,a))-Number(isImport(team,b))||Number(b.pos===pos)-Number(a.pos===pos)||b.ovr-a.ovr)[0];
      if(signed){
        farm.splice(farm.indexOf(signed),1);
        team.players.push(signed);cost+=clubCost(signed);
        continue;
      }
      const id=team.id+"-graduate-"+(g.year+1)+"-"+unit+i;
      const rng=new RNG(stableHash(id));
      const q=createPlayer(rng,id,pos,leagues[league].level-4);
      q.age=rng.int(18,21);q.years=1;
      assignBirthday(q,(g.year+1)+"-09-15");
      partnerRecruit(q,team);
      while(occupied.has(q.number)&&occupied.size<99)q.number=q.number%99+1;
      occupied.add(q.number);
      q.contractExpiryYear=g.year+2;
      team.players.push(q);renew.push(q);cost+=clubCost(q);
    }
  }
}

function refreshPartner(g: Game, team: Team) {
  team.record = emptyRecord();
  const renew:Team["players"]=[];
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
      clearMatchForm(q);
      const progress=new RNG(stableHash(q.id+"/"+g.year+"/partner-growth"));
      // The background league knows the player's role, not a fictional
      // individual stat line. Use the same age curve as the active league.
      const usage=list===team.players?.88:list===team.farm?.62:.5;
      const change=annualGrowth(q,0,usage,team,progress);
      setPlayerOverall(q,Math.max(30,Math.min(q.potential,q.ovr+change)));
      q.trainingStartOverall=q.seasonOpeningOverall=q.ovr;
      q.age = ageOnDate(q, (g.year + 1) + "-09-15", q.age + 1);
      q.stats = emptyStats();
      q.injury = q.fatigue = q.performanceForm = 0;
      if (q.age >= 40 || (q.age >= 36 && r.next() < 0.14)) {
        delete q.releaseClause;
        (g.retired ??= []).push({ year: g.year + 1, player: q });
        const id =
          team.id + "-youth-" + g.year + "-" + (list===team.players?"a":list===team.farm?"f":"p") + i + "-" + q.number;
        const sub = createPlayer(
          r,
          id,
          q.pos,
          Math.min(leagues[team.competition!].level - 2, Math.max(42, q.ovr - r.int(1, 5))),
        );
        sub.age = r.int(18, 23);
        sub.number = q.number;
        partnerRecruit(sub,team);
        sub.contractExpiryYear = g.year + 1 + sub.years;
        list[i] = sub;
      } else {
        if(q.extension && q.extension.start===g.year+1){
          q.years=q.extension.years;
          delete q.euroOpening;
          q.salary=q.extension.salary;
          q.firstPaidSeason=g.year+1;
          q.contractSource="generated";
          q.contractExtras=q.extension.contractExtras;
          setClause(q,q.extension.releaseClause);
          delete q.extension;
        }else if(q.firstPaidSeason!==g.year+1){
          if(q.years>1)q.years--;
          else{
            q.years=q.age>=35?1:r.int(1,q.age>=31?2:3);
            q.contractSource="generated";
            q.firstPaidSeason=g.year+1;
            delete q.contractExtras;
            renew.push(q);
          }
        }
        q.contractExpiryYear = g.year + 1 + q.years;
        q.contractRemainingValue = roundMoney(q.salary * q.years);
      }
    }
  }
  coverVacancies(g,team,renew);
  partnerWages(g,team,renew);
  // Give a developing reserve a real path past an ageing veteran. Keep
  // position, local-player requirements and the club budget intact.
  const ceiling=firstTeamTarget(team,team.competition!)*1.14;
  let cost=team.players.reduce((n,p)=>n+clubCost(p),0);
  for(const incoming of [...team.farm??[]].sort((a,b)=>b.ovr-a.ovr)){
    if(incoming.age>25||incoming.loan||!incoming.years)continue;
    const out=team.players.filter(p=>p.pos===incoming.pos&&p.ovr+1<=incoming.ovr&&
      p.id!==team.captainId&&!team.alternateCaptainIds?.includes(p.id)&&!p.loan&&!p.extension)
      .sort((a,b)=>a.ovr-b.ovr||b.age-a.age)[0];
    if(!out||cost-clubCost(out)+clubCost(incoming)>ceiling||
        localBlock(g,team,[out],[incoming]))continue;
    const i=team.farm!.indexOf(incoming);
    team.farm![i]=out;
    team.players[team.players.indexOf(out)]=incoming;
    cost+=clubCost(incoming)-clubCost(out);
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
  const order = [...d.upperOrder, ...d.lowerOrder,...d.thirdOrder??[],...d.feeder?.order??[]];
  const vacantPool=d.thirdChampion ? clubs.get(d.thirdChampion)?.division : undefined;
  // Resolve slots from a snapshot. Mutating a club's division first used
  // to make the destination depend on which team the manager controlled.
  const pools=new Map([...clubs].map(([key,t])=>[key,t.division]));
  const replacements=new Map<string,string>();
  if(d.thirdLoser&&vacantPool)replacements.set(d.thirdLoser,vacantPool);
  if(d.promoted?.length){
    const lower=d.playOut??[];
    const rising=d.promoted;
    for(const [i,out] of lower.entries()){
      // First Swedish season has just one northern departure. Restore
      // the missing northern place and leave its local pool short one team.
      const offset=lower.length===3&&rising.length===4?1:0;
      const incoming=rising[i+offset];
      replacements.set(out,pools.get(incoming)!);
      if(d.feeder?.league==="HTV")replacements.set(incoming,pools.get(out)!);
    }
    if(rising.length>lower.length)replacements.set(rising[0],"Norra");
  }
  const roster = (league: LeagueId) => {
    const list = order.filter((c) => nextDivision(p, c) === league);
    return list.map((c) => {
      const t = clubs.get(c)!;
      divisionWages(t,league);
      t.competition = league;
      const grouped=league==="HET"||league==="HTV"||league==="OBER";
      t.conference = t.division = grouped ? replacements.get(c)??pools.get(c)! : league==="MESTIS" ? "Liiga II" : leagues[league].en;
      if(grouped){
        const n=list.filter(k=>(replacements.get(k)??pools.get(k))===t.division).length;
        t.domesticGames=(n-1)*(league==="HET"||t.division==="Östra"?2:4);
      }else t.domesticGames=divisionGames(league,list.length);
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
  const remaining:LeagueId[]= [p.upper,p.lower];
  if(d.thirdOrder)remaining.push("HET");
  if(d.feeder)remaining.push(d.feeder.league);
  p.other=remaining.filter(l=>l!==id).flatMap(roster);
  g.competition = id;
  g.rules.cap = leagues[id].cap;
  for (const t of p.other) refreshPartner(g, t);
  for(const league of remaining)if(league!==id)calibrateLeague(p.other.filter(t=>t.competition===league));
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
    up: [...d.up,...d.thirdChampion?[d.thirdChampion]:[],...d.promoted??[]],
    down: [...d.down,...d.thirdLoser?[d.thirdLoser]:[],...d.promoted?.length?d.playOut??[]:[]],
    outside: d.outside,
    playOut: d.playOut,
  });
  if (before !== id)
    g.news.unshift(
      g.user + " · " + leagues[before!].en + " → " + leagues[id].en,
    );
  if (id !== p.upper) g.europe = undefined;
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
              return !!league && pathway(league)?.upper===p.upper;
            }),
        ),
    )
  )
    return false;
  const reduced = p.upper === "LIIGA" && p.history.length > 0;
  const allTeams=[...g.teams,...p.other];
  const feederId=p.upper==="DEL"?"OBER":p.upper==="SHL"?"HTV":undefined;
  const hasFeeder=feederId&&allTeams.some(t=>t?.competition===feederId);
  const expandedNorth=hasFeeder&&p.upper==="SHL"&&p.history.some(row=>row.up.some(c=>worldClub(c)?.league==="HTV"));
  const size = (id: LeagueId) =>
    expandedNorth&&id==="HET"?40:expandedNorth&&id==="HTV"?77:
    reduced ? (id === p.upper ? 14 : 10) :
    p.upper==="NOR"&&p.history.length ? (id==="NOR"?10:7) : leagues[id].clubs;
  const tiers:LeagueId[]=[p.upper,p.lower];
  const swedish=p.upper==="SHL"&&(g.competition==="HET"||p.other.some(t=>t.competition==="HET"));
  if(swedish)tiers.push("HET");
  if(hasFeeder&&feederId)tiers.push(feederId);
  const inactive=tiers.filter(id=>id!==g.competition);
  if (
    p.outside.length !== (reduced ? 2 : 0) ||
    p.other.length !== inactive.reduce((n,id)=>n+size(id),0) ||
    g.teams.length !== size(g.competition!)
  )
    return false;
  const expected = new Set(
    worldClubs
      .filter((c) => tiers.includes(c.league))
      .map((c) => c.id),
  );
  for (const [list, id] of [
    [g.teams, g.competition!],
    ...inactive.map(id=>[p.other.filter(t=>t.competition===id),id] as const),
  ] as const) {
    if(list.length!==size(id))return false;
    for (const t of list) {
      if (
        !t ||
        !expected.delete(t.id) ||
        t.competition !== id ||
        !Array.isArray(t.players) ||
        !t.players.length ||
        (t.domesticGames !== undefined &&
          t.domesticGames !== (id==="HTV"||id==="HET"||id==="OBER" ? (list.filter(q=>q?.division===t.division).length-1)*(id==="HET"||t.division==="Östra"?2:4):divisionGames(id, list.length)))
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
    (d.playOut!==undefined&&(!Array.isArray(d.playOut)||!(p.upper==="SHL"||p.upper==="DEL"))) ||
    d.games.length > (d.playOut&&p.upper==="SHL"?34:28)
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
  if(swedish ? !Array.isArray(d.thirdOrder) || d.thirdOrder.length!==size("HET") ||
    new Set(d.thirdOrder).size!==size("HET") || d.thirdOrder.some(c=>teams.get(c)?.competition!=="HET") ||
    !d.thirdChampion||!d.thirdOrder.includes(d.thirdChampion) : !!(d.thirdOrder||d.thirdChampion))return false;
  if(hasFeeder){
    const f=d.feeder;
    if(!feederId||f?.league!==feederId||!d.playOut||!Array.isArray(f.order)||
      f.order.length!==size(feederId)||new Set(f.order).size!==f.order.length||
      f.order.some(c=>teams.get(c)?.competition!==feederId)||
      !Array.isArray(f.qualifiers)||f.qualifiers.length!==(feederId==="HTV"?4:1)||
      f.qualifiers.some(c=>!f.order.includes(c))||
      (feederId==="HTV"&&new Set(f.qualifiers.map(c=>teams.get(c)?.division.split(" ")[0])).size!==4))return false;
  }else if(d.feeder||d.promoted)return false;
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
    thirdOrder:d.thirdOrder, thirdChampion:d.thirdChampion, feeder:d.feeder,
    upperChampion: d.upperChampion,
    playOut:d.playOut?[]:undefined,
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
      "thirdLoser",
      "promoted",
      "playOut",
    ] as const
  ).every((k) => JSON.stringify(d[k]) === JSON.stringify(check[k]));
}
