import { syncPlayingStyle } from "./playingStyle";
import {linkEntryIdentity} from "./prospectIndex";
import {withNhlStatus, directNegotiationBlock} from "./nhlReserve";
import {northCareer,developmentAge} from "./expandedRules";
import {openMarket} from "./expandedRules";
import { ageOnDate, careerDate } from "./playerAge";
import {roundMoney,wageRound,foreignDemand,usdPerEuro} from "./europePay";
import type { Game, Player, InternationalCandidate as Candidate } from "./types";
import { createPlayer, northReference, setPlayerOverall } from "./database";
import { foreignClubList, approachForeignClub, knownPlayers, directoryClubs } from "./worldDatabase";
import { leagueIds, playingLeague, type LeagueId } from "./worldRules";
import { normalizeExternalRating } from "./franchiseWorld";
import { SCOUT_LEAGUE_PLAYERS } from "../data/scouting-leagues-2026-27";
import { askingSalary } from "./contracts";
import { stableHash } from "./potential";
import { RNG } from "./random";
import { tx } from "./text";

export const northLeagues=["NHL","AHL","OHL","WHL","USHL"] as const;
type North=typeof northLeagues[number];
export type MarketLeague=North|LeagueId;
export const isNorth=(league:MarketLeague):league is North=>northLeagues.includes(league as North);
export type Destination={id:string;name:string;logo?:string;color?:string};
type Club=Destination & {players:Player[]};

const youth=new Map<"WHL"|"USHL",Player[]>();
function juniorRoster(league:"WHL"|"USHL"){
  if(!youth.has(league)){
    const players=SCOUT_LEAGUE_PLAYERS[league].map(line=>{
      const {ovr,potential}=normalizeExternalRating(league,line.age,line.ovr,line.potential,line);
      const p=createPlayer(new RNG(stableHash(line.id)),line.id,line.pos,ovr);
      p.number=line.number;p.age=line.age;p.name=line.name;p.league=league;
      p.nation=line.nation;p.estimatedNation=!line.nation||line.nation==="—";
      p.currentClub=line.club;p.leagueSource="hockeytech";p.identitySource="hockeytech";
      p.salary=p.years=p.contractRemainingValue=0;
      setPlayerOverall(p,ovr);
      syncPlayingStyle(p);
      p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
      linkEntryIdentity(p,2026);
      p.potential=potential;
      return p;
    });
    youth.set(league,players);
  }
  return youth.get(league)!;
}

function northClubs(g:Game,league:North):Club[]{
  if(league==="USHL"||league==="WHL"||league==="OHL"){
    const junior=league==="OHL" ? (g.competition ? northReference().juniorPlayers:g.juniorPlayers)??[] : juniorRoster(league);
    const clubs=new Map<string,Club>();
    for(const player of junior){
      const name=player.currentClub||league;
      if(!clubs.has(name))clubs.set(name,{id:league+"-"+name,name,players:[]});
      clubs.get(name)!.players.push(player);
    }
    return [...clubs.values()];
  }
  const teams=g.competition?northReference().teams:g.teams;
  return teams.map(t=>league==="NHL"?
    {id:"NHL-"+t.id,name:t.city+" "+t.name,logo:t.logoUrl,color:t.color,players:t.players}:
    {id:"AHL-"+t.id,name:t.ahlAffiliate||t.city+" II",logo:t.ahlLogoUrl,color:t.color,players:t.farm??[]});
}

export function marketClubs(g:Game,league:MarketLeague):Destination[]{
  if(!openMarket(league,g.competition))return [];
  const clubs=isNorth(league)?northClubs(g,league):directoryClubs(g,league);
  return clubs.map(({id,name,logo,color})=>({id,name,logo,color})).sort((a,b)=>a.name.localeCompare(b.name,"en"));
}

function fromNorth(g:Game,league:North,club:Club,p:Player):Candidate{
  const junior=league!=="NHL"&&league!=="AHL";
  const local=!g.competition && (league==="NHL"||league==="AHL"||league==="OHL");
  const age=ageOnDate(p,careerDate(g),p.age+(local?0:g.year-2026));
  const player={...p,age,currentClub:club.name,league};
  const source=/^(ahl|ohl|whl|ushl)-(\d+)$/.exec(p.id);
  if(!player.headshot&&source)player.headshot=`https://assets.leaguestat.com/${source[1]}/120x160/${source[2]}.jpg`;
  const contractUntil=junior?g.year:p.contractExpiryYear??2026+p.years;
  // Never clone a current NHL organization into its own transfer market.
  // Active pro rights and draft-eligible juniors cannot be bought out.
  const protectedDeal=contractUntil>g.year && (league==="NHL" || p.contractType==="NHL" || p.contractType==="ELC");
  const locked=local||protectedDeal||age<18||(!g.competition && junior && age<20);
  const transferStatus=locked?"rights-restricted":contractUntil>g.year?"release-required":"free";
  const seed=stableHash(p.id);
  const salary=Math.max(askingSalary(player,g),!g.competition&&league==="NHL"?p.salary*.83:0);
  const rate=g.competition&&!northCareer(g.competition)?1/usdPerEuro:1;
  return {player,club:club.name,league,contractUntil,transferStatus,
    desiredSalary:foreignDemand(g,player,wageRound(salary,g.competition),junior?0:p.salary*rate,contractUntil<=g.year),releaseRate:rate,desiredYears:1+seed%3,
    desiredRole:p.ovr>=(g.competition?69:80)?"top-six":p.ovr>=(g.competition?62:72)?"rotation":"depth",
    adaptationRisk:20+seed%55,agentLeverage:30+stableHash(p.name)%60,
    competingOffers:seed%5,scouted:local&&(league==='NHL'||club.id==='AHL-'+g.user)?100:15};
}

export function marketRoster(g:Game,league:MarketLeague,clubId=""):Candidate[]{
  if(!openMarket(league,g.competition)&&g.competition)return [];
  const local=!g.competition && ["NHL","AHL","OHL"].includes(league);
  const taken=knownPlayers(g);
  const departed=(g.internationalMarket??[]).filter(c=>c.departedTo&&marketLeague(c.league)===league&&
    (!clubId||c.departedTo===clubId));
  if(!isNorth(league)){
    const clubs=directoryClubs(g,league).filter(c=>!clubId||c.id===clubId);
    const pool=clubs.flatMap(c=>foreignClubList(g,c.id,taken));
    return [...new Map([...pool,...departed].map(c=>[c.player.id,c])).values()].map(c=>withNhlStatus(g,c));
  }
  const clubs=northClubs(g,league).filter(c=>!clubId||c.id===clubId);
  const listed=g.internationalMarket??[];
  const seen=new Set(departed.map(c=>c.player.id));
  const entries:Candidate[]=[...departed];
  for(const club of clubs)for(const p of club.players){
    if(seen.has(p.id)||(!local && taken(p)))continue;
    seen.add(p.id);
    const same=listed.find(x=>x.player.id===p.id);
    if(!same&&listed.some(x=>x.player.name===p.name))continue;
    const c=same??fromNorth(g,league,club,p);
    if(!local && c.player.age>(developmentAge(g.competition)??40))continue;
    entries.push(c);
  }
  return entries.map(c=>withNhlStatus(g,c)).sort((a,b)=>b.player.ovr-a.player.ovr||a.player.name.localeCompare(b.player.name));
}

export function addMarketTarget(g:Game,league:MarketLeague,clubId:string,id:string){
  if(!isNorth(league))return approachForeignClub(g,clubId,id);
  const entry=marketRoster(g,league,clubId).find(c=>c.player.id===id);
  if(entry){const reason=directNegotiationBlock(g,entry);if(reason)throw Error(reason);}
  if(!entry||entry.transferStatus==="rights-restricted")throw Error(tx(g,"Прямые переговоры недоступны","Direct negotiations unavailable"));
  if(!g.internationalMarket?.some(c=>c.player.id===id)){
    const candidate=structuredClone(entry);
    candidate.player.years=Math.max(0,candidate.contractUntil-g.year);
    candidate.player.contractRemainingValue=roundMoney(candidate.player.salary*candidate.player.years);
    (g.internationalMarket??=[]).unshift(candidate);
  }
}

export function marketLeague(league:Candidate["league"]):MarketLeague {
  return leagueIds.find(id=>playingLeague(id)===league)??league as North;
}

// Resolve paid files against the live market. Rights-held players can have a
// report without ever becoming negotiable or being duplicated in the save.
export function reportedPlayers(g:Game) {
  const files=Object.values(g.internationalReports??{}).filter(f=>f.year===g.year && f.club===g.user);
  const roster=new Map<string,Candidate>();
  for (const c of g.internationalMarket??[])if(files.some(f=>f.playerId===c.player.id))roster.set(c.player.id,c);
  const missing=files.filter(f=>!roster.has(f.playerId));
  const wanted=new Set(missing.map(f=>f.playerId));
  for (const league of new Set(missing.map(f=>marketLeague(f.league)))) {
    if(!northLeagues.includes(league as North)&&!leagueIds.includes(league as LeagueId))continue;
    for(const c of marketRoster(g,league)) if(wanted.has(c.player.id))roster.set(c.player.id,c);
  }
  return [...roster.values()];
}
