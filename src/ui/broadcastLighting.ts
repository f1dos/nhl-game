import * as THREE from "three";

const {smoothstep,clamp,lerp}=THREE.MathUtils;
const warm=new THREE.Color(0xfff4e9),cold=new THREE.Color(0x9acfff);
const white=new THREE.Color(0xfffcf8),red=new THREE.Color(0xff6655);

/** High preset. Reuse the six existing roof banks and the two directional
 * sources in both views. The shadow camera has exactly one owner even when
 * the planar reflection is rendered first. No additional lighting passes. */
export function broadcastLighting(scene:THREE.Scene,key:THREE.DirectionalLight,rim:THREE.DirectionalLight) {
  const hemi=scene.getObjectByProperty("type","HemisphereLight") as THREE.HemisphereLight | undefined;
  const fill=hemi?.intensity,originalEnv=scene.environmentIntensity;
  const banks:{light:THREE.SpotLight;power:number;color:THREE.Color}[]=[];
  scene.traverse(o=>{
    if(o instanceof THREE.SpotLight)banks.push({light:o,power:o.intensity,color:o.color.clone()});
  });
  const point=new THREE.Vector3(),forward=new THREE.Vector3(),right=new THREE.Vector3();
  const up=new THREE.Vector3(),axis=new THREE.Vector3(),center=new THREE.Vector3();
  let end=1,angle=0,close=0,extent=0,zone=0,cross=0,goal=0,started=false;
  scene.add(rim.target);
  return {
    frame(renderer:THREE.WebGLRenderer,camera:THREE.PerspectiveCamera,depth:number,dt:number,
      cut:boolean,goalEnd:number,homeGoal:boolean){
      const start=!started||cut;
      started=true;
      const follow=start?1:1-Math.exp(-dt*6.4);
      const eye=camera.position;
      forward.setFromMatrixColumn(camera.matrixWorld,2).negate();
      // Locate the framed subject even when the director cuts to a referee
      // or a goalie and the puck is already at the far end of the rink.
      const distance=forward.y<-.12?clamp((eye.y-.87)/-forward.y,.63*depth,1.3*depth):depth;
      point.copy(eye).addScaledVector(forward,distance);
      point.x=clamp(point.x,-29,29);point.z=clamp(point.z,-12,12);
      point.y=.85;
      center.lerp(point,start?1:1-Math.exp(-dt*13));
      const height=2*distance/camera.projectionMatrix.elements[5];
      const portrait=1-smoothstep(height,2.7,11);
      close=lerp(close,portrait,follow);
      zone=lerp(zone,clamp(point.x/24,-1,1),follow);
      cross=lerp(cross,clamp(point.z/12,-1,1),follow);
      // A warm upper bank and an opposing blue edge on helmets and fabric.
      // Hold the chosen end through centre ice. Keep a stable overhead key
      // on wide views so a neutral-zone turnover cannot reverse the shadows.
      if(Math.abs(point.x)>9)end=point.x<0?1:-1;
      const aim=lerp(1.95+.25*zone+.09*cross,end>0?-.245:Math.PI-.245,close);
      const swing=Math.atan2(Math.sin(aim-angle),Math.cos(aim-angle));
      // A turnover in a tracking shot must not whip the shadows around
      // the skaters. Only a genuine camera cut can reframe in one step.
      angle+=start?swing:clamp(swing*follow,-1.34*dt,1.34*dt);
      const x=Math.cos(angle),z=Math.sin(angle);
      const raise=lerp(1.66,.74,close);
      axis.set(x,raise,z).normalize();
      const broad=1-close;
      const span=lerp(5,Math.min(36,Math.max(14,.64*height*Math.max(1.35,camera.aspect)+5)),broad);
      const shadow=key.shadow,cam=shadow.camera;
      // Use whole texels in light space. Update projection, light and map
      // on the same frame so the intervening frame samples the correct map.
      if(start)renderer.shadowMap.needsUpdate=true;
      if(renderer.shadowMap.needsUpdate){
        const half= Math.ceil(span*2)*.5;
        if(half!==extent){
          extent=half;
          cam.left=cam.bottom=-half;cam.right=cam.top=half;
          cam.near=2;cam.far=2*half+46;cam.updateProjectionMatrix();
          shadow.bias=-.00009-.00011*smoothstep(half,5,36);
          shadow.normalBias=.0042+.009*smoothstep(half,5,36);
          shadow.radius=4;
        }
        right.set(axis.z,0,-axis.x).normalize();
        up.crossVectors(axis,right);
        const unit=2*half/shadow.mapSize.x;
        const target=key.target.position.copy(center);
        // Entire rink when the camera is overhead.
        target.x*=1-smoothstep(half,26,36);
        target.z*=1-smoothstep(half,26,36);
        const u=target.dot(right),v=target.dot(up);
        target.addScaledVector(right,Math.round(u/unit)*unit-u);
        target.addScaledVector(up,Math.round(v/unit)*unit-v);
        key.position.copy(target).addScaledVector(axis,half+20);
        key.updateMatrix();key.target.updateMatrix();
      }
      goal=lerp(goal,goalEnd,goalEnd===0?1-Math.exp(-dt*3.1):1-Math.exp(-dt*9));
      const glow=Math.abs(goal);
      key.color.copy(warm);
      key.intensity=lerp(3.12,3.85,close)-.16*glow;
      rim.color.copy(cold);
      rim.target.position.copy(center);
      rim.position.set(center.x-8.42*x-8.25*z,center.y+lerp(11,8.15,close),center.z-8.42*z+8.25*x);
      rim.intensity=lerp(3.65,6.25,close)+.36*glow;
      rim.target.updateMatrix();rim.updateMatrix();
      if(hemi)hemi.intensity=lerp(.57,.424,close);
      scene.environmentIntensity=lerp(.32,.26,close);
      renderer.toneMappingExposure=lerp(.984,.932,close);
      for(const {light} of banks){
        const dx=light.position.x-zone*24,dz=light.position.z-cross*12;
        const pool=Math.exp(-.004*(dx*dx+dz*dz));
        const score=light.position.x*goal>0?glow:0;
        light.intensity=lerp(154+38*pool,112+10*pool,close)+score*(homeGoal?62:28);
        light.color.copy(white).lerp(red,score*(homeGoal?.62:.35));
      }
    },
    dispose(){
      if(hemi && fill!==undefined)hemi.intensity=fill;
      for(const b of banks){b.light.intensity=b.power;b.light.color.copy(b.color);}
      scene.environmentIntensity=originalEnv;
      scene.remove(rim.target);
      key.target.position.set(0,0,0);
      key.target.updateMatrix();
    }
  };
}
