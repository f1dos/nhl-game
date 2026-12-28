import {leagueBudget} from "./europePay";
import {czechPlayerLevel as referenceLevel} from "./czechReference";
import type { Fixture, Game, InternationalCandidate, Series, Team } from "./types";

const europeanBoost = 1;
const khlAdjustment = -2;

// v5 adjusts the v4 scale after integer roster allocation. The two SHL
// clubs already at 76 in that snapshot keep their grades. In a running
// career use the actual pre-migration team rating instead of club identity.
export function ratingShift(id:LeagueId,club?:string,before?:number) {
  if(id==="KHL")return khlAdjustment;
  const protectedClub=before===undefined
    ? id==="SHL" && (club==="FBK" || club==="SAI")
    : before===76;
  return protectedClub?0:europeanBoost;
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
  VHL: { parent:"KHL", name:"ВХЛ", en:"VHL", region:"Россия", trophy:"Petrov Cup", ru:"Кубок Петрова", games:58, points:2, seeds:16, direct:16, clubs:30, nation:"RUS", level:czechPlayerLevel-5, cap:leagueBudget("VHL") },
  HA: { parent:"SHL", name:"Хоккейаллсвенскан", en:"HockeyAllsvenskan", region:"Sverige", trophy:"HockeyAllsvenskan", ru:"Хоккейаллсвенскан", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"SWE", level:czechPlayerLevel-4, cap:leagueBudget("HA") },
  MESTIS: { parent:"LIIGA", name:"Местис", en:"Mestis", region:"Suomi", trophy:"Mestis", ru:"Местис", games:48, points:3, seeds:4, direct:4, clubs:9, nation:"FIN", level:czechPlayerLevel-10, cap:leagueBudget("MESTIS") },
  MAXA: { parent:"ELH", name:"Maxa liga", en:"Maxa liga", region:"Česko", trophy:"Maxa liga", ru:"Maxa liga", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"CZE", level:czechPlayerLevel-7, cap:leagueBudget("MAXA") },
  SL: { parent:"NL", name:"Swiss League", en:"Swiss League", region:"Schweiz", trophy:"Swiss League", ru:"Swiss League", games:45, points:3, seeds:8, direct:8, clubs:10, nation:"SUI", level:czechPlayerLevel-9, cap:leagueBudget("SL") },
  DEL2: { parent:"DEL", name:"DEL2", en:"DEL2", region:"Deutschland", trophy:"DEL2", ru:"DEL2", games:52, points:3, seeds:10, direct:6, clubs:14, nation:"GER", level:czechPlayerLevel-8, cap:leagueBudget("DEL2") },
  ALPS: { parent:"ICE", name:"Альпийская лига", en:"Alps Hockey League", region:"AT · IT · SI · HR", trophy:"Alps Hockey League", ru:"Альпийская лига", games:36, points:3, seeds:11, direct:5, clubs:13, nation:"AUT", level:czechPlayerLevel-12, cap:leagueBudget("ALPS") },
  SHL2: { parent:"SVK", name:"Первая лига Словакии", en:"TIPOS SHL", region:"Slovensko", trophy:"TIPOS SHL", ru:"Первая лига Словакии", games:44, points:3, seeds:10, direct:6, clubs:12, nation:"SVK", level:czechPlayerLevel-13, cap:leagueBudget("SHL2") },
  NIHL: { parent:"EIHL", name:"NIHL National", en:"NIHL National", region:"United Kingdom", trophy:"NIHL National Playoffs", ru:"Плей-офф NIHL National", games:54, points:2, seeds:8, direct:8, clubs:11, nation:"GBR", level:czechPlayerLevel-15, cap:leagueBudget("NIHL") },
  DIV1: { parent:"METAL", name:"Первый дивизион Дании", en:"Divisionen", region:"Danmark", trophy:"Divisionen", ru:"Первый дивизион Дании", games:33, points:3, seeds:8, direct:8, clubs:12, nation:"DEN", level:czechPlayerLevel-17, cap:leagueBudget("DIV1") },
  NED2: { parent:"NED", name:"Второй дивизион Нидерландов", en:"Tweede divisie", region:"Nederland", trophy:"Tweede divisie", ru:"Второй дивизион Нидерландов", games:12, points:2, seeds:4, direct:4, clubs:13, nation:"NED", level:czechPlayerLevel-20, cap:leagueBudget("NED2") },
} as const;
export const leagues = {...firstDivisions,...secondDivisions};
export type LeagueId = keyof typeof leagues;
export const firstDivisionIds=Object.keys(firstDivisions) as (keyof typeof firstDivisions)[];
export const secondDivisionIds=Object.keys(secondDivisions) as (keyof typeof secondDivisions)[];
export const isSecondDivision=(id:LeagueId):id is keyof typeof secondDivisions=>Object.hasOwn(secondDivisions,id);
export function clubGames(id:LeagueId,team:Pick<Team,"division"|"domesticGames">){
  if(team.domesticGames)return team.domesticGames;
  return id==="NED2"&&team.division==="Zuid"?10:leagues[id].games;
}
export function playoffPlaces(id:LeagueId){
  return id==="KHL"?8:id==="NED2"?2:leagues[id].seeds;
}
export const worldRatingsRevision = 5;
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
  if(id==="LIIGA"&&size===14)return 52;
  if(id==="MESTIS"&&size===10)return 54;
  return leagues[id].games;
}
export function leagueCalendar(id:LeagueId, teams:Team[],year:number):Fixture[]{
  const all=cycle(teams,year-2026);
  const reverse=(round:Pair[])=>round.map(({home,away})=>({home:away,away:home}));
  const both=(rounds:Pair[][])=>[...rounds,...rounds.map(reverse)];
  let rounds:Pair[][];
  if(id==="KHL"){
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
    if(id==="NIHL"){
      // Four more games per club, against the two neighbours on each side.
      const ids=teams.map(t=>t.id);
      rounds.push(...all.map(round=>round.flatMap(({home,away})=>{
        const gap=Math.abs(ids.indexOf(home)-ids.indexOf(away));
        if(Math.min(gap,ids.length-gap)>extra/2)return [];
        const forward=(ids.indexOf(away)-ids.indexOf(home)+ids.length)%ids.length<=extra/2;
        return [forward===(year%2===0)?{home,away}:{home:away,away:home}];
      })).filter(r=>r.length));
    }else if(extra)rounds.push(...both(all.slice(0,extra/2)));
  }
  return rounds.flatMap((r,round)=>r.map((game,i)=>({...game,round,id:round+"-"+i})));
}

export const qualification = (t:Team,rank:number) => {
  const id=t.competition;
  if(!id)return "";
  const l=leagues[id];
  if(rank>playoffPlaces(id))return "out";
  return id==="KHL"||rank<=l.direct?"in":"playin";
};
const series=(a:Team,b:Team):Series=>({a:a.id,b:b.id,wins:[0,0],games:[]});
function pairs(teams:Team[]){
  return teams.slice(0,teams.length/2).map((a,i)=>series(a,teams[teams.length-1-i]));
}
// All supplied rankings use the same regulation tiebreakers as the table.
export function leagueFirstRound(id:LeagueId, ranked:Team[]){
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
  const l=leagues[id];
  if(id==="NL"&&bracket.length===1){
    const loser=ranked.find(t=>[current[0].a,current[0].b].includes(t.id)&&t.id!==current[0].winner)!;
    return [series(loser,ranked.find(t=>t.id===current[1].winner)!)];
  }
  if(id==="NL"&&bracket.length===2)
    return pairs([...ranked.slice(0,6),ranked.find(t=>t.id===bracket[0][0].winner)!,...winners]);
  if(current.length===1)return;
  // Dutch semifinals follow the quarterfinal bracket even after an upset.
  if(id==="NED" && bracket.length===1)
    return [[0,3],[1,2]].map(indices=>pairs(winners.filter(t=>indices.some(i=>current[i].winner===t.id)))[0]);
  if(id==="KHL"&&bracket.length===1){
    const [west,east]=["West","East"].map(c=>winners.filter(t=>t.conference===c));
    return [series(west[0],east[3]),series(east[1],west[2]),series(east[0],west[3]),series(west[1],east[2])];
  }
  if(id==="KHL"&&bracket.length===2)return [0,2].map(n=>pairs(winners.filter(t=>current.slice(n,n+2).some(s=>s.winner===t.id)))[0]);
  if(bracket.length===1 && l.direct && l.direct<l.seeds)return pairs([...ranked.slice(0,l.direct),...winners]);
  return pairs(winners);
}
export function seriesFormat(id:LeagueId|undefined,round:number) {
  if(id==="NED2")return 1;
  if(id==="NIHL")return round===0 ? "aggregate":1;
  if(id==="DIV1")return 2;
  if(id==="VHL"||id==="SL"||id==="MESTIS")return 4;
  if(id==="MAXA"&&round>0)return round===3?4:3;
  if(id==="NED")return round===0 ? 2 : 3;
  if(id==="EIHL")return round===0 ? "aggregate":1;
  if(id==="NL"&&round<2)return "points";
  if(!id||round>0||id==="KHL"||id==="METAL")return 4;
  return id==="LIIGA"||id==="ELH"||id==="SVK"?3:2;
}
export function firstHome(g:Game,s:Series){
  const n=s.wins[0]+s.wins[1];
  const fmt=seriesFormat(g.competition,g.playoffRound);
  if(fmt==="aggregate"||fmt==="points")return n===1;
  if(fmt===2)return n!==1;
  if(fmt===3||g.competition==="METAL")return n%2===0;
  return [0,1,4,6].includes(n);
}
export function registerSeriesResult(g:Game,s:Series,winner:string,random:()=>number) {
  const fmt=seriesFormat(g.competition,g.playoffRound);
  if(typeof fmt==="number"){if(s.wins.includes(fmt))s.winner=winner;return;}
  if(s.games.length<2)return;
  const diff=s.games.reduce((n,r)=>n+(r.home===s.a?1:-1)*(r.goals[0]-r.goals[1]),0);
  // A split Swiss tie or a level two-leg aggregate is settled by a deciding
  // overtime. Keep it separate from the stats of the two scheduled legs.
  const lead=fmt==="points"?s.wins[0]-s.wins[1]:diff;
  if(lead!==0)s.winner=lead>0?s.a:s.b;
  else {
    const power=(id:string)=>g.teams.find(t=>t.id===id)?.strengthRating??70;
    const chance=1/(1+Math.exp((power(s.b)-power(s.a))*.07-.08));
    s.winner=s.tiebreak=random()<chance?s.a:s.b;
  }
}
