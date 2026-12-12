import {strict as assert} from 'node:assert';
import {BladeCarry,bladeSweep} from '../src/engine/bladeCarry';
import {stepPuck,PUCK_ICE_Y} from '../src/engine/puckPhysics';
import {InsideBattle} from '../src/engine/insideBattle';
import type {SkaterBody} from '../src/engine/spatialMatch';
import {PUCK_RADIUS} from '../src/engine/goalGeometry';
import {sampleCarry} from '../src/ui/stickSample';

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-8, x+' vs '+y);
const direct=bladeSweep(.1,0,-.2,0,1,0)!;
near(direct.time,(.1-PUCK_RADIUS)/.2);
assert.equal(bladeSweep(.1,.25,-.2,0,1,0),undefined);
assert.equal(bladeSweep(.02,0,.2,0,1,0),undefined);
for(const hand of [-1,1]){
  const tip=bladeSweep(.1,.13*hand,-.2,0,1,0)!;
  assert.ok(tip.time>direct.time&&tip.time<1&&tip.nz*hand>0);
  near(Math.hypot(tip.nx,tip.nz),1);
}
const b={x:-9,z:0,vx:7,vz:0};
const p={x:b.x+.51,z:.63,y:PUCK_ICE_Y};
const carry=new BladeCarry();
carry.start(b,p);
let glide=0;
for(let i=0;i<30;i++){
  const from={x:b.x+.51,z:.63},start={...p};
  const v={vx:carry.vx,vz:carry.vz,spin:carry.spin};
  b.x+=.7;
  const play=carry.advance(p,b,from,{x:from.x+.7,z:.63},.1,85,1,false,.05);
  const a=play.path;
  assert.equal(a.length,65);
  if(!play.contact)glide++;
  for(let n=0;n<=12;n++){
    if(n&&!play.contact)stepPuck(start,v,1/120);
    const track={x:a[0]+(p.x-a[0])*n/12,z:a[1]+(p.z-a[1])*n/12};
    const out=sampleCarry(play,n/12,track);
    near(out.x,a[n*5]);near(out.z,a[n*5+1]);
    if(!play.contact){near(out.x,start.x);near(out.z,start.z)}
    const moved=a.slice();
    moved[n*5+2]+=3;
    moved[n*5+3]-=2;
    const free=sampleCarry({...play,path:moved},n/12,track);
    near(out.x,free.x);near(out.z,free.z);
    near(free.blade.x-out.blade.x,3);
  }
}
assert.ok(glide>=6&&glide<30);
for(const sign of [-1,1]){
  const d={id:'d',side:0,x:0,z:0,massKg:108,vx:sign,vz:0} as SkaterBody;
  const a={id:'a',side:1,x:.78,z:0,massKg:78,vx:-sign,vz:0} as SkaterBody;
  const duel=new InsideBattle().step([d,a],a,1,0,()=>80,()=>false)!;
  near(d.vx*108+a.vx*78,sign*(108-78));
  if(sign===1)assert.ok(duel.compression!>0&&d.vx-a.vx<1);
  else {near(d.vx,-1);near(a.vx,1)}
}
console.log('Passed: finite blade, tip normals, unassisted glide, independent render samples, pad impulse.',glide,'of 30 ticks coasting.');
