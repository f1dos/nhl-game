import assert from "node:assert/strict";
import { test } from "node:test";
import { KeyPlays } from "../src/engine/keyPlays";
import { quickRelease, changeSkaterRigs, padLoad, passPocket, poseCues } from "../src/ui/iceTimeline";

test("a one-tick shot leaves only once the blade and the disc reach the release point together",()=>{
  const point={x:24,z:-2,y:.018};
  for(const t of [0,.16,.25,.49,.5,.75,1]){
    const track={x:23+t,z:-1-t,y:.018};
    const {progress,disc}=quickRelease(t,track,point);
    assert.ok(Math.abs(disc.x-(23+Math.min(1,t*2)))<1e-8);
    assert.equal(progress>=1,t>=.5);
    if(t>=.5)assert.deepEqual(disc,point);
    assert.equal(track.x,23+t);
  }
});

test("a rolling change preserves the outgoing stick, reorders survivors and never replaces an opposing skater or goalie",()=>{
  const rig=(id:string,visible=true)=>({root:{visible,userData:{playerId:id}}});
  const out=rig("wing"),stay=rig("centre"),spare=rig("wing",false),keeper=rig("net"),rival=rig("away");
  const actors=[{rig:out,side:0,slot:0},{rig:stay,side:0,slot:1},{rig:keeper,side:0,slot:6},{rig:rival,side:1,slot:0}];
  const seat={rig:spare,side:0};
  const calls:string[]=[];
  changeSkaterRigs(actors,[[{id:"centre"},{id:"new"}],[{id:"away"}]],new Map([["wing",seat]]),(id,r)=>{
    calls.push(id);assert.equal(r,spare);
  });
  assert.equal(actors[0].rig,stay);
  assert.equal(actors[1].rig,spare);
  assert.equal(spare.root.userData.playerId,undefined);
  assert.equal(actors[2].rig,keeper);assert.equal(actors[3].rig,rival);
  assert.equal(seat.rig,out);assert.equal(seat.rig.root.userData.playerId,"wing");
  assert.deepEqual(calls,["wing"]);
});

test('receiving a pass does not use a full pin four ticks before shoulder contact',()=>{
  for(const load of [.26,.61,1]){
    assert.equal(padLoad(load,4,true),0);
    assert.ok(padLoad(load,3,true)<load*.3);
    assert.ok(padLoad(load,2,true)<padLoad(load,2,false));
    assert.equal(padLoad(load,1,true),load);
  }
});

test('a moving receiver starts the grip before arrival but ignores misses and receding pucks',()=>{
  const b={x:2,z:5,vx:4,vz:1};
  const puck={x:2,z:2};
  const lane=passPocket(b,puck,{vx:4,vz:11});
  assert.ok(lane && Math.abs(lane.dz+.72)<1e-7 && lane.dx===0);
  assert.equal(passPocket(b,puck,{vx:4,vz:-11}),undefined);
  assert.equal(passPocket(b,puck,{vx:4,vz:1}),undefined);
  assert.equal(passPocket(b,{x:4,z:2},{vx:4,vz:11}),undefined);
  assert.equal(passPocket(b,{x:2,z:-1},{vx:4,vz:11}),undefined);
});

test("a retained check or blocked wrist release cannot reattach the puck on later ticks",()=>{
  const history=[{kind:"check",tick:19},{kind:"shot",tick:23},{kind:"block",tick:24}];
  assert.deepEqual(poseCues(history,24,false),[history[2]]);
  assert.deepEqual(poseCues(history,25,false),[]);
  assert.equal(poseCues(history,-1,true),history);
  const old=[{kind:"shot",tick:undefined}];
  assert.equal(poseCues(old,5,false),old);
});
import { newGame } from "../src/engine/database";
import { createClubMatch } from "../src/engine/careerMatch";
import { boardSlots, emptyOrders } from "../src/engine/benchShape";
import { probeStick, pokeContact } from "../src/engine/stickCheck";
import { contestPressure, type SupportStick } from "../src/engine/puckContest";
import type { SkaterBody } from "../src/engine/spatialMatch";

const body = (id:string, x:number, side:0|1) =>
  ({id,x,z:0,side,vx:0,vz:0,massKg:side?100:80} as SkaterBody);

test("a stick check needs preparation, a clear path and closing speed at the rim", () => {
  const b=body("D",0,0), puck={x:1,z:0}, rest={x:.58,z:.1};
  const first=probeStick(b,b,"F",rest,puck,[b],undefined,.1)!;
  const incoming={vx:0,vz:0,spin:0};
  assert.ok(first);
  assert.equal(pokeContact(first,b,puck,puck,incoming,.1),undefined);
  assert.equal(probeStick(b,b,"F",rest,puck,[b,body("block",.55,1)],first,.1),undefined);
  const reach=probeStick(b,b,"F",rest,puck,[b],first,.1)!;
  assert.ok(pokeContact(reach,b,puck,puck,incoming,.1)!.vx>0);
  assert.equal(pokeContact(reach,b,puck,puck,{...incoming,vx:9},.1),undefined);
  assert.equal(pokeContact(reach,{x:-.4,z:0},puck,puck,incoming,.1),undefined);
  assert.equal(pokeContact({...reach,blade:rest},b,puck,puck,incoming,.1),undefined);
  assert.equal(incoming.vx,0);
});

test("a third skater steps around the blocking leg and both bodies share the load",()=>{
  const helper=body("help",0,0), rival=body("rival",.85,1), puck={x:1.16,z:0};
  const h:SupportStick={job:"dig",id:helper.id,lane:1,target:puck,previous:helper,blade:helper,sweep:0,load:0};
  contestPressure({a:"owner",b:rival.id,helpers:[h]},[helper,rival],puck,.6);
  assert.equal(h.rival,rival.id);
  assert.ok(h.brace!>0 && Math.abs(h.target.z)>.1);
  assert.ok(helper.vx<0 && rival.vx>0);
  assert.ok(Math.abs(helper.massKg!*helper.vx+rival.massKg!*rival.vx)<1e-8);
});

const game=newGame("TOR",260027);
test("a station on the bench cannot mute another unit's outlet, and a pinned winger still has defensive cover",()=>{
  const drill=(manual:"none"|"other"|"wing",counter:"support"|"vertical")=>{
    const m=createClubMatch(game.teams.find(t=>t.id==="TOR")!,game.teams.find(t=>t.id==="MTL")!,260027,false,false);
    const f=m.frame,t=m.teams[0],board=emptyOrders();
    const home=f.bodies.filter(b=>b.side===0&&!b.goalie);
    const away=f.bodies.filter(b=>b.side!==0&&!b.goalie);
    f.stoppage=undefined;
    home.forEach((b,i)=>Object.assign(b,{x:[0,1,1,-7,-9][i],z:[6,-6,1,6,-6][i],vx:3,vz:0}));
    away.forEach((b,i)=>Object.assign(b,{x:7+i,z:-7+3*i,vx:0,vz:0}));
    m["trackShift"](0);
    const line=m.deployedLine(0);
    const carrier=home[0];
    Object.assign(f.puck,{x:carrier.x+.53,z:carrier.z});
    m["takePuck"](carrier);
    t.tactics.transition={counter,join:"fourth"};
    const pick=boardSlots(t,"5v5",manual==="other"?(line+1)%4:line,0)[1];
    if(manual!=="none")board.stations[pick.key]={x:82,y:16};
    m.setPlan(t,board);
    const clock=m["skatingTime"];
    m["changeOfPlay"].reset(1);
    m["changeOfPlay"].touch(carrier,clock,true,undefined);
    const assigned=m["assignedOnIce"](0);
    assert.equal(!!assigned,manual==="wing");
    const locations=m["positions"](carrier,f.puck);
    return home.map(b=>locations.get(b.id)!);
  };
  const normal=drill("none","support");
  assert.notDeepEqual(normal,drill("none","vertical"));
  assert.deepEqual(normal,drill("other","support"));
  const wing=drill("wing","support");
  assert.notDeepEqual(wing[1],normal[1]);
  assert.deepEqual(wing.slice(3),normal.slice(3));
});
// Order the deployed line during possession. Keep the initial puck decision
// fixed so differences in actual skating come from the bench command.
function exercise(style:"1-3-1"|"1-2-2"|"high"|"deep"|"pinch"|"hold"|"slot"|"walls",press=false){
  const m=createClubMatch(game.teams.find(t=>t.id==="TOR")!,game.teams.find(t=>t.id==="MTL")!,260027,false,false);
  const f=m.frame, t=m.teams[0];
  const home=f.bodies.filter(b=>b.side===0&&!b.goalie), away=f.bodies.filter(b=>b.side===1&&!b.goalie);
  const own=style==="high"||style==="deep"||style==="pinch"||style==="hold";
  const def=style==="slot"||style==="walls";
  const set=(team:SkaterBody[],coords:number[][])=>team.forEach((b,i)=>Object.assign(b,{x:coords[i][0],z:coords[i][1],vx:0,vz:0}));
  set(own?home:away,own?[[19,9],[22,-2],[15,6],[12,-6],[13,7]]:def?[[-19,10],[-17,-5],[-14,-3],[-9,-5],[-11,3]]:[[10,2],[9,-7],[6,9],[18,-4],[20,5]]);
  set(own?away:home,own?[[18,-3],[17,0],[12,2],[23,-2],[23,4]]:def?[[-15,5],[-15,-4],[-14,1],[-21,-1],[-18,4]]:[[1,3],[0,-4],[-1,4],[-7,-4],[-7,4]]);
  // With the weak-side defender on the near post (23,4), his blade
  // knocks the puck loose a second into the drill, regardless of the
  // challenge timer. Test both sustained possession and that recovery.
  if(!press && (style==="high"||style==="deep"))Object.assign(away[4],{x:16,z:8});
  const carrier=(own?home:away)[0];
  f.stoppage=undefined;
  f.puck.x=carrier.x+(own?.53:-.53);
  f.puck.z=carrier.z;
  m["takePuck"](carrier);
  m["nextChallenge"]=100;
  m["decision"]=100;
  m["trackShift"](0);
  const line=m.deployedLine(0), board=emptyOrders();
  if(style==="1-3-1"||style==="1-2-2")m.orderLine(0,line,style);
  if(def)board.coverage=style;
  if(style==="high"||style==="deep"){
    const slot=boardSlots(t,"5v5",line,0).find(a=>a.id===home[1].id)!;
    board.stations[slot.key]=style==="high"?{x:22,y:17}:{x:84,y:50};
  }else if(own)board.points=style;
  m.setPlan(t,board);
  const targets=m["positions"](carrier,f.puck);
  const xs=home.map(b=>targets.get(b.id)!.x).sort((a,b)=>a-b);
  let retained=true;
  for(let i=0;i<16;i++){
    m.step();
    if(m["owner"]!==carrier.id)retained=false;
  }
  return {xs,home,retained};
}

test("1-3-1 forms three across and a single safety on the current shift",()=>{
  const {xs}=exercise("1-3-1");
  assert.ok(xs[1]-xs[0]>3 && xs[3]-xs[1]<2 && xs[4]-xs[3]>3);
  assert.notDeepEqual(xs,exercise("1-2-2").xs);
});

test("live point, coverage and drag commands change the actual routes",()=>{
  assert.ok(exercise("pinch").home[4].x-exercise("hold").home[4].x>5);
  const deep=exercise("deep"),high=exercise("high");
  assert.ok(deep.retained && high.retained);
  assert.ok(deep.home[1].x-high.home[1].x>6);
  assert.ok(exercise("walls").home[2].z-exercise("slot").home[2].z>5);
});

test("a loose puck pulls the high skater back into the play despite his dragged station",()=>{
  const lost=exercise("high",true), possession=exercise("high");
  assert.equal(lost.retained,false);
  assert.ok(lost.home[1].x-possession.home[1].x>2);
});

test("the broadcast shows the effective line call only once playback reaches the decision",()=>{
  const m=createClubMatch(game.teams.find(t=>t.id==="TOR")!,game.teams.find(t=>t.id==="MTL")!,260027,false,false);
  const source=new KeyPlays(m);
  let sample=source.next();
  for(let i=0;i<200 && (m.frame.stoppage || m["actualLine"][0]<0);i++)sample=source.next();
  const line=m.deployedLine(0), next=source.nextDecision;
  assert.ok(line>=0 && next>sample.seq+1);
  const old=m.currentForecheck(0);
  const call=old==="1-3-1"?"2-1-2":"1-3-1";
  m.orderLine(0,line,call);
  assert.equal(m.currentForecheck(0),call);
  while(sample.seq<next){
    assert.equal(sample.forecheck[0],old);
    sample=source.next();
  }
  assert.equal(sample.forecheck[0],call);
  m.clearLineOrder(0,line);
  assert.equal(m.currentForecheck(0),old);
  assert.equal(sample.forecheck[0],call);
});
