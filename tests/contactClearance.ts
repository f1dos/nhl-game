import {strict as assert} from "node:assert";
import {clearOfficial,routeOfficial} from "../src/ui/officialRoute";
import {SweaterDynamics} from "../src/ui/sweaterDynamics";
import {RINK} from "../src/engine/rink";
for(const side of [-1,1])for(const direction of [-1,1])for(const fps of [20,30,60,120]){
 const dt=1/fps;
 const o={x:side*(RINK.goalLine+1.28),z:5.25*direction};
 let vx=0,vz=-6*direction;
 const x=side*27.6,z=-8.6*direction;
 for(let f=0;f<6*fps;f++){
   const w=routeOfficial(o,x,z),d=Math.hypot(w.x-o.x,w.z-o.z);
   const v=Math.min(8.5,d*1.4)/Math.max(.001,d);
   vx+=((w.x-o.x)*v-vx)*3*dt;vz+=((w.z-o.z)*v-vz)*3*dt;
   o.x+=vx*dt;o.z+=vz*dt;
   const before={...o};
   if(clearOfficial(o)){
     if(o.x!==before.x)vx=0;
     if(o.z!==before.z)vz=0;
   }
   assert(Math.abs(o.z)>1.65||Math.abs(o.x)>27.8||Math.abs(o.x)<25.3);
 }
 assert(Math.hypot(o.x-x,o.z-z)<.15);
}
const cloth=new SweaterDynamics();
for(let i=0;i<36;i++)cloth.fit(1/60,1,0,0,.7);
assert(cloth.tension.value.x>.99 && cloth.tension.value.y===0);
cloth.reset();assert.equal(cloth.tension.value.length(),0);
console.log("16 referee paths and sleeve tension OK");
