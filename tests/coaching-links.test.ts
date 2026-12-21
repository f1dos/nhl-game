import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {advanceDay,ensureManagementState,fixtureDate} from "../src/engine/management";
import {goalieWork,logGoalieUse,scheduleStarter,suggestRotation} from "../src/engine/creaseRotation";
import {clubMatchTeams,nextClubFixture,upcomingClubFixtures} from "../src/engine/careerMatch";
import {validateSave} from "../src/engine/saves";
import {coachRecord} from "../src/engine/coachRecord";
import {entryForm,entryRates} from "../src/engine/entryForm";
import {periodRead} from "../src/engine/periodRead";
import {EntryLog} from "../src/engine/entryReport";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {closeIncompleteTrials,agreeOnTrial,eligibleTrialRoles,reviewTrials} from "../src/engine/roleTrial";
import {concludeConversation,openConversation} from "../src/engine/conversations";
import {answerPressQuestion,buildPressConference} from "../src/engine/press";
import {settleMediaPledge} from "../src/engine/mediaPledge";
import {softChip,extraAttacker,breakoutSupport,defendEntry,outletValue,validTransition} from "../src/engine/transition";
import type {Game,Result} from "../src/engine/types";
function setup(){
  const g=newGame("MTL",417);
  ensureManagementState(g);
  g.calendar!.date=fixtureDate(g,0);
  return g;
}
const team=(g:Game)=>g.teams.find(t=>t.id===g.user)!;

test("transition routes mirror at intermission and the weak side stays onside",()=>{
  for(const d of [1,-1]){
    const center={id:"C",x:0,z:0}, winger={id:"W",x:1,z:5};
    const puck={x:-12*d,z:-7};
    const spots=new Map();
    breakoutSupport({breakout:"close"},spots,[center,winger],puck,d,center);
    assert(spots.get("C").x*d<0);
    breakoutSupport({breakout:"stretch"},spots,[center,winger],puck,d,center);
    assert(spots.get("W").x*d>4 && spots.get("W").x*d<7.6 && spots.get("W").z>0);
    defendEntry({gap:"step"},spots,[center,winger],{x:0,z:5},d);
    const step=spots.get("W").x*d;
    defendEntry({gap:"retreat"},spots,[center,winger],{x:0,z:5},d);
    assert(step>spots.get("W").x*d && spots.get("C").x*d<spots.get("W").x*d);
  }
  assert(outletValue({breakout:"stretch"},-11,19,16,2,3)>0);
  assert(outletValue({breakout:"close"},-11,19,16,2,3)<0);
  for(const bad of [{gap:"boom"},null,[],{unknown:1},{entry:true}])assert(!validTransition(bad));
});

test("real home or away match stores shifts, resolves a prediction once and returns the original reporter after save/load",()=>{
  const g=setup(),t=team(g);
  t.tactics.transition={breakout:"stretch",entry:"chip",gap:"step"};
  const date=nextClubFixture(g)!.date;
  const c=buildPressConference(g,"pre-match",date);
  const q=c.questions.find(q=>q.topic==="pledge")!;
  answerPressQuestion(g,c,q.id,"contain");
  assert.equal(answerPressQuestion(g,c,q.id,"volume"),undefined);
  const id=t.lines[0][0];
  const talk=openConversation(g,id,"role","supportive");
  const final=agreeOnTrial(g,talk,"power");
  concludeConversation(g,final);
  assert.throws(()=>concludeConversation(g,final));
  assert.equal(g.roleTrials?.length,1);
  const restored=validateSave(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(team(restored).tactics.transition,t.tactics.transition);
  advanceDay(restored);
  const r=restored.last!;
  const side=r.home===g.user?0:1;
  assert(r.deployment?.starters[side]);
  assert.equal(r.entryReport?.length,2);
  assert.deepEqual(restored.clubMatchHistory?.at(-1)?.entryReport,r.entryReport);
  for(const s of r.entryReport!){
    assert(s.controlled>0 && s.dumps>0);
    assert(s.carryChances<=s.controlled && s.chipChances<=s.recovered && s.recovered<=s.dumps);
  }
  assert.equal(restored.roleTrials![0].games,Number(r.deployment!.advantage[side]>=15));
  const promise=restored.pressHistory![0].pledge!;
  assert.equal(promise.status,r.shots[1-side]<=29?"met":"missed");
  assert.equal(promise.actual,r.shots[1-side]);
  assert.deepEqual(restored.clubMatchHistory!.at(-1)?.mediaPledge,promise);
  const old=structuredClone(restored);
  old.pressHistory=[];
  const persisted=validateSave(old);
  assert.equal(coachRecord(persisted).media[0].actual,promise.actual);
  assert.equal(coachRecord(persisted).media[0].kept,promise.status==="met");
  const saved=old.clubMatchHistory!.at(-1)!;
  saved.entryReport![0].recovered=saved.entryReport![0].dumps+1;
  assert.throws(()=>validateSave(old),/Invalid coaching report/);
  const post=buildPressConference(restored,"post-match",date);
  assert.equal(post.questions[0].topic,"result");
  assert.equal(post.questions[1].topic,"accountability");
  assert.equal(post.questions[1].journalist.id,q.journalist.id);
  assert.equal(new Set(post.questions.map(p=>p.journalist.id)).size,4);
  const after=JSON.stringify(restored);
  settleMediaPledge(restored,r);
  reviewTrials(restored,r);
  assert.equal(JSON.stringify(restored),after);
});
test("one-night booking survives saves, honours the actual starter and expires after the match",()=>{
  let g=setup();
  const t=team(g),primary=t.goalie;
  const relief=t.players.find(p=>p.pos==="G" && p.id!==primary && !p.injury)!;
  const f=nextClubFixture(g)!;
  scheduleStarter(g,f,relief.id);
  const side=f.home===g.user?0:1;
  assert.equal(clubMatchTeams(g,f)[side].goalie,relief.id);
  relief.injury=2;
  assert.equal(clubMatchTeams(g,f)[side].goalie,primary);
  relief.injury=0;
  g=validateSave(JSON.parse(JSON.stringify(g)));
  advanceDay(g);
  assert.equal(g.last?.deployment?.starters[side],relief.id);
  assert.equal(g.netBookings?.length,0);
  assert.equal(team(g).goalie,primary);
  const used=team(g).players.find(p=>p.id===relief.id)!;
  assert(used.goalieUse![0].minutes>50);
  assert.equal(used.goalieUse![0].shots,g.last!.shots[1-side]);
  assert(!team(g).creaseLoad);
  logGoalieUse(used,{date:"2027-01-02",minutes:60,shots:45,start:true});
  assert(goalieWork(used,"2027-01-03").strain>.32);
  assert.equal(goalieWork(used,"2027-01-08").strain,0);
  logGoalieUse(used,{date:"2027-01-02",minutes:8,shots:4,start:false});
  assert.equal(goalieWork(used,"2027-01-03").strain,0);
});
test("no man advantage means no penalty for a public power play prediction",()=>{
  const g=setup(),date=g.calendar!.date;
  const press=buildPressConference(g,"pre-match",date);
  const entry=answerPressQuestion(g,press,"pre-match:pledge","power")!;
  const before=g.managerEmployment?.confidence;
  settleMediaPledge(g,{date,home:g.user,away:press.opponentId!,pp:[0,0],ppo:[0,2]} as Result);
  assert.equal(entry.pledge?.status,"void");
  assert.equal(before,g.managerEmployment?.confidence);
});
test("trial clocks pause for injuries and short penalties, count actual shifts, not assignments",()=>{
  for(const role of ["start","kill","power"] as const){
    const g=setup(),t=team(g);
    const id=role==="start"?t.goalie:t.lines[0][0],p=t.players.find(p=>p.id===id)!;
    concludeConversation(g,agreeOnTrial(g,openConversation(g,id,"role","direct"),role));
    const a=g.roleTrials![0],before=p.relationship!;
    if(role==="start")for(const other of t.players.filter(v=>v.pos==="G"))
      assert.deepEqual(eligibleTrialRoles(g,other.id),[]);
    const check=(day:number,used:boolean,time=90)=>{
      const r={date:g.year+"-11-0"+day,home:"WSH",away:g.user,deployment:{
        starters:["other",used?id:"backup"],advantage:[time,time],
        power:{[id]:used?18:9},kill:{[id]:used?22:0}
      }} as unknown as Result;
      reviewTrials(g,r); reviewTrials(g,r);
    };
    p.injury=2;check(1,true);p.injury=0;
    if(role!=="start")check(2,true,9);
    assert.equal(a.games,0);
    check(3,true);check(4,false);check(5,role!=="kill");check(6,true);
    assert.equal(a.games,3);
    assert.equal(a.status,role==="kill"?"broken":"kept");
    assert.equal(p.relationship,before+(role==="kill"?-8:4));
  }
});

test("automatic extra attacker needs a legal attacking draw and respects manual overrides",()=>{
  for(const invalid of [
    extraAttacker(0,3590,1,20,5,5),extraAttacker(90,3509,1,20,5,5),
    extraAttacker(90,3555,0,20,5,5),extraAttacker(150,3555,3,20,5,5),
    extraAttacker(150,3555,2,-20,5,5),extraAttacker(150,3555,1,20,4,5),
    extraAttacker(210,3555,2,20,5,4),extraAttacker(210,3600,1,20,5,5)
  ])assert(!invalid);
  assert(extraAttacker(90,3510,1,20,5,5));
  const g=setup();
  for(const side of [0,1]){
    const m=new SpatialMatch(g.teams[0],g.teams[1],321);
    const team=m.teams[side];
    team.tactics.emptyNetSeconds=150;
    const dot={x:side===0?20:-20,z:6};
    m.time=3500;
    m.result.goals[1-side]=1;
    const bodies=()=>m.frame.bodies.filter(b=>b.side===side);
    const skaters=()=>bodies().filter(b=>!b.goalie);
    m["changeAtWhistle"]("icing",side,dot);
    assert(!m.pullGoalie[side]);
    m["changeAtWhistle"]("save",1-side,dot);
    assert(m.pullGoalie[side]);
    assert.equal(new Set(skaters().map(b=>b.id)).size,6);
    m.setPlan(structuredClone(team),undefined,true);
    m.result.goals[side]=1;
    m["changeAtWhistle"]("goal",side);
    assert(!m.pullGoalie[side]);
    assert.equal(skaters().length,5);
    assert(bodies().some(b=>b.goalie));
    m.result.goals[side]=0;
    m["changeAtWhistle"]("save",1-side,dot);
    m.setPlan(structuredClone(team),undefined,false);
    m["changeAtWhistle"]("save",1-side,dot);
    assert(!m.pullGoalie[side]);
    assert(m.manualOverride(side));
  }
});

test("incomplete promises wait through playoff byes and close without blame on elimination",()=>{
  const g=setup();
  g.roleTrials=[{year:g.year,club:g.user,playerId:"g",name:"G",role:"start",made:g.calendar!.date,
    used:1,games:2,log:[],status:"active"}];
  g.phase="playoffs";g.playoffRound=0;
  g.bracket=[[{a:"MTL",b:"BOS",wins:[4,1],games:[],winner:"MTL"}]];
  closeIncompleteTrials(g);
  assert.equal(g.roleTrials[0].status,"active");
  g.bracket[0][0].winner="BOS";
  closeIncompleteTrials(g);
  assert.equal(g.roleTrials[0].status,"void");
})

test("entry report counts one chance per rush, rejects steals, zone exits, late shots and deflections",()=>{
  const sheet=new EntryLog();
  const shot=()=>sheet.onTarget(1,false,[false,false]);
  sheet.enter(1,-1,50,false);
  shot();shot();
  sheet.enter(1,-1,60,true);
  sheet.possess(1);sheet.possess(1);shot();
  sheet.enter(1,-1,70,true);
  sheet.possess(0);sheet.possess(1);shot();
  sheet.enter(1,-1,80,false);
  sheet.update(88.1,-13,7.5,false,[false,false],.1);shot();
  sheet.enter(1,-1,90,false);
  sheet.update(91,4,7.5,false,[false,false],.1);shot();
  sheet.enter(1,-1,98,true);shot();sheet.clear();
  sheet.update(3550,0,7.5,false,[false,true],.2);
  sheet.onTarget(0,true,[false,true]);
  sheet.onTarget(1,false,[false,true]);
  assert.deepEqual(sheet.report()[1],{controlled:3,carryChances:1,dumps:3,recovered:1,chipChances:1,
    emptySeconds:.2,extraShots:1,extraGoals:0,againstShots:1,againstGoals:1});
});

test("players remember the last shift and reporters use real entry numbers in both languages",()=>{
  const g=setup(),id=team(g).lines[2][0],date=g.calendar!.date;
  g.roleTrials=[{year:g.year,club:g.user,playerId:id,name:"W",role:"kill",made:date,checked:date,
    used:0,games:1,log:[{date,opponent:"COL",seconds:7,played:false}],status:"active"}];
  const reply=openConversation(g,id,"role","supportive").turns[1].text;
  assert.match(reply.ru,/COL.+7 сек/);
  assert.match(reply.en,/COL.+7 seconds/);
  const f=nextClubFixture(g)!;
  const pre=buildPressConference(g,"pre-match",date);
  answerPressQuestion(g,pre,"pre-match:pledge","volume");
  advanceDay(g);
  const post=buildPressConference(g,"post-match",date);
  const line=post.questions.find(q=>q.topic==="accountability")!.answers[0].line;
  const s=g.last!.entryReport![f.home===g.user?0:1];
  assert(line.en.includes(s.carryChances+" of "+s.controlled));
  assert(line.ru.includes(s.carryChances+" случаях из "+s.controlled));
});

test("timeout waits for a legal draw, rests both sides and cannot be spent twice",()=>{
  const g=setup();
  const match=new SpatialMatch(g.teams[0],g.teams[1],245);
  match.time=3450;
  assert(!match.planTimeout(1,{when:"attack",line:4}));
  assert(match.planTimeout(1,{when:"attack",line:1}));
  assert(match.planTimeout(1,undefined));
  assert.equal(match.timeoutPlan(1),undefined);
  assert(match.planTimeout(1,{when:"attack",line:1}));
  const dot={x:-20,z:6};
  match["changeAtWhistle"]("icing",0,dot);
  match["changeAtWhistle"]("save",1,{x:20,z:6});
  assert.equal(match.calledTimeout(1),undefined);
  const tired=match.frame.bodies.filter(b=>!b.goalie).map(b=>match["player"](b.id));
  tired.forEach(p=>p.fatigue=50);
  match["changeAtWhistle"]("save",0,dot);
  assert.equal(match.calledTimeout(1)?.zone,"attack");
  assert(tired.every(p=>p.fatigue<50));
  assert.equal(match.time,3450);
  assert.equal(match.timeoutPlan(1),undefined);
  assert.equal(match["forwardUnit"][1],1);
  assert(!match.planTimeout(1,{when:"next",line:1}));
  assert.equal(match.result.timeouts?.length,1);
  assert.equal(match.calledTimeout(0),undefined);
})

test("short chip reads the weak side, a moving stick and the blue line, mirrored both ways",()=>{
  for(const d of [1,-1]){
    const skater=(x:number,z:number,v:number)=>({x:x*d,z,vx:v*d,vz:0,id:"w"} as import("../src/engine/spatialMatch").SkaterBody);
    const origin={x:3*d,z:4};
    const chip=softChip(origin,d,[skater(5,7,6)],[skater(9,1,-1)]);
    assert(chip && chip.aim.x*d>10 && chip.aim.z>6 && chip.speed<15);
    assert(!softChip(origin,d,[skater(5,6,0)],[]));
    assert(!softChip(origin,d,[skater(8,6,5)],[]));
    assert(!softChip(origin,d,[skater(5,7,6)],[skater(5,5,0)]));
    assert(validTransition({entry:"soft"}));
  }
});

test("last minutes use the real 6v5 unit, one stoppage per timeout and no vacant net into overtime",()=>{
  const g=setup();
  let pulledSeconds=0,shots=0,timeouts=0;
  for(let i=0;i<12;i++){
    const side=i%2,other=1-side;
    const match=new SpatialMatch(g.teams[i],g.teams[i+1],500698+i*481,false,
      {clockRate:i%4>=2?1:2,presentation:true});
    match.time=3390;
    match.result.goals[other]=2;match.result.goals[side]=1;
    match.teams[side].tactics.emptyNetSeconds=210;
    const dot={x:side===0?20.5:-20.5,z:i%3===0?6.7:-6.7};
    match["changeAtWhistle"]("save",other,dot);
    match["faceoff"](dot);
    assert(match.pullGoalie[side]);
    assert(match.planTimeout(other,{when:"next",line:2}));
    let steps=0;
    while(!match.done && match.time<3600){
      if(match.intermission)match.resume();
      match.step();
      assert(++steps<10000);
      const skaters=match.frame.bodies;
      assert(skaters.length<=12 && new Set(skaters.map(b=>b.id)).size===skaters.length);
      if(!match.frame.stoppage && match.pullGoalie[side])assert(!skaters.some(b=>b.goalie && b.side===side));
    }
    const e=match["entryLog"].report()[side];
    if(match.result.ot)assert(!match.pullGoalie[side]);
    assert(e.emptySeconds<=210.1 && e.emptySeconds>0);
    assert(e.againstGoals<=e.againstShots && e.extraGoals<=e.extraShots);
    pulledSeconds+=e.emptySeconds;shots+=e.extraShots;
    if(match.calledTimeout(other))timeouts++;
  }
  assert(pulledSeconds>0 && shots>0 && timeouts>0);
});

test("rolling entry report keeps venue, club, season and stage separate and uses aggregate denominators",()=>{
  const games:NonNullable<Game["clubMatchHistory"]>=[];
  for(let i=1;i<=7;i++){
    const [us,them]=new EntryLog().report();
    us.controlled=i;us.carryChances=1;us.dumps=1;
    them.controlled=12;them.dumps=2;
    const home=i%2?"MTL":"BOS",away=i%2?"BOS":"MTL";
    games.push({kind:"regular",date:"2026-10-0"+i,home,away,goals:[3,2],ot:false,so:false,entryReport:i%2?[us,them]:[them,us]});
  }
  games.push({...games[0],entryReport:undefined},{...games[1],club:"BOS"},{...games[1],date:"2025-11-12"});
  const data=entryForm(games,"MTL",2026);
  assert.equal(data.games.length,5);
  assert.deepEqual(entryRates(data.games,"us")[1],[5,25]);
  assert.deepEqual(entryRates(data.games,"them")[0],[60,70]);
  assert.deepEqual(data.games[1].goals,[2,3]);
  games.push({...games[1],date:"2027-04-21",kind:"playoffs"});
  assert.equal(entryForm(games,"MTL",2026).games.length,1);
});

test("assistant previews starts without spending them, honours commitments and avoids double duty",()=>{
  const g=setup(),t=team(g);
  const a=t.players.find(p=>p.id===t.goalie)!;
  const b=t.players.find(p=>p.id!==a.id && p.pos==="G"&&!p.injury)!;
  for(const p of t.players)if(p.pos==="G" && p!==a && p!==b)p.injury=2;
  b.ovr=a.ovr;
  const f=upcomingClubFixtures(g,5);
  f[1]={...f[1],date:"2026-10-08"};
  scheduleStarter(g,f[0],a.id);
  const seed=g.seed,before=structuredClone(g.netBookings);
  const suggestion=suggestRotation(g,f)!;
  assert.equal(suggestion.plan.length,5);
  assert.equal(suggestion.plan[0].id,a.id);
  assert.equal(suggestion.plan[1].id,b.id);
  assert.deepEqual(before,g.netBookings);
  assert.equal(seed,g.seed);
  g.roleTrials=[{year:g.year,club:t.id,playerId:b.id,name:b.name,role:"start",status:"active",
    made:g.calendar!.date,used:0,games:0,log:[]}];
  b.ovr=60;
  const promised=suggestRotation(g,f)!;
  assert.deepEqual(promised.plan.slice(0,3).map(p=>p.id),[a.id,b.id,b.id]);
  assert.equal(promised.missing,0);
  scheduleStarter(g,f[1],a.id);
  assert.equal(suggestRotation(g,f)!.missing,1);
  b.injury=3;
  const fallback=suggestRotation(g,f)!;
  assert.equal(fallback.missing,2);
  assert(fallback.plan.every(p=>p.id===a.id));
});

test("rest a heavily worked starter even when the backup is well below him",()=>{
  const g=setup(),t=team(g);
  const a=t.players.find(p=>p.id===t.goalie)!;
  const b=t.players.find(p=>p.pos==="G" && p.id!==a.id && !p.injury)!;
  for(const p of t.players)if(p.pos==="G" && p!==a && p!==b)p.injury=2;
  a.ovr=89;
  b.ovr=62;
  const f={...upcomingClubFixtures(g,1)[0],date:"2027-01-07"};
  for(const d of [1,3,5])logGoalieUse(a,{date:"2027-01-0"+d,minutes:60,shots:32,start:true});
  assert.equal(goalieWork(a,f.date).minutes,180);
  assert(goalieWork(a,f.date).strain>.25);
  assert.equal(suggestRotation(g,[f])!.plan[0].id,b.id);
  scheduleStarter(g,f,a.id);
  assert.equal(suggestRotation(g,[f])!.plan[0].id,a.id);
  assert.equal(suggestRotation(g,[{...f,date:"2027-01-15"}])!.plan[0].id,a.id);
});

test("period assistant isolates the latest five-on-five entries and never changes the stat sheet",()=>{
  const sheet=(controlled:number,carryChances:number,dumps=0,recovered=0)=>({
    ...new EntryLog().sides[0],controlled,carryChances,dumps,recovered
  });
  const first={entries:[sheet(7,3),sheet(8,5)]};
  const second={entries:[sheet(12,5,7,2),sheet(14,6)]};
  const copy=structuredClone([first,second]);
  assert.deepEqual(periodRead([first],0)?.plan,{gap:"step"});
  const after=periodRead([first,second],0)!;
  assert.equal(after.own.total,12);
  assert.equal(after.opp.quick,1);
  assert.deepEqual(after.plan,{entry:"carry"});
  assert.deepEqual(periodRead([first,second],1)?.plan,{entry:"soft"});
  assert.deepEqual([first,second],copy);
  assert.equal(periodRead([{},second],0),undefined);
  assert.equal(periodRead([{entries:[sheet(1,0),sheet(2,0)]}],0)?.plan,undefined);
  assert.deepEqual(periodRead([{entries:[sheet(1,0),sheet(6,1)]}],0)?.plan,{breakout:"close"});
});