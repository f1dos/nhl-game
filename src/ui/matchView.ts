import {Frustum,MathUtils,Matrix4,Vector3,type PerspectiveCamera} from "three";
import {Damped,type CameraOut} from "./broadcastDirector";
import type {CameraMode} from "./cameraModes";
import type {SpatialFrame} from "../engine/spatialMatch";
import {RINK} from "../engine/rink";

/** The match never cuts to a different lens on a whistle or a goal.
 * Calculate the view before animation so a newly visible player has a full
 * pose even on the first frame after a hard cut or a paused camera change. */
export class MatchView {
  private at=new Damped();
  private eye=new Damped();
  private target=new Vector3();
  private seat=new Vector3();
  private clip=new Matrix4();
  private last?:CameraMode;
  private aspect=0;
  readonly visible=new Frustum();
  private out:CameraOut={pos:this.eye.value,look:this.at.value,fov:43,shot:"main",cut:true};
  reset(){this.last=undefined}
  update(camera:PerspectiveCamera,mode:CameraMode,dt:number,
         frame:SpatialFrame,track:{x:number;z:number}):CameraOut|undefined{
    if(mode!=="broadcast" && mode!=="overhead" && mode!=="stands"){
      this.reset();return;
    }
    const aspect=camera.aspect;
    const cut=this.last!==mode || this.aspect!==aspect;
    this.last=mode;this.aspect=aspect;
    const stop=frame.stoppage;
    const focus=stop?.fight??(stop?.kind==="goal"&&stop.phase==="celebrate"
      ?frame.bodies.find(b=>b.id===stop.actor):undefined)??track;
    const x=MathUtils.clamp(focus.x,-29,29),z=MathUtils.clamp(focus.z,-12.5,12.5);
    const receiver=frame.passTarget && !stop?frame.bodies.find(b=>b.id===frame.passTarget):undefined;
    const lead=receiver?MathUtils.clamp((receiver.x-x)*.27,-3.3,3.3):0;
    const leadZ=receiver?(receiver.z-z)*.26:0;
    const {seat,target}=this;
    let fov:number;
    if(mode==="overhead"){
      const halfHeight=Math.max(RINK.boardsZ+6.5,(RINK.boardsX+2.4)/Math.max(.15,aspect));
      fov=2*MathUtils.radToDeg(Math.atan(halfHeight/62));
      seat.set(0,62,.1);target.set(0,0,0);
    }else if(mode==="stands"){
      // A single, stationary seat in the end corner, looking diagonally
      // along the rink. Follow play by panning, without moving the seat.
      seat.set(-30.8,12.1,21.9);
      target.set(x*.91+lead,.75,(z+leadZ)*.76);
      fov=MathUtils.clamp(52*1.65/aspect,48,90);
    }else{
      const center=MathUtils.clamp(x+lead,-25.5,25.5);
      seat.set(center*.66,14.7,29.3);
      target.set(center,.54,(z+leadZ)*.52);
      fov=MathUtils.clamp(44*1.7/aspect,43,86);
    }
    if(cut){this.at.snap(target);this.eye.snap(seat)}
    else{
      this.at.step(target,mode==="stands"?.32:.29,dt,50);
      this.eye.step(seat,.57,dt,38);
    }
    this.out.fov=fov;this.out.cut=cut;
    camera.position.copy(this.out.pos);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.up.set(0,1,0);camera.lookAt(this.out.look);camera.updateMatrixWorld();
    this.visible.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    return this.out;
  }
}
