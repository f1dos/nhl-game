import {strict as assert} from 'node:assert';
import {shoulderMeet,hitResponse,finishShoulder,pinnedAtWall,absorbRail} from '../src/engine/shoulderContact';
import {InsideBattle} from '../src/engine/insideBattle';
import {separateSkaters,RINK} from '../src/engine/rink';
import type {SkaterBody} from '../src/engine/spatialMatch';

const near=(x:number,y:number)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y);
function body(id:string,x:number,z:number,vx=0,vz=0,massKg=90):SkaterBody{
  return {id,x,z,vx,vz,massKg,side:id==='a'?0:1,goalie:false};
}

let samples=0;
function impact(ma:number,mb:number,speed:number,slip:number,angle:number,span:number){
  const nx=Math.cos(angle),nz=Math.sin(angle);
  const a=body('a',-nx*span,-nz*span,speed*nx-slip*nz,speed*nz+slip*nx,ma);
  const b=body('b',0,0,0,0,mb);
  const before={...a};
  const move=(.94-span)/speed;
  const start=[{x:-nx*.94-a.vx*.04,z:-nz*.94-a.vz*.04},{x:0,z:0}];
  a.x=-nx*.94+a.vx*move;a.z=-nz*.94+a.vz*move;
  const hit=shoulderMeet(a,b,start[0],start[1])!;
  near(hit.nx,nx);near(hit.nz,nz);near(hit.closing,speed);
  const response=hitResponse(a,b,hit,0);
  separateSkaters([a,b],start);
  finishShoulder(a,b,hit,false);
  const once={...a};
  finishShoulder(a,b,hit,false);
  near(a.vx,once.vx);near(a.vz,once.vz);
  near(ma*a.vx+mb*b.vx,ma*before.vx);
  near(ma*a.vz+mb*b.vz,ma*before.vz);
  assert(ma*(a.vx**2+a.vz**2)+mb*(b.vx**2+b.vz**2)<=ma*(speed**2+slip**2)+1e-8);
  assert((b.vx-a.vx)*nx+(b.vz-a.vz)*nz>=-1e-9);
  assert(Math.hypot(a.x-b.x,a.z-b.z)>=.839);
  samples++;
  return {...response,receiverSpeed:b.vx*nx+b.vz*nz};
}
for(const ma of [74,90,111])for(const mb of [74,90,111])for(const speed of [2.4,6,9]){
  for(const slip of [-5,0,5])for(let i=0;i<16;i++)for(const span of [.82,.93])
    impact(ma,mb,speed,slip,i*Math.PI/8,span);
}
const heavy=impact(107,77,6,0,0,.8),light=impact(77,107,6,0,0,.8),glance=impact(107,77,6,7,0,.8);
assert(heavy.load>light.load && heavy.plant>light.plant && heavy.receiverSpeed>light.receiverSpeed);
assert(glance.load<heavy.load && glance.plant<heavy.plant);

const b=body('b',0,0);
const miss=body('a',.4,.96,8,0);
assert(!shoulderMeet(miss,b,{x:-.4,z:.96},b));
const separating=body('a',-.92,0,-.8,0);
assert(!shoulderMeet(separating,b,{x:-.84,z:0},b));
for(const side of [-1,1]){
  const check={nx:0,nz:side,closing:2,square:1,drive:2,brace:1};
  const skater=body('b',0,side*(RINK.boardsZ-.8),5,side*2);
  assert(pinnedAtWall(skater,check));
  assert(!pinnedAtWall(skater,{...check,nz:-side}));
  assert(!pinnedAtWall({x:0,z:side*(RINK.boardsZ-2.8)},check));
  assert(pinnedAtWall({x:27.5,z:side*10.2},{...check,nx:Math.SQRT1_2,nz:side*Math.SQRT1_2}));
  const defender=body('a',0,side*11.5,4,0);
  absorbRail(defender,skater,true);
  near(skater.vz,0);near(defender.vx,4);assert(skater.vx>4);
}

const duel=new InsideBattle();
const pair=[body('a',22,0),body('b',22.86,0)];
const play=(now:number)=>duel.step(pair,{x:16,z:-5},0,now,()=>80,()=>false);
assert(play(0));
pair[1].x=22;pair[1].z=.88;
const turned=duel.finish(pair,0)!;
near(turned.nx,0);near(turned.nz,-1);
assert(play(.1));pair[1].z=1.6;
assert.equal(duel.finish(pair,.1),undefined);

const retrieval=[body('a',-9,11.38),body('b',-9,12.25)];
const ride=duel.step(retrieval,{x:-9,z:12.65},0,.2,()=>80,()=>false,'b')!;
assert.equal(ride.zone,'boards');
assert.equal(ride.outside,'b');
console.log({samples,heavy,light,glance});
