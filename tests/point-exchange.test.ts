import {startAttack} from "./replay-setup";
import test from "node:test";
import assert from "node:assert/strict";
import {setZoneDelivery} from "./zone-delivery";
import {exchangeStats} from "../src/engine/gamePlan";
import {startExchange,routeExchange,returnLane,wallOffer} from "../src/engine/pointExchange";
import type {SkaterBody} from "../src/engine/spatialMatch";
import {newGame} from "../src/engine/database";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {KeyPlays,replayForEvent} from "../src/engine/keyPlays";

test("wing shows the blade on the incoming side at a reachable distance",()=>{
  for(const d of [-1,1])for(const hand of [-1,1]){
    const wing={x:19*d,z:9,vx:2*d,vz:.3};
    const offset=wallOffer({x:13*d,z:6},wing,hand)!;
    assert.ok(offset.x*(-6*d)+offset.z*(-3)>4);
    assert.ok(Math.abs(Math.hypot(offset.x,offset.z)-.72)<.01);
    assert.equal(wallOffer({x:18*d,z:9},wing,hand),undefined);
    assert.equal(wallOffer({x:0,z:9},wing,hand),undefined);
    const stopped=wallOffer({x:13*d,z:9},{...wing,vx:0,vz:0},hand)!;
    assert.equal(Math.sign(stopped.z),d*hand);
  }
});

test("bench counts belong to the displayed frame, even when the engine runs ahead",()=>{
  const plan={cuts:1,wallControls:1,returnPasses:0,catches:0,releases:0,assignments:2};
  const first=exchangeStats(plan)!;
  assert.equal(exchangeStats(plan,first),first);
  plan.returnPasses++;
  const next=exchangeStats(plan,first)!;
  assert.equal(first.returnPasses,0);
  assert.equal(next.returnPasses,1);
  assert.equal(exchangeStats({...plan,returnPasses:undefined}),undefined);
});

for(const d of [1,-1])test("a point cut requires cover, space and an open return lane, direction "+d,()=>{
  const player=(id:string,x:number,z:number)=>({id,x:x*d,z,side:0,goalie:false,vx:0,vz:0} as SkaterBody);
  const a=player("point",13,6), b=player("wing",19,9), c=player("high",11,-4),team=[a,b,c];
  assert.equal(startExchange(a,b,player("deep",22,0),team,d,1),undefined);
  const play=startExchange(a,b,c,team,d,1)!;
  assert.ok(play);
  const spots=new Map(team.map(p=>[p.id,{x:p.x,z:p.z}]));
  assert.ok(routeExchange(play,spots,d,team,undefined,b.id,1.2));
  assert.ok(spots.get(a.id)!.x*d>18);
  assert.notEqual(spots.get(a.id),play.pocket);
  const target={...play.pocket};
  spots.get(a.id)!.z+=2;
  assert.deepEqual(play.pocket,target,"a contact correction must not move the next tick's pass target");
  assert.ok(spots.get(c.id)!.x*d<12);
  assert.equal(returnLane(play,a,play.pocket,2,2,d),false);
  a.x=16*d;
  assert.ok(returnLane(play,a,play.pocket,2,2,d));
  assert.equal(returnLane(play,a,play.pocket,2,.75,d),false);
  assert.equal(returnLane(play,a,play.pocket,.7,2,d),false);
  assert.equal(routeExchange(play,spots,d,team,"enemy",undefined,1.9),false);
  assert.equal(routeExchange(play,spots,d,team,b.id,undefined,4.5),false);
  // A second checker closing from the boards is closer on the next stride.
  // The wing must turn inside regardless of the ordering of the bodies.
  const inside={...player("inside",18,7),side:1};
  const closing={...player("pinch",21,10),side:1,vx:-5*d};
  for(const checks of [[inside,closing],[closing,inside]]){
    assert.ok(routeExchange({...play,called:true},spots,d,[...team,...checks],b.id,undefined,1.3));
    assert.ok(spots.get(b.id)!.x*d<b.x*d && spots.get(b.id)!.z<b.z);
  }
  play.returning=true;
  const aim={x:17*d,z:2};
  spots.set(a.id,aim);
  assert.ok(routeExchange(play,spots,d,team,undefined,a.id,2));
  assert.equal(spots.get(a.id),aim);
});

function visibleExchange(index?:number) {
  const game=newGame("MTL",index===undefined?260027:260027+7919*index);
  const team=(id:string)=>game.teams.find(t=>t.id===id)!;
  const match=new SpatialMatch(team("MTL"),team("SJS"),index===undefined?1:game.seed,false,{openingDraw:true,clockRate:2,presentation:true});
  match.benchOrders[0].points="exchange";
  if(index===undefined)setZoneDelivery(match,"exchange");
  else match.benchOrders[1].points="exchange";
  const plays=new KeyPlays(match);
  plays.setFrequency(2);
  let cutter="",wall="",passes=0,catchTick=-1;
  for(let i=0;i<(index===undefined?40:16000);i++){
    const s=plays.next(), f=s.frame;
    if(!s.show || f.stoppage){passes=0;catchTick=-1;continue}
    const p=f.passPlay;
    if(p?.age===0){
      if(passes===1 && f.cutting===cutter && p.id===wall && p.target===cutter) passes++;
      else {cutter=p.id;wall=p.target;passes=1;catchTick=-1}
    }
    if(passes===2 && f.carrierId===cutter && f.cues.some(c=>c.kind==="receive" && c.id===cutter))catchTick=f.tick;
    if(passes===2 && catchTick>=0 && f.tick-catchTick<10 && f.cues.some(c=>c.kind==="shot" && c.id===cutter)){
      assert.equal(s.eventTier,2);
      assert.equal(s.event,"shot");
      assert.equal(s.wallReplay?.wing,wall);
      const clip=plays.clips.get(s.seq)!;
      const replay=replayForEvent(clip,s);
      assert.equal(replay.at(-1),s);
      assert.deepEqual(replay.filter(r=>r.frame.passPlay?.age===0).slice(-2).map(r=>r.frame.passPlay?.id),[cutter,wall]);
      assert.equal(replayForEvent(clip,{...s,wallReplay:undefined}),clip);
      const review=match.result.planReview![f.bodies.find(b=>b.id===cutter)!.side];
      assert.ok(review.cuts>=review.wallControls! && review.wallControls!>=review.returnPasses! &&
        review.returnPasses!>=review.catches && review.catches>=review.releases && review.releases>0);
      const shown=s.exchange![f.bodies.find(b=>b.id===cutter)!.side]!;
      assert.ok(shown.releases>0 && shown.releases<=review.releases);
      return true;
    }
  }
  return false;
}

test("dangerous moments include both strokes, the cut, the trap and the shot through traffic",()=>{
  assert.ok(visibleExchange());
});
test("the AI can start the entire exchange from open play without a scripted pass",()=>{
  assert.ok([3,21,48,14,13].some(index=>visibleExchange(index)),"no visible point exchange followed by a shot");
});

test("settled and open-play returns at the point retain the shot sequence",()=>{
  // Keep the free-play matchups. Also give the point man a covered blue
  // line and an open wing, so we always exercise the actual replay path.
  for(const scenario of [48,14,13,"guarded","set play"] as const){
    const index=typeof scenario==="number"?scenario:13;
    const game=newGame("MTL",260027+7919*index);
    const team=(id:string)=>game.teams.find(t=>t.id===id)!;
    const match=new SpatialMatch(team("MTL"),team("SJS"),game.seed,false,{openingDraw:true,clockRate:2,presentation:true});
    for(const order of match.benchOrders)order.points="exchange";
    if(scenario==="guarded")startAttack(match,
      [[23,-3],[20,-7],[17,9],[12,-3],[17,2]],
      [[14,-2],[15,-6],[13,0],[22,-4],[24,3]],4);
    // Keep the weak-side defender inside on the second rep. This gives
    // the wall player a lane to return the puck before the closeout.
    if(scenario==="set play")startAttack(match,
      [[23,-3],[20,-7],[17,9],[12,-3],[17,2]],
      [[14,-2],[15,-6],[9,0],[22,-4],[24,-1]],4);
    const plays=new KeyPlays(match);
    plays.setFrequency(2);
    let cutter="",wall="",passes=0,catchTick=-1;
    const limit=typeof scenario==="number"?16000:45;
    for(let i=0;i<limit;i++){
      const s=plays.next(), f=s.frame;
      if(!s.show || f.stoppage){passes=0;continue}
      const p=f.passPlay;
      if(p?.age===0){
        if(passes===1 && f.cutting===cutter && p.id===wall && p.target===cutter) passes++;
        else {cutter=p.id;wall=p.target;passes=1;catchTick=-1}
      }
      if(passes===2 && f.carrierId===cutter && f.cues.some(c=>c.kind==="receive" && c.id===cutter))catchTick=f.tick;
      if(passes===2 && catchTick>=0 && f.tick-catchTick<10 && f.cues.some(c=>c.kind==="shot" && c.id===cutter)){
        assert.equal(s.eventTier,2);
        assert.equal(s.event,"shot");
        assert.equal(s.wallReplay?.wing,wall);
        const clip=plays.clips.get(s.seq)!;
        const replay=replayForEvent(clip,s);
        assert.equal(replay.at(-1),s);
        assert.deepEqual(replay.filter(r=>r.frame.passPlay?.age===0).slice(-2).map(r=>r.frame.passPlay?.id),[cutter,wall]);
        assert.equal(replayForEvent(clip,{...s,wallReplay:undefined}),clip);
        const review=match.result.planReview![f.bodies.find(b=>b.id===cutter)!.side];
        assert.ok(review.cuts>=review.wallControls! && review.wallControls!>=review.returnPasses! &&
          review.returnPasses!>=review.catches && review.catches>=review.releases && review.releases>0);
        const shown=s.exchange![f.bodies.find(b=>b.id===cutter)!.side]!;
        assert.ok(shown.releases>0 && shown.releases<=review.releases);
        if(scenario==="set play")return;
        break;
      }
    }
  }
  assert.fail("no visible point exchange followed by a shot");
});
