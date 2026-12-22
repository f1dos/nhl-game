import test from "node:test";
import assert from "node:assert/strict";
import {startExchange,routeExchange,returnLane} from "../src/engine/pointExchange";
import type {SkaterBody} from "../src/engine/spatialMatch";
import {newGame} from "../src/engine/database";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {KeyPlays} from "../src/engine/keyPlays";

for(const d of [1,-1])test("a point cut requires cover, space and an open return lane, direction "+d,()=>{
  const player=(id:string,x:number,z:number)=>({id,x:x*d,z,side:0,goalie:false,vx:0,vz:0} as SkaterBody);
  const a=player("point",13,6), b=player("wing",19,9), c=player("high",11,-4),team=[a,b,c];
  assert.equal(startExchange(a,b,player("deep",22,0),team,d,1),undefined);
  const play=startExchange(a,b,c,team,d,1)!;
  assert.ok(play);
  const spots=new Map(team.map(p=>[p.id,{x:p.x,z:p.z}]));
  assert.ok(routeExchange(play,spots,d,team,undefined,b.id,1.2));
  assert.ok(spots.get(a.id)!.x*d>18);
  assert.ok(spots.get(c.id)!.x*d<12);
  assert.equal(returnLane(play,a,play.pocket,2,2,d),false);
  a.x=16*d;
  assert.ok(returnLane(play,a,play.pocket,2,2,d));
  assert.equal(returnLane(play,a,play.pocket,2,.75,d),false);
  assert.equal(returnLane(play,a,play.pocket,.7,2,d),false);
  assert.equal(routeExchange(play,spots,d,team,"enemy",undefined,1.9),false);
  assert.equal(routeExchange(play,spots,d,team,b.id,undefined,4.5),false);
  play.returning=true;
  const aim={x:17*d,z:2};
  spots.set(a.id,aim);
  assert.ok(routeExchange(play,spots,d,team,undefined,a.id,2));
  assert.equal(spots.get(a.id),aim);
});

test("dangerous moments include both strokes, the cut, the trap and the shot through traffic",()=>{
  // Exercise the actual exchange order instead of depending on an AI coach
  // picking a specific tactic in a game on automatic settings.
  // Keep the original game and a second one where the new short outlet
  // leaves the return lane open for a complete point exchange.
  for(const index of [48,14]){
    const game=newGame("MTL",260027+7919*index);
    const team=(id:string)=>game.teams.find(t=>t.id===id)!;
    const match=new SpatialMatch(team("MTL"),team("SJS"),game.seed,false,{openingDraw:true,clockRate:2,presentation:true});
    for(const order of match.benchOrders)order.points="exchange";
    const plays=new KeyPlays(match);
    plays.setFrequency(2);
    let cutter="",wall="",passes=0,catchTick=-1;
    for(let i=0;i<16000;i++){
      const s=plays.next(), f=s.frame;
      if(!s.show || f.stoppage){passes=0;continue}
      const p=f.passPlay;
      if(p?.age===0){
        if(passes===1 && f.cutting===cutter && p.id===wall && p.target===cutter) passes++;
        else {cutter=p.id;wall=p.target;passes=1}
      }
      if(passes===2 && f.carrierId===cutter && f.cues.some(c=>c.kind==="receive" && c.id===cutter))catchTick=f.tick;
      if(passes===2 && catchTick>=0 && f.tick-catchTick<10 && f.cues.some(c=>c.kind==="shot" && c.id===cutter)){
        assert.equal(s.eventTier,2);
        assert.equal(s.event,"shot");
        return;
      }
    }
  }
  assert.fail("no visible point exchange followed by a shot");
});
