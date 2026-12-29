import {Vector3,Quaternion} from "three";
import {segmentGap} from "./limbClearance";
import type {RigLike} from "./skinnedRig";
import {boardEdge} from "../engine/rink";

type Body={unarmed?:boolean;x:number;z:number;rig:RigLike;goalie:boolean};
const up=new Vector3(0,1,0);
const jointNames=["Hand.R","Hand.L","Forearm.R","Forearm.L","Shin.L","Shin.R","Foot.L","Foot.R","UpperArm.R","UpperArm.L","Pelvis","Chest","Thigh.L","Thigh.R"];
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));
const sq=(x:number)=>x*x;
class Stick {
  readonly joints=jointNames.map(()=>new Vector3());
  torso=false;
  readonly pads=[new Vector3(),new Vector3()];
  readonly heel=new Vector3();
  readonly toe=new Vector3();
  readonly knob=this.joints[0];
  readonly shaft=new Vector3();
  readonly previous=new Vector3();
  // Actual shaft rotation after the grip and clearance solve, in rink space.
  pressure=0;
  yawSpeed=0;
  liftSpeed=0;
  capture(dt:number){
    const u=this.previous,v=this.shaft.subVectors(this.heel,this.knob);
    if(!this.movable || dt>.06 || u.lengthSq()<.36){
      this.pressure=this.yawSpeed=this.liftSpeed=0;
    }else{
      const k=1-Math.exp(-dt*57);
      const turn=Math.atan2(u.z*v.x-u.x*v.z,u.x*v.x+u.z*v.z);
      const rise=Math.atan2(v.y,Math.hypot(v.x,v.z))-Math.atan2(u.y,Math.hypot(u.x,u.z));
      this.yawSpeed+=k*(limit(turn/dt,-7,7)-this.yawSpeed);
      this.liftSpeed+=k*(limit(rise/dt,-3,3)-this.liftSpeed);
    }
    this.previous.copy(v);
  }
  readonly along=new Vector3();
  readonly slide=new Vector3();
  yaw=0;
  lift=0;
  key="";
  priority=0;
  age=-1;
  owner=false;
  goalie=false;
  get movable(){return this.priority<3}
  constructor(readonly bodyRig:RigLike){}
  read(b:Body,owner:string|undefined,frame:number){
    const rig=b.rig;
    if(!rig.bladeEnds?.(this.heel,this.toe) || !rig.contactJoint)return false;
    const id=rig.root.userData.playerId;
    if(this.age!==frame-1 || this.key!==id){
      this.previous.setScalar(0);
      this.pressure=this.yawSpeed=this.liftSpeed=0;
      this.yaw=this.lift=0;this.slide.setScalar(0);
    }
    this.age=frame;
    this.key=id;
    this.torso=true;
    for(let i=0;i<jointNames.length;i++){
      if(rig.contactJoint(jointNames[i],this.joints[i]))continue;
      if(i<8)return false;
      this.torso=false;break;
    }
    for(let i=0;i<2;i++)this.pads[i].lerpVectors(this.joints[4+i],this.joints[6+i],.35);
    this.goalie=b.goalie;
    this.owner=!!owner && id===owner;
    this.priority=this.owner || b.goalie || !rig.yieldStick ? 4 : rig.stickPriority?.()??0;
    this.shaft.subVectors(this.heel,this.knob);
    this.along.crossVectors(this.shaft,up).normalize();
    return this.shaft.lengthSq()>.36 && this.along.lengthSq()>.9;
  }
}

// The goalie's paddle, a shot/receive and the puck carrier have right of way.
// Move the checking stick about its top hand, not the puck or the skater.
// Coordinates are metres on the displayed (interpolated) skeleton.
export class StickTraffic {
  private cache=new WeakMap<RigLike,Stick>();
  private active:Stick[]=[];
  private near:Stick[]=[];
  private frame=0;
  private step=0;
  private gap=new Vector3();
  private heel=new Vector3();
  private toe=new Vector3();
  private lift=new Quaternion();
  private reach=new Vector3();
  private handlePush=new Vector3();
  private pivot=new Vector3();
  private ideal=new Vector3();
  private rotation=new Quaternion();
  reset(){this.frame+=2;}
  private swing(s:Stick,yaw:number,angle:number){
    this.rotation.setFromAxisAngle(up,yaw).multiply(this.lift.setFromAxisAngle(s.along,angle));
    this.heel.copy(s.shaft).applyQuaternion(this.rotation);
    // Use the very same shortest arc as the mirrored glove solve. A
    // separate yaw of the tape would tip the toe under the surface.
    this.rotation.setFromUnitVectors(this.reach.copy(s.shaft).normalize(),this.heel.normalize());
    this.heel.copy(s.shaft).applyQuaternion(this.rotation).add(s.knob);
    this.toe.subVectors(s.toe,s.knob).applyQuaternion(this.rotation).add(s.knob);
  }
  private contact(a:Vector3,b:Vector3,c:Vector3,d:Vector3,space:number){
    const gap2=segmentGap(a,b,c,d,this.gap);
    if(gap2>=space*space)return 0;
    const depth=1-Math.sqrt(gap2)/space;
    return depth*depth;
  }
  private loss(s:Stick,margin:number,cutoff:number,a=s.knob){
    const b=this.heel,c=this.toe;
    let score=0;
    // Grounding is solved on the taped edge. Reject a roll of the blade
    // through the ice or through the curved boards, even on a corner pin.
    const low=Math.min(b.y,c.y);
    if(low<Math.min(.001,s.heel.y,s.toe.y)-.0001)return 1000;
    if(low<.004)score+=sq((.004-low)*57);
    if(Math.max(Math.abs(c.z),Math.abs(b.z))>4.1 || Math.max(Math.abs(c.x),Math.abs(b.x))>21){
      const edge=Math.min(boardEdge(b.x,b.z).distance,boardEdge(c.x,c.z).distance);
      if(edge<.017)score+=sq((.017-edge)*19);
    }
    for(const n of this.near){
      const h=n.heel,t=n.toe,k=n.knob;
      if(sq(k.x-a.x)+sq(k.z-a.z)>11)continue;
      score+=1.75*this.contact(a,b,k,h,.051+margin)+1.4*this.contact(b,c,h,t,.072+margin)
        +this.contact(a,b,h,t,.056+margin)+this.contact(b,c,k,h,.056+margin);
      if(score>=cutoff)return score;
      // Do not turn a bind at the cuff into a high stick through the ribs.
      // Test the whole sleeve and the top of the shin guard as well.
      if(n.torso){
        const hip=n.joints[10],chest=n.joints[11];
        score+=3.8*this.contact(a,b,hip,chest,(n.goalie?.253:.219)+margin);
        // The leg origins are separated at the hip. A centreline
        // capsule alone leaves a channel across the outside of the pants.
        if(a.y+.23>hip.y){
          score+=5.8*this.contact(a,b,n.joints[12],n.joints[13],.187+margin);
          score+=2.9*this.contact(a,a,n.joints[12],n.joints[13],.244+margin);
        }
        if(score>=cutoff)return score;
      }
      for(let j=0;j<2;j++){
        const hand=n.joints[j],fore=n.joints[j+2],knee=n.joints[j+4],foot=n.joints[j+6];
        if(n.torso){
          score+=4.4*this.contact(a,b,knee,n.joints[12+j],.163+margin);
          score+=2.3*this.contact(b,c,knee,n.joints[12+j],.164+margin);
          if(a.y+.22>knee.y)score+=1.85*this.contact(a,a,knee,n.joints[12+j],.206+margin);
          if(fore.y<a.y+.16)score+=2.45*this.contact(a,b,fore,n.joints[8+j],.131+margin);
        }
        // Ignore gloves above the handle and limbs outside the swing.
        if(hand.y<a.y+.16 || fore.y<a.y+.16)
          score+=2.8*this.contact(a,b,hand,fore,.119+margin)+3.6*this.contact(a,b,hand,hand,.14+margin);
        if(sq(foot.x-b.x)+sq(foot.z-b.z)<4){
          const pad=n.goalie ? .18 : .141;
          score+=4.3*this.contact(a,b,knee,n.pads[j],pad+.021+margin)
            +3.5*this.contact(a,b,n.pads[j],foot,pad+margin)+3.4*this.contact(b,c,knee,foot,pad+margin);
        }
      }
      if(score>=cutoff)return score;
    }
    for(let i=0;i<2;i++){
      score+=this.contact(a,b,s.joints[i+4],s.joints[i+6],.121);
      if(s.torso)score+=1.9*this.contact(a,b,s.joints[i+4],s.joints[i+12],.134);
    }
    return score;
  }

  resolve(bodies:readonly Body[],owner:string|undefined,dt:number){
    if(!(dt>0))return;
    for(const s of this.active)s.capture(this.step);
    this.step=dt;
    this.frame++;
    const active=this.active;
    active.length=0;
    for(const body of bodies){
      const rig=body.rig;
      // A discarded shaft has no grip constraint. Applying its clearance
      // impulse after fist IK could pull a wrist through the shoulder.
      if(body.unarmed){this.cache.delete(rig);continue}
      if(rig.currentState!=="play" && rig.currentState!=="faceoff-stance" && !body.goalie)continue;
      let s=this.cache.get(rig);
      // Avoid reading eight world matrices on isolated skaters.
      let close=false;
      for(const b of bodies)if(body!==b && sq(body.x-b.x)+sq(body.z-b.z)<10.24){close=true;break;}
      if(!close && (!s||(!s.yaw&&!s.lift&&!s.slide.lengthSq())))continue;
      if(!s){s=new Stick(rig);this.cache.set(rig,s)}
      if(s.read(body,owner,this.frame))active.push(s);
    }
    // A stable order prevents both players from raising their sticks on the
    // same frame. The second player reacts to the first player's solved pose.
    active.sort((a,b)=>b.priority-a.priority || (a.key<b.key?-1:a.key>b.key?1:0));
    for(let i=0;i<active.length;i++){
      const s=active[i];
      if(!s.movable){s.yaw=s.lift=0;s.slide.setScalar(0);continue}
      const near=this.near;
      near.length=0;
      for(let j=0;j<active.length;j++){
        const n=active[j];
        if(n===s || s.knob.distanceToSquared(n.knob)>10.24)continue;
        near.push(n);
      }
      this.heel.copy(s.heel);this.toe.copy(s.toe);
      const resting=near.length || Math.min(s.heel.y,s.toe.y)<.004?this.loss(s,.012,99):0;
      // A wrist can't protect a shaft when a rival's arm bears directly
      // against the upper glove. Feed that pressure to next frame's IK.
      let forearm=false;
      if(near.length && resting>0 && s.bodyRig.protectGrip){
        this.handlePush.setScalar(0);
        for(const n of near)for(let j=0;j<2;j++){
          const gap=Math.sqrt(segmentGap(s.knob,s.heel,n.joints[j],n.joints[j+2],this.gap));
          if(gap<.157)forearm=true;
          if(gap<.15 && gap>.0001)this.handlePush.addScaledVector(this.gap,-(.15-gap)/gap);
        }
        for(const n of near)if(n.torso){
          for(let j=0;j<2;j++){
            const start=n.joints[12+j],end=n.joints[4+j];
            const gap=Math.sqrt(segmentGap(s.knob,s.heel,start,end,this.gap));
            if(gap<.174){
              forearm=true;
              if(gap>.0001)this.handlePush.addScaledVector(this.gap,-(.174-gap)/gap);
            }
          }
        }
        if(this.handlePush.lengthSq()>.00001)s.bodyRig.protectGrip(this.handlePush.clampLength(0,.098));
      }
      let yaw=0,angle=0;
      const hanging=s.lift>.035 && resting>.00001;
      if(resting>.00001){
        const scale=s.priority===2?.86:1;
        const maxLift=(forearm?.32:.275)*scale, maxYaw=(forearm?.395:.338)*scale;
        let best=resting+.026*(sq(s.yaw/.12)+sq(s.lift/.105));
        // Minimise the lever motion in the cone of a two-handed grip.
        // Include the previous angle so a rubbing shaft slides along the
        // obstacle instead of switching from side to side every sample.
        const tryPose=(turn:number,rise:number)=>{
          turn=limit(turn,-maxYaw,maxYaw);rise=limit(rise,0,maxLift);
          const effort=.014*(sq(turn/.13)+sq(rise/.11))+
            .027*(sq((s.yaw-turn)/.12)+sq((s.lift-rise)/.105))
            +(hanging && rise<s.lift?.095*sq((s.lift-rise)/.09):0);
          if(effort>=best)return;
          this.swing(s,turn,rise);
          const cost=effort+this.loss(s,.006,best-effort);
          if(cost<best){best=cost;yaw=turn;angle=rise}
        };
        // A rotating chest can move the neutral stick through a thigh
        // in one frame even at 60 Hz. Keep the last clear world direction
        // in the search as the player's wrists absorb that rotation.
        if(s.previous.lengthSq()>.36){
          const u=s.shaft,v=s.previous;
          const before=Math.atan2(u.z*v.x-u.x*v.z,u.x*v.x+u.z*v.z);
          const tilt=Math.atan2(v.y,Math.hypot(v.x,v.z))-Math.atan2(u.y,Math.hypot(u.x,u.z));
          tryPose(before,tilt);
          tryPose(before-.062,tilt);tryPose(before+.062,tilt);
        }
        tryPose(s.yaw,s.lift);
        for(const sign of [-1,1]){
          tryPose(.063*sign,0);
          tryPose(.14*sign,0);
          tryPose(.196*sign,.048);
          tryPose(.105*sign,.112);
          tryPose(.083*sign,.195);
          if(best>.05){
            tryPose(maxYaw*sign,.012);
            tryPose(maxYaw*sign,.125);
            tryPose(.21*sign,maxLift);
          }
          if(forearm){
            // A forearm binds high on the shaft. Roll the wrists outwards
            // rather than levering the toe through the defender's elbow.
            tryPose(maxYaw*sign,0);
            tryPose(maxYaw*sign,.084);
            tryPose(.25*sign,.16);
            tryPose(.18*sign,maxLift);
          }
        }
        tryPose(0,.067);tryPose(0,.146);tryPose(0,.226);
        const y0=yaw,l0=angle;
        tryPose(y0-.033,l0);tryPose(y0+.033,l0);
        tryPose(yaw,l0+.032);tryPose(yaw,l0-.032);
      }
      if(!yaw&&!angle&&!s.yaw&&!s.lift && s.slide.lengthSq()===0 && resting<.023)continue;
      // All of the searches below share ONE travel allowance. In a jam
      // the original search, shin refinement, translation and IK retry
      // could each spend a full swing in opposite directions in one tick.
      const t=Math.min(dt,.065);
      const oldYaw=s.yaw,oldLift=s.lift;
      const yawStep=(forearm?6.9:5.1)*t;
      let minYaw=Math.max(-.47,oldYaw-yawStep),maxYaw=Math.min(.47,oldYaw+yawStep);
      const minLift=Math.max(0,oldLift-3.1*t),maxLift=Math.min(.34,oldLift+5.25*t);
      if(s.previous.lengthSq()>.36){
        // A shoulder turn has already used part of the available rotation.
        // Bound the *sum* in rink space, but don't trap the player in a bind
        // if the new starting pose is outside the reachable interval.
        const u=s.shaft,v=s.previous;
        const held=Math.atan2(u.z*v.x-u.x*v.z,u.x*v.x+u.z*v.z);
        const arc=(forearm?10.6:8.6)*t/Math.max(.7,Math.hypot(u.x,u.z));
        const lo=limit(held-arc,minYaw,maxYaw),hi=limit(held+arc,minYaw,maxYaw);
        minYaw=lo;maxYaw=hi;
      }
      const rate=resting>.025?112:resting>0?53:18;
      const k=1-Math.exp(-rate*t);
      s.yaw=limit(oldYaw+(yaw-oldYaw)*k,minYaw,maxYaw);
      s.lift=limit(oldLift+(angle-oldLift)*k,minLift,maxLift);
      if(Math.abs(s.yaw)+s.lift<.001){
        s.yaw=s.lift=0;
        if(!s.slide.lengthSq() && resting<.023)continue;
      }
      this.swing(s,s.yaw,s.lift);
      const below=.004-Math.min(this.toe.y,this.heel.y);
      if(below>0){
        const arm=Math.max(.24,Math.hypot(s.shaft.x,s.shaft.z));
        s.lift=Math.min(.32,s.lift+1.12*below/arm);
        this.swing(s,s.yaw,s.lift);
      }
      // Never pull an edge back through a skate when contact ends.
      if(near.length){
        // A fast approach can carry the shin across the first, rate-limited
        // arc. Project onto the nearer safe side of the pad before committing
        // the grip, rather than steering through the leg to the far solution.
        const cost=this.loss(s,-.005,100);
        if(cost>.018){
          const y=s.yaw,r=s.lift;
          let best=cost;
          const refine=(dy:number,dr:number)=>{
            const yy=limit(y+dy,minYaw,maxYaw),rr=limit(r+dr,minLift,maxLift);
            const effort=.014*(sq((yy-y)/.085)+sq((rr-r)/.077));
            if(effort>=best)return;
            this.swing(s,yy,rr);
            const next=this.loss(s,-.005,best-effort)+effort;
            if(next<best){best=next;s.yaw=yy;s.lift=rr}
          };
          const step=Math.min(.135,6.6*t);
          for(const k of [1,-1]){
            refine(k*step,0);refine(k*step,-step);refine(k*step,step);
            refine(0,k*step);refine(k*step*.45,step*.46);
          }
          this.swing(s,s.yaw,s.lift);
        }
      }
      // Where both angular routes are blocked, move the entire grip
      // a few centimetres parallel to the ice. Keep the two skates and
      // the player's own knees in the cost for every candidate.
      this.ideal.setScalar(0);
      if(near.length && s.bodyRig.protectGrip){
        let cost=this.loss(s,-.006,100);
        if(cost>.024){
          const buried=cost>.14;
          for(let i=0;i<(buried?16:8);i++){
            const angle=i*Math.PI/4;
            const size=i>=8?.099:buried?.063:.043;
            const off=this.handlePush.set(Math.sin(angle)*size,0,Math.cos(angle)*size);
            this.pivot.copy(s.knob).add(off);
            this.heel.add(off);this.toe.add(off);
            const next=this.loss(s,-.006,cost,this.pivot)+.009+6*off.distanceToSquared(s.slide);
            this.heel.sub(off);this.toe.sub(off);
            if(next<cost){cost=next;this.ideal.copy(off)}
          }
          // When the lower shaft is trapped between the two inside legs,
          // solve handle translation and wrist turn jointly. A translation
          // alone would move the toe back through the skate just cleared.
          if(cost>.035){
            const y=s.yaw,r=s.lift;
            for(const sign of [-1,1])for(const amount of [-.092,.092])for(const rise of [0,.088]){
              const yy=limit(y+sign*.118,minYaw,maxYaw),rr=limit(r+rise,minLift,maxLift);
              this.swing(s,yy,rr);
              const off=this.handlePush.copy(s.along).multiplyScalar(amount);
              this.pivot.copy(s.knob).add(off);
              this.heel.add(off);this.toe.add(off);
              const next=this.loss(s,-.003,cost,this.pivot)+.023+3*off.distanceToSquared(s.slide);
              if(next<cost){cost=next;s.yaw=yy;s.lift=rr;this.ideal.copy(off)}
            }
            this.swing(s,s.yaw,s.lift);
          }
        }
      }
      const rateSlide=this.ideal.lengthSq()>0?92:24;
      s.slide.add(this.ideal.sub(s.slide).multiplyScalar(1-Math.exp(-rateSlide*t)).clampLength(0,2.1*t));
      if(s.slide.lengthSq()<.000002)s.slide.setScalar(0);
      // The neutral pose changes as the shoulders roll. Damping the offset
      // alone can double the swing when the check releases. Predict the
      // last displayed shaft instead, and veto any new pad/board contact.
      // A light blade tap shouldn't keep a new correction alive. Only
      // retain inertia after an actual bind and let it go over one stride.
      const bind=Math.max(Math.abs(oldYaw)+oldLift,Math.abs(s.yaw)+s.lift);
      // A flat, light brush is already being cleared by the yaw solve.
      // Let the blade settle flat instead of carrying it into a second lift.
      const threshold=Math.max(oldLift,s.lift)>.015 ? .07 : .112;
      s.pressure=Math.max(s.pressure*Math.exp(-t*7),limit((bind-threshold)/.07,0,1));
      if(s.pressure>.04 && t<.06 && s.previous.lengthSq()>.36){
        const u=s.shaft,v=s.previous;
        const drift=Math.atan2(u.z*v.x-u.x*v.z,u.x*v.x+u.z*v.z);
        const rise=Math.atan2(v.y,Math.hypot(v.x,v.z))-Math.atan2(u.y,Math.hypot(u.x,u.z));
        const carry=Math.exp(-t*25);
        const weight=carry*Math.min(1,s.pressure*3);
        const y=limit(s.yaw+weight*(drift+carry*t*s.yawSpeed-s.yaw),minYaw,maxYaw);
        const r=limit(s.lift+weight*(rise+carry*t*s.liftSpeed-s.lift),minLift,maxLift);
        if(Math.abs(y-s.yaw)+Math.abs(r-s.lift)>.003){
          const cost=this.loss(s,-.005,100);
          this.swing(s,y,r);
          const budget=cost+.003;
          if(this.loss(s,-.005,budget)<=budget){
            s.yaw=y;s.lift=r;
          }else{
            this.swing(s,(y+s.yaw)*.5,(r+s.lift)*.5);
            if(this.loss(s,-.005,budget)<=budget){
              s.yaw=(s.yaw+y)*.5;s.lift=(s.lift+r)*.5;
            }else this.swing(s,s.yaw,s.lift);
          }
        }
      }
      s.bodyRig.yieldStick!(s.knob,s.heel,this.heel,s.lift,s.slide);
      s.bodyRig.bladeEnds!(s.heel,s.toe);
      s.bodyRig.contactJoint!("Hand.R",s.knob);
      s.bodyRig.contactJoint!("Forearm.R",s.joints[2]);
      s.bodyRig.contactJoint!("Hand.L",s.joints[1]);
      s.bodyRig.contactJoint!("Forearm.L",s.joints[3]);
      // The wrist stop and elbow reach sphere can shorten the requested
      // adjustment. Measure the actual IK result, not just the candidate.
      if(near.length){
        this.heel.copy(s.heel);this.toe.copy(s.toe);
        let best=this.loss(s,-.014,100);
        if(best<.045 || best>=999)continue;
        s.shaft.subVectors(s.heel,s.knob);
        s.along.crossVectors(s.shaft,up).normalize();
        let correct=0,rise=0;
        const arc=Math.min(.112,6.6*t);
        if(best>.17 && s.previous.lengthSq()>.36){
          const u=s.shaft,v=s.previous;
          const before=limit(Math.atan2(u.z*v.x-u.x*v.z,u.x*v.x+u.z*v.z),minYaw-s.yaw,maxYaw-s.yaw);
          this.swing(s,before,0);
          const candidate=this.loss(s,-.01,best)+.026;
          if(candidate<best){best=candidate;correct=before}
        }
        for(const dy of [-arc,arc,0,-arc*.52,arc*.52]){
          for(const pitch of [0,.064]){
            if(!dy&&!pitch || s.yaw+dy<minYaw || s.yaw+dy>maxYaw || s.lift+pitch>maxLift)continue;
            this.swing(s,dy,pitch);
            const effort=.014*(sq(dy/.08)+sq(pitch/.07));
            const candidate=this.loss(s,-.01,best)+effort;
            if(candidate<best){best=candidate;correct=dy;rise=pitch}
          }
        }
        if(correct||rise){
          this.swing(s,correct,rise);
          s.yaw=limit(s.yaw+correct,-.47,.47);
          s.lift=Math.min(.34,s.lift+rise);
          s.bodyRig.yieldStick!(s.knob,s.heel,this.heel,rise);
          s.bodyRig.bladeEnds!(s.heel,s.toe);
          for(let j=0;j<4;j++)s.bodyRig.contactJoint!(jointNames[j],s.joints[j]);
        }
      }
    }
  }
}
