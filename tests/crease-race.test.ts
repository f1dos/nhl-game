import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {reachCrease,inScramble} from "../src/engine/puckRace";
import {RINK} from "../src/engine/rink";

const game=newGame("TOR",2341);
function setup(end:number){
  const sim=new SpatialMatch(game.teams[0],game.teams[1],112,false,{presentation:true});
  Object.assign(sim,{flight:undefined,owner:"",pendingPass:undefined,lastRelease:undefined,decision:999});
  const f=sim.frame;
  f.carrierId=undefined;
  f.cues.length=0;
  let i=0;
  for(const b of f.bodies){
    const x=b.goalie?(b.side?1:-1)*RINK.goalieX:end*(13-i++);
    Object.assign(b,{x,z:b.goalie?0:(b.side?-6:6),vx:0,vz:0});
  }
  Object.assign(f.puck,{x:end*23.4,z:0,y:.018});
  return sim;
}

test("loose puck in traffic: both sticks converge and one recovers before the stalled-puck fallback",()=>{
  for(const end of [-1,1])for(const offset of [-.8,0,.8]){
    const sim=setup(end), f=sim.frame;
    f.puck.z=offset;
    for(const side of [0,1]){
      const lead=f.bodies.find(b=>b.side===side&&!b.goalie)!;
      Object.assign(lead,{x:22*end,z:offset+(side?1.32:-1.32)});
    }
    sim.step();
    const pair=f.bodies.filter(b=>b.creaseReach);
    assert.equal(pair.length,2);
    assert.equal(pair.filter(b=>b.creaseReach!.defending).length,1);
    for(const b of pair){
      assert.ok(b.vx*end>0 && b.vz*(b.z-offset)<0);
      assert.ok(Math.hypot(b.x-b.creaseReach!.blade.x,b.z-b.creaseReach!.blade.z)<1.17);
    }
    for(let n=0;n<8&&!f.carrierId;n++)sim.step();
    assert.ok(pair.some(b=>b.id===f.carrierId),"the skater must actually pick up the puck");
    sim.step();
    assert.ok(f.bodies.every(b=>!b.creaseReach),"release race when carrier established");
  }
});

test("a goalie smothers a stationary puck, without inventing a shot on goal",()=>{
  for(const end of [-1,1]){
    const sim=setup(end),f=sim.frame;
    Object.assign(f.puck,{x:end*24.85,z:.12});
    sim.step();
    assert.equal(f.stoppage,undefined);
    for(let i=0;i<4;i++)sim.step();
    const stop=sim.frame.stoppage;
    assert.equal(stop?.kind,"save");
    assert.ok(f.bodies.some(b=>b.id===stop?.actor && b.goalie));
    assert.deepEqual(sim.result.shots,[0,0]);
    assert.ok(f.bodies.every(b=>!b.creaseReach));
  }
});

test("no digging through the net, chasing an offside puck or interrupting a pass",()=>{
  const sim=setup(1), f=sim.frame;
  const b=f.bodies.find(b=>b.side===0&&!b.goalie)!;
  Object.assign(b,{x:27.5,z:0});
  assert.equal(reachCrease(b,b,b,{x:25.85,z:0},false,.1),undefined);
  assert.equal(inScramble({...f.puck,y:.75}),false);
  assert.equal(inScramble({...f.puck,x:26.5}),false);
  Object.assign(b,{x:22,z:1.45});
  f.delayedOffside=0;
  sim.step();
  assert.ok(!b.creaseReach);
  f.delayedOffside=undefined;
  Object.assign(sim,{flight:{kind:"pass",shooter:b.id,side:0,shot:false,vx:.8,vz:4,remaining:.45}});
  sim.step();
  assert.ok(f.bodies.every(b=>!b.creaseReach));
});
