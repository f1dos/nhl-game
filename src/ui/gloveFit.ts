import * as THREE from "three";

// The backhand stays on the hand. A separate padded roll follows the
// forearm, so opening either wrist never exposes the inside of a sleeve.
// Both gloves on one player share this single, indexed piece.
export function makeCuff(team:string,trim:string,keeper=false){
  const primary=new THREE.Color(team),binding=new THREE.Color(trim);
  const dark=new THREE.Color(0x101622);
  const ink=primary.r+primary.g+primary.b>binding.r+binding.g+binding.b?binding:primary;
  const twill=ink.clone().lerp(dark,keeper?.7:.28);
  const nylon=ink.clone().lerp(dark,.58);
  const cord=twill.clone().lerp(new THREE.Color(.32,.33,.36),.26);
  const rim=ink.clone().lerp(new THREE.Color(.56,.58,.61),.65);
  // Height from hand centre, roll radius, material, padding depth.
  // The keeper's gauntlet has a broad leather cuff under the trapper
  // and blocker. Keep the team's colour in the inset and binding.
  const foam=new THREE.Color(0xe4e9e9);
  const piping=new THREE.Color(0x78838b);
  const profile:[number,number,THREE.Color,number][]=keeper?[
    [-.152,.044,dark,0],[-.147,.064,dark,0],[-.141,.07,piping,.1],
    [-.136,.072,foam,.2],[-.132,.074,foam,.3],[-.128,.074,piping,.3],
    [-.125,.074,ink,.3],[-.115,.075,ink,.36],[-.112,.075,foam,.4],
    [-.106,.075,foam,.45],[-.074,.073,foam,.44],[-.068,.072,foam,.35],
    [-.064,.07,piping,.28],[-.061,.068,dark,.24],[-.059,.067,piping,.18],
    [-.056,.067,foam,.2],[-.031,.066,foam,.25],[-.024,.065,piping,.2],
    [-.017,.06,dark,0],[.008,.055,dark,0],[.035,.035,dark,0],
    [.039,.001,dark,0]
  ]:[
    [-.165,.026,dark,0],[-.153,.063,dark,0],[-.147,.071,nylon,0],
    [-.138,.075,twill,.3],[-.132,.077,cord,.7],[-.129,.077,twill,1],
    [-.119,.077,twill,1],[-.115,.075,nylon,.7],[-.112,.074,dark,.35],
    [-.11,.073,dark,0],[-.107,.075,nylon,.26],[-.103,.076,cord,.6],
    [-.1,.076,twill,.86],[-.084,.074,twill,1],[-.081,.073,rim,.8],
    [-.079,.073,rim,.65],[-.077,.072,nylon,.45],[-.073,.07,dark,.2],
    [-.07,.066,dark,0],[-.065,.064,nylon,0],[-.061,.065,cord,0],
    [-.058,.061,nylon,0],[-.049,.056,nylon,0],[-.044,.051,dark,0],
    [-.034,.045,nylon,0],[-.026,.041,nylon,0],[-.014,.035,dark,0],
    [.006,.028,dark,0],[.012,.018,dark,0],[.013,.001,dark,0]
  ];
  const pos:number[]=[],colors:number[]=[],indices:number[]=[],n=40;
  profile.forEach(([h,r,c,pad],j)=>{
    for(let i=0;i<n;i++){
      const t=2*Math.PI*i/n;
      const seam=i%10===0?1:0;
      const lobe=pad*(.004*Math.sin(2*t+.45)-.006*seam);
      const shell=(keeper?1.12:1)*(r+lobe);
      pos.push(shell*Math.cos(t),h+.005*pad*Math.cos(t),.95*shell*Math.sin(t));
      const shade=1-pad*seam*.76;
      colors.push(c.r*shade,c.g*shade,c.b*shade);
      const a=j*n+i,b=j*n+(i+1)%n;
      if(j)indices.push(a-n,a,b,b,b-n,a-n);
    }
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:0});
  g.userData.cuffKey=[team,trim,keeper].join("/");
  return new THREE.Mesh(g,material);
}

/** Limit flexion relative to the *current* elbow, not the camera. The stick
 * is a rigid child of the top palm. Counter-rotate its sliding socket so
 * correcting the hand never changes either end of the solved stick. */
export class WristFit {
  private delta=new THREE.Quaternion();
  private twist=new THREE.Quaternion();
  private restore=new THREE.Quaternion();
  private neutral=new THREE.Quaternion();
  private previous=new THREE.Quaternion();
  private forward=new THREE.Vector3();
  private swing=new THREE.Quaternion();
  private at=new THREE.Vector3();
  private want=new THREE.Vector3();
  private swivel=new THREE.Quaternion();
  // Measure the required pronation in forearm space, independent of
  // any roll authored into the glove or added by a redirected shot.
  gripRoll(hand:THREE.Object3D,axis:THREE.Vector3,inverse:THREE.Quaternion,handle:THREE.Vector3,slider?:THREE.Object3D){
    const want=this.want.copy(handle);
    if(slider)want.applyQuaternion(slider.quaternion);
    want.applyQuaternion(hand.quaternion);
    const rest=this.at.copy(handle).applyQuaternion(this.restore.copy(inverse).invert());
    const lateral=this.forward.copy(rest).addScaledVector(axis,-rest.dot(axis));
    const x=lateral.dot(want),y=lateral.cross(want).dot(axis);
    return Math.atan2(y,x)*THREE.MathUtils.smoothstep(x*x+y*y,.0025,.045);
  }
  apply(hand:THREE.Object3D,axis:THREE.Vector3,inverse:THREE.Quaternion,slider:THREE.Object3D|undefined,free:number,handle?:THREE.Vector3){
    const q=this.delta.copy(hand.quaternion).multiply(inverse);
    const f=this.forward.copy(axis).applyQuaternion(q);
    const swing=this.swing.setFromUnitVectors(axis,f);
    const arc=2*Math.acos(Math.min(1,swing.w));
    const maxBend=.51-.31*free;
    if(arc>maxBend)swing.slerp(this.neutral,1-maxBend/arc);
    const along=q.x*axis.x+q.y*axis.y+q.z*axis.z;
    const turn=2*Math.atan2(along,q.w);
    const rotation=Math.atan2(Math.sin(turn),Math.cos(turn));
    // Ease to neutral near the 180 degree ambiguity instead of flipping.
    const roll=THREE.MathUtils.clamp(rotation,-.85,.85)*(1-.8*free)*
      (1-THREE.MathUtils.smoothstep(Math.abs(rotation),2.43,Math.PI));
    this.twist.setFromAxisAngle(axis,roll);
    this.previous.copy(hand.quaternion);
    hand.quaternion.copy(swing).multiply(this.twist).multiply(this.restore.copy(inverse).invert());
    // Find the least-bent grasp. Pronation lines up the two meridians,
    // leaving only the difference in inclination for the wrist. Re-aligning
    // the whole glove AFTER limiting its bend used to undo the limit entirely.
    if(handle && free<1){
      const want=this.want.copy(handle);
      if(slider)want.applyQuaternion(slider.quaternion);
      want.applyQuaternion(this.previous);
      const rest=this.restore.copy(inverse).invert();
      const at=this.at.copy(handle).applyQuaternion(rest);
      const lateral=this.forward.copy(at).addScaledVector(axis,-at.dot(axis));
      const x=lateral.dot(want),y=lateral.cross(want).dot(axis);
      const weight=(1-free)*THREE.MathUtils.smoothstep(x*x+y*y,.0025,.045);
      if(weight>0){
        // Do not use the glove as a second forearm at the reach limit.
        const swivel=THREE.MathUtils.clamp(Math.atan2(y,x),-.85,.85);
        this.twist.setFromAxisAngle(axis,swivel);
        at.applyQuaternion(this.twist);
        const arc=this.swivel.setFromUnitVectors(at,want);
        const radians=2*Math.acos(Math.min(1,arc.w));
        if(radians>maxBend)arc.slerp(this.neutral,1-maxBend/radians);
        arc.multiply(this.twist).multiply(rest);
        if(weight===1)hand.quaternion.copy(arc);
        else hand.quaternion.slerp(arc,weight);
      }
    }
    if(slider && slider.parent===hand){
      const fix=this.restore.copy(hand.quaternion).invert().multiply(this.previous);
      slider.position.applyQuaternion(fix);
      slider.quaternion.premultiply(fix);
    }
  }
}
