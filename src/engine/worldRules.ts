import polishRounds from "../data/polish-rounds.json";
import {expandedLower,expandedTop,expanded} from "./expandedRules";
import {leagueBudget} from "./europePay";
import {czechPlayerLevel as referenceLevel} from "./czechReference";
import type { Fixture, Game, InternationalCandidate, Series, Team } from "./types";

const europeanBoost = 1;
const khlAdjustment = -2;

// v5 adjusts the v4 scale after integer roster allocation. The two SHL
// clubs already at 76 in that snapshot keep their grades. In a running
// career use the actual pre-migration team rating instead of club identity.
export const shlClubAdjustment=(club?:string)=>club==="BIF"||club==="FHC"?-1:0;
export function ratingShift(id:LeagueId,club?:string,before?:number) {
  if(expanded(id))return 0;
  if(id==="KHL")return khlAdjustment;
  const protectedClub=before===undefined
    ? id==="SHL" && (club==="FBK" || club==="SAI")
    : before===76;
  return (protectedClub?0:europeanBoost)+(id==='SHL'?shlClubAdjustment(club):0);
}

// Nominal player level for recruitment and annual calibration. Exceptions
// above affect real rosters without redistributing the skipped points.
const czechPlayerLevel=referenceLevel+europeanBoost;
const firstDivisions = {
  KHL:   { name:"КХЛ", en:"KHL", region:"Eurasia", trophy:"Gagarin Cup", ru:"Кубок Гагарина", games:68, points:2, seeds:16, direct:0, clubs:22, nation:"RUS", level:referenceLevel+2+khlAdjustment, cap:leagueBudget("KHL") },
  SHL:   { name:"SHL", en:"SHL", region:"Sverige", trophy:"Le Mat Trophy", ru:"Кубок Ле Мата", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"SWE", level:czechPlayerLevel+2, cap:leagueBudget("SHL") },
  LIIGA: { name:"Liiga", en:"Liiga", region:"Suomi", trophy:"Kanada-malja", ru:"Канадская чаша", games:64, points:3, seeds:12, direct:4, clubs:17, nation:"FIN", level:czechPlayerLevel, cap:leagueBudget("LIIGA") },
  ELH:   { name:"Экстралига Чехии", en:"Czech Extraliga", region:"Česko", trophy:"Masaryk Cup", ru:"Кубок Масарика", games:52, points:3, seeds:12, direct:4, clubs:14, nation:"CZE", level:czechPlayerLevel, cap:leagueBudget("ELH") },
  NL:    { name:"National League", en:"National League", region:"Schweiz", trophy:"National League", ru:"Чемпионат Швейцарии", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"SUI", level:czechPlayerLevel+1, cap:leagueBudget("NL") },
  DEL:   { name:"DEL", en:"DEL", region:"Deutschland", trophy:"DEL", ru:"Чемпионат Германии", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"GER", level:czechPlayerLevel-2, cap:leagueBudget("DEL") },
  ICE:   { name:"ICE Hockey League", en:"ICE Hockey League", region:"AT · IT · SI · HU", trophy:"ICE Hockey League", ru:"ICE Hockey League", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"AUT", level:czechPlayerLevel-5, cap:leagueBudget("ICE") },
  SVK:   { name:"Экстралига Словакии", en:"Slovak Extraliga", region:"Slovensko", trophy:"Vladimír Dzurilla Trophy", ru:"Кубок Владимира Дзуриллы", games:54, points:3, seeds:10, direct:6, clubs:12, nation:"SVK", level:czechPlayerLevel-5, cap:leagueBudget("SVK") },
  EIHL:  { name:"EIHL", en:"EIHL", region:"United Kingdom", trophy:"Playoff Championship", ru:"Плей-офф EIHL", games:54, points:2, seeds:8, direct:8, clubs:10, nation:"GBR", level:czechPlayerLevel-7, cap:leagueBudget("EIHL") },
  METAL: { name:"Metal Ligaen", en:"Metal Ligaen", region:"Danmark", trophy:"Danish Championship", ru:"Чемпионат Дании", games:48, points:3, seeds:8, direct:8, clubs:9, nation:"DEN", level:czechPlayerLevel-8, cap:leagueBudget("METAL") },
  NED:   { name:"Эредивизи", en:"Eredivisie", region:"Nederland", trophy:"Dutch Championship", ru:"Чемпионат Нидерландов", games:24, points:3, seeds:8, direct:8, clubs:13, nation:"NED", level:czechPlayerLevel-14, cap:leagueBudget("NED") },
} as const;
// Each competition has its own calendar, playoff field and rating baseline.
// Parent identifies the higher competition, not a farm-club affiliation.
const secondDivisions = {
  ...expandedLower,
  VHL: { parent:"KHL", name:"ВХЛ", en:"VHL", region:"Россия", trophy:"Petrov Cup", ru:"Кубок Петрова", games:58, points:2, seeds:16, direct:16, clubs:30, nation:"RUS", level:czechPlayerLevel-5, cap:leagueBudget("VHL") },
  HA: { parent:"SHL", name:"Хоккейаллсвенскан", en:"HockeyAllsvenskan", region:"Sverige", trophy:"HockeyAllsvenskan", ru:"Хоккейаллсвенскан", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"SWE", level:czechPlayerLevel-4, cap:leagueBudget("HA") },
  MESTIS: { parent:"LIIGA", name:"Местис", en:"Mestis", region:"Suomi", trophy:"Mestis", ru:"Местис", games:48, points:3, seeds:4, direct:4, clubs:9, nation:"FIN", level:czechPlayerLevel-10, cap:leagueBudget("MESTIS") },
  MAXA: { parent:"ELH", name:"Maxa liga", en:"Maxa liga", region:"Česko", trophy:"Maxa liga", ru:"Maxa liga", games:52, points:3, seeds:12, direct:4, clubs:14, nation:"CZE", level:czechPlayerLevel-7, cap:leagueBudget("MAXA") },
  SL: { parent:"NL", name:"Swiss League", en:"Swiss League", region:"Schweiz", trophy:"Swiss League", ru:"Swiss League", games:45, points:3, seeds:8, direct:8, clubs:10, nation:"SUI", level:czechPlayerLevel-9, cap:leagueBudget("SL") },
  DEL2: { parent:"DEL", name:"DEL2", en:"DEL2", region:"Deutschland", trophy:"DEL2", ru:"DEL2", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"GER", level:czechPlayerLevel-8, cap:leagueBudget("DEL2") },
  ALPS: { parent:"ICE", name:"Альпийская лига", en:"Alps Hockey League", region:"AT · IT · SI · HR", trophy:"Alps Hockey League", ru:"Альпийская лига", games:36, points:3, seeds:11, direct:5, clubs:13, nation:"AUT", level:czechPlayerLevel-12, cap:leagueBudget("ALPS") },
  SHL2: { parent:"SVK", name:"Первая лига Словакии", en:"TIPOS SHL", region:"Slovensko", trophy:"TIPOS SHL", ru:"Первая лига Словакии", games:44, points:3, seeds:10, direct:6, clubs:12, nation:"SVK", level:czechPlayerLevel-13, cap:leagueBudget("SHL2") },
  NIHL: { parent:"EIHL", name:"NIHL National", en:"NIHL National", region:"United Kingdom", trophy:"NIHL National Playoffs", ru:"Плей-офф NIHL National", games:54, points:2, seeds:8, direct:8, clubs:11, nation:"GBR", level:czechPlayerLevel-15, cap:leagueBudget("NIHL") },
  DIV1: { parent:"METAL", name:"Первый дивизион Дании", en:"Divisionen", region:"Danmark", trophy:"Divisionen", ru:"Первый дивизион Дании", games:33, points:3, seeds:8, direct:8, clubs:12, nation:"DEN", level:czechPlayerLevel-17, cap:leagueBudget("DIV1") },
  NED2: { parent:"NED", name:"Второй дивизион Нидерландов", en:"Tweede divisie", region:"Nederland", trophy:"Tweede divisie", ru:"Второй дивизион Нидерландов", games:12, points:2, seeds:4, direct:4, clubs:13, nation:"NED", level:czechPlayerLevel-20, cap:leagueBudget("NED2") },
} as const;
export const leagues = {...firstDivisions,...secondDivisions,...expandedTop};
export type LeagueId = keyof typeof leagues;
export const firstDivisionIds=Object.keys(firstDivisions) as (keyof typeof firstDivisions)[];
export const secondDivisionIds=Object.keys(secondDivisions) as (keyof typeof secondDivisions)[];
export const isSecondDivision=(id:LeagueId):id is keyof typeof secondDivisions=>Object.hasOwn(secondDivisions,id);
function htvGames(d:string){
  if(d==="Östra")return 30;
  if(d.startsWith("Syd"))return 36;
  if(d.startsWith("Norr"))return 20;
  return d==="Väst A"?32:d==="Väst B"?24:28;
}
export function clubGames(id:LeagueId,team:Pick<Team,"division"|"domesticGames"|"split"|"legacyDraw">){
  if(id==="HUN2"){
    if(team.legacyDraw)return 26;
    if(team.split)return team.split.seed<=6?17:19;
  }
  if(id==="ROU"&&team.split)return team.split.seed<=4?20:26;
  if(team.domesticGames)return team.domesticGames;
  if(id==="OBER")return team.division==="Nord"?44:52;
  if(id==="HTV")return htvGames(team.division);
  if(id==="HET"&&team.division==="Norra")return 36;
  return id==="NED2"&&team.division==="Zuid"?10:leagues[id].games;
}
export function playoffPlaces(id:LeagueId){
  return id==="KHL"?8:id==="NED2"?2:leagues[id].seeds;
}
export const worldRatingsRevision = 6;
export const worldRatingModel = `World 2026/27 v${worldRatingsRevision}`;
export function clubTitle(t:Pick<Team,"name"|"city"|"competition">) {
  return t.competition && t.name.toLowerCase().includes(t.city.toLowerCase())?t.name:t.city+" "+t.name;
}
export const leagueIds = Object.keys(leagues) as LeagueId[];
export function playingLeague(id:LeagueId):InternationalCandidate["league"] {
  return id==="LIIGA"?"Liiga":id==="ELH"?"Czech":id==="METAL"?"Metal Ligaen":id==="NED"?"Eredivisie":id;
}
const playerLevels=new Map<string,number>(leagueIds.map(id=>[playingLeague(id),leagues[id].level]));
export const europeanPlayerMean=(league?:string)=>league ? playerLevels.get(league) : undefined;
export const trophy = (id: LeagueId | undefined, ru:boolean) => id ? (ru ? leagues[id].ru : leagues[id].trophy) : ru ? "Кубок Стэнли" : "Stanley Cup";
export function matchNounRu(count:number) {
  const form=new Intl.PluralRules("ru").select(count);
  return form==="one"?"матч":form==="few"?"матча":"матчей";
}
export function seasonGames(g:Game) {
  return g.competition ? clubGames(g.competition,g.teams.find(t=>t.id===g.user)!) : g.schedule.length / 16;
}
type Pair = Pick<Fixture,"home"|"away">;
function cycle(teams:Team[], offset:number) {
  const ring=teams.map(t=>t.id);
  ring.push(...ring.splice(0,offset%ring.length));
  if (ring.length%2) ring.push("");
  const rounds:Pair[][]=[];
  for(let n=0;n<ring.length-1;n++){
    const games:Pair[]=[];
    for(let i=0;i<ring.length/2;i++){
      const a=ring[i], b=ring[ring.length-1-i];
      if(a&&b) games.push((i===0?n:i)%2 ? {home:b,away:a}:{home:a,away:b});
    }
    rounds.push(games);
    ring.splice(1,0,ring.pop()!);
  }
  return rounds;
}

export function domesticName(g:Game,ru:boolean){
  if(g.competition==="MESTIS"&&g.teams.length===10)return "Liiga II";
  if(!g.competition)return "NHL";
  return ru?leagues[g.competition].name:leagues[g.competition].en;
}
export function divisionGames(id:LeagueId,size:number){
  if(id==="NOR"&&size===10)return 45;
  if(id==="NOR2"&&size===7)return 36;
  if(id==="LIIGA"&&size===14)return 52;
  if(id==="MESTIS"&&size===10)return 54;
  return leagues[id].games;
}
export function leagueCalendar(id:LeagueId, teams:Team[],year:number):Fixture[]{
  const all=cycle(teams,year-2026);
  const reverse=(round:Pair[])=>round.map(({home,away})=>({home:away,away:home}));
  const both=(rounds:Pair[][])=>[...rounds,...rounds.map(reverse)];
  let rounds:Pair[][];
  if(id==="POL2"&&teams.length===5){
    // PZHL publishes double-header weekends. Reverse venues in alternate seasons.
    rounds=polishRounds.map(day=>day.pairs.map(([home,away])=>year%2?{home:away,away:home}:{home,away}));
  }else if(id==="HET"||id==="HTV"||id==="OBER"||id==="PWHL"||id==="HUN2"){
    // Two groups, one calendar. Odd-sized groups need an idle team on each matchday.
    const groups=[...new Set(teams.map(t=>t.division))].map(d=>teams.filter(t=>t.division===d));
    const local=groups.map(pool=>{
      const first=cycle(pool,year-2026);
      // Only Östra plays each opponent twice. The other pools have four meetings.
      if(id==="OBER"||id==="HTV"&&pool[0].division!=="Östra")
        return [...both(first),...both(cycle(pool,year-2025))];
      if(id==="PWHL")return [...both(first),...both(first.slice(0,4))];
      return both(first);
    });
    rounds=Array.from({length:Math.max(...local.map(days=>days.length))},()=>[]);
    for(const days of local)days.forEach((r,i)=>rounds[Math.round(i*(rounds.length-1)/(days.length-1))].push(...r));
    if(id==="PWHL"||id==="HUN2"&&teams[0].legacyDraw){
      const [a,b]=groups;
      const cross=a.map((_,i)=>a.map((club,j)=>({home:club.id,away:b[(i+j)%b.length].id})));
      rounds.push(...both(cross));
    }
  }else if(id==="KHL"){
    // Two games against everyone, two more within the conference. Three
    // extra home opponents and three away in each eleven-team conference.
    const extra=["West","East"].map(side=>{
      const clubs=teams.filter(t=>t.conference===side);
      const local=cycle(clubs,0);
      const index=new Map(clubs.map((t,i)=>[t.id,i]));
      const derbies=local.map(r=>r.flatMap(({home,away})=>{
        const gap=(index.get(away)!-index.get(home)!+clubs.length)%clubs.length;
        if(Math.min(gap,clubs.length-gap)>3)return [];
        return (gap<=3)===(year%2===0)?[{home,away}]:[{home:away,away:home}];
      }));
      return [...both(local),...derbies];
    });
    const regional=extra[0].map((r,i)=>[...r,...extra[1][i]]);
    rounds=[...all,...regional.slice(0,11),...all.map(reverse),...regional.slice(11)];
  }else if(id==="NED2"){
    // Two independent pools, seven clubs in the north and six in the south.
    const pool=(name:string)=>both(cycle(teams.filter(t=>t.division===name),year-2026));
    const north=pool("Noord"),south=pool("Zuid");
    rounds=north.map(r=>[...r]);
    south.forEach((r,i)=>rounds[Math.round(i*(north.length-1)/(south.length-1))].push(...r));
  }else{
    const games=divisionGames(id,teams.length), opponents=teams.length-1;
    const repeats=Math.floor(games/(opponents*2));
    rounds=Array.from({length:repeats},()=>both(all)).flat();
    // An unpaired round robin must split home ice evenly (±1 for even
    // leagues). Orient the circle by distance and swap hosts next year.
    if(Math.floor(games/opponents)%2){
      const ids=teams.map(t=>t.id).sort();
      rounds.push(...all.map(round=>round.map(({home,away})=>{
        const gap=(ids.indexOf(away)-ids.indexOf(home)+ids.length)%ids.length;
        const forward=gap*2===ids.length?home<away:gap*2<ids.length;
        return forward===(year%2===0)?{home,away}:{home:away,away:home};
      })));
    }
    const extra=games%opponents;
    if(id==="WHL"&&extra===2&&teams.length%2===1){
      // A third full cycle leaves two games per club. Colour the odd ring in
      // three dates rather than giving each of its 23 edges its own matchday.
      const last:Pair[][]=[[],[],[]];
      teams.forEach((t,i)=>{
        const u=teams[(i+1)%teams.length];
        last[i===teams.length-1?2:i%2].push(year%2?{home:u.id,away:t.id}:{home:t.id,away:u.id});
      });
      rounds.push(...last);
    }else if(id==="NIHL"){
      // Four more games per club, against the two neighbours on each side.
      const ids=teams.map(t=>t.id);
      rounds.push(...all.map(round=>round.flatMap(({home,away})=>{
        const gap=Math.abs(ids.indexOf(home)-ids.indexOf(away));
        if(Math.min(gap,ids.length-gap)>extra/2)return [];
        const forward=(ids.indexOf(away)-ids.indexOf(home)+ids.length)%ids.length<=extra/2;
        return [forward===(year%2===0)?{home,away}:{home:away,away:home}];
      })).filter(r=>r.length));
    }else if(extra&&teams.length%2){
      // A prefix of a round robin gives a different number of byes to each club.
      // Each cyclic neighbour contributes one game at home and one on the road.
      const ids=teams.map(t=>t.id);
      rounds.push(...all.map(round=>round.flatMap(({home,away})=>{
        const gap=(ids.indexOf(away)-ids.indexOf(home)+ids.length)%ids.length;
        if(Math.min(gap,ids.length-gap)>extra/2)return [];
        return [gap<ids.length/2?{home,away}:{home:away,away:home}];
      })).filter(r=>r.length));
    }else if(extra){
      rounds.push(...both(all.slice(0,Math.floor(extra/2))));
      if(extra%2){
        // Pair opposite hosts from the odd full cycle. A single extra round must not
        // leave half the league with a two-game home advantage.
        const balance=new Map(teams.map(t=>[t.id,0]));
        for(const day of rounds)for(const {home,away} of day){
          balance.set(home,balance.get(home)!+1);balance.set(away,balance.get(away)!-1);
        }
        const order=[...balance.keys()].sort((a,b)=>balance.get(a)!-balance.get(b)!);
        const mid=order.length/2;
        rounds.push(order.slice(0,mid).map((home,i)=>({home,away:order[i+mid]})));
      }
    }
  }
  if(id==="HUN2"&&teams.every(t=>t.split)){
    const order=teams.slice().sort((a,b)=>a.split!.seed-b.split!.seed);
    const top=cycle(order.slice(0,6),0),lower=cycle(order.slice(6),0);
    // Single round robin. Circle draw gives 2/3 and 3/4 home dates.
    for(let i=0;i<7;i++)rounds.push([...(top[i]??[]),...lower[i]]);
  }
  if(id==="ROU"&&teams.every(t=>t.split)){
    const order=teams.slice().sort((a,b)=>a.split!.seed-b.split!.seed);
    const top=both(cycle(order.slice(0,4),year-2026)),bottom=both(cycle(order.slice(4),year-2026));
    for(let i=0;i<12;i++)rounds.push([...bottom[i%6],...(i%2?top[i>>1]:[])]);
  }
  return rounds.flatMap((r,round)=>r.map((game,i)=>({...game,round,id:round+"-"+i})));
}

export function playoffRounds(id:LeagueId){
  if(["HET","OBER","NL","AHL"].includes(id))return 5;
  if(["NOR2","NED2","MESTIS"].includes(id))return 2;
  const {seeds,direct}=leagues[id];
  return Math.log2(direct===seeds||!direct?seeds:direct+(seeds-direct)/2)+(direct&&direct<seeds?1:0);
}
export function playoffPool(t:Team,ranked:Team[]){
  const id=t.competition!;
  if(id==="POL2")return ranked.slice().sort((a,b)=>Number(!!a.postseasonBarred)-Number(!!b.postseasonBarred));
  if(id==="HUN2"&&!t.split)return ranked.filter(c=>c.conference===t.conference);
  if(id==="NCAA"){
    const qualified=leagueFirstRound(id,ranked).flatMap(s=>[s.a,s.b]);
    return [...ranked.filter(c=>qualified.includes(c.id)),...ranked.filter(c=>!qualified.includes(c.id))];
  }
  if(id==="HTV")return regionalSeeds(ranked,conference(t));
  if(id==="AHL"||id==="ECHL"||id==="HET"||id==="OBER")return ranked.filter(c=>c.division===t.division);
  if(byConference(id)||id==="KHL"||id==="NED2")return ranked.filter(c=>c.conference===t.conference);
  return ranked;
}
export function playoffLine(t:Team){
  const id=t.competition!;
  if(id==="AHL"){
    const cutoff=t.division==="Pacific"?7:t.division==="North"?6:5;
    return {cutoff,direct:8-cutoff};
  }
  if(id==="POL2"&&t.legacyDraw)return {cutoff:8,direct:8};
  if(id==="ECHL"||id==="HUN2"&&!t.split)return {cutoff:4,direct:4};
  if(id==="HTV")return {cutoff:4,direct:4};
  if(id==="HET"||id==="OBER")return {cutoff:10,direct:6};
  if(id==="USHL")return {cutoff:6,direct:2};
  if(byConference(id))return {cutoff:leagues[id].seeds/2,direct:leagues[id].seeds/2};
  const cutoff=playoffPlaces(id),n=leagues[id].direct;
  return {cutoff,direct:n&&n<cutoff?n:cutoff};
}
export const qualification = (t:Team,rank:number) => {
  const id=t.competition;
  if(!id)return "";
  if(t.postseasonBarred)return "out";
  const {cutoff,direct}=playoffLine(t);
  return rank>cutoff?"out":rank<=direct?"in":"playin";
};
import {iceDraw} from "./icePlayoffPick";
const series=(a:Team,b:Team):Series=>({a:a.id,b:b.id,wins:[0,0],games:[]});
function pairs(teams:Team[]){
  return teams.slice(0,teams.length/2).map((a,i)=>series(a,teams[teams.length-1-i]));
}
const conference=(t:Team)=>t.division.split(" ")[0].replace(/^East.*/,"East").replace(/^West.*/,"West");
function pools(ranked:Team[],which=(t:Team)=>t.division){
  return [...new Set(ranked.map(which))].map(d=>ranked.filter(t=>which(t)===d));
}
function byConference(id:LeagueId){
  return ["PWHL","OHL","WHL","QMJHL","USHL"].includes(id);
}
// Pool leaders receive a place before the best remaining points-per-game
// records. The western and northern pools have different schedule lengths.
function regionalSeeds(ranked:Team[],region:string){
  const pool=ranked.filter(t=>conference(t)===region);
  const leaders=new Set(pools(pool).map(list=>list[0]));
  const rate=(t:Team)=>t.record.pts/Math.max(1,t.record.gp);
  return pool.sort((a,b)=>Number(leaders.has(b))-Number(leaders.has(a))||rate(b)-rate(a));
}
const ahlPlaces=(n:number)=>n===10?7:n===8?6:5;
// All supplied rankings use the same regulation tiebreakers as the table.
export function leagueFirstRound(id:LeagueId, ranked:Team[]){
  if(id==="ICE")return iceDraw(ranked.slice(6,8),ranked.slice(8,10));
  if(id==="POL2")return pairs(ranked.filter(t=>!t.postseasonBarred).slice(0,ranked[0].legacyDraw?8:4));
  if(id==="HUN2"&&!ranked[0].split)return pools(ranked,conference).flatMap(pool=>pairs(pool.slice(0,4)));
  if(id==="HTV")return ["Norr","Väst","Östra","Syd"].flatMap(region=>pairs(regionalSeeds(ranked,region).slice(0,4)));
  if(id==="HET"||id==="OBER")return pools(ranked).flatMap(pool=>pairs(pool.slice(6,10)));
  if(id==="AHL")return pools(ranked).flatMap(pool=>{const n=ahlPlaces(pool.length);return pairs(pool.slice(8-n,n))});
  if(id==="ECHL")return pools(ranked).flatMap(pool=>pairs(pool.slice(0,4)));
  if(byConference(id))return pools(ranked,conference).flatMap(pool=>id==="USHL"?pairs(pool.slice(2,6)):pairs(pool.slice(0,leagues[id].seeds/2)));
  if(id==="NCAA"){
    const automatic=pools(ranked).filter(pool=>pool[0].division!=="Independent").map(pool=>pool[0]);
    const invites=ranked.filter(t=>!automatic.includes(t)).slice(0,16-automatic.length);
    return pairs(ranked.filter(t=>invites.includes(t)||automatic.includes(t)));
  }
  if(id==="KHL")return ["West","East"].flatMap(c=>pairs(ranked.filter(t=>t.conference===c).slice(0,8)));
  if(id==="NED2"){
    const [n1,n2]=ranked.filter(t=>t.division==="Noord");
    const [s1,s2]=ranked.filter(t=>t.division==="Zuid");
    return [series(n1,s2),series(s1,n2)];
  }
  if(id==="NL")return [series(ranked[6],ranked[7]),series(ranked[8],ranked[9])];
  const l=leagues[id];
  return pairs(ranked.slice(l.direct===l.seeds?0:l.direct,l.seeds));
}
export function leagueNextRound(id:LeagueId, ranked:Team[], bracket:Series[][]):Series[]|undefined {
  const current=bracket.at(-1)!;
  const winners=ranked.filter(t=>current.some(s=>s.winner===t.id));
  if(id==="ICE"&&bracket.length===1)return iceDraw(ranked.slice(0,4),[...ranked.slice(4,6),...winners]);
  const l=leagues[id];
  if(current.length>1){
    if(id==="AHL"&&bracket.length===1)
      return pools(ranked).flatMap(pool=>pairs(pool.filter((t,i)=>i<8-ahlPlaces(pool.length)||winners.includes(t))));
    if(id==="OBER"&&bracket.length===1){
      const cross=["Nord","Süd"].map(region=>ranked.filter(t=>t.division===region).filter((t,i)=>i<6||winners.includes(t)));
      return cross[0].map((t,i)=>i<4?series(t,cross[1][7-i]):series(cross[1][7-i],t));
    }
    if(id==="HTV"&&bracket.length===1)return pools(winners,conference).flatMap(pairs);
    if((id==="HET"||id==="USHL")&&bracket.length===1)
      return pools(ranked,conference).flatMap(pool=>pairs(pool.filter((t,i)=>i<(id==="HET"?6:2)||winners.includes(t))));
    if((id==="AHL"||id==="ECHL")&&winners.length>4)return pools(winners).flatMap(pairs);
    if((id==="AHL"||id==="ECHL")&&winners.length===4)
      return pools(winners,id==="AHL"?t=>["North","Atlantic"].includes(t.division)?"E":"W":conference).flatMap(pairs);
    if((id==="HET"||byConference(id))&&winners.length>2)return pools(winners,conference).flatMap(pairs);
  }
  // Both Latvian competitions fix the semifinal paths, even after an upset.
  if((id==="OHLV"||id==="LAT2")&&bracket.length===1)
    return [0,1].map(i=>series(ranked[i],ranked.find(t=>t.id===current[1-i].winner)!));
  if(id==="NL"&&bracket.length===1){
    const loser=ranked.find(t=>[current[0].a,current[0].b].includes(t.id)&&t.id!==current[0].winner)!;
    return [series(loser,ranked.find(t=>t.id===current[1].winner)!)];
  }
  // The Swiss play-in awards the two spots, not the seeds. A seventh
  // seed that qualifies on its second chance still ranks above eighth.
  if(id==="NL"&&bracket.length===2)
    return pairs(ranked.filter((t,i)=>i<6 || t.id===bracket[0][0].winner || winners.includes(t)));
  if(current.length===1)return;
  // Dutch semifinals follow the quarterfinal bracket even after an upset.
  if(id==="NED" && bracket.length===1)
    return [[0,3],[1,2]].map(indices=>pairs(winners.filter(t=>indices.some(i=>current[i].winner===t.id)))[0]);
  if(id==="KHL"&&bracket.length===1){
    const [west,east]=["West","East"].map(c=>winners.filter(t=>t.conference===c));
    return [series(west[0],east[3]),series(east[1],west[2]),series(east[0],west[3]),series(west[1],east[2])];
  }
  if(id==="KHL"&&bracket.length===2)return [0,2].map(n=>pairs(winners.filter(t=>current.slice(n,n+2).some(s=>s.winner===t.id)))[0]);
  // An existing 10-club Czech bracket still has six clubs on a bye.
  if(id==="MAXA"&&bracket.length===1&&current.length===2)return pairs([...ranked.slice(0,6),...winners]);
  if(bracket.length===1 && l.direct && l.direct<l.seeds)return pairs([...ranked.slice(0,l.direct),...winners]);
  return pairs(winners);
}
export function seriesFormat(id:LeagueId|undefined,round:number) {
  if(id==="AHL")return round===0?2:round<3?3:4;
  if(id==="NCAA")return 1;
  if(id==="OBER")return round===0?2:round===1?3:4;
  if(id==="HTV")return 2;
  if(id==="HET")return round===0?2:round===4?4:3;
  if(id==="HUN2")return round<2?2:3;
  if(id==="USHL"||id==="HUN"||id==="FRA2"||id==="ROU")return round===0?2:3;
  if(id==="PWHL"||id==="POL2"||id==="BLR2"||id==="KAZ2"||id==="NOR2")return 3;
  if(id==="OHLV")return round===0?3:4;
  if(id==="LAT2")return round===0?"aggregate":round===1?2:3;
  if(id==="BELR"&&round===0)return 2;
  if(id&&expanded(id))return 4;
  if(id==="NED2")return 1;
  if(id==="NIHL")return round===0 ? "aggregate":1;
  if(id==="DIV1")return 2;
  if(id==="VHL"||id==="SL"||id==="MESTIS")return 4;
  if(id==="MAXA"&&round>0)return round===1?3:4;
  if(id==="NED")return round===0 ? 2 : 3;
  if(id==="EIHL")return round===0 ? "aggregate":1;
  if(id==="NL"&&round<2)return "aggregate";
  if(!id||round>0||id==="KHL"||id==="METAL")return 4;
  return id==="LIIGA"||id==="ELH"||id==="SVK"?3:2;
}
export function higherSeedHosts(league:LeagueId|undefined,round:number,n:number){
  const fmt=seriesFormat(league,round);
  if(fmt==="aggregate")return n===1;
  if(league==="SHL"&&round===0)return n>0;
  if(fmt===2)return n!==1;
  if(league==="DEL2"||league==="NL"||league==="SL")return n%2===0;
  if(league==="POL2"||(league==="MAXA"&&round===1))return n<2||n===4;
  if(fmt===3||league==="METAL")return n%2===0;
  return [0,1,4,6].includes(n);
}
export function firstHome(g:Game,s:Series){
  return higherSeedHosts(g.competition,g.playoffRound,Math.max(s.games.length,s.wins[0]+s.wins[1]));
}
export type AggregateLeg={first:boolean;lead:number;chl?:"league"|"tie"|"final";singleOvertime?:boolean};
export function legContext(g:Game,s:Series,home:string):AggregateLeg|undefined{
  // Czech I. liga 2026/27, games 1373–76, 1393–96, 1405–10, 1415–17
  // are the exceptions to one OT plus a shootout.
  if(g.competition==="MAXA" && s.games.length<(g.playoffRound===0?2:4))
    return {first:false,lead:0,singleOvertime:true};
  if(seriesFormat(g.competition,g.playoffRound)!=="aggregate")return;
  const opener=s.games[0];
  if(!opener)return {first:true,lead:0};
  const side=opener.home===home?0:1;
  return {first:false,lead:opener.goals[side]-opener.goals[1-side]};
}
export function seriesTotals(s:Series):[number,number]{
  const score:[number,number]=[0,0];
  for(const game of s.games){
    const home=game.home===s.a?0:1;
    score[home]+=game.goals[0];
    score[1-home]+=game.goals[1];
  }
  return score;
}
export function displayedSeries(g:Game,s:Series):number[]{
  const index=g.bracket.findIndex(r=>r.includes(s));
  const rule=seriesFormat(g.competition,index<0?g.playoffRound:index);
  if(rule!=="aggregate"&&rule!==1)return s.wins;
  // Older Swiss play-ins were settled by games won and a separate decider.
  if(g.competition==="NL"&&s.tiebreak)return s.wins;
  return seriesTotals(s);
}
export function registerSeriesResult(g:Game,s:Series,winner:string,random:()=>number) {
  const legacySemi=g.competition==="MAXA"&&g.bracket[0]?.length===2&&g.playoffRound===2;
  const fmt=legacySemi?3:seriesFormat(g.competition,g.playoffRound);
  if(typeof fmt==="number"){if(s.wins.includes(fmt))s.winner=winner;return;}
  if(s.games.length<2)return;
  const [a,b]=seriesTotals(s);
  const lead=a-b;
  if(lead!==0)s.winner=lead>0?s.a:s.b;
  else {
    // Compatibility for imported results that have no deciding OT event.
    const power=(id:string)=>g.teams.find(t=>t.id===id)?.strengthRating??70;
    const chance=1/(1+Math.exp((power(s.b)-power(s.a))*.07-.08));
    s.winner=s.tiebreak=random()<chance?s.a:s.b;
  }
}
