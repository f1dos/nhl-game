import {test} from "node:test";
import assert from "node:assert/strict";
import {PossessionChange,firstLook,transitionRead} from "../src/engine/counterPlay";
import {transitionMatchup,validTransition} from "../src/engine/transition";
import {nhlPayrollFloor} from "../src/engine/payrollPlan";
import type {PlanReview} from "../src/engine/gamePlan";
import type {SkaterBody} from "../src/engine/spatialMatch";
import type {Team} from "../src/engine/types";
import {createDraftState,generatedStats} from "../src/engine/draft";
import {RNG} from "../src/engine/random";
import {RINK,type Dot} from "../src/engine/rink";
import {newGame} from "../src/engine/database";
import {validateSave} from "../src/engine/saves";
import {iceTimeFactor,marketExitChance} from "../src/engine/lifecycle";
import {askingSalary,marketBid,marketNeed} from "../src/engine/contracts";
import {draftPeerRank,prospectForm} from "../src/engine/prospectForm";
import type {DraftProspect} from "../src/engine/types";
import {assignBirthday} from "../src/engine/playerAge";
import {LOCALES} from "../src/i18n/locales";
import {transitionTerms} from "../src/i18n/transitionTerms";

test("prospect reports advance only with game days, show form and leave real totals alone",()=>{
 const p={player:{id:"intake-test",pos:"LW"},source:"generated",league:"QMJHL",
    stats:{modeled:true,gp:62,g:21,a:40}} as DraftProspect;
 const stages=["2032-09-10","2032-10-25","2033-01-03","2033-03-30"];
 const lines=stages.map(d=>prospectForm(p,2032,d));
 assert.equal(lines[0].total?.gp,0);
 assert.ok(!lines[0].last);
 assert.ok(lines[2].last);
 assert.deepEqual(lines[2],prospectForm(structuredClone(p),2032,stages[2]));
 assert.deepEqual(lines[3].total,p.stats);
 for(let i=1;i<4;i++){
   for(const k of ["gp","g","a"] as const)assert.ok(lines[i].total![k]>=lines[i-1].total![k]);
 }
 const real={...p,source:"real" as const,stats:{gp:30,g:4,a:12}};
 assert.deepEqual(prospectForm(real,2032,stages[0]),{total:real.stats});
 const goalie={...p,player:{...p.player,pos:"G" as const},stats:generatedStats("keeper","G",65,p.league!)};
 const g=prospectForm(goalie,2032,stages[2]);
 assert.ok((g.last?.saveRate??0)>0 && g.last!.saveRate!<=1);
 const others=Array.from({length:6},(_,i)=>({...p,stats:{...p.stats!,g:20+i}}));
 assert.equal(draftPeerRank(others,p,2032,stages[0]),undefined);
 assert.equal(draftPeerRank([...others,real,goalie],p,2032,stages[3])?.rank,5);
 for(let i=0;i<200;i++)assert.ok(generatedStats("q"+i,"C",60,"QMJHL").gp<=64);
});

test("birthdays cover the autumn part of the class and respect the September cutoff",()=>{
 const months=new Set<string>();
 for(let i=0;i<1200;i++){
    const p={id:"prospect"+i,age:i%4?18:17,identitySource:"generated"} as DraftProspect["player"];
    assignBirthday(p,"2031-09-15",2032);
    assert.ok(p.birthDate!>="2013-09-16" && p.birthDate!<="2014-09-15");
    months.add(p.birthDate!.slice(5,7));
 }
 assert.equal(months.size,12);
});

test("every supported secondary locale has complete transition and scouting terms",()=>{
 const keys=Object.keys(transitionTerms("fr")).sort();
 assert.ok(keys.length>=35);
 for(const lang of LOCALES.filter(k=>k!=="ru" && k!=="en")){
    const phrases=transitionTerms(lang);
    assert.deepEqual(Object.keys(phrases).sort(),keys);
    assert.ok(Object.values(phrases).every(s=>s.trim().length>0));
 }
});

const make=(id:string,x:number,z:number,side=0,vx=0):SkaterBody=>({id,x,z,side,vx,vz:0,goalie:false});

test("only veteran depth players after several full idle seasons get extra retirement pressure",()=>{
 const p={pos:"D",ovr:60,potential:65,age:30,years:0,unsignedSeasons:4} as import("../src/engine/types").Player;
 assert.ok(marketExitChance(p,74)>0);
 for(const change of [{pos:"G" as const},{age:24},{years:1},{injury:2},{unsignedSeasons:2},{potential:80},{ovr:75}])
   assert.equal(marketExitChance({...p,...change},74),0);
 assert.equal(marketExitChance(p,58),0);
});

test("bench reads a sufficient visible sample without raw volume bias or a forced choice",()=>{
 const us={recoveries:50,shots:2,outlet:10,stolen:16};
 const them={recoveries:52,shots:5,outlet:19,stolen:24};
 assert.equal(transitionRead(us),undefined);
 assert.equal(transitionRead({...us,recoveries:21},them),undefined);
 assert.equal(transitionRead(us,them)?.call,"middleLock");
 assert.equal(transitionRead(us,{...them,shots:3})?.call,"support");
 assert.equal(transitionRead({...us,outlet:18},{...them,shots:3})?.call,"fourth");
 assert.equal(transitionRead({...us,shots:4},{...them,stolen:18,recoveries:68,shots:7}),undefined);
});

test("recovery, three-second outlet and fast shot count once and die on a whistle or special teams",()=>{
 const c=new PossessionChange(),review=[{},{}] as PlanReview[];
 const a=make("a",0,3),b=make("b",2,4,1),w=make("w",6,1,1);
 c.touch(a,0,true,undefined,review);
 assert.equal(Boolean(review[0].turnovers),false);
 c.touch(b,3,true,undefined,review);
 assert.ok(c.outletOpen(1,3.5));
 c.touch(w,4,true,"b",review);
 assert.ok(!c.outletOpen(1,4.1) && c.active(1,4.1));
 c.touch(b,5,true,"w",review);
 c.attempt(1,6,review);
 c.attempt(1,7,review);
 assert.deepEqual(review[1].turnovers,{recoveries:1,outlet:1,shots:1,stolen:0});
 c.touch(a,8.5,true,undefined,review);
 c.touch(b,10,true,undefined,review);
 assert.equal(review[1].turnovers?.stolen,1);
 c.touch(w,13.2,true,"b",review);
 c.attempt(1,15.2,review);
 assert.deepEqual(review[1].turnovers,{recoveries:2,outlet:1,shots:1,stolen:1});
 c.touch(a,15.3,false,undefined,review);
 c.touch(b,15.4,true,undefined,review);
 assert.equal(c.active(1,15.5),false);
 c.reset();
 c.touch(a,16,true,undefined,review);
 assert.equal(review[0].turnovers?.recoveries,1);
});

for (const d of [-1,1]) {
 test("backchecking stays goal side, stays in separate lanes and drops the chase when beaten "+d,()=>{
   const owner=make("o",2*d,4,1,-d*5);
   const men=[make("guard",-d,0),make("wing",4*d,4),make("weak",8*d,-2)];
   const spots=new Map<string,Dot>(),c=new PossessionChange();
   c.reset(0);c.touch(owner,1,true,undefined);
 c.recall({backcheck:"middleLock"},spots,men,[owner],owner,d,1.1);
   assert.ok(spots.get("guard")!.x*d<0);
   assert.ok(Math.abs(spots.get("guard")!.z)<1);
   assert.equal(new Set([...spots.values()].map(k=>k.z)).size,3);
 c.recall({backcheck:"hunt"},spots,men,[owner],owner,d,1.1);
   assert.ok(Math.abs(spots.get("wing")!.x-owner.x)<1);
   men[1].x=d*13;
 c.recall({backcheck:"hunt"},spots,men,[owner],owner,d,1.1);
   assert.ok(spots.get("wing")!.x*d<0);
   const weak=make("rival",-d,-8,1);
 c.recall({backcheck:"track"},spots,men,[owner,weak],owner,d,1.2);
   assert.ok(spots.get("guard")!.x*d<weak.x*d);
   assert.ok(Math.abs(spots.get("guard")!.z)<8);
 spots.clear();c.recall({backcheck:"track"},spots,men,[owner,weak],owner,d,6.1);
   assert.equal(spots.size,0);
 });
 test("outlets hold the line and fourth man needs a covering partner "+d,()=>{
   const owner=make("o",1*d,6,1,5*d);
   const forwards=[make("f1",0,0),make("f2",2*d,-3)],def=[make("d1",-7*d,7),make("d2",-5*d,-4)];
   const spots=new Map<string,Dot>(),c=new PossessionChange();
   c.reset(0);c.touch(owner,1,true,undefined);
   c.support({counter:"vertical",join:"fourth"},spots,owner,forwards,def,forwards[0],d,1.4);
   assert.ok(spots.get("f2")!.x*d<RINK.blueLine);
   const depth=spots.get("d2")!.x*d;
   assert.ok(depth>spots.get("d1")!.x*d);
   def[0].x=0;
   c.support({counter:"support",join:"fourth"},spots,owner,forwards,def,forwards[0],d,1.6);
   assert.ok(spots.get("d2")!.x*d<depth-3);
   assert.ok(spots.get("f1")!.x*d<6);
 });
}
test("counter preference expires, cannot force a return and the other team can counter it",()=>{
 const plan={counter:"vertical",backcheck:"track",join:"fourth"} as const;
 assert.ok(validTransition(plan));
 assert.ok(!validTransition({...plan,backcheck:"forceSteal"}));
 const direct=(age:number,returned=false)=>firstLook(plan,1,3,-4,false,6,10,age,returned);
 assert.ok(direct(1)>0);
 assert.equal(direct(4),0);assert.equal(direct(1,true),0);
 const t=(transition:unknown)=>({tactics:{transition,forecheck:"1-2-2"}} as Team);
 assert.ok(transitionMatchup(t(plan),t({backcheck:"middleLock"})).danger < transitionMatchup(t(plan),t({backcheck:"hunt"})).danger);
 const g=newGame("SJS",445,"en");g.teams[0].tactics.transition=plan;
 assert.deepEqual(validateSave(JSON.parse(JSON.stringify(g))).teams[0].tactics.transition,plan);
});

test("generated scouting seasons vary by league and include goalie workload",()=>{
 const d=createDraftState(2048,new RNG(4545));
 const gen=d.prospects.filter(p=>p.source==="generated");
 const leagues=new Set(gen.map(p=>p.league));
 for(const l of ["WHL","OHL","QMJHL","USHL","NCAA"])assert.ok(leagues.has(l),l);
 assert.ok(gen.filter(p=>p.player.nation==="CAN").length>45);
 for(const p of gen.filter(q=>q.player.pos==="G")){
   const s=p.stats!;
   assert.ok(s.modeled && s.minutes!>s.gp*50 && s.shotsAgainst!>s.goalsAgainst!);
 }
 const club=generatedStats("test","C",64,"WHL","Playmaker");
 const college=generatedStats("test","C",64,"NCAA","Sniper");
 assert.ok(club.gp>college.gp);
});
test("payroll targets and usage protect a player's existing deal, no extra injured prospect reps",()=>{
 assert.equal(nhlPayrollFloor(104),76.9);assert.equal(nhlPayrollFloor(113.5),83.9);
 const g=newGame("CHI",1024,"en");
 const p={...g.teams[0].players.find(k=>k.pos==="C")!,age:19,injury:0,injuryBurden:0,draftOverall:3};
 const old=p.salary;
 assert.ok(askingSalary(p,g)>0);assert.equal(p.salary,old);
 assert.ok(iceTimeFactor(p,{kind:"prospect"},2028)>iceTimeFactor({...p,injury:10},{kind:"prospect"},2028));
});

test("the floor attracts veterans without changing the user ledger or breaching the cap",()=>{
 const g=newGame("CHI",924,"en");
 const user=g.teams.find(t=>t.id===g.user)!;
 const p={...user.players[0],age:27,ovr:77};
 assert.equal(marketNeed(g,user),0);
 const team=g.teams.find(t=>t.id!==g.user)!;
 const depth={...team,players:team.players.slice(0,20).map(p=>({...p,salary:2.6,contractSource:"generated" as const}))};
 assert.ok(marketNeed(g,depth)>0);
 const before=marketNeed(g,depth);
 depth.players.push({...depth.players[0],salary:1});
 assert.ok(Math.abs(before-marketNeed(g,depth))<.5);
 assert.equal(marketBid(g,p,5,0,9),5);
 assert.equal(marketBid(g,p,5,17,5.25),5.25);
 assert.equal(marketBid(g,p,5,17,4.7),5);
 assert.equal(marketBid(g,{...p,age:19},1,15,20),1);
 assert.equal(marketBid(g,p,20,20,35),20.8);
});
