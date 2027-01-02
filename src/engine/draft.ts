import { syncPlayingStyle } from "./playingStyle";
import { prepareSummer } from "./offerSheets";
import { entryRegister, entryIdentity, entryYears, registeredProspects, linkEntryIdentity, type EntryIdentity } from "./prospectIndex";
import {openingNhlRecord} from "./nhlReserve";
import { ageOnDate, assignBirthday, careerDate } from "./playerAge";
import { familyName } from "./familyName";
import { europeanClass, worldClubs } from "./worldDatabase";
import { tx } from "./text";
import { createPlayer, setPlayerOverall } from "./database";
import { RNG, clamp } from "./random";
import { assignPotential, estimatePotential, rankDraftClass } from "./potential";
import { normalizeExternalRating } from "./franchiseWorld";
import {
  LEAGUE_REGIONS,
  NATION_LABEL,
  nationalHometown,
  nationalName,
  normalizeNation,
  seeded,
  type Hometown,
} from "./names";
import { scoutAccuracy, scoutPersuasion, staffRating } from "./staff";
import { OHL_ROSTERS } from "../data/minor-leagues-2026-27";
import { SCOUT_LEAGUE_PLAYERS } from "../data/scouting-leagues-2026-27";
import type {
  ConversationLine,
  DraftProspect,
  DraftState,
  Game,
  Player,
  Position,
  ProspectInterview,
  ProspectTrait,
  ScoutingRegion,
  Team,
} from "./types";

export const SCOUTING_REGIONS: ScoutingRegion[] = [
  "North America",
  "Nordic",
  "Central Europe",
  "Russia",
];

const rankedTeams = (teams: Team[]) =>
  [...teams].sort(
    (a, b) =>
      b.record.pts - a.record.pts ||
      b.record.rw - a.record.rw ||
      b.record.w - a.record.w ||
      b.record.gf - b.record.ga - (a.record.gf - a.record.ga) ||
      a.id.localeCompare(b.id),
  );

const regionFor = (nation: string): ScoutingRegion =>
  nation === "CAN" || nation === "USA"
    ? "North America"
    : nation === "SWE" || nation === "FIN" || nation === "NOR" || nation === "DEN"
      ? "Nordic"
      : nation === "RUS" || nation === "BLR" || nation === "KAZ"
        ? "Russia"
        : "Central Europe";

const unit = (text: string) => seeded(text) / 4294967296;

function estimate(actual: number, id: string, confidence: number, salt: number) {
  // Current ability is visible on the ice, so the error is far smaller than
  // the one on potential.
  const spread = Math.max(1, Math.round((100 - confidence) / 16));
  const error = (seeded(`${id}-${salt}`) % (spread * 2 + 1)) - spread;
  return clamp(actual + error, 38, 90);
}

function reportFor(p: Player, confidence: number, round = 0) {
  return {
    confidence,
    estimatedOvr: estimate(p.ovr, p.id, confidence, 1),
    estimatedPotential: estimatePotential(p.potential, p.id, confidence),
    lastUpdatedRound: round,
  };
}

/* ------------------------------------------------------------------ */
/* Draft class                                                         */
/* ------------------------------------------------------------------ */

const ALL_TRAITS: ProspectTrait[] = [
  "contender",
  "big-market",
  "small-market",
  "cold-climate",
  "warm-climate",
  "close-to-home",
  "playing-time",
  "development",
];

function profileFor(id: string, pos: Position, league: string | undefined): Pick<
  DraftProspect,
  "heightCm" | "weightKg" | "shoots" | "traits"
> {
  const big = pos === "D" || pos === "G";
  const heightCm = (big ? 183 : 176) + (seeded(`${id}:h`) % (big ? 16 : 15));
  const weightKg = Math.round(heightCm * 0.42 + (seeded(`${id}:w`) % 12) - 3);
  const traits: ProspectTrait[] = [];
  const count = 1 + (seeded(`${id}:tc`) % 2);
  for (let i = 0; traits.length < count && i < 6; i++) {
    const t = ALL_TRAITS[seeded(`${id}:t${i}`) % ALL_TRAITS.length];
    const clash =
      (t === "big-market" && traits.includes("small-market")) ||
      (t === "small-market" && traits.includes("big-market")) ||
      (t === "cold-climate" && traits.includes("warm-climate")) ||
      (t === "warm-climate" && traits.includes("cold-climate"));
    if (!traits.includes(t) && !clash) traits.push(t);
  }
  if (league === "USHL" && unit(`${id}:ncaa`) < 0.55) traits.push("college-first");
  return { heightCm, weightKg, shoots: unit(`${id}:s`) < 0.62 ? "L" : "R", traits };
}

// Simulated seasons are flagged on the scouting card. Shots and ice time
// give goalies an actual sample, instead of an uninformative goals column.
export function generatedStats(id:string,pos:Position,ovr:number,league:string,role?:string){
  const major=["OHL","WHL","QMJHL"].includes(league);
  const college=league==="NCAA";
  const length=league==="QMJHL"?64:major?68:college?38:league==="USHL"?62:46;
  const gp=Math.max(1,Math.round(length*(pos==="G"?.24+.49*unit(id+":load"):.56+.43*unit(id+":gp"))));
  if(pos==="G"){
    const minutes=Math.round(gp*(51+8*unit(id+":min")));
    const shotsAgainst=Math.round(minutes/60*(25+11*unit(id+":shots")));
    const pct=clamp(.895+(ovr-55)*.00135+(unit(id+":sv")-.5)*.032,.855,.94);
    return {gp,g:0,a:seeded(id+":ga")%2,shotsAgainst,goalsAgainst:Math.round((1-pct)*shotsAgainst),minutes,modeled:true};
  }
  const pace=college?.54:major?1:.83;
  const rate=Math.max(.12,(ovr-43)/16)*pace*(pos==="D"?.55:1);
  const pts=Math.round(gp*rate*(.68+unit(id+":p")*.57));
  const share=pos==="D"?.22:role==="Sniper"?.54:role==="Playmaker"?.29:.41;
  const g=Math.round(pts*(share+(unit(id+":shot-share")-.5)*.16));
  return {gp,g,a:pts-g,modeled:true};
}

function hometownFor(id: string, league: string, nation: string): Hometown {
  const options = LEAGUE_REGIONS[league];
  if (options && (nation === "CAN" || nation === "USA" || !NATION_LABEL[nation])) {
    const local=options.filter(c=>c.nation===nation);
    const pool=local.length?local:options;
    const choice = pool[seeded(`${id}:reg`) % pool.length];
    return nationalHometown(choice.nation, id, choice.regions);
  }
  return nationalHometown(nation, id);
}

interface RealCandidate {
  sourceId: string;
  birthDate?: string;
  name: string;
  pos: Position;
  league: string;
  club: string;
  nation: string;
  /** False when the feed has no citizenship ("INT", "—"). */
  nationKnown: boolean;
  age: number;
  ovr: number;
  potential: number;
  stats?: { gp: number; g: number; a: number };
}
const knownNation = (nation: string) => normalizeNation(nation, "") !== "";

/**
 * First-time eligible players of the real 2026/27 junior and European
 * league snapshots. Later classes use dated entries from the prospect register.
 */
function realCandidates(year: number): RealCandidate[] {
  if (year !== 2027) return [];
  const list: RealCandidate[] = [];
  for (const p of OHL_ROSTERS) {
    if (entryIdentity(p) || openingNhlRecord(p) || p.birthDate < "2008-09-16" || p.birthDate > "2009-09-15") continue;
    const ovr = 48 + (seeded(p.id) % 18);
    const rated = normalizeExternalRating("OHL", 17, ovr, ovr + 12, { id: p.id, pos: p.pos });
    list.push({ sourceId: p.id, birthDate:p.birthDate, name: p.name, pos: p.pos, league: "OHL", club: p.club, nation: normalizeNation(p.nation, "CAN"), nationKnown: knownNation(p.nation), age: 17, ...rated });
  }
  const feeds: [keyof typeof SCOUT_LEAGUE_PLAYERS, string, number[]][] = [
    ["WHL", "CAN", [17]],
    ["USHL", "USA", [17]],
    ["SHL", "SWE", [17, 18]],
    ["Liiga", "FIN", [17, 18]],
  ];
  for (const [league, fallback, ages] of feeds) {
    const seen = new Set<string>();
    for (const p of SCOUT_LEAGUE_PLAYERS[league]) {
      if (!ages.includes(p.age) || seen.has(p.name) || entryIdentity(p) || openingNhlRecord(p)) continue;
      seen.add(p.name);
      const rated = normalizeExternalRating(league, p.age, p.ovr, p.potential, { id: p.id, pos: p.pos });
      // A 17-year-old in a men's league is impressive, but he is still a
      // teenager: put him on the junior scale used for the rest of the class.
      if (league === "SHL" || league === "Liiga") {
        rated.ovr = clamp(rated.ovr - 9, 50, 67);
        rated.potential = clamp(rated.potential - 2, rated.ovr, 93);
      }
      list.push({
        sourceId: p.id,
        name: p.name,
        pos: p.pos,
        league,
        club: p.club,
        nation: normalizeNation(p.nation, fallback),
        nationKnown: knownNation(p.nation),
        age: p.age,
        ...rated,
        stats: p.games !== undefined ? { gp: p.games, g: p.goals ?? 0, a: p.assists ?? 0 } : undefined,
      });
    }
  }
  return list.sort((a, b) => b.potential - a.potential || b.ovr - a.ovr || a.sourceId.localeCompare(b.sourceId));
}

// Weight only the synthetic balance of the pool. Actual draft entrants
// and academy imports are counted first, never renamed or moved to fit.
const draftWeights:Record<string,number>={CAN:88,USA:50,SWE:25,RUS:22,FIN:13,CZE:9,SVK:4,
  GER:3,SUI:3,BLR:2,LAT:2,NOR:1,AUT:1,DEN:1,KAZ:1};
function intakeOrigins(year:number,count:number,known:{player:Player}[],size:number){
  const rng=new RNG(seeded("origins:"+year));
  const pool=Object.entries(draftWeights).map(([code,weight])=>{
    const present=known.filter(q=>q.player.nation===code).length;
    return {code,w:Math.max(weight*.025,weight*count/225-present)};
  });
  const result:string[]=[];
  for(let i=0;i<size;i++){
    let roll=rng.next()*pool.reduce((a,b)=>a+b.w,0);
    const pick=pool.find(row=>(roll-=row.w)<0)??pool[0];
    result.push(pick.code);
    pick.w*=.94+.06*(pick.w/(pick.w+4));
  }
  return result;
}
const feeders:Record<string,string[]>={CAN:["OHL","OHL","WHL","WHL","QMJHL","QMJHL","USHL","OHL"],
  USA:["NCAA","USHL","USHL","USHL","USNTDP","OHL","WHL"]};
function juniorDestination(nation:string,id:string):[string,string]{
  const path=feeders[nation];
  if(path){
    const league=path[seeded(id+":path")%path.length];
    if(league==="USNTDP")return [league,"U.S. NTDP U18"];
    const clubs=worldClubs.filter(c=>c.league===league);
    if(clubs.length)return [league,clubs[seeded(id+":club")%clubs.length].name];
  }
  const clubs=GENERATED_CLUBS[nation]??GENERATED_CLUBS.CAN;
  return clubs[seeded(id+":club")%clubs.length];
}
const GENERATED_CLUBS: Record<string, [string, string][]> = {
  RUS: [["MHL", "Krasnaya Armiya"], ["MHL", "Loko Yaroslavl"], ["MHL", "SKA-1946"], ["MHL", "Irbis Kazan"], ["MHL", "Belye Medvedi"]],
  BLR: [["Extraliga", "Dinamo-Molodechno"]],
  KAZ: [["MHL", "Snezhnye Barsy"]],
  CZE: [["Extraliga U20", "HC Sparta Praha U20"], ["Extraliga U20", "HC Oceláři Třinec U20"], ["Extraliga U20", "HC Dynamo Pardubice U20"]],
  SVK: [["Slovakia U20", "HK Nitra U20"], ["Slovakia U20", "HC Košice U20"]],
  GER: [["DNL", "Jungadler Mannheim"]],
  SUI: [["U20-Elit", "ZSC Lions U20"], ["U20-Elit", "HC Davos U20"]],
  LAT: [["Latvia U20", "HS Rīga"]],
  AUT: [["ICE U20", "Red Bull Akademie"]],
  SWE: [["J20 Nationell", "Frölunda J20"], ["J20 Nationell", "Djurgården J20"]],
  FIN: [["U20 SM-sarja", "Kärpät U20"], ["U20 SM-sarja", "Tappara U20"]],
  NOR: [["Norway U20", "Vålerenga U20"]],
  DEN: [["Denmark U20", "Rungsted U20"]],
  CAN: [["QMJHL", "Rimouski Océanic"], ["QMJHL", "Halifax Mooseheads"], ["QMJHL", "Saint John Sea Dogs"]],
  USA: [["USNTDP", "U.S. NTDP U18"], ["NCAA", "Boston University"], ["NCAA", "University of Michigan"]],
};

// A snapshot is an additional set of eligible people, not a change to the
// number of draft picks. Evaluate in game units, without exposing a fixed
// future order to the GM. Class-specific draws do not advance career RNG.
function fromRegister(row:EntryIdentity,seed:number): DraftProspect {
  const id="draft-"+row.year+"-"+row.key;
  const rng=new RNG(seeded(id+":"+seed));
  const pos:Position=row.position==="F"
    ? (["C","LW","RW"] as const)[seeded(row.key)%3] : row.position;
  const age=row.year-1-Number(row.birth.slice(0,4))-Number(row.birth.slice(5)>"09-15");
  const senior=["SHL","KHL","Liiga","Czechia","NCAA","NL","DEL","HockeyAllsvenskan"].includes(row.league);
  const production=(row.goals??0)+(row.assists??0);
  const pace=production/Math.max(14,row.gp??0);
  const impact=pos==="G"?0:clamp(Math.round((pace*(pos==="D"?1.5:1)-.55)*3),-1,3);
  const baseline=[0,68,66,64,61,58,56,53,49][row.band];
  const ceiling=[0,95,90,87,83,80,78,75,71][row.band];
  const ovr=clamp(baseline+rng.int(-3,2)+impact+Number(senior)*2+Math.max(0,age-17),44,70);
  const p=createPlayer(rng,id,pos,ovr);
  Object.assign(p,{name:row.name,age,nation:row.nation,birthDate:row.birth,
    heightCm:row.height,weightKg:row.weight,shoots:row.hand,
    currentClub:row.club,identitySource:"league-roster",headshot:row.photo,epId:row.ep,
    salary:0,years:0,number:0,contractRemainingValue:0});
  if(row.nation==="INT")p.estimatedNation=true;
  setPlayerOverall(p,ovr);
  syncPlayingStyle(p);
  p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
  const variance=row.band<4?2:5;
  p.potential=clamp(ceiling+rng.int(-variance,variance)+Math.round(impact*.5)-Math.max(0,age-17),p.ovr,97);
  const parts=row.birthPlace?.split(", ");
  const birthPlace=parts?.length?{city:parts[0],region:parts.slice(1,-1).join(", "),country:parts.at(-1)??row.nation}:undefined;
  const region=regionFor(row.nation==="INT"&&row.league==="MHL"?"RUS":row.nation);
  return {player:p,region,source:"real",trueRank:0,club:row.club,league:row.league,
    hometown:birthPlace,hometownModeled:false,
    traits:profileFor(id,pos,row.league).traits,shoots:row.hand,heightCm:row.height,weightKg:row.weight,
    stats:row.gp!==undefined?{gp:row.gp,g:row.goals??0,a:row.assists??0}:undefined,
    statsYear:row.gp!==undefined?2026:undefined};
}

function addRegistered(d:DraftState,g?:Game) {
  if(d.registerVersion===1 || d.status!=="scouting" || !entryYears.has(d.year))return;
  const claimed=registeredProspects(g);
  const present=new Map<string,DraftProspect>();
  const omit=new Set<DraftProspect>();
  for(const old of d.prospects){
    const row=entryIdentity(old.player);
    if(!row)continue;
    if(row.year!==d.year || claimed.has(row.key) || present.has(row.key)){
      if(!old.draftedBy){
        omit.add(old);
        delete d.reports[old.player.id];
        delete d.interviews?.[old.player.id];
        d.shortlist=d.shortlist.filter(id=>id!==old.player.id);
      }
    } else present.set(row.key,old);
  }
  if(omit.size)d.prospects=d.prospects.filter(p=>!omit.has(p));
  for(const row of entryRegister) {
    if(row.year!==d.year || claimed.has(row.key))continue;
    const fresh=fromRegister(row,g?.seed??d.year);
    if(g)fresh.player.age=ageOnDate(fresh.player,careerDate(g));
    if(openingNhlRecord(fresh.player))continue;
    const current=present.get(row.key);
    if(current) {
      // Preserve id, signed decisions, scout estimate and attributes on
      // an existing board. The linked profile supplies the verified facts.
      if(current.draftedBy)continue;
      linkEntryIdentity(current.player,d.year-1);
      const p=current.player;
      Object.assign(p,{name:row.name,birthDate:row.birth,age:fresh.player.age,
        currentClub:row.club,nation:row.nation,heightCm:row.height,weightKg:row.weight,shoots:row.hand});
      Object.assign(current,{...fresh,player:p,traits:current.traits});
      continue;
    }
    d.prospects.push(fresh);
    d.reports[fresh.player.id]=reportFor(fresh.player,18);
  }
  d.registerVersion=1;
  rankDraftClass(d.prospects);
}


// A large scouting register samples several junior competitions, each
// already filtered to its best prospects. Simply merging those lists
// made even the seventh round look like regular second-round selections.
// Measure the excess in the middle of the *draftable* pool. Extra names at
// the bottom, by themselves, must not change any player's evaluation.
function balanceNewClass(d:DraftState) {
  if(d.prospects.length<=224)return;
  const middle=d.prospects.slice(48,144);
  const mean=middle.reduce((s,x)=>s+x.player.ovr,0)/middle.length;
  const excess=clamp(mean-55.5,0,5);
  if(excess<.75)return;
  for(const entry of d.prospects){
    const p=entry.player;
    if(entry.trueRank<=16 || entry.draftedBy)continue;
    // Keep an unusually good vintage strong, especially the first round.
    const weight=clamp((entry.trueRank-16)/65,0,1);
    const adjustment=excess*weight;
    const ovr=Math.max(44,p.ovr-Math.round(adjustment));
    if(ovr!==p.ovr){
      setPlayerOverall(p,ovr);
      p.seasonOpeningOverall=p.trainingStartOverall=p.ovr;
    }
    p.potential=Math.max(p.ovr,p.potential-Math.round(adjustment*1.65));
    if(entry.source==="generated" && entry.league)
      entry.stats=generatedStats(p.id,p.pos,p.ovr,entry.league,p.archetype);
    d.reports[p.id]=reportFor(p,18);
  }
  rankDraftClass(d.prospects);
}

export function createDraftState(year: number, r: RNG, count = 224, g?:Game): DraftState {
  // A draft class isn't an on-ice lineup. One goalie in every six picks
  // flooded the pipeline with 37-38 goalies a year, crowding out skaters.
  // Leave the actual register untouched and fill only the missing slots.
  const positions: Position[] = ["LW", "C", "RW", "D", "D", "C", "LW", "D", "RW", "C", "D"];
  const real = realCandidates(year);
  // Leave room for Europe and Russia, which the feeds do not cover.
  const realCount = Math.min(real.length, Math.round(count * 0.72));
  const prospects: DraftProspect[] = [];
  real.slice(0, realCount).forEach((c, i) => {
    const id = `draft-${year}-${c.sourceId}`;
    const player = createPlayer(r, id, c.pos, 56);
    player.name = c.name;
    player.nation = c.nation;
    player.age = c.age;
    player.birthDate = c.birthDate;
    player.salary = 0;
    player.years = 0;
    player.number = 0;
    player.identitySource = "hockeytech";
    player.currentClub = c.club;
    setPlayerOverall(player, clamp(c.ovr, 44, 68));
    syncPlayingStyle(player);
    assignPotential(player, { league: "draft" });
    player.potential = clamp(Math.round((player.potential + c.potential) / 2), player.ovr, 95);
    const hometown = hometownFor(id, c.league, c.nationKnown ? c.nation : "");
    // Unknown citizenship follows the modeled hometown (CAN or USA).
    if (!c.nationKnown) player.nation = hometown.country;
    prospects.push({
      player,
      region: regionFor(c.nation),
      trueRank: i,
      source: "real",
      league: c.league,
      club: c.club,
      hometown,
      hometownModeled: true,
      stats: c.stats,
      ...profileFor(id, c.pos, c.league),
    });
  });
  const openingRegister=year===2027&&count===224&&!g?.competition;
  const generatedTiers = Array.from({ length: count - realCount }, (_, i) => i);
  const tierRng = new RNG(year);
  for (let i = generatedTiers.length - 1; i > 0; i--) {
    const j = tierRng.int(0, i);
    [generatedTiers[i], generatedTiers[j]] = [generatedTiers[j], generatedTiers[i]];
  }
  // Academy players have existing identities. Reserve their surnames before
  // naming the synthetic part of the class, even if a junior joins at the end.
  const europe = count >= 100 ? europeanClass(year, g) : [];
  const usedSurnames = new Set([...prospects, ...europe].map(x => familyName(x.player.name)));
  for(const row of entryRegister)if(row.year===year)usedSurnames.add(familyName(row.name));
  const slots = count - prospects.length;
  const targetGoalies = Math.round(count * (21 + seeded("goalie-pool:"+year)%6) / 224);
  // European registrations replace the tail of the generated list. Count
  // those goalies first and only assign slots that survive the replacement.
  const imports = europe.slice(0,slots);
  const remaining = slots - imports.length;
  const keepers = prospects.filter(q=>q.player.pos==="G").length + imports.filter(q=>q.player.pos==="G").length;
  const missingGoalies = clamp(targetGoalies - keepers,0,remaining);
  const order = Array.from({length:remaining},(_,i)=>i);
  const lottery = new RNG(seeded("crease:"+year));
  for (let i=order.length-1;i>0;i--) {
    const j=lottery.int(0,i);
    [order[i],order[j]]=[order[j],order[i]];
  }
  const goalieSlots = new Set(order.slice(0,missingGoalies));
  const origins=intakeOrigins(year,count,[...prospects,...imports],slots);
  let skater = year % positions.length;
  for (let i = prospects.length; i < count && !openingRegister; i++) {
    const nation=origins[i-realCount], region=regionFor(nation);
    const pos = goalieSlots.has(i-realCount) ? "G" : positions[skater++ % positions.length];
    // Draft-eligible teenagers: a few near NHL-ready, most years away.
    const percentile = (generatedTiers[i - realCount] + 0.5) / generatedTiers.length;
    // Once the real draft classes run out, the middle of the class also
    // needs future NHL regulars. Preserve late-round misses and the 70 cap.
    const level = percentile < 0.015 ? 68 : percentile < 0.06 ? 63
      : percentile < 0.22 ? 59 : percentile < 0.44 ? 54 : percentile < 0.60 ? 51 : 46;
    const id = `draft-${year}-${i}-${r.int(1000, 9999)}`;
    const player = createPlayer(r, id, pos, level);
    player.nation = nation;
    player.name = nationalName(nation, id, usedSurnames);
    // At the end of June a July 1 to September 15 birthday is still 17.
    // Keep a single RNG draw for the same draft stream as older saves.
    player.age = r.int(1,365)<=77 ? 17 : 18;
    player.salary = 0;
    player.years = 0;
    player.number = 0;
    player.identitySource = "generated";
    setPlayerOverall(player, clamp(level - 4 + (seeded(`${id}:o`) % 11), 42, 70));
    assignPotential(player, { league: "draft" });
    const [league,club]=juniorDestination(nation,id);
    player.currentClub = club;
    prospects.push({
      player,
      region,
      trueRank: i,
      source: "generated",
      league,
      club,
      hometown: hometownFor(id, league, nation),
      stats: generatedStats(id, pos, player.ovr,league,player.archetype),
      ...profileFor(id, pos, league),
    });
  }
  if(count>=100){
    const used=new Set(prospects.map(x=>x.player.name));
    let index=prospects.length-1;
    for(const {player,club,league} of europe){
      if((!openingRegister&&index<realCount)||used.has(player.name))continue;
      used.add(player.name);
      player.age=player.birthDate&&player.birthDate>(year-18)+"-06-30"?17:18;
      player.salary=player.years=player.number=0;
      player.currentClub=club;player.league=league as Player["league"];
      assignPotential(player,{league:"draft"});
      player.id="draft-"+year+"-"+player.id;
      const id=player.id,pos=player.pos,real=player.identitySource==="league-roster";
      const profile=profileFor(id,pos,league);
      prospects[openingRegister?prospects.length:index]={player,region:regionFor(player.nation),trueRank:index,source:real?"real":"generated",
        league,club,hometown:hometownFor(id,league,player.nation),hometownModeled:true,stats:real?undefined:generatedStats(id,pos,player.ovr,league,player.archetype),
        ...profile,shoots:player.shoots??profile.shoots};
      index--;
    }
  }
  if (g) {
    const date = careerDate(g);
    for (const { player } of prospects) {
      assignBirthday(player, date, year);
      player.age = ageOnDate(player, date);
    }
  }
  rankDraftClass(prospects);
  const draft:DraftState={
    year,
    status: "scouting",
    prospects,
    reports: Object.fromEntries(prospects.map(({ player }) => [player.id, reportFor(player, 18)])),
    picks: [],
    currentPick: 0,
    scoutingPoints: 8,
    assignment: "North America",
    shortlist: [],
    interviews: {},
    interviewsLeft: 10,
  };
  if(count===224 && !g?.competition){
    addRegistered(draft,g);
    balanceNewClass(draft);
  }
  return draft;
}

// Older saves can have already reserved players on the 2027 board. Keep
// picks, rank slots and scouting on every unaffected player intact.
export function repairOpeningDraft(g: Game) {
  const d=g.draft;
  if(d&&!g.competition)addRegistered(d,g);
  if(g.competition || !d || d.year!==2027 || d.status==="complete")return;
  const slots=d.prospects.filter(p=>!p.draftedBy && openingNhlRecord(p.player));
  if(!slots.length)return;
  const names=new Set(d.prospects.map(p=>p.player.name));
  const next=createDraftState(d.year,new RNG(g.seed ^ 0x726573),d.prospects.length+slots.length,g);
  const reserves=next.prospects.filter(p=>p.player.identitySource==="generated"&&!names.has(p.player.name)&&!d.reports[p.player.id]);
  for(const old of slots){
    const same=reserves.findIndex(p=>p.player.pos===old.player.pos);
    const fresh=reserves.splice(same<0?0:same,1)[0];
    if(!fresh)break;
    const id=old.player.id;
    fresh.trueRank=old.trueRank;
    d.prospects[d.prospects.indexOf(old)]=fresh;
    delete d.reports[id];
    delete d.interviews?.[id];
    d.shortlist=d.shortlist.filter(item=>item!==id);
    d.reports[fresh.player.id]=next.reports[fresh.player.id];
  }
}

export function ensureDraft(g: Game) {
  if (!g.draft) {
    g.draft = createDraftState(g.year + 1, new RNG(g.seed ^ g.year),224,g);
    const user = g.teams.find((t) => t.id === g.user);
    g.draft.interviewsLeft = 10 + Math.max(0, Math.floor(scoutPersuasion(user) / 2));
  }
  if(!g.competition)addRegistered(g.draft,g);
  g.draft.interviews ??= {};
  g.draft.interviewsLeft ??= 10;
  for (const team of g.teams) team.prospects ??= [];
  return g.draft;
}

export function setScoutingRegion(g: Game, region: ScoutingRegion) {
  const draft = ensureDraft(g);
  if (!SCOUTING_REGIONS.includes(region)) throw Error("Unknown scouting region");
  draft.assignment = region;
  g.news.unshift(tx(g, `Скаутское задание: ${region}.`, `Scouting assignment: ${region}.`));
}

/** Follow list: followed prospects are watched by the staff every week. */
export function toggleShortlist(g: Game, prospectId: string) {
  const draft = ensureDraft(g);
  if (!draft.prospects.some((p) => p.player.id === prospectId)) throw Error("Prospect unavailable");
  draft.shortlist = draft.shortlist.includes(prospectId)
    ? draft.shortlist.filter((id) => id !== prospectId)
    : [...draft.shortlist, prospectId];
}

export function scoutProspect(g: Game, prospectId: string, requestedFocus?:import("./careerDesk").ScoutFocus) {
  const draft = ensureDraft(g);
  if (draft.status !== "scouting") throw Error("Scouting period is closed");
  if (draft.scoutingPoints < 1) throw Error("No scouting capacity available");
  const prospect = draft.prospects.find((p) => p.player.id === prospectId);
  if (!prospect) throw Error("Prospect unavailable");
  const user = g.teams.find((t) => t.id === g.user);
  const current = draft.reports[prospectId];
  const fields=["release","stride","pressure"] as const;
  const focus=requestedFocus??fields.reduce((least,key)=>(current.observations?.[key]??0)<(current.observations?.[least]??0)?key:least);
  if(requestedFocus && (current.observations?.[focus]??0)>=3)return;
  const regionalBonus = (prospect.region === draft.assignment ? 14 : 7) + Math.max(0, scoutAccuracy(user)) + (g.operations?.levels.scouts??0)*2;
  const confidence = clamp(current.confidence + regionalBonus, 0, 100);
  const next:import("./types").ScoutingReport = reportFor(prospect.player, confidence, g.round);
  next.estimatedOvr = Math.round((current.estimatedOvr + prospect.player.ovr) / 2);
  next.estimatedPotential = Math.round((current.estimatedPotential + prospect.player.potential) / 2);
  next.observations={...current.observations,[focus]:Math.min(3,(current.observations?.[focus]??0)+1)};
  draft.reports[prospectId] = next;
  draft.scoutingPoints--;
}

export function progressScouting(g: Game) {
  const draft = ensureDraft(g);
  if (draft.status !== "scouting") return;
  if (g.round % 8 === 0) draft.scoutingPoints = Math.min(12, draft.scoutingPoints + 2);
  const target = draft.prospects
    .filter((p) => p.region === draft.assignment && !p.draftedBy && draft.reports[p.player.id].confidence < 80)
    .sort((a, b) => draft.reports[b.player.id].estimatedPotential - draft.reports[a.player.id].estimatedPotential)[0];
  if (target && g.round % 4 === 0) {
    const current = draft.reports[target.player.id];
    draft.reports[target.player.id] = {...reportFor(target.player, clamp(current.confidence + 4, 0, 100), g.round),observations:current.observations};
  }
  // Followed prospects: the staff watches their games every other round.
  if (g.round % 2 === 0)
    for (const id of draft.shortlist) {
      const prospect = draft.prospects.find((p) => p.player.id === id);
      const current = draft.reports[id];
      if (!prospect || prospect.draftedBy || !current || current.confidence >= 70) continue;
      draft.reports[id] = {...reportFor(prospect.player, clamp(current.confidence + 2, 0, 70), g.round),observations:current.observations};
    }
}

/* ------------------------------------------------------------------ */
/* Convictions, interest and interviews                                */
/* ------------------------------------------------------------------ */

const CLUB_REGION: Record<string, string> = {
  BOS: "MA", BUF: "NY", DET: "MI", FLA: "FL", MTL: "QC", OTT: "ON", TBL: "FL", TOR: "ON",
  CAR: "NC", CBJ: "OH", NJD: "NJ", NYI: "NY", NYR: "NY", PHI: "PA", PIT: "PA", WSH: "DC",
  CHI: "IL", COL: "CO", DAL: "TX", MIN: "MN", NSH: "TN", STL: "MO", UTA: "UT", WPG: "MB",
  ANA: "CA", CGY: "AB", EDM: "AB", LAK: "CA", SJS: "CA", SEA: "WA", VAN: "BC", VGK: "NV",
};
const BIG_MARKETS = ["NYR", "NYI", "NJD", "TOR", "MTL", "LAK", "CHI", "BOS", "PHI", "VAN"];
const WARM_MARKETS = ["FLA", "TBL", "DAL", "VGK", "ANA", "LAK", "SJS", "UTA", "NSH", "CAR"];

const clubName = (g: Game, id: string) => {
  const t = g.teams.find((team) => team.id === id);
  return t ? `${t.city} ${t.name}` : id;
};

/** Clubs a fan of `home` grows up hating: historic rivals and in-state foes. */
export function rivalClubs(g: Game, home: string) {
  const out = new Set<string>();
  for (const r of g.rivalries ?? []) {
    if (r.teamA === home) out.add(r.teamB);
    if (r.teamB === home) out.add(r.teamA);
  }
  for (const [club, region] of Object.entries(CLUB_REGION))
    if (club !== home && region === CLUB_REGION[home] && unit(`${home}:${club}:state`) < 0.85) out.add(club);
  return [...out];
}

function grudgeClub(g: Game, p: DraftProspect) {
  if (unit(`${p.player.id}:grudge`) >= 0.04) return undefined;
  return g.teams[seeded(`${p.player.id}:grudge-club`) % g.teams.length]?.id;
}

export interface ProspectStance {
  interest: number;
  refused?: "rivalry" | "grudge";
  dream?: boolean;
  /** Reasons the interest moved, for the scout's summary. */
  notes: { ru: string; en: string }[];
}

function depthAt(team: Team, pos: Position) {
  return [...team.players, ...(team.prospects ?? [])].filter((p) => p.pos === pos && p.age <= 25).length;
}

/** Baseline attitude of a prospect toward a club, before any interview. */
export function prospectStance(g: Game, p: DraftProspect, teamId: string): ProspectStance {
  const team = g.teams.find((t) => t.id === teamId);
  const notes: ProspectStance["notes"] = [];
  const home = p.hometown?.club;
  if (home === teamId) {
    notes.push({ ru: `Вырос болельщиком ${clubName(g, teamId)}`, en: `Grew up a ${clubName(g, teamId)} fan` });
    return { interest: 95, dream: true, notes };
  }
  if (home && rivalClubs(g, home).includes(teamId)) {
    notes.push({ ru: `Из ${p.hometown!.city}: в его семье болеют за ${clubName(g, home)}`, en: `From ${p.hometown!.city}: his family roots for ${clubName(g, home)}` });
    return { interest: 3, refused: "rivalry", notes };
  }
  if (grudgeClub(g, p) === teamId) {
    notes.push({ ru: "Личный конфликт агента с руководством клуба", en: "His agent has a feud with the club's front office" });
    return { interest: 4, refused: "grudge", notes };
  }
  let interest = 48 + ((seeded(`${p.player.id}:base:${teamId}`) % 17) - 8);
  const traits = p.traits ?? [];
  const rank = team?.strengthRank ?? 16;
  const add = (delta: number, ru: string, en: string) => {
    interest += delta;
    if (delta) notes.push({ ru: `${delta > 0 ? "+" : ""}${delta} · ${ru}`, en: `${delta > 0 ? "+" : ""}${delta} · ${en}` });
  };
  if (traits.includes("contender")) add(rank <= 10 ? 12 : rank >= 22 ? -10 : 0, "хочет бороться за Кубок", "wants to win now");
  if (traits.includes("big-market")) add(BIG_MARKETS.includes(teamId) ? 9 : -5, "любит большие рынки", "likes big markets");
  if (traits.includes("small-market")) add(BIG_MARKETS.includes(teamId) ? -10 : 6, "не любит давление больших городов", "dislikes big-market pressure");
  if (traits.includes("cold-climate")) add(WARM_MARKETS.includes(teamId) ? -9 : 4, "хоккей должен быть там, где зима", "wants a real hockey winter");
  if (traits.includes("warm-climate")) add(WARM_MARKETS.includes(teamId) ? 9 : -3, "хочет жить в тёплом климате", "wants a warm climate");
  if (traits.includes("close-to-home") && home)
    add(CLUB_REGION[home] && CLUB_REGION[home] === CLUB_REGION[teamId] ? 10 : -6, "хочет играть ближе к дому", "wants to stay close to home");
  if (traits.includes("playing-time") && team)
    add(depthAt(team, p.player.pos) <= 4 ? 8 : -6, "считает шансы попасть в состав", "counts his path to the roster");
  if (traits.includes("development") && team) {
    const coach = (staffRating(team, "skills-coach") + staffRating(team, "head-coach")) / 2;
    add(Math.round((coach - 65) / 3), "оценивает тренерский штаб", "rates the coaching staff");
  }
  if (home && CLUB_REGION[home] && CLUB_REGION[home] === CLUB_REGION[teamId] && !traits.includes("close-to-home"))
    add(-8, "болеет за соседний клуб", "roots for the neighbouring club");
  const scout = scoutPersuasion(team);
  if (scout) add(scout, "работа главного скаута", "head scout's relationship");
  return { interest: clamp(Math.round(interest), 8, 92), notes };
}

export const INTERVIEW_TOPICS = ["about", "city", "role", "development", "winning", "dream"] as const;
export type InterviewTopic = (typeof INTERVIEW_TOPICS)[number];
export const INTERVIEW_TOPIC_LABEL: Record<InterviewTopic, { ru: string; en: string }> = {
  about: { ru: "Расскажи о себе", en: "Tell me about yourself" },
  city: { ru: "Как тебе наш город?", en: "What do you think of our city?" },
  role: { ru: "Какую роль ты видишь у нас?", en: "Where do you see yourself with us?" },
  development: { ru: "Наш план развития и тренеры", en: "Our development plan and coaches" },
  winning: { ru: "Мы строим команду-чемпиона", en: "We're building a winner" },
  dream: { ru: "За какой клуб ты мечтаешь играть?", en: "Which club do you dream of playing for?" },
};

const TRAIT_LABEL: Record<ProspectTrait, { ru: string; en: string }> = {
  contender: { ru: "хочет побеждать сразу", en: "wants to win now" },
  "big-market": { ru: "любит большие города", en: "likes big markets" },
  "small-market": { ru: "предпочитает тихие города", en: "prefers quiet markets" },
  "cold-climate": { ru: "хоккейный север", en: "hockey-country guy" },
  "warm-climate": { ru: "любит солнце", en: "loves the sun" },
  "close-to-home": { ru: "семья рядом важна", en: "family nearby matters" },
  "playing-time": { ru: "хочет быстрый путь в NHL", en: "wants a quick NHL path" },
  "college-first": { ru: "собирается в NCAA", en: "committed to NCAA" },
  development: { ru: "думает о развитии", en: "development-minded" },
};
export const traitLabel = (t: ProspectTrait) => TRAIT_LABEL[t];

function say(transcript: ConversationLine[], speaker: ConversationLine["speaker"], ru: string, en: string, mood?: ConversationLine["mood"]) {
  transcript.push({ speaker, ru, en, mood });
}

export function interviewsAvailable(g: Game) {
  const draft = ensureDraft(g);
  return draft.status !== "complete" ? (draft.interviewsLeft ?? 0) : 0;
}

/** One question of the pre-draft meeting; the first one uses an interview slot. */
export function interviewProspect(g: Game, prospectId: string, topic: InterviewTopic) {
  const draft = ensureDraft(g);

  const p = draft.prospects.find((item) => item.player.id === prospectId);
  if (!p || p.draftedBy || draft.status === "complete")
    throw Error(tx(g, "Игрок уже недоступен для преддрафтовой беседы", "This prospect is no longer available for an interview"));
  const team = g.teams.find((t) => t.id === g.user)!;
  let meeting = draft.interviews![prospectId];
  if (!meeting) {
    if ((draft.interviewsLeft ?? 0) < 1) throw Error(tx(g, "Лимит встреч до драфта исчерпан", "No interview slots left before the draft"));
    draft.interviewsLeft = (draft.interviewsLeft ?? 0) - 1;
    const stance = prospectStance(g, p, g.user);
    meeting = { interest: stance.interest, refused: stance.refused, dream: stance.dream, asked: [], transcript: [], revealed: [], round: g.round };
    draft.interviews![prospectId] = meeting;
  }
  if (meeting.asked.includes(topic)) throw Error(tx(g, "Этот вопрос уже обсуждали", "You already asked that"));
  if (meeting.asked.length >= 3) throw Error(tx(g, "Встреча окончена", "The meeting is over"));
  meeting.asked.push(topic);
  const first = p.player.name.split(" ")[0];
  const city = team.city;
  const club = `${team.city} ${team.name}`;
  const home = p.hometown;
  const homeClub = home?.club ? clubName(g, home.club) : undefined;
  const t = meeting.transcript;
  const label = INTERVIEW_TOPIC_LABEL[topic];
  say(t, "manager", label.ru, label.en);
  const traits = p.traits ?? [];
  const reveal = (trait: ProspectTrait) => {
    if (!meeting!.revealed.includes(trait)) meeting!.revealed.push(trait);
  };
  if (meeting.refused) {
    if (topic === "dream" || topic === "city" || meeting.asked.length === 3) {
      meeting.refused === "rivalry"
        ? say(t, "player",
            `Скажу честно: я из ${home?.city}, у нас в семье все болеют за ${homeClub}. Играть за ${club} я не буду — родные мне этого не простят.`,
            `I'll be honest: I'm from ${home?.city} and my whole family bleeds ${homeClub}. I won't play for ${club} — they'd never forgive me.`, "negative")
        : say(t, "player",
            "Мой агент уже всё сказал вашему офису. Если выберете меня, подписывать контракт я не стану.",
            "My agent already told your office. If you draft me, I won't sign.", "negative");
    } else
      say(t, "player", "Нормально. Давайте без долгих разговоров, ладно?", "Fine. Let's keep this short, okay?", "negative");
    meeting.interest = Math.min(meeting.interest, 5);
    return meeting;
  }
  let delta = 0;
  let mood: ConversationLine["mood"] = "neutral";
  switch (topic) {
    case "about": {
      const trait = traits.find((tr) => !meeting.revealed.includes(tr)) ?? traits[0];
      if (trait) reveal(trait);
      const origin = home ? `${home.city}${home.region !== home.city ? `, ${home.region}` : ""}` : NATION_LABEL[p.player.nation]?.en ?? p.player.nation;
      say(t, "player",
        `Я из ${origin}. Играю за ${p.club ?? "свой клуб"} как ${p.player.pos === "G" ? "вратарь" : p.player.pos === "D" ? "защитник" : "нападающий"}. ${trait ? `Если честно, для меня важно одно — ${TRAIT_LABEL[trait].ru}.` : "Просто хочу стать лучше."}`,
        `I'm from ${origin}. I play for ${p.club ?? "my club"} as a ${p.player.pos === "G" ? "goalie" : p.player.pos === "D" ? "defenseman" : "forward"}. ${trait ? `Honestly, one thing matters to me — ${TRAIT_LABEL[trait].en}.` : "I just want to get better."}`);
      delta = 2;
      break;
    }
    case "city": {
      const big = BIG_MARKETS.includes(team.id), warm = WARM_MARKETS.includes(team.id);
      if (meeting.dream) {
        delta = 4; mood = "positive";
        say(t, "player", `${city}? Это мой дом. Я вырос на матчах ${club}.`, `${city}? That's home. I grew up at ${club} games.`, mood);
      } else if (traits.includes("small-market") && big) {
        reveal("small-market"); delta = -6; mood = "negative";
        say(t, "player", `Большой город, много прессы… Не уверен, что это моё.`, `Big city, lots of media… I'm not sure that's for me.`, mood);
      } else if (traits.includes("big-market") && big) {
        reveal("big-market"); delta = 7; mood = "positive";
        say(t, "player", `${city} — один из главных хоккейных рынков. Звучит круто!`, `${city} is one of the biggest hockey markets. Sounds awesome!`, mood);
      } else if (traits.includes("cold-climate") && warm) {
        reveal("cold-climate"); delta = -6; mood = "negative";
        say(t, "player", "Хоккей под пальмами… Я привык к настоящей зиме.", "Hockey under palm trees… I'm used to a real winter.", mood);
      } else if (traits.includes("warm-climate") && warm) {
        reveal("warm-climate"); delta = 7; mood = "positive";
        say(t, "player", "Солнце круглый год? Я только за!", "Sunshine all year? I'm in!", mood);
      } else if (home?.club && home.club !== team.id && CLUB_REGION[home.club] === CLUB_REGION[team.id]) {
        delta = -5; mood = "negative";
        say(t, "player", `Я рос рядом и болел за ${homeClub}. Это немного странно.`, `I grew up nearby cheering for ${homeClub}. It's a bit strange.`, mood);
      } else {
        delta = 2;
        say(t, "player", `Был в ${city} на турнире. Хорошая арена, болельщики шумные.`, `I played a tournament in ${city}. Nice rink, loud fans.`);
      }
      break;
    }
    case "role": {
      const depth = depthAt(team, p.player.pos);
      if (traits.includes("college-first")) {
        reveal("college-first"); delta = 0;
        say(t, "player", "Сначала два года в колледже — это обещание родителям. Потом я готов к NHL.", "College first for two years — I promised my parents. Then I'm ready for the NHL.");
      } else if (traits.includes("playing-time")) {
        reveal("playing-time");
        delta = depth <= 4 ? 12 : -6; mood = delta > 0 ? "positive" : "negative";
        say(t, "player",
          delta > 0 ? "У вас мало молодых на моей позиции — я вижу шанс пробиться быстро." : "У вас и так полно молодых на моей позиции. Где моё место?",
          delta > 0 ? "You're thin at my position — I see a quick path." : "You're already stacked with young guys at my spot. Where do I fit?", mood);
      } else {
        delta = 4;
        say(t, "player", "Готов работать в фарме сколько нужно. Главное — честный шанс.", "I'll work in the minors as long as it takes. I just want a fair shot.");
      }
      break;
    }
    case "development": {
      const coach = Math.round((staffRating(team, "skills-coach") + staffRating(team, "head-coach")) / 2);
      const base = Math.round((coach - 65) / 2.5);
      delta = traits.includes("development") ? base * 2 : base;
      if (traits.includes("development")) reveal("development");
      mood = delta > 3 ? "positive" : delta < -2 ? "negative" : "neutral";
      say(t, "player",
        delta > 3 ? `Я слышал про ваш тренерский штаб — с ними реально прибавить.` : delta < -2 ? "Честно, про ваших тренеров говорят разное." : "Звучит нормально. Посмотрим, как это будет на деле.",
        delta > 3 ? "I've heard about your coaching staff — guys really improve there." : delta < -2 ? "Honestly, people say mixed things about your coaches." : "Sounds fine. We'll see how it works out.", mood);
      break;
    }
    case "winning": {
      const rank = team.strengthRank ?? 16;
      if (traits.includes("contender")) {
        reveal("contender");
        delta = rank <= 10 ? 10 : rank >= 22 ? -8 : 2; mood = delta > 3 ? "positive" : delta < 0 ? "negative" : "neutral";
        say(t, "player",
          delta > 3 ? "Вот это мне нравится. Хочу играть там, где выигрывают." : delta < 0 ? "При всём уважении, сейчас вы далеко от Кубка." : "Хорошо, если так и будет.",
          delta > 3 ? "That's what I want to hear. I want to play where they win." : delta < 0 ? "With respect, you're far from the Cup right now." : "Good, if that's really the plan.", mood);
      } else {
        delta = 3;
        say(t, "player", "Побеждать хотят все. Я просто хочу быть частью этого.", "Everyone wants to win. I just want to be part of it.");
      }
      break;
    }
    case "dream": {
      if (meeting.dream) {
        delta = 5; mood = "positive";
        say(t, "player", `Вы серьёзно? С детства мечтаю надеть свитер ${club}! Если выберете меня — это будет лучший день в моей жизни.`, `Are you kidding? I've dreamed of wearing a ${club} sweater since I was a kid! Draft me and it'll be the best day of my life.`, mood);
      } else if (homeClub) {
        delta = traits.includes("close-to-home") ? -3 : 0;
        if (traits.includes("close-to-home")) reveal("close-to-home");
        say(t, "player", `Если честно — ${homeClub}, я из ${home!.city}. Но выбирать не мне.`, `Honestly — ${homeClub}, I'm from ${home!.city}. But it's not my call.`);
      } else {
        delta = 2;
        say(t, "player", "Любой клуб NHL — уже мечта. Я просто хочу услышать своё имя на драфте.", "Any NHL club is a dream. I just want to hear my name called.");
      }
      break;
    }
  }
  meeting.interest = clamp(Math.round(meeting.interest + delta), 5, 99);
  if (meeting.asked.length === 3)
    say(t, "player",
      meeting.interest >= 75 ? `Спасибо, что позвали. Был бы рад оказаться в ${club}.` : meeting.interest >= 45 ? "Спасибо за разговор. Увидимся на драфте." : "Ладно, спасибо. Посмотрим.",
      meeting.interest >= 75 ? `Thanks for having me. I'd love to end up in ${club}.` : meeting.interest >= 45 ? "Thanks for the talk. See you at the draft." : "Okay, thanks. We'll see.",
      meeting.interest >= 75 ? "positive" : meeting.interest >= 45 ? "neutral" : "negative");
  void first;
  return meeting;
}

/** Interest after the meeting, or the scout's read before it. */
export function prospectInterest(g: Game, p: DraftProspect) {
  const meeting = g.draft?.interviews?.[p.player.id];
  if (meeting) return { interest: meeting.interest, refused: meeting.refused, dream: meeting.dream, known: true };
  const stance = prospectStance(g, p, g.user);
  return { interest: stance.interest, refused: stance.refused, dream: stance.dream, known: false };
}

/* ------------------------------------------------------------------ */
/* Draft night                                                         */
/* ------------------------------------------------------------------ */

export const LOTTERY_WEIGHTS = [185,135,115,95,85,75,65,60,50,35,30,25,20,15,5,5];

export function prepareLottery(g: Game, r = new RNG(g.seed)) {
  const draft = ensureDraft(g);
  if (draft.lottery || draft.status !== "scouting") return draft.lottery;
  const field = new Set(g.bracket[0]?.flatMap(s => [s.a,s.b]));
  const seeds = rankedTeams(g.teams).reverse().sort((a,b) => Number(field.has(a.id)) - Number(field.has(b.id))).map(t=>t.id);
  const entrants = seeds.slice(0,16);
  const fixed = new Map<number,string>();
  const winners: string[] = [];
  for (let draw=0; draw<2; draw++) {
    const eligible = entrants.filter(id=>!winners.includes(id) && ![...fixed.values()].includes(id));
    const tickets = eligible.flatMap(id=>Array<string>(LOTTERY_WEIGHTS[entrants.indexOf(id)]).fill(id));
    const winner = r.pick(tickets);
    winners.push(winner);
    let slot = Math.max(draw,entrants.indexOf(winner)-10);
    while (fixed.has(slot)) slot++;
    fixed.set(slot,winner);
    if (!draw && slot>0) fixed.set(0,entrants[0]);
  }
  const rest = seeds.filter(id=>![...fixed.values()].includes(id));
  const order = seeds.map((_,i)=>fixed.get(i) ?? rest.shift()!);
  draft.lottery = {seeds,winners,order,revealed:0};
  return draft.lottery;
}

export function openDraft(g: Game, r = new RNG(g.seed)) {
  const draft = ensureDraft(g);
  if (draft.status !== "scouting") return;
  const lottery = prepareLottery(g,r)!;
  lottery.revealed = 2;
  const clubs = new Map(g.teams.map(t=>[t.id,t]));
  const reverse = lottery.seeds.map(id=>clubs.get(id)!);
  const firstRound = lottery.order.map(id=>clubs.get(id)!);
  if (g.realTradeSnapshot && g.draftAssets) {
    const protectedTeam = draft.year === 2030 ? "NYR" : [2027, 2029].includes(draft.year) ? "MTL" : undefined;
    if (protectedTeam && lottery.order.slice(0, 10).includes(protectedTeam)) {
      const current = g.draftAssets.find(p => p.id === draft.year + "-1-" + protectedTeam);
      const deferred = g.draftAssets.find(p => p.id === (draft.year + 1) + "-1-" + protectedTeam);
      if (current && deferred) {
        deferred.currentTeam = current.currentTeam;
        current.currentTeam = protectedTeam;
      }
    }
    if (draft.year === 2027 || draft.year === 2028) {
      const boston = g.teams.find(t => t.id === "BOS")!;
      const reachedFinal = g.bracket[2]?.some(s => s.a === "BOS" || s.b === "BOS");
      const games = g.bracket.flat().filter(s => s.a === "BOS" || s.b === "BOS").reduce((n,s) => n+s.games.length,0);
      const borgen = boston.players.find(p => p.name === "Will Borgen");
      const third = g.draftAssets.find(p => p.id === "2028-3-BOS");
      const second = g.draftAssets.find(p => p.id === "2028-2-BOS");
      if (reachedFinal && games && (borgen?.stats.gp ?? 0) * 2 >= games && third && second && third.currentTeam !== "BOS") {
        second.currentTeam = third.currentTeam;
        third.currentTeam = "BOS";
      }
    }
  }
  draft.picks = Array.from({ length: 7 }, (_, round) =>
    (round === 0 ? firstRound : reverse).map((team, index) => ({
      year: draft.year,
      round: round + 1,
      overall: round * 32 + index + 1,
      team: g.draftAssets?.find(p=>p.year===draft.year && p.round===round+1 && p.originalTeam===team.id)?.currentTeam ?? team.id,
      originalTeam: team.id,
    })),
  ).flat();
  draft.currentPick = 0;
  draft.status = "draft";
  g.news.unshift(
    tx(
      g,
      `Драфт ${draft.year} открыт. Лотерея: ${lottery.winners.join(", ")}.`,
      `The ${draft.year} draft is open. Lottery: ${lottery.winners.join(", ")}.`,
    ),
  );
  advanceDraftToUser(g);
}

// A team's reports are noisy but reproducible. Need matters more after round one.
function aiChoice(g: Game, team: Team) {
  const draft = ensureDraft(g);
  const rebuilding = team.aiProfile?.strategy === "draft-lottery";
  const pick = draft.picks[draft.currentPick];
  const needs = new Map<Position,number>();
  for (const pos of ["C","LW","RW","D","G"] as const) {
    const target=pos==="D"?6:pos==="G"?2:4;
    const lineup=team.players.filter(p=>p.pos===pos);
    const young=[...team.prospects??[],...team.farm??[]].filter(p=>p.pos===pos && p.age<=23);
    const short=Math.max(0,target-lineup.filter(p=>p.age<33).length)/target;
    needs.set(pos,(short+Math.max(-.5,1-young.length/target))*(pick.round===1?1.15:2.55));
  }
  const scatter=clamp(6-.55*scoutAccuracy(team),2,7);
  let best:DraftProspect|undefined, high=-Infinity;
  for(const p of draft.prospects){
    if(p.draftedBy)continue;
    const x=p.player;
    const key=team.id+"-"+x.id;
    const report=team.id===g.user?draft.reports[x.id]:undefined;
    const potential=report?.estimatedPotential??x.potential+(unit(key+":ceiling")-.5)*scatter*2;
    const ready=report?.estimatedOvr??x.ovr+(unit(key+":floor")-.5)*scatter;
    const weight=rebuilding?.76:team.aiProfile?.strategy==="stanley-cup"?.57:.68;
    const score=potential*weight+ready*(1-weight)+needs.get(x.pos)!;
    if(score>high){best=p;high=score;}
  }
  return best!;
}

function assignPick(g: Game, prospectId: string) {
  const draft = ensureDraft(g);
  const pick = draft.picks[draft.currentPick];
  if (!pick) throw Error("Draft is complete");
  const prospect = draft.prospects.find((p) => p.player.id === prospectId && !p.draftedBy);
  if (!prospect) throw Error("Prospect unavailable");
  prospect.draftedBy = pick.team;
  prospect.draftedOverall = pick.overall;
  pick.prospectId = prospectId;
  if (g.draftAssets) g.draftAssets = g.draftAssets.filter(p =>
    p.year !== pick.year || p.round !== pick.round || p.originalTeam !== pick.originalTeam);
  const team = g.teams.find((t) => t.id === pick.team)!;
  team.prospects ??= [];
  const drafted = structuredClone(prospect.player);
  drafted.shoots = prospect.shoots;
  drafted.draftOverall = pick.overall;
  drafted.draftYear=pick.year;
  drafted.draftLeague=prospect.league;
  // Returning players can have a shorter rights window.
  const ageAtDraft=entryIdentity(drafted)?ageOnDate(drafted,pick.year+"-09-15"):drafted.age;
  drafted.rightsThrough=pick.year+(ageAtDraft>=19?3:4);
  drafted.currentClub=prospect.club;
  drafted.contractRemainingValue=0;
  delete drafted.annualContractKey;
  delete drafted.contractExpiryYear;
  delete drafted.contractType;
  delete drafted.firstPaidSeason;
  if (pick.team === g.user) reactToUserPick(g, prospect, drafted, team);
  team.prospects.push(drafted);
  const selected=entryIdentity(drafted);
  if(selected&&g.juniorPlayers)g.juniorPlayers=g.juniorPlayers.filter(p=>entryIdentity(p)!==selected);
  draft.currentPick++;
  if (draft.currentPick >= draft.picks.length) {
    draft.status = "complete";
    prepareSummer(g);
    g.news.unshift(tx(g, `Драфт ${draft.year} завершён.`, `The ${draft.year} draft is complete.`));
  }
}

/** How the drafted player takes being picked by the user's club. */
function reactToUserPick(g: Game, prospect: DraftProspect, drafted: Player, team: Team) {
  const { interest, refused, dream } = prospectInterest(g, prospect);
  const club = `${team.city} ${team.name}`;
  if (refused) {
    drafted.holdoutUntil = (drafted.draftYear??g.year+1)+1;
    drafted.morale = 20;
    drafted.motivation = 20;
    drafted.relationship = 10;
    g.news.unshift(
      tx(
        g,
        `${drafted.name} отказывается подписывать контракт с ${club} и требует обмена. Его лагерь давно предупреждал об этом.`,
        `${drafted.name} refuses to sign with ${club} and wants a trade. His camp had warned about it.`,
      ),
    );
  } else if (dream || interest >= 80) {
    drafted.morale = 85;
    drafted.motivation = 88;
    drafted.relationship = 75;
    g.news.unshift(
      tx(
        g,
        `${drafted.name}: «${dream ? "Мечта сбылась!" : "Не мог и мечтать о лучшем клубе!"}» — проспект в восторге от выбора ${club}.`,
        `${drafted.name}: "${dream ? "A dream come true!" : "I couldn't ask for a better club!"}" — the prospect is thrilled to join ${club}.`,
      ),
    );
  } else if (interest < 30) {
    drafted.morale = 38;
    drafted.motivation = 40;
  }
}

export function advanceDraftToUser(g: Game) {
  const draft = ensureDraft(g);
  if (draft.status !== "draft") return;
  while (draft.currentPick < draft.picks.length && draft.picks[draft.currentPick].team !== g.user) {
    const team = g.teams.find((t) => t.id === draft.picks[draft.currentPick].team)!;
    assignPick(g, aiChoice(g, team).player.id);
  }
}

export function makeUserDraftPick(g: Game, prospectId: string) {
  const draft = ensureDraft(g);
  if (draft.status !== "draft") throw Error("Draft is not active");
  const pick = draft.picks[draft.currentPick];
  if (!pick || pick.team !== g.user) throw Error("Your club is not on the clock");
  assignPick(g, prospectId);
  advanceDraftToUser(g);
}

export function autoCompleteDraft(g: Game) {
  const draft = ensureDraft(g);
  if (draft.status === "scouting") openDraft(g);
  while (draft.status === "draft") {
    const pick = draft.picks[draft.currentPick];
    const team = g.teams.find((t) => t.id === pick.team)!;
    const shortlisted = draft.shortlist
      .map((id) => draft.prospects.find((p) => p.player.id === id))
      .find((p) => p && !p.draftedBy && !prospectInterest(g, p).refused);
    assignPick(g, (pick.team === g.user && shortlisted ? shortlisted : aiChoice(g, team)).player.id);
  }
}

export function prepareNextDraft(g: Game, r: RNG) {
  if (g.draft?.status === "complete") {
    g.draftHistory ??= [];
    g.draftHistory.push({
      year: g.draft.year,
      picks: g.draft.picks.map((pick) => {
        const prospect = g.draft!.prospects.find((item) => item.player.id === pick.prospectId)!;
        return { ...pick, player: prospect.player.name, pos: prospect.player.pos };
      }),
    });
  }
  const previous=g.draft;
  g.draft = createDraftState(g.year + 1, r,224,g);
  // A passed-over junior may return. Keep the actual person, not a new
  // fictional player with the same name. Never import a second current club.
  if(previous?.status==="complete" && previous.year===g.year && previous.registerVersion){
    const assigned=registeredProspects(g);
    const available=new Set(g.draft.prospects.map(p=>entryIdentity(p.player)?.key));
    for(const old of previous.prospects){
      if(old.draftedBy||old.player.draftOverall||old.player.nhlRights)continue;
      const row=entryIdentity(old.player);
      if(!row||assigned.has(row.key)||available.has(row.key)||openingNhlRecord(old.player))continue;
      if(row.birth<(g.draft.year-20)+"-01-01")continue;
      const p=old.player;
      p.age=ageOnDate(p,careerDate(g));
      const growth=new RNG(seeded(row.key+"-"+g.year)).int(0,3);
      setPlayerOverall(p,Math.min(p.potential,70,p.ovr+growth));
      p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
      g.draft.prospects.push(old);
      available.add(row.key);
      g.draft.reports[p.id]=reportFor(p,Math.max(18,Math.floor(previous.reports[p.id].confidence*.7)));
    }
    rankDraftClass(g.draft.prospects);
  }
  const user = g.teams.find((t) => t.id === g.user);
  g.draft.interviewsLeft = 10 + Math.max(0, Math.floor(scoutPersuasion(user) / 2));
}
