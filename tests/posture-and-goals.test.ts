import test from "node:test";
import {strict as assert} from "node:assert";
import {GoalReactions,type GoalReaction} from "../src/engine/goalReaction";
import {goalLens,goalGesture} from "../src/ui/goalGlide";
import {SkaterPosture} from "../src/ui/skaterPosture";
import type {RigInput} from "../src/ui/hockeyRig";

test("the match remembers both teams' last celebrations and the scorer's pose",()=>{
  for(let seed=0;seed<70;seed++){
    const game=new GoalReactions(seed),repeat=new GoalReactions(seed);
    const history:GoalReaction[]=[],previous=new Map<string,GoalReaction>();
    for(let i=0;i<20;i++){
      const actor="player"+(i%4);
      const style=game.choose(actor,90+i*145,i%2,false);
      assert.equal(style,repeat.choose(actor,90+i*145,i%2,false));
      assert(!history.slice(-2).includes(style));
      assert.notEqual(previous.get(actor),style);
      assert.notEqual(style,"flip");
      history.push(style);
      previous.set(actor,style);
    }
    assert(new Set(history).size>=4);
  }
});

test("no big show for an empty net or lopsided game, at most one toss even on late lead changes",()=>{
  let total=0;
  for(let seed=0;seed<300;seed++){
    const g=new GoalReactions(seed);
    for(const [lead,empty] of [[4,false],[-2,false],[1,true],[3,true]] as const){
      assert(["crest","nod","salute"].includes(g.choose("A",3540,lead,empty)));
    }
    let flips=0;
    for(const t of [3310,3440,3460,3590,3700]){
      if(g.choose("B",t,t===3310||t===3460?0:1,false)==="flip")flips++;
    }
    assert(flips<=1);
    total+=flips;
  }
  assert(total>0 && total<200);
  assert(goalLens(.41,1,"nod")<goalLens(.1,1,"flip"));
});

test("the crouch leads the roar, the raised glove leads the tuck and the arms clear before the hug",()=>{
  assert.equal(goalGesture("roar",.5).dip,1);
  assert.equal(goalGesture("roar",.5).shout,0);
  assert.equal(goalGesture("roar",1.01).shout,1);
  assert.equal(goalGesture("pump",.8).fist,1);
  assert.equal(goalGesture("pump",1.22).tuck,1);
  for(const s of ["wings","roar","pump","nod","salute"] as const){
    for(const t of [0,2.2,3])assert(Object.values(goalGesture(s,t)).every(x=>x===0));
  }
});

test("different riders vary their pace, collect the puck, then load one edge",()=>{
  for(const hz of [30,60,120]){
    const a=new SkaterPosture(),b=new SkaterPosture();
    const update=(p:SkaterPosture,bias:number,side=0,dt=1/hz)=>{
      p.update({x:0,z:0,puckX:side,puckZ:side?.6:10,vx:0,vz:6,hasPuck:!!side,
        bladeAim:side?{x:side,z:.6,lift:0}:undefined},6,0,0,0,0,.7,false,bias,dt,side);
    };
    let min=2,max=0,variation=0;
    for(let i=0;i<4*hz;i++){
      update(a,.1);update(b,.9);
      min=Math.min(min,a.tempo);max=Math.max(max,a.tempo);
      variation=Math.max(variation,Math.abs(a.cruise-b.cruise));
    }
    assert(max-min>.17 && variation>.4);
    for(let i=0;i<hz/3;i++){update(a,.1,.76);update(b,.9,-.76)}
    assert(a.gather>.9 && a.shift>.9 && b.shift<-.9);
    const frozen=[a.gather,a.shift,a.shoulder,a.tempo,a.rise];
    update(a,.1,-.8,0);
    assert.deepEqual([a.gather,a.shift,a.shoulder,a.tempo,a.rise],frozen);
    for(let i=0;i<hz*.06;i++)update(a,.1,-.76);
    assert(a.shoulder>a.shift && a.shoulder>0);
    for(let i=0;i<hz*.4;i++)update(a,.1);
    assert(a.gather<.01 && Math.abs(a.shift)<.01);
    a.reset();
    assert.equal(a.tempo,1);
    assert.equal(a.shoulder,0);
  }
});

test("open glide, stick presentation, acceleration and contact have distinct levels at each frame rate",()=>{
  for(const hz of [30,60,120]){
    const p=new SkaterPosture();
    const update=(opts:Partial<RigInput>={},load=0,turn=0,bank=0)=>{
      p.update({x:0,z:0,puckX:0,puckZ:10,vx:0,vz:3,hasPuck:false,...opts},3,load,turn,bank,0,.7,false,.5,1/hz);
    };
    for(let i=0;i<hz;i++)update();
    assert(p.rise>.85);
    for(let i=0;i<.23*hz;i++)update({expectingPass:true});
    assert(p.rise<.06);
    for(let i=0;i<.04*hz;i++)update();
    assert(p.rise<.12);
    for(const opts of [{pressure:3.3,closing:8},{showingStick:true},{stickObstacles:[{x:.8,z:0}]},
        {hasPuck:true},{laneRead:{duty:"deny" as const,weight:1,x:1,z:2}}]){
      for(let i=0;i<hz;i++)update(opts);
      assert(p.rise<.45);
    }
    for(let i=0;i<hz;i++)update();
    assert(p.rise>.85);
    for(let i=0;i<hz/2;i++)update({},.95);
    assert(p.rise<.23);
    for(let i=0;i<hz;i++)update({},0,2.8,.69);
    assert(p.rise<.23);
    p.reset();
    assert.equal(p.rise,0);
  }
});
