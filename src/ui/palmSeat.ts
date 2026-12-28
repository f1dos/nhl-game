import {MathUtils, Object3D, Quaternion, Vector3} from "three";

// Seat the guide glove after the tape has pivoted in the upper palm. The
// rotating wrist must not move either the heel or the forearm's contact
// point. Work in the shoulder parent's frame (also for reflected rigs).
export class PalmSeat {
  private socket=new Vector3();
  private shaft=new Vector3();
  private elbow=new Vector3();
  private hand=new Vector3();
  private along=new Vector3();
  private across=new Vector3();
  private goal=new Vector3();
  private joint=new Vector3();
  private bend=new Vector3();
  private before=new Quaternion();
  private swing=new Quaternion();
  private from=new Vector3();
  private to=new Vector3();
  pin(slide:Object3D,handle:Vector3,rest:Quaternion,thumb:Vector3,tape:Vector3){
    const axis=this.shaft.copy(handle).normalize().applyQuaternion(this.swing.copy(rest).invert()).applyQuaternion(slide.quaternion);
    const delta=this.across.copy(thumb).sub(this.socket.copy(tape).applyQuaternion(slide.quaternion).multiplyScalar(slide.scale.x)).sub(slide.position);
    delta.addScaledVector(axis,-delta.dot(axis));
    if(delta.lengthSq()>1e-10){
      const span=handle.length()*slide.scale.x+slide.position.dot(axis);
      const aim=this.to.copy(axis).multiplyScalar(span).sub(delta).normalize();
      slide.quaternion.premultiply(this.swing.setFromUnitVectors(axis,aim));
      axis.copy(aim);
    }
    // Rotate about the heel, then seat the tape in the NEW palm plane.
    // Leaving even the small axial component of the old offset here
    // feeds the taped end through the glove as it rolls over.
    slide.position.copy(thumb).sub(this.socket.copy(tape).applyQuaternion(slide.quaternion).multiplyScalar(slide.scale.x));
    slide.position.addScaledVector(axis,-slide.position.dot(axis));
  }
  fit(hand:Object3D,slide:Object3D,offset:Vector3,handle:Vector3,rest:Quaternion,grip:number){
    const fore=hand.parent,upper=fore?.parent,frame=upper?.parent;
    if(!fore||!upper||!frame||grip<.001)return;
    const axis=this.shaft.copy(handle).normalize().applyQuaternion(this.swing.copy(rest).invert());
    const socket=this.socket.copy(offset).addScaledVector(axis,-axis.dot(offset));
    this.along.copy(socket).add(axis);
    frame.worldToLocal(slide.localToWorld(socket));
    frame.worldToLocal(slide.localToWorld(this.along)).sub(socket).normalize();
    const elbow=this.elbow.copy(fore.position).applyQuaternion(upper.quaternion);
    const arm=this.before.multiplyQuaternions(upper.quaternion,fore.quaternion);
    const wrist=this.hand.copy(hand.position).applyQuaternion(arm).add(elbow);
    const gap=this.across.copy(socket).sub(upper.position).sub(wrist);
    gap.addScaledVector(this.along,-gap.dot(this.along));
    const error=gap.length();
    if(error<.0005||error>.103)return;
    const share=grip*(1-MathUtils.smoothstep(error,.058,.103));
    const goal=this.goal.copy(wrist).addScaledVector(gap,share);
    const a=fore.position.length(),b=hand.position.length();
    // Slide along the shaft when the guide arm is close to extension.
    const max=(a+b)*.979,min=Math.max(Math.abs(a-b)+.002,.325*(a+b));
    if(goal.lengthSq()>max*max){
      const f=goal.dot(this.along);
      const shift=Math.sqrt(Math.max(0,max*max-goal.lengthSq()+f*f));
      goal.addScaledVector(this.along,MathUtils.clamp((f<0?-shift:shift)-f,-.044,.044));
    }
    const distance=MathUtils.clamp(goal.length(),min,max);
    goal.setLength(distance);
    const bend=this.bend.copy(elbow).addScaledVector(goal,-elbow.dot(goal)/(distance*distance));
    if(bend.lengthSq()<1e-8)return;
    const d=(a*a+distance*distance-b*b)/(2*distance);
    const joint=this.joint.copy(goal).multiplyScalar(d/distance)
      .addScaledVector(bend,Math.sqrt(Math.max(0,a*a-d*d)/bend.lengthSq()));
    const rotation=this.swing.setFromUnitVectors(this.from.copy(elbow).normalize(),this.to.copy(joint).normalize());
    upper.quaternion.premultiply(rotation);
    rotation.setFromUnitVectors(this.from.copy(wrist).sub(elbow).normalize(),this.to.copy(goal).sub(joint).normalize());
    // Undo the forearm swing at the wrist so the fingers keep their roll.
    const saved=this.rotation.copy(arm).multiply(hand.quaternion);
    arm.premultiply(rotation);
    fore.quaternion.copy(this.swing.copy(upper.quaternion).invert()).multiply(arm);
    hand.quaternion.copy(arm.invert()).multiply(saved);
  }
  private rotation=new Quaternion();
}
