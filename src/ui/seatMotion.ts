import {Bone, Object3D, Quaternion, Vector3} from "three";

// Seated breathing, weight shifts and head turns are continuous slow motion.
// Sample two adjacent poses and evaluate the quaternion arcs on every render.
// Never interpolate a contact, a bench reach, a substitution or a close-up.
type Joint={node:Object3D;from:Quaternion;to:Quaternion;a:Vector3;b:Vector3};
export class SeatMotion {
  private nodes:Joint[]=[];
  private elapsed=0;
  private span=0;
  private root?:Object3D;
  private step=1/16;
  private last=-2;
  private restore(){
    for(const j of this.nodes){
      j.node.quaternion.copy(j.to);
      j.node.position.copy(j.b);
    }
  }
  endFrame(){if(this.span)this.restore()}
  release(){
    this.span=0;this.last=-2;
  }
  sample(root:Object3D,frame:number,dt:number,phase:number,advance:(duration:number)=>void){
    if(root!==this.root || this.nodes.length===0){
      this.release();
      this.nodes.length=0;
      this.root=root;
      root.traverse(node=>{
        if(node instanceof Bone || node===root)
          this.nodes.push({node,from:new Quaternion(),to:new Quaternion(),a:new Vector3(),b:new Vector3()});
      });
    }
    const cut=this.last!==frame-1;
    this.last=frame;
    if(cut||!this.span||dt>=this.step||dt<=0){
      advance(dt);
      this.elapsed=0;
      if(dt<=0||dt>=this.step||this.nodes.length<3){this.span=0;return}
      // Offset the initial sample boundary so an entire team never needs
      // its next costly inverse-kinematics solve on the very same frame.
      this.span=this.step*(.16+.84*phase);
      for(const j of this.nodes){
        j.to.copy(j.node.quaternion);j.b.copy(j.node.position);
        j.from.copy(j.to);j.a.copy(j.b);
      }
      return;
    }
    this.elapsed+=dt;
    if(this.elapsed>=this.span){
      this.elapsed-=this.span;
      advance(this.span);
      this.span=this.step;
      for(const j of this.nodes){
        j.from.copy(j.to);j.a.copy(j.b);
        j.to.copy(j.node.quaternion);j.b.copy(j.node.position);
      }
    }
    const t=this.elapsed/this.span;
    for(const j of this.nodes){
      j.node.quaternion.slerpQuaternions(j.from,j.to,t);
      j.node.position.lerpVectors(j.a,j.b,t);
    }
  }
}