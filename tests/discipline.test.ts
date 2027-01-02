import test from "node:test";
import assert from "node:assert/strict";
import {checkCommitment,lateHoldRisk,minorRisk,penaltyLog,penaltyTotals,SpecialTeamsTracker} from "../src/engine/discipline";
import {teamSaveFraction} from "../src/engine/clubForm";
import {newGame} from "../src/engine/database";
import {simulateMatch} from "../src/engine/match";
import {fightSchedule} from "../src/engine/afterWhistle";
import {RNG} from "../src/engine/random";
import {advanceDay,ensureManagementState} from "../src/engine/management";
import {nextClubFixture} from "../src/engine/careerMatch";
import {validateSave} from "../src/engine/saves";
import type {Event} from "../src/engine/types";

test("a missed shoulder creates a separate holding window that is larger along the boards",()=>{
  const base=lateHoldRisk(.45,.02,1,false);
  const reach=lateHoldRisk(.45,.02,.1,false);
  assert.ok(base>0 && reach>base && lateHoldRisk(.45,.02,.1,true)>reach);
  assert.equal(lateHoldRisk(0,.02,0,true),0);
  assert.equal(lateHoldRisk(.45,0,0,true),0);
  assert.equal(lateHoldRisk(.45,.02,-1,true),lateHoldRisk(.45,.02,0,true));
});

test("same discipline and tactical risk ordering for broadcast, full clock and quick play",()=>{
  const base={physical:50,forecheck:"1-2-2" as const};
  for(const clock of [undefined,1,2] as const){
    const sample=(physical:number,discipline:number)=>minorRisk({...base,physical},discipline,clock);
    assert.ok(sample(90,75)>sample(50,75));
    assert.ok(sample(50,75)>sample(10,75));
    assert.ok(sample(50,60)>sample(50,90));
    assert.ok(minorRisk({...base,forecheck:"2-1-2"},75,clock)>sample(50,75));
  }
  assert.ok(minorRisk(base,75,1)<minorRisk(base,75,2));
});

test("aggressive tactics favour the body without charging the same risk twice",()=>{
  assert.equal(checkCommitment(50),0);
  assert.equal(checkCommitment(85),-checkCommitment(15));
  const style={forecheck:"1-2-2" as const,physical:85};
  assert.ok(minorRisk(style,75,2)<minorRisk(style,75));
  const neutral={...style,physical:50};
  assert.ok(Math.abs(minorRisk(neutral,75,2)*190-minorRisk(neutral,75)*180)<.05);
  const rise=(clock?:1|2)=>minorRisk(style,75,clock)/minorRisk(neutral,75,clock);
  assert.ok(rise(2)>1 && rise(2)<rise());
});

test("an unguarded goal and shootout never enter goalie save percentage",()=>{
  const events=[{type:"goal",team:"A"},{type:"goal",team:"A",emptyNet:true},
    {type:"shootout",team:"A"}] as Event[];
  const result={home:"H",away:"A",shots:[0,11],events};
  assert.equal(teamSaveFraction(result,0),.9);
  assert.equal(teamSaveFraction(result,1),undefined);
});

test("quick play reconciles shots and actual saves when the trailing goalie is pulled",()=>{
  const [a,b]=newGame("TOR",111).teams;
  a.tactics.emptyNetSeconds=b.tactics.emptyNetSeconds=210;
  let empty=0;
  for(let i=0;i<32;i++){
    const teams=[structuredClone(a),structuredClone(b)] as const;
    const r=simulateMatch(...teams,new RNG(321+i*73));
    for(const side of [0,1]){
      assert.equal(r.events.filter(e=>e.type==="goal"&&e.team===teams[side].id&&e.specialTeam==="PP").length,r.pp[side]);
      const keepers=teams[side].players.filter(p=>p.pos==="G");
      const faced=keepers.reduce((n,p)=>n+p.stats.sa,0);
      const allowed=keepers.reduce((n,p)=>n+p.stats.ga,0);
      const unguarded=r.events.filter(e=>e.team===teams[1-side].id&&e.emptyNet).length;
      assert.equal(r.shots[1-side],faced+unguarded);
      assert.equal(teamSaveFraction(r,side),faced?1-allowed/faced:undefined);
      empty+=unguarded;
    }
  }
  assert.ok(empty>0);
});

test("matching majors count both PIM totals, keep strength even and sit both skaters for five minutes",()=>{
  let seed=1;
  while(fightSchedule(seed).length!==1 || fightSchedule(seed)[0]>800)seed++;
  const [a,b]=newGame("TOR",111).teams;
  const r=simulateMatch(a,b,new RNG(seed));
  const log=penaltyLog(r.events), majors=log.filter(e=>e.infraction==="fighting");
  assert.equal(majors.length,2);
  assert.equal(majors[0].time,majors[1].time);
  assert.notEqual(majors[0].team,majors[1].team);
  for(const call of majors){
    const team=call.team===a.id?a:b;
    assert.equal(penaltyTotals(log,team.id).pim,team.players.reduce((n,p)=>n+p.stats.pim,0));
    const during=r.events.filter(e=>e.time>call.time && e.time<=call.time+300 && e.skaters);
    assert.ok(during.length);
    assert.ok(during.every(e=>!e.skaters!.flat().includes(call.playerId!)));
    assert.ok(r.events.filter(e=>e.time===call.time).every(e=>e.skaters!.every(unit=>unit.length===5)));
  }
  assert.ok(r.ppo[0]+r.ppo[1]<=log.length-2);
});

test("playing a clip never exposes a later call, goal or another chance",()=>{
  const events:Event[]=[];
  const data={home:"TOR",events,pp:[0,0],ppo:[0,0]};
  const tracker=new SpecialTeamsTracker();
  const opening=tracker.read(data);
  assert.equal(opening,tracker.read(data));
  events.push({time:122,team:"MTL",player:"D",text:"",x:0,y:0,score:[0,0],type:"penalty",infraction:"holding"});
  data.ppo[0]++;
  const middle=tracker.read(data);
  data.pp[0]++;data.ppo[0]++;
  const end=tracker.read(data);
  assert.deepEqual(opening,{pim:[0,0],pp:[0,0],ppo:[0,0]});
  assert.deepEqual(middle,{pim:[0,2],pp:[0,0],ppo:[1,0]});
  assert.deepEqual(end,{pim:[0,2],pp:[1,0],ppo:[2,0]});
});

test("club archives retain a compact penalty list across saves, old records can be unknown",()=>{
  const game=newGame("TOR",41);
  ensureManagementState(game);
  // A clean game is valid. Check the empty log too, then play until we
  // have a real infraction for the corruption test below.
  for(let n=0;n<6;n++){
    game.calendar!.date=nextClubFixture(game)!.date;
    advanceDay(game);
    const log=game.clubMatchHistory!.at(-1)!.penaltyLog;
    assert.deepEqual(log,penaltyLog(game.last!.events));
    if(log?.length) break;
  }
  const last=game.clubMatchHistory!.at(-1)!;
  assert.ok(last.penaltyLog?.length);
  assert.deepEqual(last.penaltyLog,penaltyLog(game.last!.events));
  const roundtrip=()=>validateSave(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(roundtrip().clubMatchHistory!.at(-1)!.penaltyLog,last.penaltyLog);
  last.penaltyLog![0].team="BAD";
  assert.throws(roundtrip);
  delete last.penaltyLog;
  assert.equal(roundtrip().clubMatchHistory!.at(-1)!.penaltyLog,undefined);
});
