// The same stroke clock that drives the leg IK drives its pressure sounds.
// A touch must come from a loaded runner on the ice. Only one new attack
// wins each interval, even if several players stop in the same frame.
type EdgeSound="brake"|"carve"|"stride"|"drive"|"push"|"stop";
type Contact={phase:number;load:number;at:number;seen:number};
export class IceMicrophones {
  private contacts=new Map<string,Contact>();
  private now=0;
  private next=0;
  private weight=0;
  private code=0;
  private index=0;
  private cut:EdgeSound="stride";
  level=0;
  pan=0;
  rate=1;
  glide=0;
  reset(){
    this.contacts.clear();
    this.next=this.weight=this.glide=0;
  }
  begin(now:number){
    this.now=now;
    this.weight=this.glide=0;
    if(this.contacts.size>56)for(const [id,t] of this.contacts)if(now-t.seen>3)this.contacts.delete(id);
  }
  touch(id:string,phase:number,drive:number,load:number,speed:number,dist:number,pan:number,carrier:boolean){
    let t=this.contacts.get(id);
    if(!t){
      t={phase,load:0,at:-1,seen:this.now};
      this.contacts.set(id,t);
    }
    const age=this.now-t.seen;
    const gain=(carrier?1:.73)/(1+.039*dist*dist);
    const velocity=Math.min(1,speed/9);
    this.glide=Math.max(this.glide,gain*velocity);
    const brake=load>.47 && (t.load<=.47||age>.18);
    const turn=load>.21 && (age>.18||t.load<=.21);
    // Each edge sets down near zero, then accepts weight before extension.
    const pulse=drive>.13 && phase>=.14 && phase<.47 &&
      (t.phase<.14||t.phase>phase||age>.18);
    t.load=load;t.seen=this.now;t.phase=phase;
    if(!(brake||turn||pulse)||this.now<this.next||gain<.075||this.now-t.at<(brake?.23:.39))return;
    const score=gain*(brake?1.7:turn?.93:.22+.55*drive+.28*velocity);
    if(score<=this.weight)return;
    this.weight=score;
    this.code=brake?2:turn?1:0;
    this.cut=brake?(this.index%2?"brake":"stop"):turn?"carve":this.index%3===0?"drive":this.index%3===1?"push":"stride";
    this.level=gain*(brake?.22:turn?.145:.084+.107*drive)*(.53+.58*velocity);
    this.pan=pan;
    this.rate=.85+.235*velocity+.027*(this.index%4);
    this.winner=t;
  }
  private winner?:Contact;
  finish(){
    if(!this.weight || !this.winner)return;
    this.index++;
    this.winner.at=this.now;
    this.next=this.now+(this.code===2?.22:this.code===1?.176:.113);
    this.weight=0;
    return this.cut;
  }
}