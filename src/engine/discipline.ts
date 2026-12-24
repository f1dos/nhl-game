import type {Event, Infraction, PenaltyCall, Result, Tactics} from "./types";
import {clamp} from "./random";
import {RULES} from "./rules";

export const MAJOR_SECONDS = 300;

// More commitment to a shoulder challenge leaves less time for a poke.
// The controller still has to find a real collision or stick intersection.
export function checkCommitment(physical:number) {
  return clamp((physical-50)/50,-1,1);
}

// The fast simulation takes one sample per 20 seconds of game time.
// Spatial matches draw only on successful body challenges. With an
// uncompressed clock there are about twice as many such contacts.
export function minorRisk(tactics: Pick<Tactics,"physical"|"forecheck">, discipline=75, clockRate?:1|2) {
  const physical = clamp(tactics.physical,0,100);
  const pressure = tactics.forecheck==="2-1-2" ? .0015 : 0;
  const control = clamp(1+(75-discipline)*.004,.90,1.12);
  // Broadcast takes a sample only once the check succeeds. A higher
  // commitment already increases the number of such checks.
  const rate=clockRate===undefined ? .00012 : .000075;
  const perStep = RULES.basePenaltyProbability+(physical-50)*rate+pressure;
  // About 190 eligible body challenges per broadcast game, vs 180
  // draws in quick play. The uncompressed clock has about twice as
  // many challenges. Convert chances per contact, never cap the count.
  const exposure=clockRate===undefined ? 1 : clockRate===1 ? .47 : .95;
  return perStep*control*exposure;
}

export const penaltyMinutes = (infraction:Infraction) =>
  (infraction==="fighting" ? MAJOR_SECONDS : RULES.minorPenaltySeconds)/60;

export function penaltyLog(events:readonly Event[]):PenaltyCall[] {
  return events.filter(e=>e.type==="penalty").map(({time,team,player,playerId,infraction,text})=>({
    time,team,player,playerId,
    // Legacy match events stored only a localized description.
    infraction:infraction ?? (/драка|fighting/i.test(text)?"fighting":
      /задержк|holding/i.test(text)?"holding":/грубост|roughing/i.test(text)?"roughing":"minor")
  }));
}

// The match can be minutes ahead of a highlight being shown. Share one
// immutable snapshot between samples until a call or an advantage changes.
export interface SpecialTeamsLine {
  readonly pim: readonly number[];
  readonly pp: readonly number[];
  readonly ppo: readonly number[];
}

export class SpecialTeamsTracker {
  private cursor=0;
  private pim=[0,0];
  private line?: SpecialTeamsLine;
  read(r: Pick<Result,"home"|"events"|"pp"|"ppo">): SpecialTeamsLine {
    const prev=this.line;
    let changed=false;
    while(this.cursor<r.events.length){
      const event=r.events[this.cursor++];
      if(event.type!=="penalty")continue;
      this.pim[event.team===r.home ? 0 : 1]+=penaltyMinutes(event.infraction??"minor");
      changed=true;
    }
    if(!prev || changed || prev.pp[0]!==r.pp[0] || prev.pp[1]!==r.pp[1] ||
      prev.ppo[0]!==r.ppo[0] || prev.ppo[1]!==r.ppo[1]){
      return this.line={pim:[...this.pim],pp:[...r.pp],ppo:[...r.ppo]};
    }
    return prev;
  }
}

export function penaltyTotals(calls:readonly PenaltyCall[],team:string) {
  let minors=0,majors=0,pim=0;
  for(const call of calls)if(call.team===team){
    if(call.infraction==="fighting")majors++;
    else minors++;
    pim+=penaltyMinutes(call.infraction);
  }
  return {minors,majors,pim};
}
