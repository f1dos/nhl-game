import type {Player,Team} from "./types";
import {RNG,clamp} from "./random";
import type {AggregateLeg} from "./worldRules";

export function shootoutRounds(home:Team,chl=false):3|5{
  return chl||["ELH","MAXA","NL","SL"].includes(home.competition??"")?5:3;
}
export function overtimeRules(playoffs:boolean,context?:AggregateLeg){
  if(context?.first)return {three:false,until:3600,shootout:false};
  if(context?.singleOvertime)return {three:false,until:4800,shootout:true};
  if(context?.chl==="tie")return {three:true,until:4200,shootout:true};
  if(playoffs)return {three:context?.chl==="final",until:Infinity,shootout:false};
  return {three:true,until:3900,shootout:true};
}

export interface Shootout {
  tally:number[];
  attempts:{side:number;player:string;name:string;goalie:string;scored:boolean}[];
  deciding:number;
}
export function finishing(p:Player){
  const a=p.attributes;
  return .27*(a.accuracy??p.ovr)+.26*(a.puckControl??p.ovr)+.17*(a.composure??p.ovr)+.30*p.ovr;
}

export function contenders(team:Team,order:string[]=[],unavailable:string[]=[]){
  const dressed=new Set([...team.lines.flat(),...team.defense.flat()]);
  const eligible=team.players.filter(p=>p.pos!=="G" && !p.injury && !unavailable.includes(p.id));
  const players=eligible.filter(p=>dressed.has(p.id));
  // An old save can have a depleted lineup after injuries.
  const pool=players.length?players:eligible;
  const rank=(p:Player)=>order.includes(p.id)?order.indexOf(p.id):Infinity;
  return pool.sort((a,b)=>rank(a)-rank(b)||finishing(b)-finishing(a));
}

export function breakawayChance(p:Player,goalie:Player){
  const a=goalie.attributes;
  const stop=.3*goalie.ovr+.25*(a.reflexes??goalie.ovr)+.25*(a.goaliePosition??goalie.ovr)+.2*(a.composure??goalie.ovr);
  return clamp(.317+(finishing(p)-stop)*.0057,.13,.56);
}

/** One simulated attempt per shooter. No additional minutes, shots on goal
 * or goals credited to the player. A sudden-death round always has two turns. */
export function resolveShootout(teams:Team[],goalies:Player[],random:RNG,orders:string[][]=[],blocked:string[][]=[],rounds=shootoutRounds(teams[0])){
  const pool=teams.map((team,i)=>contenders(team,orders[i],blocked[i]));
  const attempts:Shootout["attempts"]=[];
  const tally=[0,0];
  const first=random.next()<.5?0:1;
  for(let round=0;;round++){
    const opens=rounds===5&&round>=rounds?1-first:first;
    for(const side of [opens,1-opens]){
      const shooters=pool[side];
      const p=shooters[rounds===5&&round>=rounds?0:round%shooters.length];
      const goalie=goalies[1-side];
      const scored=random.next()<breakawayChance(p,goalie);
      attempts.push({side,player:p.id,name:p.name,goalie:goalie.id,scored});
      if(scored)tally[side]++;
      const left=Math.max(0,rounds-(round+1));
      const otherLeft=left+Number(side===opens);
      if(tally[side]>tally[1-side]+otherLeft || tally[1-side]>tally[side]+left){
        const winner=tally[0]>tally[1]?0:1;
        // The goal that put the winner beyond the loser's final total,
        // even if the opposing goalie made the final stop.
        let goals=0;
        const deciding=attempts.findIndex(a=>a.side===winner && a.scored && ++goals>tally[1-winner]);
        return {tally,attempts,deciding};
      }
    }
  }
}
