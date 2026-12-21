import test from "node:test";
import assert from "node:assert/strict";
import {arc,prepareEdge,releaseReady,shiftEdge,shootingPocket} from "../src/engine/shootingEdge";
import {shotGrip,wristSweep,sampleStrike} from "../src/ui/strikeMotion";
import {RINK} from "../src/engine/rink";
import {newGame} from "../src/engine/database";
import {SpatialMatch} from "../src/engine/spatialMatch";

for(const dir of [1,-1])for(const hand of [1,-1]){
  test(`Turn into the slot before release (direction ${dir}, hand ${hand})`,()=>{
    const b={x:dir*17,z:0,vx:-dir*4,vz:0},p={x:dir*17.64,z:.27*hand};
    const v={x:dir,z:0};
    for(const kind of ["slap","snap","backhand","wrist"] as const){
      const load=kind==="wrist"?.5:kind==="slap"?.3:.1;
      let a=prepareEdge(b,p,dir,hand,kind,load,-dir*Math.PI/2);
      assert.ok(a.age< -load);
      assert.equal(releaseReady(b,p,dir,a,v),false);
      const n=Math.round(-a.age*10);
      for(let i=1;i<=n;i++){
        const prev=a;
        a=shiftEdge(a,b,dir,(i-n)/10);
        assert.equal(a.from,prev.yaw);
        assert.ok(Math.abs(a.yaw-prev.yaw)<=.53001);
      }
      const pocket=shootingPocket(a);
      assert.equal(Math.sign(pocket.z*dir),kind==="backhand"?hand:-hand);
      assert.ok(releaseReady(b,p,dir,a,v));
      assert.ok(!releaseReady(b,{...p,x:b.x-dir*.73},dir,a,v));
      assert.ok(!releaseReady(b,{...p,z:2},dir,a,v));
      assert.ok(!releaseReady(b,p,dir,a,{x:dir*.1,z:.98}));
      assert.ok(!releaseReady(b,p,dir,{...a,from:a.yaw+1},v));
      const x=dir*(RINK.goalLine-.3);
      assert.ok(!releaseReady({...b,x},{x:x+dir*.42,z:0},dir,a,v));
    }
  });
}

test("Hands acquire leverage before contact and recover smoothly",()=>{
  for(const kind of ["wrist","slap","snap","backhand","tip"] as const){
    const value=(t:number)=>shotGrip(kind,t,kind==="snap"?.1:.3);
    const contact=value(0);
    assert.ok(contact.weight===1 && contact.pull>0 && contact.flare>0);
    assert.equal(value(.42).weight,0);
    for(const hz of [30,60,120]){
      let last=.32;
      for(let i=-hz;i<=hz;i++){
        const a=value(i/hz),gap=.32+(a.span-.32)*a.weight;
        assert.ok(gap>=.32 && gap<=.49);
        assert.ok(Math.abs(gap-last)*hz<1.3);
        last=gap;
      }
    }
  }
  assert.ok(shotGrip("slap",0,.3).span>shotGrip("wrist",0,.5).span);
  assert.ok(shotGrip("wrist",0,.5).span>shotGrip("tip",0,.15).span);
});

test("The blade crosses the release plane and no longer pursues a flying puck",()=>{
  const puck={x:5,z:0},point={...puck,y:.018},axis={x:1,z:0};
  const b={x:4,z:0,vx:3,vz:0};
  const edge={...prepareEdge(b,puck,1,1,"wrist",.5),contact:puck,axis};
  const wrist=(age:number)=>wristSweep({...edge,age},age>0?{x:8,z:2}:puck)!;
  assert.ok(wrist(-.06).x<wrist(0).x && wrist(0).x<wrist(.04).x && wrist(.122).x<5.4);
  assert.equal(wrist(0).lift,0);
  assert.ok(wrist(.15).lift>.2);
  for(const kind of ["slap","snap","tip","backhand"] as const){
    const at=(age:number)=>sampleStrike({age,point,axis,load:.3,kind,id:"17"},1,age>0?{x:8,z:2}:puck)!.blade;
    assert.ok(at(-.05).x<at(0).x && at(0).x<at(.044).x && at(.143).x<5.6);
    assert.ok(at(0).lift<.002);
    assert.ok(at(.14).lift>.04);
  }
});

test("Live deliberate shots leave the blade inside the shooting cone",()=>{
  const game=newGame("COL",260027);
  const team=(id:string)=>game.teams.find(t=>t.id===id)!;
  const match=new SpatialMatch(team("COL"),team("CAR"),game.seed,false,{openingDraw:true,clockRate:2,presentation:true});
  let shots=0,last=0;
  while(match.frame.tick<3000 && !match.done){
    if(match.intermission)match.resume();
    match.step();
    const f=match.frame;
    for(const c of f.cues){
      if(c.seq<=last)continue;
      last=c.seq;
      if(c.kind!=="shot")continue;
      assert.ok(c.launchVelocity);
      const b=f.bodies.find(s=>s.id===c.id)!;
      const a=b.shooting;
      assert.ok(a && a.contact && a.axis);
      assert.equal(a.age,0);
      assert.ok(Math.abs(arc(a.yaw-a.aim))<.72);
      assert.ok(releaseReady(b,a.contact,Math.sign(c.launchVelocity.x),a,c.launchVelocity));
      shots++;
    }
  }
  assert.ok(shots>=3);
});
