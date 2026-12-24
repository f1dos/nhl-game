// node --import tsx scripts/compare-opening-plan.mjs [fixtures]
// Keep both clubs, player fitness, the point call and the RNG seed fixed.
// Only the home line assignment varies within each pair of games.
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database.ts";
import { clubMatchTeams, createClubMatch } from "../src/engine/careerMatch.ts";
import { suggestMatchup } from "../src/engine/gamePlan.ts";
import { gameFlow } from "../src/engine/gameFlow.ts";

const count=Number(process.argv[2]??32);
if(!Number.isSafeInteger(count)||count<=0)throw Error("Expected a positive fixture count");
const db=newGame("MTL",260027);
const series=[];
for(let i=0;i<count;i++){
  const clubs=db.teams;
  const home=clubs[i%clubs.length];
  const away=clubs[(i+11+2*Math.floor(i/clubs.length))%clubs.length];
  const pick=suggestMatchup(home,away);
  if(!pick)throw Error("No eligible units for "+home.id+" vs "+away.id);
  const target={ours:pick.ours.index,theirs:pick.theirs.index};
  const fixture={home:home.id,away:away.id,date:"2026-10-24",kind:"regular",eliminationRules:false};
  const seed=260027+7919*i;
  const trials=[];
  for(const assign of [false,true]){
    const matchPreparation={opponent:away.id,date:fixture.date,points:"exchange",counter:assign?target:undefined};
    const game={...db,user:home.id,matchPreparation};
    const teams=structuredClone(clubMatchTeams(game,fixture));
    const match=createClubMatch(...teams,seed,false,false);
    while(!match.done){
      if(match.intermission)match.resume();
      match.step();
    }
    const result=match.result;
    const plan=result.planReview[0];
    assert.equal(plan.points,"exchange");
    assert.deepEqual(plan.counter,matchPreparation.counter);
    assert.ok(plan.cuts>=plan.wallControls && plan.wallControls>=plan.returnPasses &&
      plan.returnPasses>=plan.catches && plan.catches>=plan.releases);
    if(!assign)assert.equal(plan.assignments,0);
    const minutes=result.matchups?.find(m=>m.home===target.ours && m.away===target.theirs);
    const flow=gameFlow(result);
    const shotTotals=[0,0];
    for(const segment of flow.windows){
      shotTotals[0]+=segment.home.shots;
      shotTotals[1]+=segment.away.shots;
    }
    assert.deepEqual(shotTotals,result.shots,home.id+" vs "+away.id+" shot map totals");
    trials.push({seconds:minutes?.seconds??0,draws:plan.assignments,cuts:plan.cuts,wallControls:plan.wallControls,returnPasses:plan.returnPasses,
      catches:plan.catches,releases:plan.releases,shots:shotTotals,goals:result.goals});
  }
  series.push(trials);
  console.log(JSON.stringify({seed,home:home.id,away:away.id,target,control:trials[0],assigned:trials[1]}));
}
const sum=(side,key)=>series.reduce((s,trial)=>s+trial[side][key],0);
const improved=series.filter(([a,b])=>b.seconds>a.seconds).length;
console.log(JSON.stringify({fixtures:count,improved,meanSharedSeconds:[0,1].map(side=>sum(side,"seconds")/count),
  draws:sum(1,"draws"),cuts:sum(1,"cuts"),catches:sum(1,"catches"),attempts:sum(1,"releases"),
  exchanges:["control","assigned"].map((arm,i)=>({arm,...Object.fromEntries(
    ["cuts","wallControls","returnPasses","catches","releases"].map(key=>[key,sum(i,key)]))}))}));
