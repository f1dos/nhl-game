import * as THREE from 'three';

// Four independent springs in shirt space. The hem carries velocity after
// the skater brakes, the side panels gather and release against the pads.
export class SweaterDynamics {
  uniform={value:new THREE.Vector4()};
  // Delayed motion of the tail, in the skater's heading space. Components
  // are cross-flow, fore/aft flow, lift from the slipstream and wave phase.
  wake={value:new THREE.Vector4()};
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
  tension={value:new THREE.Vector4()};
  // Posed endpoints in the sweater draw's local space.
  legs={value:[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]};
  arms={value:Array.from({length:4},()=>new THREE.Vector3())};
  wrists={value:[new THREE.Vector3(),new THREE.Vector3()]};
  // Elbow flexion and inward sweep, read from the final IK pose. Both
  // forearms compress their own sleeves, including when a hand is free.
  flex={value:new THREE.Vector4()};
  private flexTarget=new THREE.Vector4();
  // Independent floating pads. Forward reach lifts the edge over the
  // upper arm, while twisting the whole body leaves both offsets unchanged.
  yokes={value:[new THREE.Vector3(),new THREE.Vector3()]};
  private yokeTarget=[new THREE.Vector3(),new THREE.Vector3()];
  private across=new THREE.Vector3();
  private up=new THREE.Vector3();
  private forward=new THREE.Vector3();
  private upper=new THREE.Vector3();
  private lower=new THREE.Vector3();
  private inverse=new THREE.Matrix4();
  fitHem(mesh:THREE.SkinnedMesh,bones:Map<string,THREE.Object3D>){
    mesh.updateWorldMatrix(true,false);
    this.inverse.copy(mesh.matrixWorld).invert();
    const names=["Thigh.L","Shin.L","Thigh.R","Shin.R"];
    const sleeves=["UpperArm.L","Forearm.L","UpperArm.R","Forearm.R"];
    for(let i=0;i<4;i++){
      const joint=bones.get(names[i]);
      if(!joint)return;
      joint.getWorldPosition(this.legs.value[i]).applyMatrix4(this.inverse);
      const arm=bones.get(sleeves[i]);
      if(arm)arm.getWorldPosition(this.arms.value[i]).applyMatrix4(this.inverse);
      if(i<2)bones.get(i===0?"Hand.L":"Hand.R")?.getWorldPosition(this.wrists.value[i]).applyMatrix4(this.inverse);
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
  private speeds=[0,0,0,0];
  reset(){
    this.uniform.value.setScalar(0);this.tension.value.setScalar(0);this.speeds.fill(0);
    this.flex.value.setScalar(0);this.flexTarget.setScalar(0);
    for(let i=0;i<2;i++){this.yokes.value[i].setScalar(0);this.yokeTarget[i].setScalar(0)}
    this.lastV=undefined;this.flutter.fill(0);this.wake.value.setScalar(0);
  }
  step(dt:number,left:number,right:number,twist:number,drag:number){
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
  install(shader:THREE.WebGLProgramParametersWithUniforms){
    shader.uniforms.fabricForces=this.uniform;
    shader.uniforms.fabricWake=this.wake;
    shader.uniforms.sleeveTension=this.tension;
    shader.uniforms.legAxes=this.legs;
    shader.uniforms.armAxes=this.arms;
    shader.uniforms.sleeveFlex=this.flex;
    shader.uniforms.yokeTravel=this.yokes;
    shader.uniforms.wristAxes=this.wrists;
    shader.vertexShader='uniform vec4 fabricForces,sleeveTension,fabricWake,sleeveFlex; varying float valley;\n'+shader.vertexShader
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
      float ribJ=smoothstep(.058,.192,abs(sideJ));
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
                +.013*sin(19.*sideJ)-.033*loadJ-.045*raiseJ*ribJ;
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
      float ridgeJ=(levelJ-1.25)*54.-abs(sideJ)*32.+clothPrint.y*8.-raiseJ*1.35;
      float armpitJ=gussetJ*(.25+.41*raiseJ+.38*pressJ+.27*flexJ);
      float fanJ=(levelJ-abs(sideJ)*.63-.15*clothPrint.y-.027*raiseJ)*77.;
      float tuckJ=seamJ*(.22+.43*loadJ+.58*pressJ+.47*raiseJ);
      drapeJ+=.008*armpitJ*sin(ridgeJ)+.007*tuckJ*sin(fanJ)+.006*capJ*(1.-.84*pressJ);
      tiltJ-=vec3(-.156*signJ,.26,.061)*armpitJ*cos(ridgeJ)
        +vec3(-.206*signJ,.31,-.053)*tuckJ*cos(fanJ);

      // The short side of the sleeve buckles as the elbow closes. Motion
      // is keyed to the joint angle and the slant of the forearm, so it
      // settles when the skater holds a pose, even with the clock running.
      float elbowJ=sleeveJ*(1.-smoothstep(.035,.156,abs(sleeveCut.w-.281)));
      float crushJ=elbowJ*(.19+.81*flexJ)*(.75-.25*sleeveCut.z);
      float rollJ=(sleeveCut.w-.278+.024*crossJ+.018*sleeveCut.z)*89.
        +1.31*sleeveCut.x+1.1*pressJ;
      float ridgeRoll=sin(rollJ)+.36*sin(1.82*rollJ+.35);
      drapeJ+=crushJ*.009*ridgeRoll;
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
      drapeJ*=inversesqrt(1.+drapeJ*drapeJ*1120.);
      tiltJ-=objectNormal*dot(tiltJ,objectNormal);
      objectNormal=normalize(objectNormal+tiltJ*inversesqrt(1.+dot(tiltJ,tiltJ)*1.5));
      valley=clamp(.65*slackJ*pocketJ-.41*tuckJ*sin(fanJ)
        -.38*crushJ*ridgeRoll-.37*pinchJ*sin(curlJ)-.24*flyJ*tailJ,0.,1.);
    `)
    .replace('#include <morphtarget_vertex>',`
      #include <morphtarget_vertex>
      transformed+=normal*drapeJ;
      transformed.y+=hemJ*(.011*pullJ+.005*sin(hangJ)*loadJ);
      transformed.y+=seamJ*(.024*raiseJ-.011*pressJ);
      transformed.x+=signJ*(.014*raiseJ*seamJ-.011*pressJ*sleeveJ);
      transformed.y+=torsoJ*ribJ*(.016*loadJ+.008*hemJ*signJ*fabricForces.z);
      transformed.z+=hemJ*torsoJ*(.039*sideJ*fabricForces.z-.012*fabricForces.w);
      transformed.x+=.021*hemJ*torsoJ*fabricWake.x;
      transformed.y+=flyJ*(.009+.006*tailJ)+hemJ*torsoJ*(.010*signJ*fabricWake.x);
      transformed.z+=.015*hemJ*torsoJ*fabricWake.y-.003*flyJ;
      transformed.x+=hemJ*torsoJ*.009*fabricForces.z;
      transformed.y-=sleeveJ*.006*(1.-loadJ);
    `);
    shader.vertexShader="uniform vec3 legAxes[4],armAxes[4],wristAxes[2],yokeTravel[2]; varying float armShade;\n"+shader.vertexShader.replace("#include <skinning_vertex>",`
      #include <skinning_vertex>
      // Let the front edge ride up over the thigh pads in a deep crouch.
      // The trailing edge can hang lower, with the printed stripes intact.
      float freeSkirt=torsoWeight*(1.-smoothstep(.88,1.08,levelJ));
      // Gravity acts after skinning, along the ice normal regardless of
      // trunk pitch. Let a raised arm pick up its own side of the skirt.
      transformed.y-=sleeveJ*(.012-.007*raiseJ)*(1.-.6*pressJ);
      // In the posed frame the yoke follows the high shoulder while the
      // inner sleeve spans the distance to the pad, even above the head.
      vec3 travel=mix(yokeTravel[1],yokeTravel[0],sideMix);
      float coverJ=(capJ+.61*gussetJ)*smoothstep(.064,.168,abs(sideJ));
      transformed+=travel*coverJ*mix(.44,1.,torsoWeight)*(1.-.52*pressJ);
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
      float reachJ=max(raisedJ,.72*forwardJ)*smoothstep(.091,.186,abs(sideJ))*
        smoothstep(1.109,1.238,levelJ)*(1.-smoothstep(1.427,1.508,levelJ));
      if(reachJ>.001){
        int j=sideJ>0.?0:2;
        vec3 axis=armAxes[j+1]-armAxes[j];
        vec3 local=transformed-armAxes[j];
        float u=clamp(dot(axis,local)/max(.001,dot(axis,axis)),.0,.97);
        vec3 radial=local-u*axis;
        float r=length(radial);
        vec3 outward=radial/max(.0001,r);
        float support=reachJ*(1.-smoothstep(.54,.91,u))*(1.-smoothstep(.124,.185,r))*smoothstep(.01,.057,r);
        float padding=.114-.019*smoothstep(.13,.74,u)+.004*cos(ridgeJ)-.01*pressJ;
        // The fitted cap sits over the deltoid. At large elevation the
        // diagonal cloth panel goes taut between the chest and elbow.
        // Limit its outward ballooning without pulling the chest with it.
        float outer=reachJ*(1.-smoothstep(.19,.62,torsoWeight))*
          smoothstep(.015,.23,u)*(1.-smoothstep(.149,.212,r));
        transformed+=outward*(min(.036,max(0.,padding-r))*support
          -min(.029,max(0.,r-padding-.012))*outer);
        #ifndef FLAT_SHADED
          vec3 supported=normalize(normalMatrix*outward+vec3(0.,1e-6,0.));
          vNormal=normalize(mix(vNormal,supported,.61*support));
        #endif
      }
      // Linear skinning loses radius on a folded elbow. Stop each
      // sleeve on the nearer of its two moving guard segments. The
      // normal spring preserves a crease instead of cutting a sharp hole.
      if(elbowJ>.001 && flexJ>.01){
        int j=sideJ>0.?0:2;
        vec3 elbow=armAxes[j+1];
        vec3 p=transformed-elbow;
        vec3 a=armAxes[j]-elbow;
        vec3 b=wristAxes[j/2]-elbow;
        float da=clamp(dot(a,p)/max(.001,dot(a,a)),0.,1.);
        float db=clamp(dot(b,p)/max(.001,dot(b,b)),0.,1.);
        vec3 rA=p-a*da,rB=p-b*db;
        vec3 radial=mix(rA,rB,smoothstep(-.0014,.0014,dot(rA,rA)-dot(rB,rB)));
        float r=length(radial);
        float fill=elbowJ*flexJ*smoothstep(.016,.049,r)*(1.-smoothstep(.073,.094,r));
        transformed+=radial*(min(.022,max(0.,.082-r))*fill/max(.02,r));
        #ifndef FLAT_SHADED
          // At full flexion the interpolated normals of the two bones can
          // nearly cancel. Light the outside of the pad as one rounded cap
          // and leave a narrow crease where the two inner folds meet.
          vec3 guardN=normalize(normalMatrix*radial+vec3(0.,1e-6,0.));
          float fair=elbowJ*smoothstep(.031,.084,r)*
            smoothstep(-.38,.22,dot(vNormal,guardN))*(.36+.32*flexJ);
          vNormal=normalize(mix(vNormal,guardN,fair));
        #endif
      }
      // Sample ambient occlusion against the actual moving forearm and
      // cuff. Only the torso receives this shadow, never the casting sleeve.
      armShade=0.;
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
      // When one knee is up (post seal or deep lateral crossover), the
      // front hem folds over the top of that thigh. A radial push alone
      // can push the edge through the underside and leave it trapped.
      float apronJ=torsoWeight*(1.-smoothstep(.936,1.197,levelJ));
      if(apronJ>.001){
        int j=sideJ>0.?0:2;
        vec3 axis=legAxes[j+1]-legAxes[j];
        vec3 local=transformed-legAxes[j];
        float kneeUp=smoothstep(-.30,-.066,axis.y);
        float t=clamp(dot(axis.xz,local.xz)/max(.002,dot(axis.xz,axis.xz)),.0,.78);
        vec2 lateral=local.xz-t*axis.xz;
        float gap=length(lateral);
        float rise=smoothstep(.015,.245,t)*(1.-smoothstep(.117,.257,gap));
        float crown=.124-.083*smoothstep(.043,.16,gap);
        float catchUp=clamp(t*axis.y+crown-local.y,.0,.184);
        float load=apronJ*rise*kneeUp*smoothstep(.003,.084,abs(sideJ));
        transformed.y+=load*(.67*catchUp+.013);
        transformed.xz-=axis.xz*(.071*load);
        // Under a steep fold the inside welt rolls back against the pad,
        // closing the view through to the gap behind the raised thigh.
        transformed.y-=.046*load*_relief.w;
        transformed.xz-=axis.xz*(.108*load*_relief.w);
      }
      if(freeSkirt>.001){
        for(int i=0;i<4;i+=2){
          vec3 axis=legAxes[i+1]-legAxes[i];
          vec3 local=transformed-legAxes[i];
          float t=clamp(dot(axis,local)/max(.001,dot(axis,axis)),.0,.74);
          vec3 span=local-axis*t;
          float lift=smoothstep(-.43,-.11,axis.y)*smoothstep(.02,.24,local.z);
          float radius=.161+.015*smoothstep(.04,.31,t);
          float sink=max(0.,radius-length(span));
          // Never push a hem point down through a raised thigh.
          vec3 escapeJ=span+vec3(0.,.043+.123*lift,.024);
          escapeJ.y=max(escapeJ.y,.013*lift);
          vec3 dir=escapeJ/max(.001,length(escapeJ));
          transformed+=freeSkirt*min(sink,.087)*dir;
          transformed.y+=freeSkirt*lift*.023*(1.-smoothstep(.135,.335,length(span)));
        }
      }
    `);
    shader.fragmentShader='varying float valley, armShade;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      diffuseColor.rgb*=(1.-.23*valley)*(1.-armShade);
      roughnessFactor=min(1.,roughnessFactor+.1*valley);
    `);
  }
}
