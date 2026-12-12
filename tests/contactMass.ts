import {strict as assert} from 'node:assert';
import {separateSkaters} from '../src/engine/rink';
function check(aKg:number,bKg:number,closing:number,cross:number){
  const a={x:0,z:0,vx:closing,vz:cross,massKg:aKg,goalie:false};
  const b={x:.78,z:0,vx:0,vz:0,massKg:bKg,goalie:false};
  separateSkaters([a,b]);
  assert(b.x-a.x>=.84-1e-8);
  assert(Math.abs(a.vx*aKg+b.vx*bKg-closing*aKg)<1e-9);
  assert(Math.abs(a.vz*aKg+b.vz*bKg-cross*aKg)<1e-9);
  assert(aKg*(a.vx**2+a.vz**2)+bKg*(b.vx**2+b.vz**2)<=aKg*(closing**2+cross**2)+1e-8);
  assert(b.vx>=a.vx-1e-9);
  assert((a.vz-b.vz)*cross>=0);
  return b.vx;
}
for(const a of [72,90,105])for(const b of [72,90,105])
 for(const vx of [.05,1,3,6,9])for(const vz of [-6,-1,0,1,6])check(a,b,vx,vz);
const heavy=check(105,80,6,0),light=check(80,105,6,0);
assert(heavy>light);
console.log({heavy,light});
