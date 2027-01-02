// Run matched tactical scenarios against the same starting rosters.
// node --import tsx scripts/transition-sample.ts 10 0 auto,compact,hunt,match
import {newGame} from "../src/engine/database";
import {createClubMatch} from "../src/engine/careerMatch";
import {simulateMatch} from "../src/engine/match";
import type {TransitionPlan} from "../src/engine/transition";
import {RNG} from "../src/engine/random";
import {strict as assert} from "node:assert";
const [count="10",offset="0",names="auto,compact,hunt,match",until] = process.argv.slice(2);
const plans:Record<string,TransitionPlan>={
 auto:{},
 compact:{backcheck:"middleLock",counter:"support",join:"stay"},
 hunt:{backcheck:"hunt",counter:"vertical",join:"fourth"},
 match:{backcheck:"track",counter:"switch",join:"read"},
 vertical:{counter:"vertical"}, support:{counter:"support"}, switch:{counter:"switch"},
 fourth:{join:"fourth"}, stay:{join:"stay"},
 lock:{backcheck:"middleLock"}, pressure:{backcheck:"hunt"}, track:{backcheck:"track"}
};
// "paired" compares the default plan and one rotating alternative per
// seed. Aggregate PP goals / opportunities, never the mean of game rates.
// node --import tsx scripts/transition-sample.ts 360 0 paired
const alternatives=Object.keys(plans).filter(name=>name!=="auto");
const {teams}=newGame("SJS",103,"en");
const start=Date.now();
for(let i=+offset;i<+count+(+offset);i++){
 const home=(i*7)%teams.length;
 const away=(home+1+(i+Math.floor(i/teams.length))%(teams.length-1))%teams.length;
 const seed=870041+i;
 for(const name of (names==="paired"?["auto",alternatives[i%alternatives.length]]:names.split(","))){
   if(until&&Date.now()>=Date.parse(until))process.exit(0);
   assert.ok(Object.hasOwn(plans,name));
   const h=structuredClone(teams[home]),a=structuredClone(teams[away]);
   h.tactics.transition={...plans[name]};
   const fast=simulateMatch(structuredClone(h),structuredClone(a),new RNG(seed));
   const m=createClubMatch(h,a,seed,false,false);
   let ticks=0;
   while(!m.done){m.resume();m.step();if(++ticks>350000)throw Error("Stall "+seed)}
   const data=[m.result,fast].map(r=>{
     assert.notEqual(r.goals[0],r.goals[1]);
     const gs=r.events.filter(e=>e.type==="goal");
     return {g:r.goals,s:r.shots,x:r.xg,pp:r.pp,opp:r.ppo,so:Number(r.so),assists:gs.reduce((sum,e)=>sum+(e.assists?.length??0),0),unassisted:gs.filter(e=>!e.assists?.length).length,pen:r.events.filter(e=>e.type==="penalty").length}
   })
   console.log(JSON.stringify({name,i,seed,home:h.id,away:a.id,data,changes:m.result.planReview?.map(v=>v.turnovers),ticks,sec:Math.round((Date.now()-start)/100)/10}));
 }
}
