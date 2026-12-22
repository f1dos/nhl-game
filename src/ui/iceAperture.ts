import * as THREE from "three";
import { RINK } from "../engine/rink";

/** Project all four ice corners into the reflection texture. A target can
 * live for another frame while the camera moves, so do not crop the plane
 * to the current viewport before projecting. Pixels left outside the scissor
 * are unreachable by the mirror's projective bilinear lookup. */
export class IceAperture {
  private clip=new THREE.Matrix4();
  private v=new THREE.Vector4();
  set(camera:THREE.Camera,target:THREE.WebGLRenderTarget,y:number){
    const {width:w,height:h}=target;
    this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let x0=w,x1=0,y0=h,y1=0;
    target.scissorTest=false;
    for(let i=0;i<4;i++){
      const p=this.v.set(i&1?RINK.boardsX:-RINK.boardsX,y,
        i&2?RINK.boardsZ:-RINK.boardsZ,1).applyMatrix4(this.clip);
      // The quad crosses the eye plane. Retain all edge texels, including
      // the CLAMP_TO_EDGE strip sampled by a previously rendered camera.
      if(p.w<=.001)return;
      const x=w*.5*(1-p.x/p.w),v=h*.5*(1+p.y/p.w);
      x0=Math.min(x0,x);y0=Math.min(y0,v);x1=Math.max(x1,x);y1=Math.max(y1,v);
    }
    const l=Math.max(0,Math.floor(x0)-3),b=Math.max(0,Math.floor(y0)-3);
    const r=Math.min(w,Math.ceil(x1)+3),t=Math.min(h,Math.ceil(y1)+3);
    target.scissor.set(l,b,r-l,t-b);
    target.scissorTest=l>0||b>0||r<w||t<h;
  }
}

/** World space half planes from the reflected eye to the edge of the
 * sheet, padded for target filtering. Only reject whole bounding volumes.
 * Used solely for the mirror, never for shadows or the main camera. */
export class IceCone {
  private planes=Array.from({length:4},()=>new THREE.Plane());
  private enabled=false;
  set(eye:THREE.Camera){
    const e=eye.matrixWorld.elements, depth=-e[13]-.012;
    this.enabled=depth>1;
    if(!this.enabled)return;
    for(let i=0;i<4;i++){
      const x=i<2,sign=i&1?1:-1;
      const side=sign*(x?RINK.boardsX:RINK.boardsZ),origin=x?e[12]:e[14];
      const slope=(side-origin)/depth;
      const n=this.planes[i].normal;
      n.set(x?-sign:0,sign*slope,x?0:-sign);
      this.planes[i].constant=sign*(side+.012*slope);
      this.planes[i].normalize();
      this.planes[i].constant+=.65;
    }
  }
  intersects(sphere:THREE.Sphere){
    if(this.enabled)for(const plane of this.planes){
      if(plane.distanceToPoint(sphere.center)<-sphere.radius)return false;
    }
    return true;
  }
}
