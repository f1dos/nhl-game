import type { ClubMatch, Team } from "./types";
import { belongsTo, opponentOf, seasonOf } from "./clubForm";
import type { BenchOrders } from "./benchShape";
import { resolveIceTime } from "./iceTime";

export interface OneNightOrders {
  points?: BenchOrders["points"];
  counter?: { ours: number; theirs: number };
}

export interface PlanReview extends OneNightOrders {
  turnovers?: import("./counterPlay").ChangeStats;
  cuts: number;
  catches: number;
  releases: number;
  // Earlier reports recorded only cuts, slot catches and shots.
  wallControls?: number;
  returnPasses?: number;
  assignments: number;
  personnel?: { ours: string[]; theirs: string[] };
}

export type ExchangeStats = Readonly<Required<Pick<PlanReview,"cuts"|"wallControls"|"returnPasses"|"catches"|"releases">>>;

// Replays may be dozens of ticks behind the simulation. Keep a value snapshot,
// sharing it across frames until one of the recorded actions changes.
export function exchangeStats(plan:PlanReview|undefined, previous?:ExchangeStats): ExchangeStats|undefined {
  if(plan?.wallControls===undefined || plan.returnPasses===undefined)return;
  const {cuts,wallControls,returnPasses,catches,releases}=plan;
  if(previous && previous.cuts===cuts && previous.wallControls===wallControls &&
    previous.returnPasses===returnPasses && previous.catches===catches && previous.releases===releases)return previous;
  return {cuts,wallControls,returnPasses,catches,releases};
}

export function eligibleUnit(club: Team, index: number) {
  const ids = club.lines[index];
  if (!Number.isInteger(index) || !ids || ids.length !== 3 || new Set(ids).size !== 3 ||
      !(resolveIceTime(club).forwards[index] > 0)) return false;
  return ids.every(id => {
    const p = club.players.find(player => player.id === id);
    return p && !p.injury && p.fatigue < 85;
  });
}

// Compare the units actually dressing tonight. A scoring line can also be
// the best matchup, but tired forwards should not get two jobs by default.
export function scoutUnits(club: Team) {
  return club.lines.map((ids, index) => {
    const players = club.players.filter(p => ids.includes(p.id));
    const average = (score:(p:Team["players"][number])=>number) =>
      Math.round(players.reduce((n,p) => n + score(p), 0) / Math.max(1,players.length));
    const attack = average(p => (p.attributes.accuracy + p.attributes.passing + p.attributes.puckControl) / 3);
    const defence = average(p => (p.attributes.defensivePosition + p.attributes.checking) / 2);
    const energy = average(p => Math.max(0,100-p.fatigue));
    return { index, players, eligible: eligibleUnit(club,index), attack, defence, energy };
  });
}

export function suggestMatchup(club: Team, rival: Team) {
  const rank = (rating:number, energy:number) => rating - (100-energy)*.35;
  const ours = scoutUnits(club).filter(l=>l.eligible)
    .sort((a,b)=>rank(b.defence,b.energy)-rank(a.defence,a.energy))[0];
  const theirs = scoutUnits(rival).filter(l=>l.eligible)
    .sort((a,b)=>rank(b.attack,b.energy)-rank(a.attack,a.energy))[0];
  return ours && theirs ? {ours,theirs} : undefined;
}

export function openingReview(team: Team, opponent: Team, home: boolean): PlanReview {
  const opening=team.tactics.benchOpening;
  const counter=opening?.counter;
  const plan:PlanReview={cuts:0,wallControls:0,returnPasses:0,catches:0,releases:0,assignments:0};
  if(opening?.points && ["hold","pinch","exchange"].includes(opening.points))
    plan.points=opening.points;
  if(home && counter && eligibleUnit(team,counter.ours) && eligibleUnit(opponent,counter.theirs)){
    plan.counter={...counter};
    plan.personnel={ours:[...team.lines[counter.ours]],theirs:[...opponent.lines[counter.theirs]]};
  }
  return plan;
}

// Line numbers change after trades and injuries. Only offer to repeat
// a matchup when all six skaters still dress together, even on new lines.
export function lastMeetingPlan(history:ClubMatch[], team:Team, opponent:Team,
  home:boolean, date:string, camp=false) {
  for(let i=history.length-1;i>=0;i--){
    const game=history[i];
    if(!belongsTo(game,team.id) || opponentOf(game,team.id)!==opponent.id ||
      game.date>=date || seasonOf(game.date)!==seasonOf(date) || (game.kind==="preseason")!==camp)continue;
    const plan=game.plan;
    if(!plan || !(plan.counter || plan.points || plan.cuts))return;
    const orders:OneNightOrders={};
    if(plan.points)orders.points=plan.points;
    const lineOf=(club:Team,ids:string[])=>club.lines.findIndex((line,index)=>
      ids.every(id=>line.includes(id)) && eligibleUnit(club,index));
    if(home && plan.counter && plan.personnel){
      const ours=lineOf(team,plan.personnel.ours), theirs=lineOf(opponent,plan.personnel.theirs);
      if(ours>=0 && theirs>=0)orders.counter={ours,theirs};
    }
    return {game,plan,orders};
  }
}
