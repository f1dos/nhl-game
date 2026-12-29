import test from "node:test";
import {strict as assert} from "node:assert";
import {Vector4} from "three";
import {SideSeams} from "../src/ui/sideSeams";
import {SkatingEdges,SkatingStroke} from "../src/ui/skatingEdges";
import {crowdPortraits,rinksideFan} from "../src/ui/rinksideFans";

const rest=new Vector4(.43,.43,.50,.50);
const zero=new Vector4(0,0,0,0);

test("A shoulder pulls the adjoining hem later, settles, and resets on a cut",()=>{
  const results:Vector4[]=[];
  for(const hz of [30,60,120]){
    const fabric=new SideSeams();
    const travel=fabric.offset.value;
    const dt=1/hz;
    const arm=new Vector4(1,0,0,0);
    fabric.advance(dt,rest,zero,zero,0,false,0,0);
    for(let i=0;i<hz/10;i++)fabric.advance(dt,rest,arm,zero,0,false,0,0);
    assert.ok(travel.x>.01 && travel.z>0 && travel.x>travel.z);
    assert.ok(travel.z>travel.w && travel.x>travel.y);
    const fixed=travel.clone();
    results.push(fixed);
    fabric.advance(0,rest,zero,zero,.8,false,0,1);
    assert.deepEqual(travel,fixed);
    for(let i=0;i<hz;i++)fabric.advance(dt,rest,zero,zero,0,false,0,0);
    assert.ok(travel.length()<.00002);
    fabric.advance(dt,rest,arm,zero,0,false,0,0);
    fabric.advance(.5,rest,zero,zero,0,false,0,0);
    assert.equal(travel.length(),0);
    fabric.advance(dt,rest,arm,zero,0,false,0,0);
    fabric.reset();
    assert.equal(travel.length(),0);
  }
  for(const sample of results)assert.ok(sample.clone().sub(results[0]).length()<.0001);
});

test("Opposite turns reverse the side seams, with a tighter envelope on a goalie drop",()=>{
  for(const goalie of [false,true]){
    const a=new SideSeams(),b=new SideSeams();
    a.advance(.016,rest,zero,zero,0,goalie,1,0);
    b.advance(.016,rest,zero,zero,0,goalie,1,0);
    assert.equal(a.offset.value.z,goalie?.015:0);
    for(let tick=0;tick<90;tick++){
      const sign=Math.sin(tick*.12);
      for(const [seams,d] of [[a,1],[b,-1]] as const){
        seams.advance(1/60,rest,new Vector4(1,1,.05,.05),new Vector4(d*sign,.20,0,0),
          d*sign*2,goalie,.91,.7);
      }
      const {x,y,z,w}=a.offset.value;
      assert.ok(Math.max(Math.abs(x),Math.abs(y),Math.abs(z),Math.abs(w))<=(goalie?.031:.044));
      assert.ok(b.offset.value.clone().sub(new Vector4(y,x,w,z)).length()<1e-8);
    }
  }
});

test("A cruising player varies stride length and returns to a full push on acceleration",()=>{
  for(const hz of [30,60,120]){
    const edge=new SkatingEdges(),stroke=new SkatingStroke();
    stroke.reset(.38);
    const dt=1/hz;
    let min=1,max=0;
    for(let i=0;i<hz*7;i++){
      edge.advance(0,6,0,1,false,0,dt);
      stroke.advance(6,0,0,1,edge,1,0,0,0,dt);
      if(i<hz)continue;
      min=Math.min(min,stroke.floatEdge);
      max=Math.max(max,stroke.floatEdge);
      assert.equal(Math.min(stroke.runner(1).lift,stroke.runner(-1).lift),0);
    }
    assert.ok(min<.1 && max>.7);
    for(let i=0;i<hz/2;i++)stroke.advance(2,1,0,0,edge,1,0,0,0,dt);
    assert.ok(stroke.floatEdge<.01);
    stroke.reset();
    assert.equal(stroke.floatEdge,0);
  }
});

test("Adjacent face tiles differ, and both seat detail levels retain scarf and glove surfaces",()=>{
  const tex=crowdPortraits();
  const {width,height,data}=tex.image;
  assert.ok(data);
  assert.equal(width,96*8);assert.equal(height,96*4);
  const patches=new Set<number>();
  for(let row=0;row<4;row++)for(let col=0;col<8;col++){
    let total=0;
    for(let y=10;y<85;y+=3)for(let x=14;x<82;x+=3){
      const offset=4*((row*96+y)*width+96*col+x);
      total+=data[offset]+3*data[offset+1]+7*data[offset+3];
    }
    patches.add(total);
  }
  assert.equal(patches.size,32);
  tex.dispose();
  for(const detail of [false,true]){
    for(const i of [1,3,5,6]){
      const g=rinksideFan(i,"#cc0000","#2199fe",detail);
      const attr=g.attributes.fanRig,parts=new Set<number>();
      for(let j=0;j<attr.count;j++)parts.add(attr.getY(j));
      assert.ok(parts.has(7)&&parts.has(8));
      g.dispose();
    }
  }
});
