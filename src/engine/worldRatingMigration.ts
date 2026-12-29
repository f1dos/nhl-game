import {expanded} from "./expandedRules";
import previous from "../data/europe-ovr-v3.json";
import {rankTeams} from "./database";
import {clamp} from "./random";
import {setPlayerOverall,teamOverall} from "./ratings";
import type {Game, Player} from "./types";
import {openingPlayerOverall} from "./worldDatabase";
import {isSecondDivision, leagueIds, leagues, playingLeague, ratingShift, shlClubAdjustment, worldRatingModel, worldRatingsRevision, type LeagueId} from "./worldRules";

// v3 is frozen in the original row order of world-2026-27.json. A player's
// world ID survives promotion, loans and transfers, unlike a roster slot.
const oldGrades: Record<string,number[]> = previous;
const oldLevels: Record<LeagueId,number> = {
  ...Object.fromEntries(leagueIds.map(id=>[id,leagues[id].level])) as Record<LeagueId,number>,
  KHL:64, SHL:65, LIIGA:63, ELH:63, NL:64, DEL:62, ICE:59, SVK:58, EIHL:57, METAL:56, NED:50,
  VHL:57, HA:59, MESTIS:54, MAXA:55, SL:56, DEL2:55, ALPS:52, SHL2:51, NIHL:49, DIV1:47, NED2:44,
};

function change(p:Player, league:LeagueId) {
  if(p.id.startsWith("world-")) {
    const [,,club,index]=p.id.split("-");
    const old=oldGrades[club]?.[Number(index)];
    const now=openingPlayerOverall(p.id);
    if(now!==undefined && old!==undefined)return now-old;
  }
  return leagues[league].level-oldLevels[league];
}

// Preserve development, historical stats, salary and signed terms. The
// previous rating system also shifted v2 by two before second tiers existed.
export function migrateWorldRatings(g: Game) {
  const marker=g.dataSource?.ratingModel?.match(/^World 2026\/27 v(\d+)$/);
  const revision=g.worldRatingsRevision ?? (marker ? Number(marker[1]) : 2);
  if (revision>=worldRatingsRevision) return;
  const seen=new Set<Player>();
  const adjust=(p:Player,league:LeagueId,shiftV5=revision===5 ? shlClubAdjustment(p.id.match(/^world-SHL-([^-]+)-/)?.[1]) : ratingShift(league,p.id.startsWith("world-")?p.id.split("-")[2]:undefined))=>{
    if(expanded(league)||seen.has(p))return;
    seen.add(p);
    const legacy=revision<3 && !isSecondDivision(league) ? (league==="KHL"?-2:2) : 0;
    // v2/v3 use the entire historical delta to today's player grade.
    // v4 needs the combined adjustments. v5 changes only the two current SHL squads.
    const shift=revision>=4 ? shiftV5 : legacy+change(p,league);
    if(!shift)return;
    const before=p.ovr;
    setPlayerOverall(p,clamp(before+shift,30,99));
    const delta=p.ovr-before;
    if(p.trainingStartOverall!==undefined)p.trainingStartOverall+=delta;
    if(p.seasonOpeningOverall!==undefined)p.seasonOpeningOverall+=delta;
    if(p.potentialBeforeForm!==undefined)p.potentialBeforeForm=clamp(p.potentialBeforeForm+delta,30,99);
    p.potential=clamp(p.potential+delta,p.ovr,99);
  };
  if(g.competition && (revision>=3 || g.dataSource?.ratingModel==="World 2026/27 v2")){
    for(const teams of [g.teams,g.pyramid?.other??[]]){
      for(const team of teams){
        if(!team.competition)continue;
        const step=revision===5 ? shlClubAdjustment(team.id) : ratingShift(team.competition,team.id,teamOverall(team));
        for(const p of [...team.players,...(team.farm??[]),...(team.prospects??[])]){
          adjust(p,team.competition,step);
        }
        const schoolShift=revision>=4 ? step : leagues[team.competition].level-oldLevels[team.competition]+step-ratingShift(team.competition);
        for(const junior of team.school?.players??[]){
          junior.ovr=clamp(junior.ovr+schoolShift,30,99);
          junior.potential=clamp(junior.potential+schoolShift,junior.ovr,99);
        }
      }
      rankTeams({teams});
    }
    for(const p of g.freeAgents??[])if(p.league===playingLeague(g.competition))adjust(p,g.competition);
    if(g.dataSource)g.dataSource.ratingModel=worldRatingModel;
  }
  for(const entry of g.internationalMarket??[]){
    const id=leagueIds.find(id=>playingLeague(id)===entry.league);
    if(id)adjust(entry.player,id);
  }
  g.worldRatingsRevision=worldRatingsRevision;
}
