import {jointOrigin} from "./poseMath";
import {SideSeams} from "./sideSeams";
import {JerseyInertia} from "./jerseyInertia";
import * as THREE from 'three';
import {JerseyPanels} from './jerseyPanels';

// Four independent springs in shirt space. The hem carries velocity after
// the skater brakes, the side panels gather and release against the pads.
export class SweaterDynamics {
  readonly inertia=new JerseyInertia();
  readonly seams=new SideSeams();
  readonly panels=new JerseyPanels();
  uniform={value:new THREE.Vector4(0,0,0,0)};
  // Delayed motion of the tail, in the skater's heading space. Components
  // are cross-flow, fore/aft flow, lift from the slipstream and wave phase.
  wake={value:new THREE.Vector4(0,0,0,0)};
  private lastV?:{x:number;z:number};
  private flutter=[0,0,0];
  airflow(dt:number,vx:number,vz:number,yaw:number,side:number,hit:number){
    if(dt<=0)return;
    const v=this.lastV??={x:vx,z:vz};
    const k=1-Math.exp(-11*dt);
    const dx=v.x-vx,dz=v.z-vz;
    v.x-=dx*k;v.z-=dz*k;
    const across=side*(dx*Math.cos(yaw)-dz*Math.sin(yaw));
    const forward=dx*Math.sin(yaw)+dz*Math.cos(yaw);
    const speed=Math.hypot(vx,vz);
    const w=this.wake.value;
    w.w=(w.w+dt*(6.3+1.37*speed))%(Math.PI*2);
    for(let i=0;i<3;i++){
      const target=i===0?.34*across+hit:i===1?.37*forward-.056*speed:speed*.107;
      const f=i===2?10:17;
      let velocity=this.flutter[i],x=w.getComponent(i);
      for(let t=Math.min(.09,dt);t>0;t-=.01){
        const h=Math.min(t,.01);
        velocity+=h*(f*f*(THREE.MathUtils.clamp(target,-1,1)-x)-1.21*f*velocity);
        x+=h*velocity;
      }
      this.flutter[i]=velocity;w.setComponent(i,x);
    }
  }
  // Left/right arm lift and shoulder compression have different release
  // times. An elbow above the shoulder pulls the armpit and the side seam up.
  tension={value:new THREE.Vector4(0,0,0,0)};
  // Posed endpoints in the sweater draw's local space.
  legs={value:[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]};
  arms={value:Array.from({length:4},()=>new THREE.Vector3())};
  wrists={value:[new THREE.Vector3(),new THREE.Vector3()]};
  // Elbow flexion and inward sweep, read from the final IK pose. Both
  // forearms compress their own sleeves, including when a hand is free.
  flex={value:new THREE.Vector4(0,0,0,0)};
  private flexTarget=new THREE.Vector4(0,0,0,0);
  // Independent floating pads. Forward reach lifts the edge over the
  // upper arm, while twisting the whole body leaves both offsets unchanged.
  yokes={value:[new THREE.Vector3(),new THREE.Vector3()]};
  private yokeTarget=[new THREE.Vector3(),new THREE.Vector3()];
  private across=new THREE.Vector3();
  private up=new THREE.Vector3();
  private forward=new THREE.Vector3();
  private upper=new THREE.Vector3();
  private lower=new THREE.Vector3();
  // Track the weighted centre of each sleeve in the shoulder frame.
  // A hard reach pulls the fabric behind the pad and a quick stop lets it
  // settle independently of the cuff. No per-frame allocations.
  sleeveSlip={value:[new THREE.Vector3(),new THREE.Vector3()]};
  private sleeveHistory=[0,1].map(()=>({
    target:new THREE.Vector3(), previous:new THREE.Vector3(),
    position:new THREE.Vector3(), velocity:new THREE.Vector3(), ready:false,
  }));
  private anchor=new THREE.Vector3();
  private settleSleeves(dt:number){
    for(let i=0;i<2;i++){
      const state=this.sleeveHistory[i],{target,previous,position,velocity}=state;
      const slip=this.sleeveSlip.value[i];
      if(!state.ready || dt>.15){
        position.copy(target);previous.copy(target);velocity.setScalar(0);
        slip.setScalar(0);state.ready=true;
        continue;
      }
      if(dt<=0)continue;
      const steps=Math.ceil(144*dt),h=dt/steps;
      for(let k=0;k<steps;k++){
        this.anchor.lerpVectors(previous,target,(k+.5)/steps).sub(position);
        velocity.multiplyScalar(1-29*h).addScaledVector(this.anchor,880*h);
        position.addScaledVector(velocity,h);
      }
      previous.copy(target);
      this.anchor.subVectors(position,target);
      const pressure=this.tension.value.getComponent(i+2);
      slip.copy(this.across).multiplyScalar(this.anchor.x)
        .addScaledVector(this.up,this.anchor.y).addScaledVector(this.forward,this.anchor.z)
        .multiplyScalar(.24*(1-.65*pressure)).clampLength(0,.015);
    }
  }
  private inverse=new THREE.Matrix4();
  armRise(mesh:THREE.SkinnedMesh,side:0|1){
    const upper=this.arms.value[2*side],elbow=this.arms.value[2*side+1];
    const e=mesh.matrixWorld.elements;
    return (elbow.x-upper.x)*e[1]+(elbow.y-upper.y)*e[5]+(elbow.z-upper.z)*e[9];
  }
  fitHem(mesh:THREE.SkinnedMesh,bones:Map<string,THREE.Object3D>,model?:THREE.Object3D){
    // All ten samples belong to the same rig. Bring them directly into
    // jersey space, keeping the mirrored parent and any mesh transforms.
    mesh.updateWorldMatrix(true,false);
    this.inverse.copy(mesh.matrixWorld).invert();
    if(model)this.inverse.multiply(model.matrixWorld);
    const sample=(joint:THREE.Object3D,out:THREE.Vector3)=>{
      if(model)jointOrigin(model,joint,out);
      else joint.getWorldPosition(out);
      out.applyMatrix4(this.inverse);
    };
    const names=["Thigh.L","Shin.L","Thigh.R","Shin.R"];
    const sleeves=["UpperArm.L","Forearm.L","UpperArm.R","Forearm.R"];
    for(let i=0;i<4;i++){
      const joint=bones.get(names[i]);
      if(!joint)return;
      sample(joint,this.legs.value[i]);
      const arm=bones.get(sleeves[i]);
      if(arm)sample(arm,this.arms.value[i]);
      if(i<2){
        const hand=bones.get(i===0?"Hand.L":"Hand.R");
        if(hand)sample(hand,this.wrists.value[i]);
      }
    }
    const [left,,right]=this.arms.value;
    const [hipL,,hipR]=this.legs.value;
    this.across.subVectors(left,right).normalize();
    this.up.addVectors(left,right).sub(hipL).sub(hipR).normalize();
    this.forward.crossVectors(this.across,this.up).normalize();
    this.up.crossVectors(this.forward,this.across);
    for(let i=0;i<2;i++){
      const elbow=this.arms.value[2*i+1];
      this.upper.subVectors(elbow,this.arms.value[2*i]).normalize();
      this.lower.subVectors(this.wrists.value[i],elbow).normalize();
      this.anchor.lerpVectors(elbow,this.wrists.value[i],.26).sub(this.arms.value[2*i]);
      this.sleeveHistory[i].target.set(this.across.dot(this.anchor),this.up.dot(this.anchor),this.forward.dot(this.anchor));
      // Closed elbow: opposed bone directions. Straight arm: parallel.
      const bend=1-THREE.MathUtils.smoothstep(this.upper.dot(this.lower),-.65,.94);
      this.flexTarget.setComponent(i,bend);
      const inward=i?1:-1;
      this.flexTarget.setComponent(i+2,this.lower.dot(this.across)*inward*bend);
      const reach=THREE.MathUtils.smoothstep(this.upper.dot(this.forward),.08,.87);
      const pinch=THREE.MathUtils.smoothstep(inward*this.upper.dot(this.across),.02,.67);
      const lift=THREE.MathUtils.smoothstep(this.upper.dot(this.up),-.16,.86);
      this.yokeTarget[i].copy(this.forward).multiplyScalar(.042*reach)
        .addScaledVector(this.across,inward*(.027*pinch+.009*reach))
        .addScaledVector(this.up,.021*lift-.009*reach);
    }
  }
  fit(dt:number,left:number,right:number,pressL:number,pressR:number){
    const t=this.tension.value;
    for(let i=0;i<4;i++){
      const desired=i===0?left:i===1?right:i===2?pressL:pressR;
      const old=t.getComponent(i);
      t.setComponent(i,THREE.MathUtils.damp(old,THREE.MathUtils.clamp(desired,0,1),desired>old?18:8,dt));
    }
  }
  // A sudden shoulder load first gathers the fabric near the pad and a
  // moment later tugs the side seam. Track the *change* in extension to
  // avoid a standing ripple under a sustained hit or a held shooting pose.
  ripple={value:new THREE.Vector4(0,0,0,0)};
  private span=[0,0];
  private measured=false;
  private gather(dt:number,turn:number){
    const strain=this.tension.value,wave=this.ripple.value;
    if(dt<=0)return;
    const reset=!this.measured || dt>.15;
    // Exact integration for a linearly changing input. The first pair
    // decays at 16/s, the delayed pair follows it at 9/s. Both time
    // constants stay in seconds at high playback and variable frame rates.
    const fast=Math.exp(-16*dt),slow=Math.exp(-9*dt);
    const lag=9*(slow-fast)/7;
    for(let i=0;i<2;i++){
      const target=this.sleeveHistory[i].target;
      const along=(i?-1:1)*THREE.MathUtils.clamp(turn,-1,1);
      const span=.84*target.z+.38*target.y+.48*strain.getComponent(i)
        -.85*strain.getComponent(i+2)+.32*along;
      if(!reset){
        const rate=(span-this.span[i])/(16*dt);
        const first=wave.getComponent(i);
        const last=wave.getComponent(i+2);
        wave.setComponent(i,first*fast+(1-fast)*rate);
        wave.setComponent(i+2,last*slow+lag*first+(1-slow-lag)*rate);
      }
      this.span[i]=span;
    }
    if(reset)wave.setScalar(0);
    this.measured=true;
  }
  private speeds=[0,0,0,0];
  reset(){
    this.panels.reset();
    this.inertia.reset();this.seams.reset();
    this.uniform.value.setScalar(0);this.tension.value.setScalar(0);this.speeds.fill(0);
    this.measured=false;this.ripple.value.setScalar(0);
    this.flex.value.setScalar(0);this.flexTarget.setScalar(0);
    for(let i=0;i<2;i++){this.yokes.value[i].setScalar(0);this.yokeTarget[i].setScalar(0)}
    for(const axis of this.legs.value)axis.setScalar(0);
    for(const axis of this.arms.value)axis.setScalar(0);
    for(let i=0;i<2;i++){
      this.sleeveHistory[i].ready=false;this.sleeveSlip.value[i].setScalar(0);
      this.wrists.value[i].setScalar(0);
    }
    this.lastV=undefined;this.flutter.fill(0);this.wake.value.setScalar(0);
  }
  private kneeLoad(i:0|2){
    // Project the hip-to-knee axis onto the torso frame. Mesh coordinates
    // are not necessarily upright during a deep stride or pad slide.
    const delta=this.lower.subVectors(this.legs.value[i+1],this.legs.value[i]);
    if(delta.lengthSq()<1e-6)return 0;
    return THREE.MathUtils.smoothstep(1+delta.normalize().dot(this.up),.08,.93);
  }
  step(dt:number,left:number,right:number,twist:number,drag:number,keeper=false,drop=0,clash=0){
    this.settleSleeves(dt);
    this.panels.step(dt,this.arms.value,this.wrists.value,this.legs.value);
    this.panels.drape.advance(dt,this.panels.strain.value,this.wake.value,this.tension.value,twist,drag,
      this.kneeLoad(0),this.kneeLoad(2),keeper,drop);
    this.gather(dt,twist);
    this.seams.advance(dt,this.panels.strain.value,this.tension.value,this.wake.value,twist,keeper,drop,clash);
    this.inertia.advance(dt,this.flexTarget,this.tension.value,keeper,drop,clash);
    const sleeveBlend=1-Math.exp(-22*Math.max(0,dt));
    this.flex.value.lerp(this.flexTarget,sleeveBlend);
    for(let j=0;j<2;j++)this.yokes.value[j].lerp(this.yokeTarget[j],sleeveBlend);
    const value=this.uniform.value;
    for(let i=0;i<4;i++){
      const target=THREE.MathUtils.clamp(i===0?left:i===1?right:i===2?twist:drag,i<2?0:-1,1);
      const frequency=i<2?23:14;
      let speed=this.speeds[i],x=value.getComponent(i);
      // Substeps keep the spring stable on a long frame or a slow device.
      for(let t=Math.min(dt,.1);t>0;t-=1/100){
        const h=Math.min(t,.01);
        speed+=((target-x)*frequency*frequency-1.42*frequency*speed)*h;
        x+=speed*h;
      }
      value.setComponent(i,x);this.speeds[i]=speed;
    }
  }
  bindFields(uniforms:Record<string,{value:THREE.Vector3|THREE.Vector4|THREE.Vector3[]|THREE.Vector4[]}>){
    uniforms.fabricForces=this.uniform;
    uniforms.seamTravel=this.seams.offset;
    uniforms.sleeveGather=this.inertia.shape;
    uniforms.sleeveRate=this.inertia.rates;
    uniforms.fabricWake=this.wake;
    uniforms.fabricRipple=this.ripple;
    uniforms.sleeveTension=this.tension;
    uniforms.legAxes=this.legs;
    uniforms.armAxes=this.arms;
    uniforms.sleeveFlex=this.flex;
    uniforms.yokeTravel=this.yokes;
    uniforms.padUp={value:this.up};
    uniforms.sleeveSlip=this.sleeveSlip;
    uniforms.wristAxes=this.wrists;
  }

  install(shader:THREE.WebGLProgramParametersWithUniforms){
    this.bindFields(shader.uniforms);
    shader.vertexShader='uniform vec4 seamTravel,sleeveGather,sleeveRate,fabricForces,sleeveTension,fabricWake,sleeveFlex,fabricRipple; varying float valley;\n'+shader.vertexShader
    .replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      // Bound to stable pattern coordinates, so the weave and the ink travel
      // with the folds. Pin the neck, cuff and crest to the underlying pads.
      float levelJ=uv.y*.2;
      float sideJ=clothPrint.x+.034;
      float sideMix=smoothstep(-.075,.075,sideJ);
      float signJ=2.*sideMix-1.;
      float loadJ=mix(fabricForces.y,fabricForces.x,sideMix);
      float raiseJ=mix(sleeveTension.y,sleeveTension.x,sideMix);
      float pressJ=mix(sleeveTension.w,sleeveTension.z,sideMix);
      float flexJ=mix(sleeveFlex.y,sleeveFlex.x,sideMix);
      float crossJ=mix(sleeveFlex.w,sleeveFlex.z,sideMix);
      float ribJ=smoothstep(.038,.211,abs(sideJ));
      vec2 impulseJ=clamp(mix(fabricRipple.yw,fabricRipple.xz,sideMix)*vec2(2.4,4.2),-1.,1.);
      float trailJ=mix(impulseJ.y,impulseJ.x,smoothstep(.98,1.31,levelJ));
      float waistJ=1.-smoothstep(.97,1.31,levelJ);
      float hemJ=1.-smoothstep(.85,1.02,levelJ);
      float torsoJ=torsoWeight*(1.-smoothstep(1.33,1.435,levelJ));
      float sleeveJ=(1.-torsoWeight)*smoothstep(.09,.16,sleeveCut.w)*
          (1.-smoothstep(1.32,1.45,levelJ));
      float wingJ=smoothstep(.071,.192,abs(sideJ))*(1.-smoothstep(.26,.35,abs(sideJ)));
      float capJ=wingJ*smoothstep(1.248,1.43,levelJ);
      float gussetJ=wingJ*smoothstep(1.128,1.265,levelJ)*(1.-smoothstep(1.315,1.46,levelJ));
      float pullUp=raiseJ*raiseJ;
      float pullJ=signJ*fabricForces.z;
      float slackBack=1.-smoothstep(-.105,.075,clothPrint.y-.64*(levelJ-1.16));
      float backJ=1.-smoothstep(-.1,.09,clothPrint.y-.6*(levelJ-1.11));
      float seamJ=ribJ*torsoJ*(1.-smoothstep(.24,.35,abs(sideJ)));
      float gatherJ=torsoJ*(.29+.71*ribJ)*smoothstep(.88,1.05,levelJ);

      // Two asymmetric ridges buckling over the waistband. The neutral
      // line follows the pelvis turn, then travels up the raised side.
      float hangJ=sideJ*43.+clothPrint.y*21.+levelJ*(3.+fabricForces.z*5.)+1.6*loadJ;
      float rowJ=levelJ-1.046+.083*clothPrint.y+sideJ*(.116+.24*fabricForces.z)
                +.013*sin(19.*sideJ)-.033*loadJ-(.045*raiseJ+.025*trailJ)*ribJ;
      float bunchJ=exp(-rowJ*rowJ*554.);
      float pocketJ=exp(-(rowJ+.048)*(rowJ+.048)*902.);
      float slackJ=torsoJ*(.78+.22*ribJ)*(1.-.44*backJ)*(.76+.59*loadJ);
      float pleatPhase=sideJ*49.+clothPrint.y*18.+3.7*levelJ+1.3*pullJ+.77*loadJ;
      float freePanel=torsoJ*waistJ*(.26+.74*ribJ)*(1.-.47*pressJ);
      float drapeJ=slackJ*(.012*bunchJ-.006*pocketJ)
        +freePanel*(.008*sin(pleatPhase)+.003*cos(hangJ));
      vec3 tiltJ=vec3(.11+.22*fabricForces.z,1.,.1)*slackJ*
        (15.*rowJ*bunchJ-10.*(rowJ+.048)*pocketJ)
        -vec3(.267,.021,.093)*freePanel*cos(pleatPhase);
      // A loaded shoulder fans creases diagonally into the gusset.
      // Let the seam pull the free side, leaving the rigid chest mark flat.
      float ridgeJ=(levelJ-1.25)*54.-abs(sideJ)*32.+clothPrint.y*8.-raiseJ*1.35-1.6*impulseJ.x;
      float armpitJ=gussetJ*(.21+.41*raiseJ+.38*pressJ+.27*flexJ+.4*abs(impulseJ.x));
      float fanJ=(levelJ-abs(sideJ)*.63-.15*clothPrint.y-.027*raiseJ-.022*trailJ)*77.;
      float tuckJ=seamJ*(.18+.43*loadJ+.58*pressJ+.47*raiseJ+.45*abs(trailJ));
      drapeJ+=.008*armpitJ*sin(ridgeJ)+.007*tuckJ*sin(fanJ)+.006*capJ*(1.-.84*pressJ);
      tiltJ-=vec3(-.156*signJ,.26,.061)*armpitJ*cos(ridgeJ)
        +vec3(-.206*signJ,.31,-.053)*tuckJ*cos(fanJ);

      // The clavicle, deltoid and shaft of the upper arm are three
      // different slopes. Carry the neckline into the cap with a graded
      // saddle and leave enough slack for the underarm to fold on contact.
      float clavicle=torsoWeight*smoothstep(1.34,1.485,levelJ)*
        (1.-smoothstep(1.52,1.595,levelJ))*smoothstep(.097,.154,abs(sideJ))*
        (1.-smoothstep(.16,.244,abs(sideJ)));
      float torsoSide=torsoJ*smoothstep(.146,.246,abs(sideJ))*
        smoothstep(.91,1.16,levelJ)*(1.-.55*sleeveGather.w);
      float sideFold=fanJ*.65+1.4*crossJ+.62*flexJ;
      drapeJ+=torsoSide*(.004*cos(sideFold)-.007*flexJ);
      tiltJ+=vec3(.16*signJ,-.24,.037)*torsoSide*sin(sideFold);
      // The short side of the sleeve buckles as the elbow closes. Motion
      // is keyed to the joint angle and the slant of the forearm, so it
      // settles when the skater holds a pose, even with the clock running.
      float elbowJ=sleeveJ*(1.-smoothstep(.035,.156,abs(sleeveCut.w-.281)));
      float crushJ=elbowJ*(.19+.81*flexJ)*(.75-.25*sleeveCut.z);
      vec3 slipJ=mix(sleeveSlip[1],sleeveSlip[0],sideMix);
      float rollJ=(sleeveCut.w-.278+.024*crossJ+.018*sleeveCut.z)*89.
        +1.31*sleeveCut.x+1.1*pressJ-57.*slipJ.y;
      float ridgeRoll=sin(rollJ)+.36*sin(1.82*rollJ+.35);

      tiltJ-=vec3(-.154*signJ,.302,.13)*crushJ*(cos(rollJ)+.54*cos(1.82*rollJ+.35));

      float waveJ=37.*sideJ+14.*clothPrint.y+1.5*fabricWake.x+10.*levelJ;
      float tailJ=sin(waveJ+fabricWake.w)+.46*sin(waveJ*1.68-fabricWake.w);
      float flyJ=torsoJ*(.25+.75*backJ)*hemJ*fabricWake.z;
      float pinchJ=(.23+pressJ+.4*loadJ)*seamJ*exp(-(levelJ-1.14)*(levelJ-1.14)*65.);
      float curlJ=(levelJ-1.11)*69.+sideJ*26.+3.*loadJ+1.9*sin(16.*sideJ);
      drapeJ+=.008*tailJ*flyJ+.009*pinchJ*sin(curlJ);
      tiltJ-=vec3(.192,.407,.058)*pinchJ*cos(curlJ)
         +vec3(.28,.071,.122)*flyJ*cos(waveJ+fabricWake.w);
      // Cap overlapping sources at the available cloth ease. Preserve
      // the original normal's hemisphere near the inside of a deep fold.
      // Pull from the trailing shoulder down to the opposite waist.
      // The material is slack across the ribs but stays flat behind the
      // crest. Delayed waves travel back through the fabric on a stop.
      float beltJ=torsoJ*smoothstep(.845,.992,levelJ)*(1.-smoothstep(1.11,1.316,levelJ));
      float rippleJ=clamp(.19+.26*loadJ+.60*abs(trailJ)+.22*abs(fabricWake.x)+.33*pressJ,0.,1.);
      float relaxJ=beltJ*(.48+.52*ribJ)*(.67+.33*backJ);
      float skewJ=signJ*(.125+.18*pressJ)+.152*fabricForces.z;
      float gatherPhase=56.*(levelJ-1.08+sideJ*skewJ)+8.*clothPrint.y+
        2.4*sin(sideJ*15.+.42*clothPrint.y)+1.4*impulseJ.y+.78*loadJ;
      float pleatJ=sin(gatherPhase)+.37*sin(gatherPhase*1.86+.44);
      float ridgeSlope=cos(gatherPhase)+.69*cos(gatherPhase*1.86+.44);
      float fallJ=relaxJ*(.36+.64*rippleJ);
      drapeJ+=.015*fallJ*pleatJ+.009*crushJ*ridgeRoll;
      tiltJ-=vec3(skewJ,.92,.13)*.56*fallJ*ridgeSlope;
      // A loose sweater bridges the pads instead of shrinking
      // into the ribcage. The shoulder holds the neck in place as
      // the back panel lifts, gathering cloth over the near hip.
      float canopyJ=wingJ*torsoJ*(1.-hemJ)*(.76+.24*backJ);
      float ribSlack=canopyJ*(.49*pressJ+.27*raiseJ+.21*loadJ+.14*abs(trailJ));
      float ribPhase=39.*levelJ+sideJ*signJ*19.+1.9*trailJ-2.6*pressJ;
      drapeJ+=.015*canopyJ+.014*freePanel+.012*capJ*(1.-pressJ)
        +ribSlack*.016*cos(ribPhase)+.006*sleeveJ*(1.-.61*flexJ);
      float pocketEase=sleeveJ*(1.-pressJ)*smoothstep(.105,.207,sleeveCut.w)*
        (1.-smoothstep(.31,.43,sleeveCut.w));
      float sleeveFold=44.*sleeveCut.w+3.1*crossJ-2.7*flexJ+1.6*trailJ;
      drapeJ+=pocketEase*(.008*cos(sleeveFold)-.003);
      tiltJ+=vec3(-.25*signJ,.34,.12)*pocketEase*sin(sleeveFold);
      tiltJ+=vec3(.21*signJ,.53,.06)*ribSlack*sin(ribPhase);
      // Two diagonal folds from the rear of the armpit. One flank takes
      // tension while the other compresses as a skater reaches for a feed.
      // Keep the crest flat. Displacement and slopes share the same chart.
      float biasLoad=clamp(.36+.51*flexJ+.4*pressJ-.34*raiseJ+.21*pullJ,0.,1.);
      float axilla=seamJ*smoothstep(.11,.19,abs(sideJ))*smoothstep(.97,1.14,levelJ)
         *(1.-smoothstep(1.23,1.36,levelJ))*(.7+.3*backJ);
      float fanLine=levelJ-1.161-.59*(abs(sideJ)-.19)-.056*raiseJ+.04*pressJ+.027*trailJ+.017*pullJ;
      float fanHigh=exp(-1860.*fanLine*fanLine);
      float fanLow=exp(-1190.*(fanLine+.045)*(fanLine+.045));
      float rippleDepth=axilla*biasLoad*(.018+.004*sleeveGather.w);
      drapeJ+=rippleDepth*(fanHigh-.56*fanLow);
      tiltJ+=vec3(-.59*signJ,1.,0.)*rippleDepth*
        (3720.*fanLine*fanHigh-1332.*(fanLine+.045)*fanLow);
      // A loose jersey folds diagonally from the high arm to the side
      // seam. Leave the neck binding, centre crest and shoulder pad fixed.
      vec2 seamLag=mix(seamTravel.yw,seamTravel.xz,sideMix);
      float sideLength=smoothstep(.845,1.055,levelJ)*(1.-smoothstep(1.235,1.40,levelJ));
      float sideEase=torsoJ*sideLength*(.21+.79*ribJ)*(1.-.52*pressJ);
      float looseFold=levelJ-1.10-abs(sideJ)*.39-seamLag.x+.032*signJ*fabricForces.z;
      float lowFold=looseFold+.099+(seamLag.x-seamLag.y)*1.84+.088*abs(sideJ);
      float waveUp=exp(-1060.*looseFold*looseFold);
      float waveDown=exp(-850.*lowFold*lowFold);
      float gapFold=looseFold+.043;
      float returnFold=exp(-1860.*gapFold*gapFold);
      float crimp=clamp(.64+15.*(seamLag.y-seamLag.x)+.33*pressJ,.27,1.);
      float relax=sideEase*crimp;
      drapeJ+=sideEase*(.014+.005*backJ)+relax*(.019*waveUp-.009*returnFold+.014*waveDown);
      tiltJ+=vec3(-signJ*.39,1.,.04)*relax*
         (40.28*looseFold*waveUp-33.48*gapFold*returnFold+23.8*lowFold*waveDown);
      // panel strain
      // On the rigid chest guard the same surplus gathers at the
      // armholes and waist, leaving the central twill under tension.
      float shieldJ=sleeveGather.w*torsoWeight*smoothstep(.94,1.14,levelJ)*
        (1.-smoothstep(.115,.224,abs(sideJ)))*smoothstep(.0,.13,clothPrint.y-.64*(levelJ-1.22));
      drapeJ*=1.-.77*shieldJ;
      tiltJ*=1.-.78*shieldJ;
      seamRelief.z*=1.-.68*shieldJ;
      jerseyPinch.x*=1.-.75*shieldJ;
      drapeJ*=inversesqrt(1.+drapeJ*drapeJ*454.);
      tiltJ-=objectNormal*dot(tiltJ,objectNormal);
      objectNormal=normalize(objectNormal+tiltJ*inversesqrt(1.+dot(tiltJ,tiltJ)*1.5));
      valley=clamp(.36*axilla*biasLoad*fanLow+.65*slackJ*pocketJ-.41*tuckJ*sin(fanJ)
        -.38*crushJ*ridgeRoll-.37*pinchJ*sin(curlJ)-.24*flyJ*tailJ-.57*fallJ*pleatJ,0.,1.);
    `)
    .replace('#include <morphtarget_vertex>',`
      #include <morphtarget_vertex>
      transformed+=normal*drapeJ;
      transformed.y+=sideEase*mix(seamLag.y,seamLag.x,smoothstep(.95,1.26,levelJ));
      transformed.x+=.011*signJ*sideEase;
      transformed.z+=.008*(1.-2.*backJ)*sideEase;
      valley=clamp(valley+relax*.69*returnFold,0.,1.);
      transformed.y-=pocketEase*(.008-.006*raiseJ);
      transformed.xz+=hemSlipJ;
      transformed.y+=slackHem*clothEdge.y+beltWeight*clothBelt.y;
      transformed.y+=torsoJ*(.044*skirtPull-.012)*ribJ*(1.-smoothstep(.95,1.31,levelJ));
      transformed.x+=.025*signJ*(diagonal-.32)*draped;
      transformed.y+=.018*dart*draped-.012*(1.-sidePull)*sleeveJ;
      transformed.y+=hemJ*(.014*pullJ+.008*sin(hangJ)*loadJ)+.015*hemJ*ribJ*pressJ;
      transformed.y+=seamJ*(.024*raiseJ-.011*pressJ+.014*trailJ);
      transformed.x+=signJ*(.014*raiseJ*seamJ-.011*pressJ*sleeveJ);
      transformed.y+=torsoJ*ribJ*(.016*loadJ+.008*hemJ*signJ*fabricForces.z);
      transformed.z+=hemJ*torsoJ*(.039*sideJ*fabricForces.z-.012*fabricForces.w+.014*impulseJ.y*ribJ);
      transformed.x+=.035*hemJ*torsoJ*fabricWake.x;
      // Along the outer split the tail runs past the hip. The leading
      // flap rides up on the thigh and the back stays clear of the seat.
      transformed.y+=.012*freePanel*ribJ*(impulseJ.x+.65*loadJ)*signJ;
      transformed.y+=.013*hemJ*torsoJ*ribJ*(tailJ*fabricWake.z+abs(fabricWake.x));
      transformed.z-=.026*flyJ*slackBack*(1.-.6*pressJ);
      transformed.y+=flyJ*(.009+.006*tailJ)+hemJ*torsoJ*(.010*signJ*fabricWake.x);
      transformed.z+=.015*hemJ*torsoJ*fabricWake.y-.003*flyJ;
      transformed.x+=hemJ*torsoJ*.009*fabricForces.z;
      transformed.y-=sleeveJ*.011*(1.-loadJ);
    `);
    shader.vertexShader="uniform vec3 padUp,legAxes[4],armAxes[4],wristAxes[2],yokeTravel[2],sleeveSlip[2]; varying float armShade;\n"+shader.vertexShader.replace("#include <skinning_vertex>",`
      #include <skinning_vertex>
      // Let the front edge ride up over the thigh pads in a deep crouch.
      // The trailing edge can hang lower, with the printed stripes intact.
      float freeSkirt=torsoWeight*(1.-smoothstep(.88,1.08,levelJ));
      // Gravity acts after skinning, along the ice normal regardless of
      // trunk pitch. Let a raised arm pick up its own side of the skirt.
      transformed.y-=sleeveJ*(.012-.007*raiseJ)*(1.-.6*pressJ);
      transformed+=slipJ*sleeveJ*(1.-smoothstep(.321,.523,sleeveCut.w));
      // In the posed frame the yoke follows the high shoulder while the
      // inner sleeve spans the distance to the pad, even above the head.
      vec3 travel=mix(yokeTravel[1],yokeTravel[0],sideMix);
      float coverJ=(capJ+.61*gussetJ)*smoothstep(.064,.168,abs(sideJ));
      transformed+=travel*coverJ*mix(.44,1.,torsoWeight)*(1.-.52*pressJ);
      transformed+=padUp*clavicle*(.004+.003*pullUp-.003*pressJ);
      transformed.x-=signJ*torsoSide*(.013+.006*pressJ);
      transformed.y+=capJ*(.014*pullUp-.017*pressJ)+gussetJ*(.019*pullUp-.008*pressJ);
      transformed.x+=signJ*(.014*gussetJ*raiseJ-.006*capJ*pullUp);
      transformed.z+=capJ*.007*raiseJ;
      transformed.y+=freeSkirt*(.035*raiseJ*ribJ-.010*backJ);
      transformed.z-=.012*gatherJ*slackBack*(1.-.64*raiseJ);
      transformed.x+=signJ*(.002*torsoJ*waistJ-.009*freeSkirt)*ribJ*(1.-.54*pressJ);
      transformed.z+=.024*freeSkirt*slackBack;
      transformed.y-=freeSkirt*(.012+.014*slackBack)*(1.-.52*raiseJ);
      // The seam has both chest and sleeve weights. A large rotation
      // can fold its underside through the pad. Rebuild the cloth envelope
      // around the *posed* upper arm, keeping the cuff and neck pinned.
      float raisedJ=smoothstep(.35,.91,raiseJ);
      float forwardJ=smoothstep(.006,.038,length(travel));
      float reachJ=max(.47,max(raisedJ,.72*forwardJ))*smoothstep(.091,.186,abs(sideJ))*
        smoothstep(1.109,1.238,levelJ)*(1.-smoothstep(1.427,1.508,levelJ))*smoothstep(.234,.387,sleeveCut.w);
      if(reachJ>.001){
        int j=sideJ>0.?0:2;
        vec3 axis=armAxes[j+1]-armAxes[j];
        vec3 local=transformed-armAxes[j];
        // Keep the outside of the cap in one continuous arch when
        // the raised arm pulls the seam over a stationary shoulder pad.
        float saddle=4.*torsoWeight*(1.-torsoWeight);
        float crown=raisedJ*saddle*smoothstep(1.295,1.441,levelJ)*smoothstep(.02,.33,reachJ);
        vec3 crest=padUp*(.022*crown);
        local+=crest;transformed+=crest;
        float u=clamp(dot(axis,local)/max(.001,dot(axis,axis)),.0,.97);
        vec3 radial=local-u*axis;
        float r=length(radial);
        vec3 outward=radial/max(.0001,r);
        float support=reachJ*(1.-smoothstep(.53,.9,u))*(1.-smoothstep(.108,.203,r));
        // Give the padded deltoid a wide, sloping crown over a tapered
        // upper arm. The shell moves with the joint, not the chest normal.
        float yokeJ=smoothstep(.084,.18,abs(sideJ))*(1.-smoothstep(.225,.335,abs(sideJ)));
        float shoulderJ=yokeJ*(1.-smoothstep(.04,.44,u))*(1.-.7*pressJ);
        float bicep=smoothstep(.09,.6,u)*(1.-smoothstep(.78,1.,u));
        float padding=.122+.011*sleeveGather.w-.028*smoothstep(.13,.74,u)+.003*cos(ridgeJ)-.013*pressJ;
        float capSlope=clamp(dot(outward,padUp),0.,1.);
        transformed+=padUp*(.009*shoulderJ*capSlope);
        transformed+=outward*shoulderJ*(.009+.009*capSlope)*smoothstep(.038,.106,r);
        // The fitted cap sits over the deltoid. At large elevation the
        // diagonal cloth panel goes taut between the chest and elbow.
        // Limit its outward ballooning without pulling the chest with it.
        // A radial spring vanishes continuously on the centreline.
        // Clamping a fixed offset here sent adjacent vertices to
        // opposite sides of the bone when the arm was raised.
        float lift=max(0.,padding-r);
        float fill=lift*r/max(.081,padding);
        float outer=reachJ*(1.-smoothstep(.18,.7,torsoWeight))*
          smoothstep(.015,.31,u)*(1.-smoothstep(.13,.236,r));
        float looseArm=max(0.,r-padding-.009);
        float surrender=looseArm*looseArm/(looseArm+.012);
        transformed+=outward*(.52*fill*support-(.57+.26*bicep)*surrender*outer);
        // A loose lower seam sags under its own weight as the elbow
        // rises, but the taut outside of the pad keeps its round shape.
        float slackSide=bicep*outer*(1.-capSlope)*(1.-pressJ);
        float freeSleeve=.012+.005*sleeveGather.w;
        transformed-=padUp*(slackSide*freeSleeve);
        // The pad floats inside the fabric. The outer shelf stays broad in
        // a low stance, rolls in on contact, and glides under the raised arm.
        float shelf=shoulderJ*(1.-.73*raiseJ)*(1.-.62*pressJ);
        float crownFill=shelf*smoothstep(.044,.109,r);
        transformed+=outward*(crownFill*(.009+.004*sleeveGather.w)+.004*slackSide);
        transformed+=padUp*(.006*crownFill*capSlope-.003*slackSide*flexJ);
        #ifndef FLAT_SHADED
          vec3 supported=normalize(normalMatrix*outward+vec3(0.,1e-6,0.));
          vNormal=normalize(mix(vNormal,supported,.61*support));
          vNormal=normalize(mix(vNormal,normalMatrix*padUp,.34*crown+.21*shoulderJ*capSlope));
        #endif
      }
      // The sleeve must clear both sections of the elbow pad while the
      // turned binding at the wrist sits *inside* the padded glove roll.
      // Measure again after all skinning, elbow morphs and cloth slip.
      armShade=0.;
      float lowerJ=(1.-torsoWeight)*(1.-smoothstep(.387,.462,sleeveCut.w));
      if(lowerJ>.001 && dot(armAxes[0]-armAxes[2],armAxes[0]-armAxes[2])>.01){
        int j=sideJ>0.?0:2;
        vec3 elbow=armAxes[j+1];
        vec3 p=transformed-elbow;
        vec3 a=armAxes[j]-elbow;
        vec3 b=wristAxes[j/2]-elbow;
        float da=clamp(dot(a,p)/max(.001,dot(a,a)),0.,1.);
        float db=clamp(dot(b,p)/max(.001,dot(b,b)),0.,1.);
        vec3 rA=p-a*da,rB=p-b*db;
        // Smooth the hinge, with less correction on the folded inside
        // where the two sections of sleeve are meant to overlap.
        float inside=smoothstep(-.006,.006,dot(rA,rA)-dot(rB,rB));
        float distanceJ=length(b)*(1.-db);
        // The upper grip seats its floating roll farther up the arm.
        float insetJ=.025*(1.-sideMix);
        float cuffJ=(1.-smoothstep(.149+insetJ,.242,distanceJ))*(1.-smoothstep(.18+insetJ,.279,sleeveCut.w));
        // In a loaded wrist shot the forearm can lie next to the bicep.
        // Keep the cuff on its own axis and spread the blend across the
        // inside of the elbow, rather than snapping it onto the nearer bone.
        float foreJ=1.-smoothstep(.184,.299,sleeveCut.w);
        vec3 radial=mix(rA,rB,mix(inside,1.,foreJ));
        float r=length(radial);
        float keeper=sleeveGather.w;
        float opening=.061+.011*keeper+.032*smoothstep(.128+insetJ,.228+insetJ,distanceJ);
        // Leave depth for the turned cuff, even inside a glove roll.
        float roll=opening-.016*_relief.z-r;
        // The elbow cup has a broad back, but the part that rolls
        // toward the wrist tapers. Do not inflate both hinge segments.
        float taperArm=smoothstep(.04,.77,db);
        float pad=.083+.018*keeper+.004*ridgeRoll-.013*taperArm+.007*da;
        float lock=smoothstep(.12,.38,da)*smoothstep(.12,.38,db);
        // The elbow's inner fold sits in the shadow of both sleeve
        // segments. Only the side facing the adjacent pad darkens,
        // with no baked black crease when the elbow straightens.
        float foldCover=smoothstep(.011,.19,min(da,db))*
          (1.-smoothstep(.105,.18,max(length(rA),length(rB))));
        armShade=lowerJ*(.33+.18*flexJ)*foldCover;
        float cap=clamp(pad-r,-.053,.021)*(.66+.12*flexJ)*(1.-lock*.8);
        float smoothPad=smoothstep(.011,.045,r);
        // Give folds their height in the posed frame, so the two
        // sides of a hard piping crease cannot ripple in opposite directions.
        // Material piles into a travelling fold just above the cuff. It
        // tightens on the outer elbow, and rides back under gravity as
        // the arm extends. Pin the cuff and avoid driving silk through it.
        float bunchArm=sleeveGather[j/2];
        float slideArm=clamp(sleeveRate[j/2]*.085,-1.,1.);
        float cuffDistance=distanceJ-.125-.026*keeper;
        float freeCloth=smoothstep(.025,.079,cuffDistance)*(1.-smoothstep(.261,.345,cuffDistance));
        float outsideJ=dot(radial/max(.01,r),a/max(.03,length(a)));
        float runArm=cuffDistance-.097-.035*bunchArm-.019*slideArm+.028*outsideJ;
        float foldArm=exp(-1060.*runArm*runArm);
        float valleyArm=exp(-1480.*(runArm+.045)*(runArm+.045));
        float backing=1.-.83*lock;
        float clothDepth=freeCloth*backing*(.006+.004*keeper+.009*bunchArm);
        float relief=.0055*crushJ*ridgeRoll+clothDepth*(.26+foldArm-.62*valleyArm);
        armShade+=lowerJ*freeCloth*valleyArm*(.112+.134*bunchArm);
        float resistance=(cap+relief)*r/max(.079,r);
        // A soft maximum in the posed frame also handles the outer
        // bend where the two flexion morphs used to stack. Maintain a
        // positive derivative so adjacent triangles cannot flip.
        float freeSpace=pad+.008+.006*keeper+.006*foldArm+.004*slideArm;
        float extra=max(0.,r+resistance-freeSpace);
        float yieldCloth=extra*(extra/(.018+extra));
        resistance-=yieldCloth*(.96-.38*lock)*(1.-smoothstep(.46,.86,da));
        transformed+=radial*(mix(resistance,roll*smoothPad,cuffJ)*lowerJ/max(.012,r));
        #ifndef FLAT_SHADED
          // At full flexion the interpolated normals of the two bones can
          // nearly cancel. Light the outside of the pad as one rounded cap
          // and leave a narrow crease where the two inner folds meet.
          vec3 guardN=normalize(normalMatrix*radial+vec3(0.,1e-6,0.));
          vec3 slopeArm=normalMatrix*(b/max(length(b),.025));
          float leanArm=clothDepth*(2120.*runArm*foldArm-1420.*(runArm+.045)*valleyArm);
          guardN=normalize(guardN-clamp(leanArm,-.62,.62)*slopeArm+vec3(0.,1.e-6,0.));
          float aligned=dot(vNormal,guardN);
          float padWeight=lowerJ*smoothstep(.022,.071,r);
          float fair=padWeight*(1.-lock*.45)*(.46+.32*flexJ);
          // A deeply folded sleeve can turn the *shading* normal
          // backwards on a front-facing triangle. Bind the outside of
          // the fold to the elbow-pad normal before it reaches grazing.
          float flipped=(1.-smoothstep(-.52,.23,aligned))*padWeight;
          fair=mix(fair,.965,flipped);
          vNormal=normalize(mix(vNormal,guardN,fair)+vec3(0.,1.e-6,0.));
        #endif
      }
      // Sample ambient occlusion against the actual moving forearm and
      // cuff. Only the torso receives this shadow, never the casting sleeve.
      if(torsoWeight>.02){
        for(int j=0;j<2;j++){
          vec3 fromElbow=transformed-armAxes[j*2+1];
          vec3 axis=wristAxes[j]-armAxes[j*2+1];
          float t=clamp(dot(axis,fromElbow)/max(.001,dot(axis,axis)),0.,1.16);
          float d=length(fromElbow-t*axis);
          float cuff=1.-smoothstep(.102,.249,d);
          float armGap=length(transformed-mix(armAxes[2*j],armAxes[2*j+1],.54));
          float under=(1.-smoothstep(.113,.25,armGap))*(1.-smoothstep(1.235,1.39,levelJ));
          armShade=max(armShade,torsoWeight*(.39*cuff+.24*under));
        }
      }
      // The waistband spans both hips. A free vertex has one escape
      // direction in the pelvis frame, even when both thighs are under it.
      // Exit both swept pad capsules in that direction, without pushing the
      // cloth alternately through the opposite thigh on a crossover.
      vec3 hipLine=legAxes[0]-legAxes[2];
      float apronJ=torsoWeight*smoothstep(.03,.14,length(hipLine))*(1.-smoothstep(.946,1.139,levelJ));
      if(apronJ>.001){
        float keeperJ=sleeveGather.w;
        vec3 hipX=normalize(vec3(hipLine.x+.00001,0.,hipLine.z));
        vec3 hipZ=vec3(-hipX.z,0.,hipX.x);

        vec3 outward=sideJ*hipX+(clothPrint.y+.089)*hipZ;
        float frontHem=smoothstep(-.11,.09,clothPrint.y);
        float catchHem=0.;
        for(int i=0;i<4;i+=2){
          vec3 a=legAxes[i+1]-legAxes[i];
          vec3 p=transformed-legAxes[i];
          float t=clamp(dot(a.xz,p.xz)/max(.002,dot(a.xz,a.xz)),0.,.77);
          float gap=length(p.xz-t*a.xz);
          float crown=.115-.063*smoothstep(.026,.204,gap);
          float up=smoothstep(-.45,-.107,a.y)*smoothstep(.0,.32,t)*(1.-smoothstep(.096,.298,gap));
          float catchOne=up*clamp(t*a.y+crown-p.y,0.,.17);
          catchHem=max(catchHem,catchOne);
        }
        // A loaded panel slides over the kneecap and lifts the adjacent
        // cloth instead of pinning one half at the centre of the shirt.
        // The pad blocks the front panel during a butterfly. The rear
        // still falls freely. Push excess length out over the leg pads.
        float blockApron=apronJ*frontHem*keeperJ;
        float incoming=clamp(sleeveRate.z,-.5,.5);
        float arch=levelJ-.965-.57*sleeveGather.z+.049*abs(sideJ);
        float liftFold=exp(-420.*arch*arch);
        // The pad stops a falling skirt at the front. The surplus rolls
        // over it while the unpinned back falls behind the hips.
        float piled=clamp(16.*sleeveGather.z+.86*abs(incoming)+3.2*catchHem,0.,1.);
        float lipJ=arch-.054+.018*incoming;
        float returnFold=exp(-970.*lipJ*lipJ);
        float contactCloth=apronJ*frontHem*piled;
        float freeBack=apronJ*(1.-frontHem)*(1.-.56*loadJ);
        transformed.y-=freeBack*(.036+.018*ribJ);
        transformed.xz-=hipX.xz*sideJ*.105*freeBack;
        armShade+=.228*returnFold*contactCloth;
        #ifndef FLAT_SHADED
          float slopeJ=contactCloth*clamp(29.*arch*liftFold-25.*lipJ*returnFold,-.5,.5);
          vNormal=normalize(vNormal+normalMatrix*vec3(0.,slopeJ,0.)+vec3(0.,1.e-6,0.));
        #endif
        transformed.y+=frontHem*apronJ*.86*catchHem+blockApron*sleeveGather.z;
        transformed+=blockApron*hipZ*(.013+.014*liftFold+.019*incoming)
                     +contactCloth*hipZ*(.023*liftFold-.012*returnFold);
        vec3 escapeJ=normalize(outward+vec3(0.,.024+.096*frontHem+.49*catchHem,0.));
        // A strip of loose fabric spans both loaded pads. Project the
        // centre of this strip onto the ruled surface between the thighs,
        // so the stripe does not kink into the gap on a wide stride.
        vec3 mid=.5*(legAxes[0]+legAxes[2]);
        vec3 run=.5*(legAxes[1]+legAxes[3])-mid;
        float reach=clamp(dot(transformed-mid,run)/max(.002,dot(run,run)),0.,.72);
        vec3 width=mix(hipLine,legAxes[1]-legAxes[3],reach);
        float fill=.5+dot(transformed-mid-run*reach,width)/max(.007,dot(width,width));
        float taut=frontHem*smoothstep(.01,.27,min(fill,1.-fill));
        float pullOut=0.;
        for(int i=0;i<3;i++){
          float side=i==0?1.:i==1?0.:fill;
          if(i==2 && taut<.001)break;
          vec3 thigh=mix(legAxes[2],legAxes[0],side);
          vec3 axis=mix(legAxes[3],legAxes[1],side)-thigh;
          vec3 local=transformed-thigh;
          float inv=1./max(.002,dot(axis,axis));
          float t=clamp(inv*dot(axis,local),.0,.76);
          vec3 span=local-axis*t;
          vec3 liftDir=escapeJ-axis*(dot(axis,escapeJ)*inv);
          float radius=.157+.021*smoothstep(.065,.34,t)+keeperJ*.026;
          float d2=max(.17,dot(liftDir,liftDir));
          float h=dot(span,liftDir);
          float depth=radius*radius-dot(span,span);
          float move=(sqrt(max(0.,h*h+d2*depth))-h)/d2;
          float contact=smoothstep(-.014,.004,depth)*smoothstep(-.09,.076,t);
          float response=contact*clamp(move,0.,.172);
          if(i==2)response=mix(pullOut,response,.85*taut);
          pullOut=max(pullOut,response);
        }
        transformed+=escapeJ*apronJ*pullOut*(1.-.32*keeperJ);
        // A bent skater's lower back follows the padded seat. A pose with
        // both legs spread used to level the whole rear skirt with the
        // outermost thigh, leaving two large lobes under the number.
        vec3 seat=transformed-mid;
        float backSide=1.-smoothstep(-.088,.032,dot(seat,hipZ));
        float dropSeat=apronJ*backSide*(1.-keeperJ);
        float lateral=dot(seat,hipX);
        float depthSeat=dot(seat,hipZ);
        float excess=max(0.,abs(lateral)-.221-.11*length(hipLine));
        float tailDepth=max(0.,-depthSeat-.185);
        float splitLeg=smoothstep(.35,.76,length(legAxes[1]-legAxes[3]));
        transformed-=hipX*sign(lateral)*excess*dropSeat*(.54+.18*splitLeg);
        transformed+=hipZ*tailDepth*.60*dropSeat;
        transformed.y-=dropSeat*(.016+.012*splitLeg);
        #ifndef FLAT_SHADED
          vec3 seatN=normalize(normalMatrix*(hipX*lateral*.72-hipZ*.215)+vec3(0.,1.e-6,0.));
          vNormal=normalize(mix(vNormal,seatN,.38*dropSeat)+vec3(0.,1.e-6,0.));
        #endif
        // The folded binding turns beneath the lip. Give it depth even
        // at full stretch when it is projected onto the front of a thigh.
        transformed-=apronJ*_relief.w*(.018*escapeJ+vec3(0.,.007,0.));
      }
      // A goaltender wears one broad, padded chest unit. Bridge the two
      // shoulder sockets to the belt in the *posed* frame. Neither the
      // folded elbow nor a sliding thigh should drag a corner of the bib.
      if(sleeveGather.w>.5 && dot(hipLine,hipLine)>.002 && levelJ>.78){
        vec3 spanG=armAxes[0]-armAxes[2];
        vec3 yokeG=.5*(armAxes[0]+armAxes[2]);
        vec3 beltG=.5*(legAxes[0]+legAxes[2]);
        float tG=smoothstep(.86,1.42,levelJ);
        vec3 crossG=mix(hipLine,spanG,tG);
        vec3 sideG=normalize(vec3(crossG.x+.00001,0.,crossG.z));
        vec3 faceG=vec3(-sideG.z,0.,sideG.x);
        float frontG=smoothstep(.006,.152,clothPrint.y-.64*(levelJ-1.22));
        float bodyG=torsoWeight*frontG*(1.-smoothstep(.136,.232,abs(sideJ)));
        float bridgeG=bodyG*(1.-smoothstep(1.36,1.485,levelJ));
        float overG=clamp((levelJ-.92)/.505,0.,1.);
        vec3 lineG=mix(beltG,yokeG,overG);
        float depthG=.282-.056*overG-1.42*sideJ*sideJ;
        float sagG=1.-smoothstep(.815,.975,levelJ);
        float softG=.004*cos(31.*sideJ+19.*levelJ+impulseJ.y)+.002*loadJ;
        vec3 bibG=lineG+sideG*(sideJ*1.24)+faceG*(depthG+softG+.012*sagG);
        bibG.y+=mix(.017,-.014,overG)-.094*sagG+.012*pressJ;
        transformed=mix(transformed,bibG,.87*bridgeG);
        // The keeper's waistband runs around BOTH hip guards. A single
        // polar chart keeps neighbouring vertices in order across the
        // front instead of splitting at the nearer thigh. Lift the loaded
        // side as that knee comes up and let the loose rear hem hang.
        float skirtG=torsoWeight*(1.-smoothstep(.957,1.155,levelJ));
        if(skirtG>.001){
          vec3 hipG=normalize(vec3(hipLine.x+.00001,0.,hipLine.z));
          vec3 foreG=vec3(-hipG.z,0.,hipG.x);
          vec2 cutG=normalize(vec2((sideJ-.031)*.82,clothPrint.y+.085)+vec2(0.,.00001));
          float faceLoad=smoothstep(-.68,.22,cutG.y);
          float hipLoad=smoothstep(.22,.91,abs(cutG.x));
          float riseG=mix(legAxes[3].y-legAxes[2].y,legAxes[1].y-legAxes[0].y,smoothstep(-.55,.55,cutG.x));
          float bendG=smoothstep(-.419,-.195,riseG);
          float weltG=smoothstep(.802,.986,levelJ);
          float cuffG=1.-weltG;
          float rollG=.005*sin(10.*cutG.x+5.*cutG.y+impulseJ.y)+.004*loadJ;
          float widthG=.304+.032*cuffG+.016*hipLoad*bendG+rollG;
          float heightG=.84*(levelJ-.81)-.119+.012*weltG;
          heightG+=faceLoad*(.022+.03*hipLoad+.04*bendG+.33*sleeveGather.z);
          float depthHemG=.222+.041*faceLoad+.035*cuffG+.005*loadJ;
          vec3 skirtPos=beltG+hipG*(widthG*cutG.x)+foreG*(depthHemG*cutG.y+.034*faceLoad);
          skirtPos.y+=heightG+rollG+.011*cutG.x*fabricForces.z;
          float insetG=_relief.w;
          skirtPos-=insetG*(.012*(skirtPos-beltG)+vec3(0.,.004,0.));
          transformed=mix(transformed,skirtPos,.87*skirtG);
          #ifndef FLAT_SHADED
            vec3 foldN=hipG*cutG.x*.81+foreG*cutG.y+vec3(0.,.11+rollG*14.,0.);
            vNormal=normalize(mix(vNormal,normalMatrix*foldN,.76*skirtG));
          #endif
        }
        // Roll the upper corners into the shoulder cap instead of raising
        // a second peak where the sleeve and protector overlap.
        float capG=smoothstep(.056,.143,abs(sideJ))*(1.-smoothstep(.247,.357,abs(sideJ)))*
          smoothstep(1.324,1.475,levelJ)*(1.-.83*raiseJ);
        float roofG=yokeG.y+.155-.158*abs(sideJ);
        float bumpG=max(0.,transformed.y-roofG+.012);
        transformed.y-=capG*bumpG*bumpG/(bumpG+.028);
        // Keep the raglan course level across the sleeve attachment.
        // Fade the correction out before the elbow or a raised catch.
        float seamG=frontG*smoothstep(.082,.18,abs(sideJ))*
          (1.-smoothstep(.26,.344,abs(sideJ)))*smoothstep(1.30,1.372,levelJ)*
          (1.-smoothstep(1.456,1.541,levelJ))*(1.-.84*raiseJ);
        float seamY=yokeG.y+levelJ-1.433+.013*loadJ;
        transformed.y+=clamp(seamY-transformed.y,-.073,.04)*seamG*.79;
        #ifndef FLAT_SHADED
          vec3 shellG=normalize(faceG+sideG*sideJ*2.52+vec3(0.,-.23+.11*tG,0.));
          vNormal=normalize(mix(vNormal,normalMatrix*shellG,.83*bridgeG));
        #endif
      }
      // surface contact
    `);
    shader.fragmentShader='varying float valley, armShade;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      diffuseColor.rgb*=(1.-.35*valley)*(1.-armShade);
      // Only a glimpse through the turned hem is dark lining. A folded
      // sleeve reverses some triangles as it compresses against the pad,
      // but those are still the same dyed fabric under softer ambient light.
      if(!gl_FrontFacing){
        float lining=bodyPanel*(1.-smoothstep(.885,.975,patternPoint.y));
        diffuseColor.rgb*=mix(.66,.21,lining);
      }
      roughnessFactor=min(1.,roughnessFactor+.1*valley+.08*armShade);
    `);
    this.panels.install(shader);
  }
}
