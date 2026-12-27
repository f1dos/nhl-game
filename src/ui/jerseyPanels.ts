import * as THREE from 'three';
import {HemChain} from './hemChain';
import {boardEdge} from '../engine/rink';
import type {RigLike} from './skinnedRig';

const unit=(t:number)=>Math.max(0,Math.min(1,t));
export class JerseyPanels {
  readonly strain={value:new THREE.Vector4()};
  readonly plane={value:new THREE.Vector4(0,0,0,2)};
  readonly drape=new HemChain();
  readonly shoulder={value:Array.from({length:12},()=>new THREE.Vector4())};
  private inv=new THREE.Matrix4();
  private v=new THREE.Vector3();
  private ready=false;
  reset(){
    this.ready=false;
    this.drape.reset();
    this.strain.value.setScalar(0);
    this.plane.value.set(0,0,0,2);
    this.shoulder.value[0].w=0;
  }
  // Opposite underarm-to-hip diagonals. Measure after the arm IK so that
  // a torso turn alone doesn't lift the whole bottom stripe. Fast response
  // at the shoulder, slower take-up in the loose panel below the ribs.
  step(dt:number,arms:THREE.Vector3[],wrists:THREE.Vector3[],legs:THREE.Vector3[]){
    const s=this.strain.value;
    for(let i=0;i<2;i++){
      const n=2*i;
      const seam=this.v.lerpVectors(arms[n],arms[n+1],.46).lerp(wrists[i],.14);
      const tension=unit((seam.distanceTo(legs[2-n])-.464)*4.65);
      const pull=this.ready?THREE.MathUtils.damp(s.getComponent(i),tension,24,dt):tension;
      const drop=this.ready?THREE.MathUtils.damp(s.getComponent(i+2),pull,8,dt):pull;
      s.setComponent(i,pull);s.setComponent(i+2,drop);
    }
    this.ready=true;
  }
  // Use the final displayed pose, after player separation. Transform the
  // shoulder capsules and tangent of the rounded boards to shirt space.
  fit(mesh:THREE.SkinnedMesh,root:THREE.Vector3,other?:RigLike,next?:RigLike){
    const wall=boardEdge(root.x,root.z),plane=this.plane.value,[a]=this.shoulder.value;
    plane.set(0,0,0,2);a.w=0;
    if(!other&&!next&&wall.distance>1.2)return;
    mesh.updateWorldMatrix(true,false);
    const m=mesh.matrixWorld;
    const inv=this.inv.copy(m).invert(),scale=1/Math.max(.01,m.getMaxScaleOnAxis());
    if(wall.distance<1.2){
      const offset=wall.distance+root.x*wall.nx+root.z*wall.nz;
      plane.set(-wall.nx,0,-wall.nz,offset).applyMatrix4(inv.copy(m).transpose()).multiplyScalar(scale);
      inv.copy(m).invert();
    }
    let base=0;
    for(let i=0;i<2;i++){
      const rig=i===0?other:next;
      if(!rig?.contactJoint)continue;
      for(let j=0;j<3;j++){
        const a=this.shoulder.value[base],b=this.shoulder.value[base+1];
        if(!rig.contactJoint(j===0?'UpperArm.L':j===1?'Forearm.L':'Forearm.R',this.v))continue;
        this.v.applyMatrix4(inv);a.set(this.v.x,this.v.y,this.v.z,0);
        if(!rig.contactJoint(j===0?'UpperArm.R':j===1?'Hand.L':'Hand.R',this.v))continue;
        this.v.applyMatrix4(inv);b.set(this.v.x,this.v.y,this.v.z,0);
        a.w=(j===0?.169:.096)*scale;
        base+=2;
      }
    }
    if(base<12)this.shoulder.value[base].w=0;
  }
  install(shader:THREE.WebGLProgramParametersWithUniforms){
    shader.uniforms.diagonalPull=this.strain;
    shader.uniforms.rinkPlane=this.plane;
    shader.uniforms.padSegment=this.shoulder;
    shader.uniforms.hemRing=this.drape.hem;
    shader.uniforms.beltRing=this.drape.belt;
    shader.vertexShader='uniform vec4 diagonalPull,rinkPlane,padSegment[12],hemRing[8],beltRing[8]; varying vec3 seamRelief; varying vec4 gussetUV, jerseyPinch;\n'+shader.vertexShader
      .replace('// panel strain',panelStrain)
      .replace('// surface contact',contact);
    shader.fragmentShader='varying vec3 seamRelief; varying vec4 gussetUV, jerseyPinch;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+foldDetail);
  }
}

// Pattern coordinates are attached to the fabric rather than the camera.
// The root of each pleat follows an underarm. Two slack regions meet in
// a dart rather than forming continuous bands around the stomach.
const panelStrain=`
  float sidePull=mix(diagonalPull.y,diagonalPull.x,sideMix);
  float skirtPull=mix(diagonalPull.w,diagonalPull.z,sideMix);
  float diagonal=mix(skirtPull,sidePull,smoothstep(.86,1.30,levelJ));
  float fall=abs(sideJ)-.19;
  float reachArmJ=levelJ-1.228-fall*(.72+.38*diagonal)
      -.049*sidePull-.048*crossJ+.064*pressJ+sideJ*.23*fabricForces.z;
  float draped=torsoJ*(.50+.50*ribJ)*smoothstep(.85,1.01,levelJ);
  float easeJ=clamp(.24+.54*(1.-diagonal)+.29*pressJ+.27*abs(trailJ),.0,1.);
  float loadFold=exp(-186.*reachArmJ*reachArmJ)*(.3+.70*diagonal);
  float tuckLine=reachArmJ+.065+.047*fall;
  float dart=loadFold-.69*exp(-500.*tuckLine*tuckLine);
  float rollEdge=sideJ+.16*fabricForces.z*(levelJ-1.38)
      -signJ*(.134+.069*(levelJ-.95)+.045*skirtPull)+.042*clothPrint.y;
  float skirt=torsoJ*(1.-smoothstep(.93,1.29,levelJ));
  float flute=exp(-980.*rollEdge*rollEdge)-.55*exp(-1250.*pow(abs(rollEdge-.042*signJ),2.));
  float gussetGather=sleeveJ*(.26+.74*flexJ);
  float gussetLine=sleeveCut.w+.028*sleeveCut.x-.025*sleeveCut.z-.064*flexJ-.018*crossJ;
  float creased=exp(-700.*(gussetLine-.178)*(gussetLine-.178))
    -.75*exp(-1240.*(gussetLine-.225)*(gussetLine-.225));
  drapeJ+=.027*dart*draped+(.012+.025*flute)*skirt*easeJ
    +.019*gussetGather*creased+.009*sleeveJ;
  tiltJ+=vec3(-signJ*.78,1.,0.)*reachArmJ*loadFold*6.8*draped
    +vec3(19.*rollEdge*flute*skirt*easeJ,0.,0.);
  // Periodic quadratic B-spline along the sewn hem. No UV seam on the back.
  vec2 panelAxis=vec2(sideJ,clothPrint.y-.6*(levelJ-1.11));
  panelAxis/=max(.0001,length(panelAxis));
  float arcJ=atan(panelAxis.y,panelAxis.x+.00001)*1.273239545+8.5;
  int iHem=int(floor(arcJ));
  float fHem=fract(arcJ);
  vec4 clothEdge=hemRing[(iHem+7)%8]*(.5*(1.-fHem)*(1.-fHem))+
    hemRing[iHem%8]*(.5+fHem*(1.-fHem))+hemRing[(iHem+1)%8]*(.5*fHem*fHem);
  vec4 clothBelt=beltRing[(iHem+7)%8]*(.5*(1.-fHem)*(1.-fHem))+
    beltRing[iHem%8]*(.5+fHem*(1.-fHem))+beltRing[(iHem+1)%8]*(.5*fHem*fHem);
  float lowerPanel=smoothstep(.86,1.064,levelJ);
  float beltWeight=torsoJ*lowerPanel*(1.-smoothstep(1.065,1.25,levelJ));
  float slackHem=torsoJ*(1.-lowerPanel);
  vec2 hemSlipJ=slackHem*(clothEdge.x*panelAxis+clothEdge.z*vec2(-panelAxis.y,panelAxis.x));
  hemSlipJ+=beltWeight*(clothBelt.x*panelAxis+clothBelt.z*vec2(-panelAxis.y,panelAxis.x));
  float seamBias=levelJ-1.022+.43*abs(sideJ)-.15*clothPrint.y-.53*clothEdge.y-.30*clothBelt.y+.62*clothEdge.z-.41*clothBelt.z;
  float wrinkleJ=(exp(-720.*seamBias*seamBias)-.71*exp(-1090.*(seamBias-.054)*(seamBias-.054)));
  float returnJ=levelJ-1.09-.25*sideJ+.13*clothPrint.y+.51*clothEdge.z-.4*clothEdge.y;
  float bunchHem=torsoJ*mix(clothEdge.w,clothBelt.w,.72*lowerPanel)*(1.-smoothstep(1.11,1.24,levelJ));
  float beltFold=returnJ-.35*clothBelt.y-.52*clothBelt.z;
  float beltPleat=exp(-1340.*beltFold*beltFold);
  drapeJ+=.015*beltWeight*clothBelt.w*beltPleat;
  tiltJ+=vec3(-.25,1.,.13)*(40.2*beltWeight*clothBelt.w*beltFold*beltPleat);
  drapeJ+=.023*bunchHem*wrinkleJ;
  tiltJ+=vec3(.31*signJ,1.,-.1)*bunchHem*wrinkleJ*seamBias*27.;
  // The bias of a loaded panel rotates with the difference in shear
  // between the waist and the free edge. A short pleat forms on its
  // compressed side. Both normal and silhouette follow the same fold.
  float cutShear=clothEdge.z-clothBelt.z;
  float slackBand=smoothstep(.845,.95,levelJ)*(1.-smoothstep(1.13,1.31,levelJ));
  float cutEase=slackBand*torsoJ*(.28+.72*ribJ)*(.44+.56*clothBelt.w);
  float jamJ=clamp((clothEdge.y-clothBelt.y)*23.+.39*abs(cutShear)*26.,0.,1.);
  float fallLineJ=levelJ-1.071+.39*abs(sideJ)-.15*clothPrint.y-.73*clothBelt.y-.44*clothEdge.y
      +signJ*cutShear-.038*trailJ;
  float rollUpJ=fallLineJ-.049;
  float clothReturn=exp(-1060.*rollUpJ*rollUpJ);
  float clothValley=exp(-1520.*fallLineJ*fallLineJ);
  float clothPeak=cutEase*(.59+.69*jamJ);
  drapeJ+=clothPeak*(.024*clothReturn-.014*clothValley)+.008*canopyJ*(1.-pressJ);
  tiltJ+=vec3(.39*signJ,1.,-.15)*clothPeak*(51.*rollUpJ*clothReturn-42.6*fallLineJ*clothValley);
  seamRelief=vec3(fallLineJ,returnJ,clamp(bunchHem+.58*clothPeak,0.,1.));
  gussetUV=vec4(reachArmJ,rollEdge,tuckLine,gussetLine);
  jerseyPinch=vec4(draped,skirt*easeJ,gussetGather,0.);
`;
const contact=`
  float squeeze=0.;
  float outerJ=smoothstep(.86,1.23,levelJ);
  vec3 pushJ=vec3(0.);
  float nearestGap=.16;
  for(int pad=0;pad<12;pad+=2){
    vec4 anchor=padSegment[pad];
    if(anchor.w==0.)break;
    vec3 row=padSegment[pad+1].xyz-anchor.xyz;
    vec3 dir=transformed-anchor.xyz;
    dir-=row*clamp(dot(row,dir)/max(.0001,dot(row,row)),0.,1.);
    float gap=length(dir);
    float recess=gap-anchor.w;
    // Use the nearest surface only; never stack three indentations.
    if(recess<nearestGap){
      nearestGap=recess;
      pushJ=dir/max(.08,gap);
    }
  }
  squeeze=smoothstep(.0,.058,.056-nearestGap)*outerJ;
  float rim=exp(-1160.*(nearestGap-.069)*(nearestGap-.069))*outerJ;
  transformed+=pushJ*(.039*squeeze-.008*rim);
  float wallJ=dot(vec4(transformed,1.),rinkPlane);
  float crushWall=clamp(.013-wallJ,0.,.052);
  transformed+=rinkPlane.xyz*crushWall;
  jerseyPinch.w=max(squeeze,1.-smoothstep(.008,.066,wallJ));
`;
const foldDetail=`
  {
    vec4 creases=gussetUV;
    float first=creases.x+.010*sin(19.*patternPoint.x+7.*patternPoint.z);
    float second=creases.z+.012*sin(25.*patternPoint.x);
    float cord=creases.y;
    float sleeve=creases.w-.231;
    float dimple=exp(-4100.*second*second)*jerseyPinch.x+
      .75*exp(-5500.*cord*cord)*jerseyPinch.y+
      .64*exp(-4200.*sleeve*sleeve)*jerseyPinch.z;
    float ridge=exp(-2210.*first*first)*jerseyPinch.x+
      .76*exp(-2370.*(cord+.028)*(cord+.028))*jerseyPinch.y+
      exp(-3000.*(sleeve-.026)*(sleeve-.026))*jerseyPinch.z;
    // A longer bias fold above the crest and its shorter return on
    // the seam. Cut both off before the neckline and printed number.
    float foldY=patternPoint.y-1.31-.042*sin(14.*patternPoint.x+1.4*first)
       +.26*patternPoint.x-.54*first;
    float bias=bodyPanel*smoothstep(1.13,1.29,patternPoint.y)*
      (1.-smoothstep(1.36,1.45,patternPoint.y))*smoothstep(.038,.172,abs(patternPoint.x+.034));
    float gather=bias*exp(-1550.*foldY*foldY);
    float relief=.011*ridge-.011*dimple-.006*jerseyPinch.w-.012*gather;
    // Raised raglan binding and ventilated mesh around the cap. The
    // folded allowance runs from the collar into the sleeve (in metres).
    float biasX=abs(patternPoint.x+.034);
    float collarRun=patternPoint.y-1.534+.72*biasX+.105*patternPoint.z;
    float binding=bodyPanel*smoothstep(.082,.116,biasX)*(1.-smoothstep(.212,.268,biasX));
    float pixelSeam=clamp(fwidth(collarRun),.0004,.018);
    float bindingFade=binding*(1.-smoothstep(.006,.026,pixelSeam));
    float seamDash=.53+.47*sin(820.*(biasX+.24*patternPoint.z));
    float allowance=exp(-10600.*collarRun*collarRun);
    float seamRail=1.-smoothstep(.0008,.0018+pixelSeam,abs(abs(collarRun)-.0058));
    float seamDip=exp(-abs(collarRun)*435.);
    relief+=bindingFade*(.0028*allowance-.0011*seamDip+.001*seamRail);
    float shadeEdge=bindingFade*(.31*seamDip+.12*allowance-.33*seamRail*seamDash);
    float yokeZone=smoothstep(.004,.016,collarRun)*smoothstep(.09,.154,biasX);
    vec2 honeyUV=vec2(117.*(patternPoint.x+.42*patternPoint.z),135.*patternPoint.y);
    // At grazing angles a projected vent collapses into a stripe. Fade
    // sub-pixel or excessively sheared holes before evaluating the grid.
    vec2 weaveDx=dFdx(honeyUV),weaveDy=dFdy(honeyUV);
    float aspectJ=2.*abs(weaveDx.x*weaveDy.y-weaveDx.y*weaveDy.x)/
      max(.000001,dot(weaveDx,weaveDx)+dot(weaveDy,weaveDy));
    float holesAA=(1.-smoothstep(.20,.64,length(fwidth(honeyUV))))*smoothstep(.23,.71,aspectJ);
    honeyUV.x+=mod(floor(honeyUV.y),2.)*.5;
    float holes=yokeZone*holesAA*(1.-smoothstep(.095,.259,length(fract(honeyUV)-.5)));
    relief-=.00026*holes;
    float seamShadow=exp(-abs(collarRun+.025)*44.)*binding;
    diffuseColor.rgb*=1.-.19*seamShadow-.25*holes-.042*yokeZone-shadeEdge;
    // Radial compression folds on the outside of a bent elbow.
    float foldAxis=creases.w-.231+.025*sin(14.*patternPoint.z-2.8*patternPoint.x);
    float valleys=exp(-abs(foldAxis+.063)*74.)+.74*exp(-abs(foldAxis-.029)*86.);
    float flexShade=jerseyPinch.z*valleys;
    relief-=.0072*flexShade;
    diffuseColor.rgb*=1.-.29*flexShade;
    float diagonalSeam=seamRelief.x+.012*cos(patternPoint.x*24.+patternPoint.z*13.);
    float biasLine=seamRelief.y+.019*sin(21.*patternPoint.x);
    float gathersJ=exp(-4300.*diagonalSeam*diagonalSeam)+.69*exp(-3910.*biasLine*biasLine);
    relief+=seamRelief.z*(.011*gathersJ-.009*exp(-2240.*(biasLine+.045)*(biasLine+.045)));
    float underside=exp(-abs(diagonalSeam+.014)*124.);
    float returnEdge=exp(-abs(diagonalSeam-.045)*94.);
    diffuseColor.rgb*=1.-(.18*gathersJ+.19*underside-.112*returnEdge)*seamRelief.z;
    // Narrow drags follow the fabric trapped between the elbow pad
    // and the opponent rather than a static print in the albedo.
    float crushLine=creases.w+.34*patternPoint.z+.09*patternPoint.x;
    float crushBand=jerseyPinch.w*(1.-smoothstep(.004,.023,fwidth(crushLine)));
    float crunch=sin(93.*crushLine+1.24*sin(19.*patternPoint.x));
    relief+=crushBand*.0026*crunch;
    diffuseColor.rgb*=1.+crushBand*(.112*crunch-.018);
    vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
    vec3 tx=cross(sy,normal),ty=cross(normal,sx);
    float det=dot(sx,tx);
    vec3 grad=tx*dFdx(relief)+ty*dFdy(relief);
    vec3 foldSlope=sign(det)*grad/max(abs(det),1.e-10);
    normal=normalize(normal-foldSlope*min(1.,.49/max(.0001,length(foldSlope))));
    diffuseColor.rgb*=1.-.29*dimple-.285*jerseyPinch.w-.24*gather;
  }
`;
