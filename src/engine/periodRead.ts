import type {EntryReport} from "./entryReport";
import type {TransitionPlan} from "./transition";

type Snapshot={entries?:EntryReport[]};
function delta(current:EntryReport,prev?:EntryReport){
  const carry=current.controlled-(prev?.controlled??0);
  const dumps=current.dumps-(prev?.dumps??0);
  const recovered=current.recovered-(prev?.recovered??0);
  const fromCarry=current.carryChances-(prev?.carryChances??0);
  const fromDumps=current.chipChances-(prev?.chipChances??0);
  return {carry,dumps,recovered,fromCarry,fromDumps,total:carry+dumps,quick:fromCarry+fromDumps};
}

/** Use the two completed period sheets. Never inspect a future simulation
 * frame, include special teams or label an untried route a failure. */
export function periodRead(periods:Snapshot[],side:0|1){
  const current=periods.at(-1)?.entries,prior=periods.at(-2)?.entries;
  if(!current?.[0] || !current[1] || (periods.length>1 && !prior))return;
  const own=delta(current[side],prior?.[side]);
  const opp=delta(current[1-side],prior?.[1-side]);
  function note(reason:"deny"|"retain"|"support"|"space"|"hold"|"sample",plan?:TransitionPlan){
    return {reason,plan,own,opp};
  }
  if(opp.fromCarry>=3 && opp.fromCarry*3>=opp.carry && opp.quick>own.quick)
    return note("deny",{gap:"step"});
  if(own.dumps>=4 && own.recovered*3<=own.dumps)
    return note("retain",{entry:"carry"});
  if(own.carry>=5 && own.fromCarry*6<=own.carry)
    return note("space",{entry:"soft"});
  if(own.total<=4 && opp.total>=own.total+5)
    return note("support",{breakout:"close"});
  return note(own.total+opp.total<7?"sample":"hold");
}
