import * as THREE from 'three';
import {segmentGap} from './limbClearance';

type V=THREE.Vector3;
type Obstacle={x:number;z:number;goalie?:boolean};
const {clamp}=THREE.MathUtils;
const v=()=>new THREE.Vector3();

// Transport the elbow on the shortest arc between the old and new
// shoulder-to-hand directions. Merely projecting onto the new plane can
// flip the elbow through the chest when the glove sweeps across the body.
export function transportBend(bend:V, from:V, to:V) {
  const den=1+from.dot(to);
  if(den>1e-4 && from.lengthSq()>.99){
    const shift=-bend.dot(to)/den;
    bend.addScaledVector(from,shift).addScaledVector(to,shift);
  }
  bend.addScaledVector(to,-bend.dot(to));
  if(bend.lengthSq()>.001)bend.normalize();
  return bend;
}

// Predict pad lanes before the arms are solved, independent of which
// skater happens to animate first. Distances are in the player's frame.
export class ElbowRoom {
  private count=0;
  private nearby:{low:V;high:V;r:number}[]=[];
  private centre=v();private joint=v();private palm=v();
  private tangent=v();private delta=v();private chest=v();private hip=v();
  private best=v();private basis=v();
  clear(){this.count=0}
  prepare(others:readonly Obstacle[]|undefined,x:number,z:number,visual:THREE.Object3D){
    this.count=0;
    for(const o of others??[]){
      const d=(o.x-x)**2+(o.z-z)**2;
      if(d>1.46**2||d<.001)continue;
      const body=this.nearby[this.count++]??={low:v(),high:v(),r:0};
      visual.worldToLocal(body.low.set(o.x,.74,o.z));
      visual.worldToLocal(body.high.set(o.x,1.31,o.z));
      body.r=o.goalie?.31:.257;
    }
  }
  correct(bend:V,old:V,axis:V,origin:V,d:number,x:number,r:number,
          chest:THREE.Object3D,hip:THREE.Object3D,inverse:THREE.Matrix4,dt:number,rod?:V,top=false,outside?:V){
    if(r<.025||bend.lengthSq()<1e-6)return;
    this.chest.setFromMatrixPosition(chest.matrixWorld).applyMatrix4(inverse);
    this.hip.setFromMatrixPosition(hip.matrixWorld).applyMatrix4(inverse);
    this.centre.copy(origin).addScaledVector(axis,x);
    this.palm.copy(origin).addScaledVector(axis,d);
    this.basis.copy(bend).normalize();
    this.tangent.crossVectors(axis,this.basis);
    let loss=Infinity;
    for(let i=0;i<13;i++){
      const angle=Math.ceil(i*.5)*(i%2?1:-1)*.16;
      const u=Math.cos(angle),w=Math.sin(angle);
      this.joint.copy(this.centre).addScaledVector(this.basis,u*r).addScaledVector(this.tangent,w*r);
      // Do not change the reach. Prefer the least rotation clearing both
      // the inside of the elbow and the full length of the forearm.
      const self=Math.sqrt(segmentGap(this.joint,this.palm,this.chest,this.hip,this.delta));
      let cost=angle*angle*.0016+1.25*Math.max(0,.248-self)**2;
      if(outside){
        // Keep a folded arm on its own side of the chest protector.
        // On a cross-body reach the hand may go through the midline,
        // but the elbow needs to stay under or outside its shoulder.
        const inward=this.delta.subVectors(origin,this.joint).dot(outside);
        const across=-axis.dot(outside);
        const slack=.028+.13*Math.max(0,across)+.15*Math.max(0,origin.y-this.joint.y);
        cost+=1.25*Math.max(0,inward-slack)**2;
      }
      if(rod){
        // Keep the bent elbow below the shoulder. Prefer a forearm that
        // meets the stick at the socket angle before asking the wrist to flex.
        const alignment=this.delta.subVectors(this.palm,this.joint).normalize().dot(rod);
        const angleError=Math.max(0,Math.abs(alignment-(top?.45:-.01))-.27);
        const drop=origin.y-this.joint.y;
        const cradle=top?.185:.205;
        cost+=.017*angleError**2+.27*Math.max(0,cradle-drop)**2+.048*(drop-cradle)**2;
      }
      for(let j=0;j<this.count&&cost<loss;j++){
        const o=this.nearby[j];
        const fore=Math.sqrt(segmentGap(this.joint,this.palm,o.low,o.high,this.delta));
        const upper=Math.sqrt(segmentGap(origin,this.joint,o.low,o.high,this.delta));
        cost+=Math.max(0,o.r+.108-fore)**2+.68*Math.max(0,o.r+.125-upper)**2;
      }
      if(cost<loss){
        loss=cost;
        this.best.copy(this.basis).multiplyScalar(u).addScaledVector(this.tangent,w);
        if(loss<.000015)break;
      }
    }
    // Clamp the total change from the start of this frame, including
    // earlier projections when the shaft solve is repeated.
    if(old.lengthSq()>.001){
      const theta=Math.atan2(this.tangent.crossVectors(old,this.best).dot(axis),old.dot(this.best));
      bend.copy(old).normalize().applyAxisAngle(axis,clamp(theta,-11*dt,11*dt));
    }else bend.copy(this.best);
  }
}