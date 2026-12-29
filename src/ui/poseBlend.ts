import type {AnimationAction} from "three";

/** A new cue can interrupt a blend well before either clip has reached
 * full weight. Start at the visible mixture, including any neutral pose.
 * Keep tracks bound so procedural arm/leg offsets never become bind poses. */
export class PoseBlend {
  private weights=new Map<AnimationAction,number>();
  private target?:AnimationAction;
  private elapsed=0;
  private duration=0;
  reset() {
    this.weights.clear();
    this.target=undefined;
    this.duration=this.elapsed=0;
  }
  to(next:AnimationAction|undefined,seconds:number) {
    for(const action of this.weights.keys()){
      const w=action.getEffectiveWeight();
      if(w>0)this.weights.set(action,w);
      else {
        this.weights.delete(action);
        action.enabled=false;
      }
    }
    if(next){
      const start=this.weights.get(next)??0;
      next.enabled=true;
      next.setEffectiveWeight(start).play();
      this.weights.set(next,start);
    }
    this.target=next;
    this.duration=seconds;
    this.elapsed=0;
  }
  advance(dt:number) {
    if(dt<=0 || this.elapsed>=this.duration)return;
    this.elapsed+=dt;
    const t=Math.min(1,this.elapsed/this.duration);
    const u=t*t*(3-2*t);
    for(const [action,start] of this.weights) {
      const end=action===this.target?1:0;
      action.setEffectiveWeight(start+(end-start)*u);
      if(t===1 && !end){
        action.enabled=false;
        this.weights.delete(action);
      }
    }
  }
}
