import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {SpatialMatch, type SpatialFrame} from "../src/engine/spatialMatch";
import {samplePass} from "../src/ui/stickSample";

const launch = { id:"passer", target:"receiver", age:0, vx:0, vz:14, dx:.6, dz:.53 };
const body = { x:1, z:2, vx:6, vz:1 };
const puck = { x:body.x+launch.dx, z:body.z+launch.dz };

test("the last carry, contact, and follow-through share the puck's clock", () => {
  const load = samplePass(launch,0,puck,body)!;
  const hit = samplePass(launch,1,puck,body)!;
  assert.ok(load.phase.wind>.99 && load.blade.z<hit.blade.z);
  assert.ok(hit.phase.drive>.7 && hit.phase.wind===0);
  assert.ok(puck.z-hit.blade.z>.03 && puck.z-hit.blade.z<.06);
  const flight = {...launch,age:.1};
  assert.deepEqual(samplePass(flight,0,puck,body),hit);
  const follow = samplePass(flight,.5,puck,body)!;
  assert.ok(follow.blade.z>puck.z && follow.blade.z<puck.z+launch.vz*.05);
  assert.ok(follow.blade.lift>0);
  assert.deepEqual(follow,samplePass(flight,.5,{x:40,z:30},body));
  assert.equal(samplePass({...launch,age:.2},1,puck,body),undefined);
  assert.equal(samplePass({...launch,age:-.3},1,puck,body),undefined);
  assert.equal(samplePass({...launch,vz:0},1,puck,body),undefined);
});

test("lateral delivery mirrors without moving the puck or waiting for the next render", () => {
  for(const progress of [0,.25,.5,.75,1]){
    for(const age of [-.1,0,.1]){
      const pass={...launch,age,vx:8,vz:9};
      const a=samplePass(pass,progress,puck,body)!;
      const b=samplePass({...pass,vx:-pass.vx,dx:-pass.dx},progress,
        {x:-puck.x,z:puck.z},{...body,x:-body.x,vx:-body.vx})!;
      assert.equal(a.blade.x,-b.blade.x);
      assert.equal(a.blade.z,b.blade.z);
      assert.equal(a.phase.drive,b.phase.drive);
      assert.equal(a.phase.wind,b.phase.wind);
    }
  }
});

// The score and tick of an assist can change with defensive routes. Check
// the whole delivery, arrival and goal tape rather than assuming a tick.
// With the new controlled entries, run 3 ends a three-tick power-play
// delivery in a goal. Keep all earlier full-game coverage.
for(const index of [11,31,27,212,3]){
  test(`VAN vs ANA: release, period boundary and power-play replay (run ${index})`,()=>{
    const game=newGame("VAN",260027+7919*index);
    const team=(id:string)=>game.teams.find(t=>t.id===id)!;
    const match=new SpatialMatch(team("VAN"),team("ANA"),game.seed,false,
      {presentation:true,openingDraw:true,clockRate:2,recordReplay:true});
    const history:SpatialFrame["passPlay"][]=[];
    let feeds=0,breaks=0,verified=false;
    let feed:{release:NonNullable<SpatialFrame["passPlay"]>;tick:number;arrived:boolean;power:boolean}|undefined;
    while(!match.done && match.frame.tick<10600){
      if(match.intermission)match.resume();
      match.step();
      const f=match.frame,p=f.passPlay;
      if(match.intermission){
        assert.equal(p,undefined);
        assert.equal(f.passTarget,undefined);
        assert.equal(f.wallRead,undefined);
        breaks++;feed=undefined;
      }
      if(p?.age===0){
        const previous=history.at(-1);
        assert.equal(previous?.age,-.1);
        assert.equal(previous?.id,p.id);
        assert.equal(f.passTarget,p.target);
        const skater=f.bodies.find(b=>b.id===p.id)!;
        assert.ok(Math.hypot(f.puck.x-skater.x-p.dx,f.puck.z-skater.z-p.dz)<1e-6);
        const side=skater.side;
        const count=(s:number)=>f.bodies.filter(b=>!b.goalie && b.side===s).length;
        feed={tick:f.tick,release:p,arrived:false,power:side===0 && count(side)>count(1-side)};
        feeds++;
      }
      history.push(p);
      if(!feed)continue;
      if(f.carrierId===feed.release.target)feed.arrived=true;
      if(f.stoppage?.kind==="goal" && f.stoppage.side===0 && feed.power && feed.arrived &&
         f.tick-feed.tick<24 && !verified){
        const release=history.lastIndexOf(feed.release);
        const sequence=history.slice(release-3,release+4);
        if(sequence[0]?.id!==feed.release.id)continue;
        assert.deepEqual(sequence.map(p=>p && Math.round(10*p.age)),[-3,-2,-1,0,1,2,undefined]);
        const recorded=f.stoppage.replay?.find(s=>s.passPlay?.age===0 && s.passPlay.id===feed!.release.id);
        assert.deepEqual(recorded?.passPlay,feed.release);
        verified=true;
      }
      if(f.stoppage)feed=undefined;
    }
    assert.ok(feeds>100 && breaks>=1);
    // With contact-gated poke checks this seed has the goal off a three-tick feed.
    if(index===212)assert.ok(verified,"expected a full three-tick power-play delivery and a goal replay");
  });
}
