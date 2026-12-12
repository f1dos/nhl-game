import {strict as assert} from "node:assert";
import {RigFactory} from "../src/ui/hockeyRig";

// Exercise the real procedural driver, including the deceleration threshold.
// No textures need to be painted in this headless test.
const previous=Object.getOwnPropertyDescriptor(globalThis,"document");
if (!previous) Object.defineProperty(globalThis,"document",{
  configurable:true, value:{createElement:()=>({getContext:()=>null})}
});
const factory=new RigFactory();
try {
  for (const hz of [30,60,120]) for (const shoots of ["R","L"] as const) {
    for (const mode of ["free","carry","receive","late"] as const) {
      const rig=factory.skater({jersey:"#004",trim:"#fff",pants:"#002",socks:"#fff",helmet:"#004"});
      rig.setIdentity({id:"test-"+shoots,name:"Receiver",number:17,shoots},"C");
      rig.useModelJoints();
      rig.place(0,0,0);
      const dt=1/hz,side=shoots==="L"?1:-1;
      let z=0, peak=0,previousYaw=0,rate=0;
      for(let i=-hz;i<hz;i++){
        const t=i/hz;
        const vz=t<0?7:1;
        z+=vz*dt;
        const reaching=mode==="carry"||mode==="receive"&&t>=-.23||mode==="late"&&t>=.21;
        const hasPuck=reaching && (mode==="carry"||t>=.29);
        const xAim=.37*side,zAim=z+.62;
        rig.update(dt,dt,{x:0,z,vx:0,vz,puckX:xAim,puckZ:zAim,tracked:true,
          hasPuck,receiving:reaching&&!hasPuck,
          bladeAim:reaching?{x:xAim,z:zAim,lift:0}:undefined});
        const yaw=rig.root.rotation.y-rig.skeletonSource().yaw;
        if(t>=0)peak=Math.max(peak,Math.abs(yaw));
        rate=Math.max(rate,Math.abs(yaw-previousYaw)*hz);
        previousYaw=yaw;
      }
      if(mode==="free")assert.ok(peak>1.16,"free stop still turns across the lane");
      if(mode==="carry"||mode==="receive")assert.ok(peak<.16,"skid turns shoulders away from the puck");
      assert.ok(rate<10,"late catch must not snap the body");
      assert.ok(Math.abs(previousYaw)<1e-5,"stop settles");
      rig.dispose();
    }
  }
} finally {
  factory.dispose();
  if(!previous)Reflect.deleteProperty(globalThis,"document");
}
console.log("Passed: mirrored full stops, controlled carry, pre-opened and late catches at 30/60/120 Hz");
