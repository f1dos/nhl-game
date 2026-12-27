import {test} from "node:test";
import assert from "node:assert/strict";
import {MotionLayer,unpackMotion} from "../src/ui/motionLibrary";
import {asset, mounted, togglePack} from "../src/ui/contentLibrary";
import {careerTrend} from "../src/ui/careerTrend";

test("archive charts combine mid-season trades and preserve missing goalie totals",()=>{
  const rows=careerTrend([
    [1995,"STL",18,8,13,21,-6,null,null,null,null],
    [1995,"LAK",62,15,66,81,-7,null,null,null,null],
    [1994,"LAK",48,11,37,48,1,null,null,null,null],
  ]);
  assert.deepEqual(rows.map(s=>s.year),[1994,1995]);
  assert.equal(rows[1].primary,"LAK");
  assert.equal(rows[1].gp,80);
  assert.equal(rows[1].points,102);
  assert.equal(rows[1].wins,null);
  const net=careerTrend([
    [2000,"A",30,0,1,1,null,17,.91,2.4,2],
    [2000,"B",20,0,1,1,null,9,.9,2.7,1]
  ])[0];
  assert.equal(net.wins,26);
  assert.equal(net.shutouts,3);
});

test("absent optional content keeps the original motion and no requests",()=>{
  assert.equal(mounted("Gear"),false);
  assert.equal(asset("Gear","interlock.png"),"./gear/interlock.png");
  const layer=new MotionLayer();
  layer.setPlayer("home",205,119);
  assert.equal(layer.tempo,1);
  layer.blend(()=>assert.fail(),.04,"hit",.3);
});

test("phase sampler is bounded, mirrored and cleared on personnel changes",()=>{
  const keys=new Int16Array(24);
  keys[12]=670;keys[13]=430;keys[14]=-120;
  const meta={samples:2,profiles:1,channels:12,actions:["carry"]};
  assert.throws(()=>unpackMotion(meta,new ArrayBuffer(23)));
  assert.throws(()=>unpackMotion({...meta,samples:0},new ArrayBuffer(0)));
  const layer=new MotionLayer();
  layer.bank=unpackMotion(meta,keys.buffer);
  layer.bank.audit={};
  layer.blend(()=>assert.fail(),.04,"carry",Number.NaN);
  layer.blend(()=>assert.fail(),.04,"carry",.4,0);
  assert.deepEqual(layer.bank.audit,{});
  layer.setPlayer("home",205,119);
  const rate=layer.tempo;
  assert.ok(rate<1&&rate>.94);
  let sample:number[]=[];
  const set=(name:string,...v:number[])=>{if(name==="Pelvis")sample=v};
  for(let i=0;i<80;i++)layer.blend(set,.02,"carry",1.01,2,-1);
  assert.deepEqual(sample.map(v=>Math.round(v*10000)),[670,-430,120]);
  layer.setPlayer("away");
  layer.blend(()=>assert.fail(),.02,"carry",-.5);
  layer.setPlayer("home",205,119);
  assert.equal(layer.tempo,rate);
  for(let i=0;i<80;i++)layer.blend(set,.02,"carry",.5);
  assert.deepEqual(sample.map(v=>Math.round(v*10000)),[335,215,-60]);
  layer.blend(set,0,"carry",1);
  assert.deepEqual(sample.map(v=>Math.round(v*10000)),[335,215,-60]);
});

test("toggles affect only installed packages and leave missing-pack fallback intact",()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,"window");
  Object.defineProperty(globalThis,"window",{configurable:true,value:{hmPacks:["Media","History"]}});
  try{
    assert.equal(mounted("History"),true);togglePack("History");
    assert.equal(mounted("History"),false);togglePack("History");
    assert.equal(mounted("History"),true);
    togglePack("Media");assert.equal(mounted("Media"),true);
    assert.equal(mounted("Sound"),false);
  }finally{
    if(original)Object.defineProperty(globalThis,"window",original);
    else Reflect.deleteProperty(globalThis,"window");
  }
});
