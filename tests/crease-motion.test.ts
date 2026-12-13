import {test} from "node:test";
import {strict as assert} from "node:assert";
import {CreasePose,openToLane,readCrease} from "../src/ui/creaseMotion";
const setup={finisher:"F",marker:"D",farPost:"LD",phase:"screen" as const};
const F={id:"F",side:0,goalie:false,x:21.3,z:-1.2};
const D={id:"D",side:1,goalie:false,x:21.9,z:-.7};
const LD={id:"LD",side:1,goalie:false,x:23.1,z:2.4};
const shot={x:15.8,z:-2};
const players=[F,D,LD];
test("screen and box-out share one contact envelope without recruiting the weak side",()=>{
  const [a,d,post]=players.map(p=>readCrease(setup,p,players,shot)!);
  assert.equal(a.role,"tip");assert.equal(a.opponent,"D");
  assert.equal(d.opponent,"F");assert.equal(a.contact,d.contact);
  assert(a.contact>.95);assert.equal(post.role,"post");
  assert(!post.opponent && !post.contact);
  assert.equal(readCrease(setup,{...F,goalie:true},players,shot),undefined);
  assert.equal(readCrease(setup,{...F,x:10},players,shot),undefined);
  assert.equal(readCrease(setup,F,[F,{...D,x:25}],shot)?.contact,0);
  assert.equal(readCrease(setup,F,[F,{...D,side:0}],shot)?.opponent,undefined);
});
test("the screener keeps his chest open to the point while the shot passes",()=>{
  for(const end of [-1,1]){
    const skater={...F,x:end*21,z:0};
    const read=readCrease({...setup,phase:"shot"},skater,players,{x:22*end,z:0})!;
    const forward=-end*Math.PI/2;
    const left=openToLane(read,skater,forward,1,1);
    const right=openToLane(read,skater,forward,-1,1);
    assert(Math.abs((left+right)*.5-forward)<1e-6);
    assert(Math.cos(left-forward)>.88 && left<right);
    const pivot=readCrease({...setup,phase:"rebound"},skater,players,{x:22*end,z:0})!;
    assert(Math.cos(openToLane(pivot,skater,forward,1,1)-forward)<0);
  }
});
test("a tip, a box-out and a jab at a loose puck are distinct across frame rates",()=>{
  for(const rate of [30,60,120]){
    const pose=new CreasePose(),dt=1/rate;
    const load=(player:typeof F,phase:"screen"|"shot"|"rebound",x:number,frames:number,hand=1)=>{
      const read=readCrease({...setup,phase},player,players,{x,z:0})!;
      for(let i=0;i<frames;i++)pose.advance(read,player,x,0,-Math.PI/2,hand,dt);
    };
    load(F,"screen",15,rate);
    assert(pose.seal>.95 && !pose.reach && !pose.slip);
    load(F,"shot",20,rate/5);
    assert(pose.slip>.8 && pose.reach>.4);
    load(F,"rebound",20,rate/2);
    assert(pose.slip<.02 && pose.reach>.8 && pose.seal<.43);
    const jab=pose.sweep;
    load(F,"rebound",20,rate,-1);
    assert(Math.abs(jab+pose.sweep)<.003);
    load(F,"rebound",22,rate);
    assert(pose.reach<.01,"poked through own heels");
    load(D,"shot",21,rate);
    assert(pose.block>.99 && pose.slip<.01 && pose.reach<.01);
    const frozen=pose.block;
    pose.advance(undefined,F,0,0,0,1,0);assert.equal(pose.block,frozen);
    for(let i=0;i<rate;i++)pose.advance(undefined,F,0,0,0,1,dt);
    assert(pose.block<.001 && pose.load<.001);
  }
})
