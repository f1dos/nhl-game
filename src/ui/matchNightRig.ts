import {registerCloth,registerShell} from "./kitInstances";
import { familyName } from "../engine/familyName";
import {skipEmptyBones} from "./rigSkinning";
import {deferBoneEuler} from "./poseMath";
import {PadResponse} from "./padResponse";
import {leadershipPatch,makeBands,patternFor,roadScript} from "./uniformPattern";
import {bladeReach} from "./stickSample";
import {BladeApproach, braceHandle, carryPocket, clearGrip, endGrip, releasePocket, seatGuide, slideStation, fitHandle, handleSpan, HandExchange, liveDrawGrip, settleBlade, sweepBearing, sweepPickup, wrapElbow, setHandleLane} from "./handLeverage";
import {shotGrip,strikeFit,tapeOffset,tapeYaw} from "./strikeMotion";
import {drawStance} from "./dotStance";
import {LanePosture} from "./lanePosture";
import {Sightline,UnitPosture,ReceiveLoad} from "./unitPosture";
import {CreasePose} from "./creaseMotion";
import {helmetCut} from "./helmetProfiles";
import {HelmetFlow} from "./helmetFlow";
import {attachHelmetFittings} from "./helmetHardware";
import {SkaterPosture} from "./skaterPosture";
import {flight,glideBeat,goalStyle,goalGesture} from "./goalGlide";
import {celebrationLane,clearLane,type LaneBody} from "./stickLane";
import {ReleaseFootwork,receiveGive} from "./releaseFootwork";
import {PalmSeat} from "./palmSeat";
import {EdgeRecovery} from "./edgeRecovery";
import {PoseBlend} from "./poseBlend";
import {EdgeBalance} from "./edgeBalance";
import {SkatingEdges,SkatingStroke} from "./skatingEdges";
import {battleBase, checkResponse, ContactGuard, PadFriction, padShift, type ContactBase} from "./contactStance";
import {SweaterDynamics} from "./sweaterDynamics";
import {fitEquipment} from "./equipmentFit";
import {releaseGloves} from "./fightGloves";
import {makeCuff,WristFit,WristMotion} from "./gloveFit";
import {gauntletStitch,positionUnderCuff,catcherFinish} from "./gauntletFit";
import {MotionLayer,loadMotionLibrary,type MotionBank} from "./motionLibrary";
import {EquipmentFinish,knitSurface,hardSurface,type FinishMaps} from "./equipmentFinish";
import {loadHeadSurfaces, PlayerHead, type HeadSurfaces} from "./playerHead";
import { localMarks, clubTexture } from "../engine/worldMarks";
import clubCrests from "../assets/scoreboard-crests.json";
import {WRIST_LOAD,WRIST_RELEASE,WRIST_END} from "../engine/wristShot";
import {paintMask} from "./maskPaint";
import {PadSlide,readFlight,saveMotion,type KeeperFlight,type SaveMotion} from "./goalieSave";
import {wallLatch} from "./scrumMotion";
import {freeStickArc} from "./stickClearance";
import {boardEdge,RINK} from "../engine/rink";
import {GOAL_HALF_WIDTH,GOAL_HEIGHT,POST_RADIUS} from "../engine/goalGeometry";

// The goalie GLB measures 2.075 m along the loaded boot, straightened
// leg, spine and mask. Bio scale is relative to a 73-inch player. Allow
// 11 cm in total for runners and shell, independent of stance or camera.
const KEEPER_SCALE=(73*.0254+.11)/2.075;
import faceData from "../assets/match-night/player-faces.json";
import { stableHash } from "../engine/potential";
import {staffHead,staffShirt} from "./staffHead";
import { PORTRAIT_COUNT, regenPortraitIndex } from "../engine/regenPortraitIndex";
import benchMotion from "../assets/match-night/bench-motion.json";
import * as THREE from "three";
import {fightBeat,ramp} from "../engine/afterWhistle";
import {TorsoBalance} from "./torsoBalance";
import {PoseHandoff} from "./poseHandoff";
import {ElbowRoom,transportBend} from "./elbowRoom";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import {
  HockeyRig,
  RigFactory,
  type RigActionKind,
  type RigIdentity,
  type RigInput,
  type RigState,
  type TeamKit,
} from "./hockeyRig";
import { shareSkinFrame, cacheModelQueries, cachePoseTransforms, jointOrigin, jointLocal, lowestContact, runnerCentre } from "./poseMath";
import { SkinnedBounds } from "./skinnedBounds";
import type { RigLike } from "./skinnedRig";

const urls = {
  skater: new URL("../assets/match-night/skater.glb", import.meta.url).href,
  goalie: new URL("../assets/match-night/goalie.glb", import.meta.url).href,
  official: new URL("../assets/match-night/official.glb", import.meta.url).href,
  coach: new URL("../assets/match-night/coach.glb", import.meta.url).href,
};
type RigSource=ReturnType<HockeyRig["skeletonSource"]>;
type PoseOffset=(name:string,x:number,y:number,z:number)=>void;
type Role = keyof typeof urls;
/** Dye the continuous panels in bind space so a colour boundary can cross a
 * triangle. The original interlock normal map keeps its own fabric UVs. */
function markSweaterPanels(mesh:THREE.SkinnedMesh){
  const geometry=mesh.geometry;
  if(geometry.hasAttribute("torsoWeight"))return;
  const {skinIndex,skinWeight}=geometry.attributes;
  const torso=mesh.skeleton.bones.map(b=>/^(Spine|Pelvis|Chest)$/.test(b.userData.name??b.name));
  const weights=new Float32Array(skinIndex.count);
  for(let i=0;i<weights.length;i++){
    for(let j=0;j<4;j++){
      if(torso[skinIndex.getComponent(i,j)])weights[i]+=skinWeight.getComponent(i,j);
    }
  }
  geometry.setAttribute("torsoWeight",new THREE.BufferAttribute(weights,1));
}
function jerseyPanels(material:THREE.MeshStandardMaterial,kit:TeamKit,finish:{value:number},bands:THREE.Texture,maps:FinishMaps,crest?:THREE.Texture,keeper=false) {
  const pattern=patternFor(kit);
  material.color.set(0xffffff);
  material.roughness=.91;
  material.normalScale.set(.195,.195);
  // The skirt flares over both thigh pads. From ice level its underside
  // must occlude the rink. SweaterDynamics shades the reverse as lining.
  material.side=THREE.DoubleSide;
  material.shadowSide=THREE.BackSide;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      knitFinish:finish,
      sweaterDyes:{value:bands},
      clubYoke:{value:new THREE.Color(pattern.yoke)},
      clubEdge:{value:new THREE.Color(pattern.piping)},
      shoulderSlope:{value:pattern.shoulder},
      roadYoke:{value:kit.abbr==="NYR" && pattern.road?1:0},
      keeperScript:{value:keeper && pattern.word?1:0},
    });
    shader.vertexShader="attribute vec4 _relief; varying float sewnAO;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nsewnAO=mix(1.,_relief.x,.43);");
    shader.fragmentShader="varying float sewnAO;\n"+shader.fragmentShader.replace("#include <lights_fragment_end>",`
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse*=sewnAO;
      reflectedLight.directDiffuse*=mix(1.,sewnAO,.65);
      reflectedLight.indirectSpecular*=sewnAO;
      // The brushed nap brightens on grazing folds, not at the centre.
      float nap=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      float armhole=(1.-smoothstep(.045,.15,abs(patternPoint.y-1.304)))*
        (1.-smoothstep(.033,.13,abs(abs(patternPoint.x+.035)-.20)));
      vec3 fiberNormal=inverseTransformDirection(normal,viewMatrix);
      float topLight=smoothstep(-.35,.72,fiberNormal.y);
      vec3 weaveShade=mix(vec3(.68,.75,.86),vec3(1.07,1.035,1.),topLight);
      reflectedLight.indirectDiffuse*=mix(vec3(1.),weaveShade,knitFinish);
      reflectedLight.indirectDiffuse+=nap*knitFinish*sewnAO*(1.-.88*armhole)*(.014+.24*diffuseColor.rgb)*(.37+.85*topLight);
    `);
    shader.vertexShader="attribute vec4 sleeveCut; varying vec4 cut; attribute vec2 clothPrint; attribute float torsoWeight; varying float bodyPanel; varying vec3 patternPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\npatternPoint=position; patternPoint.xz=clothPrint; patternPoint.y=uv.y*.2; bodyPanel=torsoWeight; cut=sleeveCut;");
    // Shoulder volume is recovered once, inside SweaterDynamics, in the
    // frame of the posed pad. A second expansion after the arm solve
    // pulls apart the underarm seam as soon as the elbow rises.
    shader.fragmentShader="varying vec4 cut; varying float bodyPanel; varying vec3 patternPoint;uniform vec3 clubEdge,clubYoke;uniform sampler2D sweaterDyes;uniform float shoulderSlope,roadYoke,keeperScript;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      // Old vertex tints included tight shadows around both deltoids.
      // Preserve weave contrast without baking the previous fit into it.
        diffuseColor.rgb=mix(vec3(.96),diffuseColor.rgb,.455);
      float lateral=abs(patternPoint.x+.03);
      float hem=patternPoint.y-.82;
      float sleeve=1.-smoothstep(.12,.76,bodyPanel);
      // Do not interpolate two stripe coordinates across the armhole.
      // The waist and cuff occupy independent pieces of the sewing pattern.
      float band=cut.w-.096;
      if(bodyPanel>.5)band=hem;
      // The rear saddle rises above the name tape and meets the sleeve
      // at the same seam as the front. Avoid crossing lettering with piping.
      float rear=1.-smoothstep(-.05,.05,patternPoint.z-.66*(patternPoint.y-1.22));
      float shoulderRoll=rear*(1.-smoothstep(.143,.24,lateral));
      float yokeLine=patternPoint.y+shoulderSlope*(lateral-.105)*(1.-shoulderRoll)-1.438-.052*shoulderRoll;
      float bandAA=clamp(fwidth(band),.00065,.016);
      float shoulderAA=clamp(fwidth(yokeLine),.001,.012);
      // Filter along the actual seam. Sampling between the two chart rows
      // would smear sleeve colours onto the body at broadcast distances.
      vec2 uvBand=vec2(bodyPanel>.5 ? hem : cut.w,bodyPanel>.5 ? .25 : .75);
      uvBand.x/=.768;
      vec2 halfStep=vec2(bandAA*.47,0.);
      vec3 dye=texture2D(sweaterDyes,uvBand).rgb;
      dye=.5*dye+.25*(texture2D(sweaterDyes,uvBand-halfStep).rgb+texture2D(sweaterDyes,uvBand+halfStep).rgb);
      // The road yoke has a white / red / white insert above a
      // blue lower rail. All courses use the same curved seam.
      if(roadYoke>.5){
        float rail=yokeLine+.033;
        float a=smoothstep(-shoulderAA,shoulderAA,rail);
        float b=smoothstep(.014-shoulderAA,.014+shoulderAA,rail);
        float c=smoothstep(.022-shoulderAA,.022+shoulderAA,rail);
        float d=smoothstep(.033-shoulderAA,.033+shoulderAA,rail);
        float e=smoothstep(.041-shoulderAA,.041+shoulderAA,rail);
        vec3 insert=mix(vec3(.92),clubEdge,c-d);
        dye=mix(dye,mix(clubYoke,insert,b-e),a);
      }else{
        dye=mix(dye,clubEdge,smoothstep(-.008-shoulderAA,-.008+shoulderAA,yokeLine));
        dye=mix(dye,clubYoke,smoothstep(-shoulderAA,shoulderAA,yokeLine));
      }
      diffuseColor.rgb*=dye;
    `);
    shader.fragmentShader="uniform float knitFinish;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=dye;",`
      if(knitFinish>0.){
        vec2 cloth=vec2(patternPoint.x+patternPoint.z*.54,patternPoint.y);
        // One pattern outline drives the team colour, binding and the
        // raised welt. Snap each twin row to this curve, so a moving
        // shoulder cannot expose a second seam across the club crest.
        float trimAA=clamp(fwidth(yokeLine),.00055,.009);
        float threadFade=1.-smoothstep(.0016,.0065,trimAA);
        float topThread=.58+.42*cos(688.*(patternPoint.x+.27*patternPoint.z));
        float twillLine=sin(756.*cloth.x+375.*yokeLine);
        float panel=smoothstep(-trimAA,trimAA,yokeLine);
        float lace=1.-smoothstep(.0011,.003+trimAA,abs(yokeLine));
        float darts=1.-smoothstep(.00052,.0012+trimAA*.52,abs(abs(yokeLine)-.0058));
        float hemStitch=1.-smoothstep(.0008,.0026+min(.003,fwidth(band)),abs(band-.022));
        float stitch=.5+.5*cos(500.*cloth.x);
        // A fine honeycomb interlock that disappears below one pixel.
        // Lock the courses to the pattern, not the changing world axes.
        vec2 yarn=cloth*vec2(1448.,1118.);
        float loop=cos(yarn.x+.48*sin(yarn.y))*cos(yarn.y);
        float knit=loop*(1.-smoothstep(.95,3.8,length(fwidth(yarn))));
        float fold=sin(46.*cloth.y+3.*sin(13.*cloth.x)+cloth.x*19.);
        float belly=1.-smoothstep(.85,1.31,patternPoint.y);
        float sternum=abs(patternPoint.x+.04);
        float neckShadow=(1.-smoothstep(.055,.185,sternum))*smoothstep(1.37,1.53,patternPoint.y);
        float underarm=smoothstep(.13,.21,sternum)*(1.-smoothstep(.20,.29,sternum))*
          (1.-smoothstep(.03,.16,abs(patternPoint.y-1.24)));
        // A radial pad seam joins the yoke to the fitted upper sleeve;
        // it stops at the armpit, well short of the cuff numbers.
        float joinJ=sternum-.185+.47*(1.404-patternPoint.y);
        float lockJ=smoothstep(1.285,1.422,patternPoint.y);
        float seam=lockJ*(1.-smoothstep(.001,.0035+trimAA,abs(joinJ)));
        dye*=1.+knitFinish*(panel*(.078*twillLine*threadFade-.061)-.32*lace+
          .36*threadFade*darts*topThread+.036*panel*topThread*threadFade);
        dye*=1.+knitFinish*(.152*knit+.03*fold*(.18+.82*belly)-.3*neckShadow-.152*underarm);
        float cuffEdge=abs(band-.016);
        float piping=1.-smoothstep(.0012,.0045+fwidth(cuffEdge)*.45,cuffEdge);
        float sleevePanel=sleeve*(1.-smoothstep(.001,.0035+fwidth(cut.y),abs(cut.y-.104)));
        dye*=1.-knitFinish*(seam*(.14+.075*stitch)+hemStitch*.15+piping*.19+sleevePanel*.15);
        dye+=clubEdge*knitFinish*.09*piping;
        // Breathable gusset with double-needle binding. Both rows of
        // stitching and the vent pattern disappear below pixel size.
        float gusset=sternum-.166-.025*sin((patternPoint.y-.87)*7.);
        float tape=abs(abs(gusset)-.005);
        float taper=1.-smoothstep(1.19,1.35,patternPoint.y);
        float meshZone=taper*bodyPanel*smoothstep(-.012,.013,gusset);
        float stitchAA=1.-smoothstep(.002,.007,fwidth(gusset));
        float thread=(1.-smoothstep(.0006,.002,tape))*stitchAA*taper*bodyPanel;
        float vent=sin(480.*cloth.y)*sin(485.*(cloth.x+.3*cloth.y));
        dye*=1.-knitFinish*(meshZone*(.128+.13*stitchAA*vent)+thread*(.22+.13*stitch));
        float padEdge=abs(cut.y-.266);
        dye*=1.-knitFinish*.115*sleeve*(1.-smoothstep(.003,.012,padEdge));
        float welt=1.-smoothstep(.0012,.005,abs(band-.013));
        dye*=1.-knitFinish*.22*welt;
        // Two pairs of laces pass through the placket. Fade the brass
        // eyelets and thread shadow together when the camera pulls back.
        if(patternPoint.z>.23 && bodyPanel>.9){
          vec2 pq=vec2(patternPoint.x+.041,patternPoint.y-1.468);
          float aa=clamp(bandAA,.0008,.006);
          float facing=abs(pq.x)-.031-pq.y*.11;
          float top=smoothstep(-.039,-.033,pq.y)*(1.-smoothstep(.056,.076,pq.y));
          float strip=top*(1.-smoothstep(-aa,aa,facing));
          float thread=1.-smoothstep(.0006,.0011+aa,abs(facing+.005));
          float opening=1.-smoothstep(.001,.0035+aa,abs(pq.x)-.09*pq.y);
          float row=abs(pq.y-.002)-.012;
          float across=pq.x*.47+.001*sin(145.*pq.x);
          float crosses=abs(row+across);
          float under=abs(row-across);
          float cords=1.-smoothstep(.0014,.00255+aa,min(crosses,under));
          float hole=length(vec2(abs(pq.x)-.019,abs(row)-.009));
          float eyelet=1.-smoothstep(.0029,.004+aa,hole);
          float lip=1.-smoothstep(.0005,.0013+aa,abs(hole-.004));
          float knot=strip*(1.-smoothstep(.018,.021,abs(pq.x)));
          dye*=1.-min(.92,.10+.29*thread+.49*opening+.77*eyelet)*strip;
          dye+=vec3(.17)*strip*lip*threadFade;
          dye*=1.-.39*knot*(1.-smoothstep(.002,.006+aa,min(crosses,under)));
          float shade=1.-smoothstep(.001,.003+aa,crosses);
          dye=mix(dye,vec3(.51+.31*shade-.15*knit),knot*cords);
        }
      }
      diffuseColor.rgb*=dye;`);
    if(maps.interlock)knitSurface(shader,maps.interlock);
    shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      if(knitFinish>0.){
        float u=patternPoint.x+patternPoint.z*.54;
        float waist=1.-smoothstep(.88,1.30,patternPoint.y);
        float seam=yokeLine;
        // Short diagonal compression wrinkles below the sleeve seam.
        // Derive fine normals from the deformed cloth so they bend with it.
        float sleeveV=cut.w-.281;
        float angleV=patternPoint.z+.63*patternPoint.x;
        float elbowEase=(1.-bodyPanel)*(1.-smoothstep(.025,.176,abs(sleeveV)));
        float corrugation=sleeveV*119.+cut.z*1.6+cut.x*2.35+.79*sin(33.*angleV+14.*sleeveV);
        float shoulder=abs(patternPoint.x+.037);
        float fan=(1.-smoothstep(.02,.135,abs(patternPoint.y-1.278)))*
          smoothstep(.07,.17,shoulder)*(1.-smoothstep(.175,.275,shoulder));
        float dragLine=(patternPoint.y-.38*shoulder)*94.+sin(u*28.);
        float quilt=abs(shoulder-.19+.41*(patternPoint.y-1.32));
        float crownSeam=bodyPanel*smoothstep(1.25,1.38,patternPoint.y)*exp(-quilt*215.);
        float clothHeight=knitFinish*(.00185*crownSeam+.0041*elbowEase*(sin(corrugation)+.33*sin(corrugation*1.82))
          +.0031*fan*(sin(dragLine)+.41*sin(dragLine*1.68))
          +.0019*(.18+.82*waist)*sin(46.*patternPoint.y+3.*sin(13.*u)+19.*u)
          +.00095*exp(-abs(band-.132)*260.)
          +.0017*exp(-abs(seam)*164.));
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 rx=cross(sy,normal),ry=cross(normal,sx);
        float det=dot(sx,rx);
        // Avoid specular flashes from grazing triangles in the folded armpit.
        vec3 clothSlope=sign(det)*(dFdx(clothHeight)*rx+dFdy(clothHeight)*ry)/max(abs(det),1e-8);
        normal=normalize(normal-clothSlope*min(1.,.48/max(length(clothSlope),.001)));
      }`);
    if(crest){
      shader.uniforms.clubCrest={value:crest};
      shader.vertexShader="attribute vec2 crestArc; varying vec2 badgePoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nbadgePoint=crestArc;");
      shader.fragmentShader="uniform sampler2D clubCrest; varying vec2 badgePoint;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=dye;",`
        diffuseColor.rgb*=dye;
        vec2 crestUV=.5+badgePoint*vec2(readDirection,1.);
        // Use the keeper's broad front pattern rather than projecting a
        // small circular crest across the bend in the protector.
        if(keeperScript>.5){
          float x=patternPoint.x+.035;
          crestUV=.5+vec2(x*readDirection/.319,(patternPoint.y-1.208-.024*x)/.397);
        }
        if(bodyPanel>.5 && patternPoint.z>.025+.68*(patternPoint.y-1.22) && all(greaterThan(crestUV,vec2(0.))) && all(lessThan(crestUV,vec2(1.)))){
          vec4 badge=texture2D(clubCrest,crestUV);
          float thread=(1.-smoothstep(.004,.019,length(fwidth(crestUV))))*sin(crestUV.x*503.+crestUV.y*232.);
          float embroidery=abs(dFdx(badge.a))+abs(dFdy(badge.a));
          float border=texture2D(clubCrest,crestUV+vec2(.004,.006)).a;
          float bevel=texture2D(clubCrest,crestUV-vec2(.004,.006)).a;
          diffuseColor.rgb*=1.-.61*border*(1.-badge.a);
          vec3 badgeDye=badge.rgb*(1.+.13*thread+.32*(1.-border)-.27*(1.-bevel))+vec3(.054)*min(1.,embroidery);
          diffuseColor.rgb=mix(diffuseColor.rgb,badgeDye,badge.a*.98);
        }`);
    }
  };
}
// Straight, clipped tackle-twill panels. The same artwork is unwrapped onto
// either sleeve, so no extra text mesh can pass through a moving shoulder.
const sweaterDigits=[
  "M11 0 H53 L64 11 V85 L53 96 H11 L0 85 V11 Z M20 17 L17 20 V76 L20 79 H44 L47 76 V20 L44 17 Z",
  "M12 14 L30 0 H44 V80 H58 V96 H10 V80 H26 V22 L12 30 Z",
  "M0 11 L11 0 H53 L64 11 V42 L17 72 V79 H64 V96 H0 V64 L47 34 V20 L44 17 H20 L17 20 V30 H0 Z",
  "M0 11 L11 0 H53 L64 11 V39 L55 48 L64 57 V85 L53 96 H11 L0 85 V66 H17 V76 L20 79 H44 L47 76 V60 L43 56 H23 V40 H43 L47 36 V20 L44 17 H20 L17 20 V30 H0 Z",
  "M0 52 L34 0 H55 V54 H65 V70 H55 V96 H37 V70 H0 Z M17 54 H37 V23 Z",
  "M0 0 H64 V17 H17 V35 H53 L64 46 V85 L53 96 H11 L0 85 V67 H17 V76 L20 79 H44 L47 76 V55 L44 52 H0 Z",
  "M0 11 L11 0 H53 L64 11 V28 H47 V20 L44 17 H20 L17 20 V37 H53 L64 48 V85 L53 96 H11 L0 85 Z M17 53 V76 L20 79 H44 L47 76 V56 L44 53 Z",
  "M0 0 H64 V17 L29 96 H9 L44 17 H17 V29 H0 Z",
  "M11 0 H53 L64 11 V39 L55 48 L64 57 V85 L53 96 H11 L0 85 V57 L9 48 L0 39 V11 Z M17 20 V36 L21 40 H43 L47 36 V20 L44 17 H20 Z M17 60 V76 L20 79 H44 L47 76 V60 L43 56 H21 Z",
  "M0 11 L11 0 H53 L64 11 V85 L53 96 H11 L0 85 V68 H17 V76 L20 79 H44 L47 76 V59 H11 L0 48 Z M17 20 V40 L20 43 H47 V20 L44 17 H20 Z"
];
function sewNumber(ctx:CanvasRenderingContext2D,value:string,border?:string){
  if(typeof Path2D==="undefined" || !/^\d{1,2}$/.test(value)){
    ctx.font="bold 158px Arial";ctx.lineWidth=7;
    ctx.strokeText(value,128,144,194);ctx.fillText(value,128,144,194);
    return;
  }
  ctx.save();
  ctx.translate(128,144);ctx.scale(1.29,1.31);
  ctx.translate(-32-39*(value.length-1),-48);
  for(const digit of value){
    const outline=new Path2D(sweaterDigits[Number(digit)]);
    ctx.lineJoin="miter";
    if(border){
      ctx.save();ctx.lineWidth=9;ctx.strokeStyle=border;ctx.stroke(outline);ctx.restore();
    }
    ctx.lineWidth=5.1;
    ctx.stroke(outline);ctx.fill(outline,"evenodd");
    ctx.save();ctx.globalAlpha=.54;ctx.lineWidth=.9;
    ctx.setLineDash([1.45,.81]);ctx.stroke(outline);ctx.restore();
    ctx.translate(78,0);
  }
  ctx.restore();
}
function uniformTexture(kit: TeamKit, kind: string) {
  if(kind==="Bands" || kind==="Sock")return makeBands(kit,kind==="Sock");
  const size = 256,
    rgba = new Uint8Array(size * 4);
  const body = new THREE.Color(kit.jersey),
    trim = new THREE.Color(kit.trim);
  const dark = new THREE.Color(kit.pants).lerp(
    new THREE.Color("#132334"),
    0.45,
  );
  const chalk = new THREE.Color("#e8ece9");
  for (let row = 0; row < size; row++) {
    // glTF converts the Blender vertical fabric coordinate to top-down UVs.
    const h = 1 - row / (size - 1);
    const color =
      kind === "Official stripes"
        ? Math.floor(h * 28) % 2
          ? dark
          : chalk
        : h > 0.79 || h < 0.04
            ? dark
            : h < 0.077 || (h > 0.128 && h < 0.14)
              ? trim
              : body;
    rgba.set([color.r * 255, color.g * 255, color.b * 255, 255], row * 4);
  }
  const texture = new THREE.DataTexture(rgba, 1, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
const shotClips: Partial<Record<RigActionKind, string>> = {
  wrist: "Wrist",
  shot: "Wrist",
  snap: "Wrist",
  slap: "One-timer",
  pass: "Wrist",
  fall: "Brace",
  block: "Brace",
  celebrate: "Celebrate",
  draw: "Draw",
  "tie-up": "Contest",
  receive: "Contest",
  poke: "Contest",
  deke: "Contest",
  protest: "Rise at goal",
  "stick-tap": "Draw",
};

const soleContacts=new WeakMap<THREE.BufferGeometry,Map<number,THREE.Vector3[]>>();
const gearContacts=new WeakMap<THREE.BufferGeometry,Map<number,THREE.Vector3[]>>();
const paddleContacts=new WeakMap<THREE.BufferGeometry,THREE.Vector3[]>();
// UV seams split identical positions into distinct vertex objects. Keep
// one exact support per position, including every curved pad edge.
function keeperContacts(mesh:THREE.SkinnedMesh,joint:number,paddle:boolean){
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes;
  const bind=mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix);
  const seen=new Set<string>(),points:THREE.Vector3[]=[];
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==joint || (paddle?position.getY(i)>=.067:skinWeight.getX(i)<=.98))continue;
    const key=position.getX(i)+"/"+position.getY(i)+"/"+position.getZ(i);
    if(seen.has(key))continue;
    seen.add(key);
    points.push(new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(bind));
  }
  return points;
}
const contactMorphs=new WeakMap<THREE.BufferGeometry,Map<string,number>>();
type BladeProfile={ forehand:number; sections:THREE.Vector3[][]; sole:THREE.Vector3[] };
const bladeProfiles=new WeakMap<THREE.BufferGeometry,BladeProfile>();
function bladeProfile(mesh:THREE.SkinnedMesh,heel:number,toe:number,joint:number){
  const geo=mesh.geometry,cached=bladeProfiles.get(geo);
  if(cached)return cached;
  const p=geo.attributes.position;
  const vertices=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i));
  const shape=vertices.filter(v=>v.x>.70 && v.y<.13);
  const toBone=mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix);
  const axis=vertices[toe].clone().sub(vertices[heel]);
  const span=axis.length();axis.normalize();
  const sections=Array.from({length:45},(_,i)=>{
    const cut=vertices[heel].dot(axis)+span*(.12+.02*i),edges:THREE.Vector3[]=[];
    const index=geo.index!;
    for(let j=0;j<index.count;j+=3){
      const tri=[0,1,2].map(k=>vertices[index.getX(j+k)]);
      if(tri.some(v=>v.x<.70 || v.y>.13))continue;
      const hits:THREE.Vector3[]=[];
      for(let k=0;k<3;k++){
        const a=tri[k],b=tri[(k+1)%3],da=a.dot(axis)-cut,db=b.dot(axis)-cut;
        if((da<0)!==(db<0))hits.push(a.clone().lerp(b,da/(da-db)).applyMatrix4(toBone));
      }
      if(hits.length===2)edges.push(...hits);
    }
    return edges;
  });
  const supports=new Set<THREE.Vector3>();
  for(const x of [-1,-.5,0,.5,1])for(const z of [-1,-.5,0,.5,1]){
    const dir=new THREE.Vector3(x,-1,z);
    supports.add(shape.reduce((a,b)=>a.dot(dir)>b.dot(dir)?a:b));
  }
  // Record the playing face once in the authored pose. Re-evaluating it
  // against the skater's hips during a crossover switches sides mid-carry.
  const forehand=Math.sign(axis.x)||1; // The forehand pushes forward (+Z) in bind space.
  const result={forehand,sections,sole:[...supports].map(v=>v.clone().applyMatrix4(toBone))};
  bladeProfiles.set(geo,result);return result;
}
// The cloth at the waistband moves with the hips, not the stride. Both
// trouser legs were rigidly weighted up to the waist, punching through
// the stripes when a referee changed edge or stopped for an announcement.
function fitOfficialTrousers(mesh:THREE.SkinnedMesh){
  const pelvis=mesh.skeleton.bones.findIndex(b=>b.name==="Pelvis");
  if(pelvis<0)return;
  const g=mesh.geometry=mesh.geometry.clone();
  const {position,skinWeight,skinIndex}=g.attributes;
  for(let i=0;i<position.count;i++){
    const y=position.getY(i);
    const fit=THREE.MathUtils.smoothstep(y,.688,.928);
    if(!fit)continue;
    const x=position.getX(i), z=position.getZ(i);
    const thigh=skinIndex.getX(i);
    position.setXYZ(i,x*(1-.18*fit),y,-.09+(z+.09)*(1-.29*fit));
    skinIndex.setXYZW(i,thigh,pelvis,0,0);
    skinWeight.setXYZW(i,1-fit,fit,0,0);
  }
  g.computeVertexNormals();
}

// Bring the striped cuffs down over the forearms. Fit each arm in its
// own bind space: the official was authored holding the puck in one hand.
function fitOfficialSleeves(mesh:THREE.SkinnedMesh){
  const g=mesh.geometry=mesh.geometry.clone();
  const {position,skinIndex}=g.attributes;
  const cuff=new Float32Array(position.count),p=new THREE.Vector3();
  for(const side of ["L","R"]){
    const find=(name:string)=>mesh.skeleton.bones.findIndex(b=>b.name===name+side);
    const arm=find("Forearm"),hand=find("Hand");
    if(arm<0||hand<0)continue;
    const origin=(j:number)=>new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[j].clone().invert())
      .applyMatrix4(mesh.bindMatrix.clone().invert());
    const from=origin(arm),axis=origin(hand).sub(from),length=axis.length();
    axis.normalize();
    let end=0;
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===arm)
      end=Math.max(end,p.fromBufferAttribute(position,i).sub(from).dot(axis));
    if(end<=0)continue;
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===arm){
      const along=p.fromBufferAttribute(position,i).sub(from).dot(axis);
      const taper=THREE.MathUtils.smoothstep(along,end*.29,end);
      p.addScaledVector(axis,-along).multiplyScalar(1-.334*taper);
      p.add(from).addScaledVector(axis,along+taper*(length-.021-end));
      position.setXYZ(i,p.x,p.y,p.z);
      cuff[i]=taper;
    }
  }
  g.setAttribute("refCuff",new THREE.BufferAttribute(cuff,1));
  g.computeVertexNormals();
}

// The staff heads are rigid meshes. In the source the base of the
// neck is behind the yaw axis. Centre only the lower rings inside the
// shirt, retaining the original jaw, facial normals and UVs.
function seatStaffCollar(node:THREE.Mesh, material:THREE.Material){
  if(material.name.includes("Skin |")){
    const g=node.geometry, p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const blend=1-THREE.MathUtils.smoothstep(y,.035,.114);
      if(!blend)continue;
      p.setXYZ(i,x-(.014+.14*x)*blend,y-.015*blend,z+(.033-.115*z)*blend);
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
  const label:string=node.userData.name??node.name;
  if(label.startsWith("Shirt collar"))node.scale.set(1.04,.87,1.06);
  staffShirt(node,label);
  if(label.startsWith("Pocket welt"))node.position.z-=.016;
  if(label.startsWith("Video tablet")){
    node.scale.set(1.34,1,1.38);
    node.position.set(.079,.025,.052);
  }
}

// Batch only parts authored with the same shading and motion. Do this on the
// template so all lineup slots and bench players reuse the packed buffers.
async function batchMatchModel(model:GLTF,role:Role){
  const groups=new Map<THREE.Object3D,Map<string,THREE.Mesh[]>>();
  model.scene.traverse(node=>{
    if(!(node instanceof THREE.Mesh) || !node.parent || Array.isArray(node.material))return;
    const mat=node.material as THREE.MeshStandardMaterial;
    if(role==="official" && node instanceof THREE.SkinnedMesh && mat.name==="Official | twill trousers")fitOfficialTrousers(node);
    if(role==="official" && node instanceof THREE.SkinnedMesh && mat.name==="official Official stripes")fitOfficialSleeves(node);
    const cloth=node instanceof THREE.SkinnedMesh && mat.name.startsWith(role+" Cloth ");
    if(role==="coach")seatStaffCollar(node,mat);
    // GLTFLoader replaces spaces in node.name with underscores. Use
    // the authored name so the jacket, cuffs and collar actually batch.
    const rigid=role==="coach" && !node.children.length &&
      /^(Finger|Thumb|Palm|Breast pocket|Pocket welt|Horn jacket button|Notched lapel|Trouser leg|Derby|Shirt collar|Shirt placket|Collar point)/.test(node.userData.name??node.name);
    if(!cloth && !rigid)return;
    let byMaterial=groups.get(node.parent);
    if(!byMaterial)groups.set(node.parent,byMaterial=new Map());
    const key=cloth ? "club cloth" : mat.uuid;
    let siblings=byMaterial.get(key);
    if(!siblings)byMaterial.set(key,siblings=[]);
    siblings.push(node);
  });
  for(const groupsByMaterial of groups.values())for(const parts of groupsByMaterial.values()){
    if(parts.length<2)continue;
    const first=parts[0], skin=first instanceof THREE.SkinnedMesh;
    if(skin && parts.some(p=>!(p instanceof THREE.SkinnedMesh) || p.skeleton!==first.skeleton ||
      !p.bindMatrix.equals(first.bindMatrix) || !p.matrix.equals(first.matrix)))continue;
    if(!skin)for(const part of parts)part.updateMatrix();
    const geometries=parts.map(p=>skin ? p.geometry : p.geometry.clone().applyMatrix4(p.matrix));
    // GLTFLoader supplies (0,0) for missing UVs. Preserve those values
    // when an untextured lapel shares a draw with its pocket welt.
    if(!skin && geometries.some(g=>g.attributes.uv)){
      for(const g of geometries)if(!g.attributes.uv)
        g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    }
    const merged=mergeGeometries(geometries);
    if(!merged)continue;
    first.geometry=merged;
    if(!skin){first.position.set(0,0,0);first.quaternion.identity();first.scale.setScalar(1);first.updateMatrix();}
    for(const p of parts.slice(1))p.removeFromParent();
  }
  if(role==="skater" || role==="goalie")model.scene.traverse(obj=>{
    if(obj instanceof THREE.SkinnedMesh)fitEquipment(obj,role==="goalie",true);
  });
  await prepareKit(model.scene);
  return model;
}

export class MatchNightFactory {
  readonly knitFinish={value:1};
  private readonly equipment=new EquipmentFinish();
  private readonly moves=loadMotionLibrary();
  private readonly drivers = new RigFactory();
  private readonly loader = new GLTFLoader();
  private readonly palettes = new Map<string, Map<THREE.Material, THREE.Material>>();
  whenLoaded(onAsset?:(finished:number,total:number)=>void){
    const assets=[...this.models.values(),this.heads,this.equipment.ready,...this.equipment.byClub.values(),this.moves];
    let finished=0;
    return Promise.allSettled(assets.map(asset=>Promise.resolve(asset).finally(()=>{
      if(!this.disposed)onAsset?.(++finished,assets.length);
    })));
  }
  private readonly models = new Map<Role, Promise<GLTF>>();
  private readonly uniforms = new Map<string, THREE.Texture>();
  private readonly names = new Map<TeamKit,Map<string,THREE.CanvasTexture>>();
  private faces?: THREE.Texture;
  private heads?: Promise<HeadSurfaces | undefined>;
  private crests=new Map<string,THREE.Texture>();
  private disposed = false;
  private player(driver: HockeyRig, kit: TeamKit, role: Role) {
    let model = this.models.get(role);
    if (!model) {
      model = this.loader.loadAsync(urls[role]).then(g=>batchMatchModel(g,role));
      this.models.set(role, model);
    }
    const fabric = (kind: string) => {
      const key = [kit.abbr,kit.away,kit.jersey, kit.trim, kit.pants, kit.socks, kit.accent,kind].join("/");
      let tex = this.uniforms.get(key);
      if (!tex) {
        tex = uniformTexture(kit, kind);
        this.uniforms.set(key, tex);
      }
      return tex;
    };
    const key = [role, kit.abbr, kit.jersey, kit.trim, kit.pants, kit.socks, kit.helmet].join("/");
    let palette = this.palettes.get(key);
    if (!palette) this.palettes.set(key, palette = new Map());
    if (!this.faces) {
      this.faces=new THREE.TextureLoader().load(new URL("../assets/match-night/player-faces.webp",import.meta.url).href);
      this.faces.colorSpace=THREE.SRGBColorSpace;
      this.faces.flipY=false;
    }
    const mark=kit.abbr && (clubCrests[kit.abbr as keyof typeof clubCrests]??localMarks[kit.abbr]);
    const crestKey=mark && kit.abbr+"/"+kit.away;
    if(mark && crestKey && !this.crests.has(crestKey)){
      // Scoreboard crests have only a viewBox. Give WebGL a concrete raster
      // of fixed size on first upload, including on offline file:// builds.
      const canvas=document.createElement("canvas");
      const size=512;
      canvas.width=canvas.height=size;
      const tex=new THREE.CanvasTexture(canvas);
      tex.colorSpace=THREE.SRGBColorSpace;
      this.crests.set(crestKey,tex);
      const print=patternFor(kit);
      if(kit.abbr==="NYR" && print.road && typeof Path2D!=="undefined"){
        roadScript(canvas.getContext("2d")!,print.yoke,print.piping);
        tex.needsUpdate=true;
      }else if(print.word){
        const ctx=canvas.getContext("2d")!;
        const step=382/(print.word.length-1);
        ctx.font="900 "+Math.round(step*1.52)+"px Arial";
        ctx.lineJoin="round";ctx.textAlign="center";ctx.textBaseline="middle";
        // Separate upright tackle-twill letters, staggered across the bib.
        [...print.word].forEach((letter,i)=>{
          const x=65+step*i,y=92+step*i*.86;
          ctx.save();ctx.translate(x,y);ctx.transform(1,0,-.14,1,0,0);
          ctx.lineWidth=15;ctx.strokeStyle=print.outline;ctx.strokeText(letter,0,0,step*1.12);
          ctx.lineWidth=6;ctx.strokeStyle="#f5f6f7";ctx.strokeText(letter,0,0,step*1.12);
          ctx.fillStyle=print.ink;ctx.fillText(letter,0,0,step*1.12);ctx.restore();
        });
        tex.needsUpdate=true;
      }else if(localMarks[kit.abbr!]){
        void clubTexture(kit.abbr!).then(img=>{
          if(this.disposed||!img)return;
          const factor=size/Math.max(1,img.naturalWidth,img.naturalHeight);
          const w=img.naturalWidth*factor,h=img.naturalHeight*factor;
          canvas.getContext("2d")?.drawImage(img,(size-w)/2,(size-h)/2,w,h);
          tex.needsUpdate=true;
        });
      }else{
        // The scoreboard uses the light leaf and bolt for dark backgrounds.
        // A white road sweater needs the inverse embroidery at source resolution.
        let svg=atob(mark.slice(mark.indexOf(",")+1)).replace("<svg ",`<svg width='${size}' height='${size}' `);
        if(kit.away && kit.abbr==="TOR")svg=svg.replace(/#fff\b|#00205b\b/gi,value=>value.length===4?"#00205b":"#fff");
        if(kit.away && kit.abbr==="TBL")svg=svg.replace(/#fff\b/gi,"#05256c");
        const image=new Image();
        image.onload=()=>{
          if(this.disposed)return;
          canvas.getContext("2d")?.drawImage(image,0,0,size,size);
          tex.needsUpdate=true;
        };
        image.src=svg?"data:image/svg+xml;base64,"+btoa(svg):mark;
      }
    }
    if ((role==="skater" || role==="goalie" || role==="official" || role==="coach") && !this.heads)
      this.heads=loadHeadSurfaces().catch(error=>{console.error(error);return undefined;});
    const surfaces=role==="goalie"?this.equipment.forGoalie(kit.abbr):this.equipment.ready;
    let names=this.names.get(kit);
    if(!names)this.names.set(kit,names=new Map());
    return new MatchNightPlayer(driver, role, kit, model, fabric, palette,this.knitFinish,surfaces,this.moves,names,this.faces,crestKey ? this.crests.get(crestKey) : undefined,this.heads);
  }
  skater(kit: TeamKit) {
    return this.player(this.drivers.skater(kit), kit, "skater");
  }
  goalie(kit: TeamKit) {
    return this.player(this.drivers.goalie(kit), kit, "goalie");
  }
  official(role: "referee" | "linesman") {
    const kit = {
      jersey: "#fff",
      trim: role === "referee" ? "#f70" : "#111",
      socks: "#111",
      pants: "#111",
      helmet: "#111",
    };
    return this.player(this.drivers.official(role), kit, "official");
  }
  coach(color: string, suit = "#1d2633") {
    return this.player(
      this.drivers.coach(color, suit),
      { jersey: suit, trim: color, socks: suit, pants: suit, helmet: suit },
      "coach",
    );
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.equipment.dispose();
    this.faces?.dispose();this.crests.forEach(t=>t.dispose());
    this.drivers.dispose();
    this.palettes.forEach(palette => palette.forEach(material => material.dispose()));
    this.uniforms.forEach((texture) => texture.dispose());
    this.names.forEach(team=>team.forEach(texture=>texture.dispose()));
    this.names.clear();
    for (const model of this.models.values())
      void model.then(
        (g) => {
          g.scene.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            obj.geometry.dispose();
            for (const mat of ([] as THREE.Material[]).concat(obj.material))
              mat.dispose();
          });
        },
        () => {},
      );
  }
}

import {ProjectedKit,prepareKit} from "./projectedKit";
class MatchNightPlayer implements RigLike {
  private projected=new ProjectedKit();
  projectKit(density:number){this.projected.update(density);this.head?.project(density)}
  readonly root: THREE.Group;
  private visual?: THREE.Object3D;
  private iceShadows?: "low"|"medium"|"high";
  private readyLoad=0;
  private clothMeshes:THREE.SkinnedMesh[]=[];
  private paddedJoints:{mesh:THREE.SkinnedMesh;index:number;joint:THREE.Object3D;upper:THREE.Vector3;lower:THREE.Vector3}[]=[];
  private readonly padAxis=new THREE.Vector3();
  private hemDrag=0;
  private hemTurn=0;
  setIceShadows(quality:"low"|"medium"|"high") {
    this.iceShadows=quality;
    this.visual?.traverse(node=>{
      if(!(node instanceof THREE.Mesh))return;
      const materials=Array.isArray(node.material)?node.material:[node.material];
      const opaque=materials.some(m=>!m.transparent && !m.name.endsWith("Roster lettering"));
      node.castShadow=opaque && (quality==="high" || quality==="medium" &&
        materials.some(m=>/Equipment|Cloth|Jersey/.test(m.name)));
      node.receiveShadow=quality!=="low" && opaque;
    });
  }
  private mixer?: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private skeletons = new Set<THREE.Skeleton>();
  private readonly blend=new PoseBlend();
  private active?: THREE.AnimationAction;

  private readonly bounds = new SkinnedBounds();
  private jointMatrix = new THREE.Matrix4();
  private heel=0;
  private toe=0;
  private wristAge=WRIST_END;
  private gripAction?:ReturnType<typeof shotGrip>;
  private wristAim=0;
  private trackedWrist=false;
  private bladeRoll=0;
  private bladeAnchors:{bone:THREE.Bone;local:THREE.Vector3;weight:number}[][]=[];
  private bladeSample=new THREE.Vector3();
  private bladeToe=new THREE.Vector3();
  private profile?:BladeProfile;
  private lipA=new THREE.Vector3();
  private lipB=new THREE.Vector3();
  private bones=new Map<string,THREE.Object3D>();
  private previousRotations=new Map<THREE.Object3D,THREE.Quaternion>();
  private readonly restPose:{bone:THREE.Object3D;position:THREE.Vector3;rotation:THREE.Quaternion}[]=[];
  private readonly padResponse=new PadResponse();
  padLoad(x:number,z:number,pressure:number){
    if(this.currentState==="play" && this.role==="skater")this.padResponse.touch(x,z,pressure);
  }
  private scapulaRest=new Map<THREE.Object3D,THREE.Vector3>();
  private shoulderRise=[0,0];
  private stickStroke=0;
  private shufflePhase=0;
  private creaseSet=0;
  private rotationSlots=new Map<THREE.Object3D,THREE.Quaternion>();
  private saveRotation(bone:THREE.Object3D){
    if(this.previousRotations.has(bone))return;
    let slot=this.rotationSlots.get(bone);
    if(!slot){slot=new THREE.Quaternion();this.rotationSlots.set(bone,slot);}
    this.previousRotations.set(bone,slot.copy(bone.quaternion));
  }
  private pelvisRest?: THREE.Vector3;
  private edgeLean = 0;
  private readonly palmSeat=new PalmSeat();
  private readonly recovery=new EdgeRecovery();
  private readonly edges=new SkatingEdges();
  private readonly moves=new MotionLayer();
  private readonly stroke=new SkatingStroke();
  private readonly edgeBalance=new EdgeBalance();
  private readonly releaseSteps=new ReleaseFootwork();
  private readonly skateRest=new Map<THREE.Object3D,THREE.Quaternion>();
  private readonly edgeTransform=new THREE.Matrix4();
  private previousSpeed = 0;
  private plantedLoad = 0;
  private goaliePush = 0;
  private seamDrive=0;
  private rushSet=0;
  private maskTrack=0;
  private gazeTurn = 0;
  private sightline=new Sightline();
  private previousYaw = 0;
  private glide = 0;
  private readonly posture=new SkaterPosture();
  private motionTime=0;
  private shieldLean=0;
  private reactionAge=0;
  private reactionState="";
  private outsideStickYaw?:number;
  private reactionTime=0;
  private brace=0;
  private leadShoulder=0;
  private clothLoad=[0,0];
  private sweater=new SweaterDynamics();
  private gripRetreat=new THREE.Vector2();
  private previousTop?:THREE.Vector3;
  private readonly shinOffset=new THREE.Vector3();
  private lastDrag?:THREE.Vector3;
  private lastSlide=0;
  private freeArm=0;
  private readonly handExchange=new HandExchange();
  private openStrideTime=0;
  private palmSpacing?:number;
  private workingSpan=.37;
  private armLinks:{bone:THREE.Object3D; offset:THREE.Vector3}[]=[];
  private palmStart?:number;
  private seatedSpan?:number;
  private pokeTime=0;
  private contactTuck=0;
  private padApproach=0;
  private openAfterHit=0;
  private readonly guard=new ContactGuard();
  private readonly friction=new PadFriction();
  private escapeSide=0;
  private elbowPlanes={L:new THREE.Vector3(),R:new THREE.Vector3()};
  private elbowAxes={L:new THREE.Vector3(),R:new THREE.Vector3()};
  private axisStart={L:new THREE.Vector3(),R:new THREE.Vector3()};
  private bendStart={L:new THREE.Vector3(),R:new THREE.Vector3()};
  private edgeCross=0;
  private boxWeight=0;
  private boardWeight=0;
  refitStrike?:()=>void;
  private stickRank=4;
  private shaftLoad=0;
  private shaftPulse=0;
  private guardPressure=new THREE.Vector3();
  private yieldingHand=new THREE.Vector3();
  protectGrip(pressure:THREE.Vector3){
    if(!this.visual)return;
    const start=this.visual.worldToLocal(this.root.position.clone());
    this.guardPressure.copy(this.visual.worldToLocal(this.root.position.clone().add(pressure))).sub(start);
  }
  stickPriority(){return this.stickRank}

  // The blade and knob share a bind frame; rotate the rigid tool from the
  // top wrist, then close the lower arm to a point on the moving shaft.
  // Localising both rays first handles left and right shooters identically.
  yieldStick(origin:THREE.Vector3,heel:THREE.Vector3,goal:THREE.Vector3,lift:number,shift?:THREE.Vector3){
    const visual=this.visual,top=this.bones.get("Hand.R"),lower=this.bones.get("Hand.L");
    const slider=this.bones.get("StickSlide"),knob=this.bones.get("StickKnob");
    if(!visual || !top?.parent || !slider || slider.parent!==top || !lower?.parent)return;
    const pivot=visual.worldToLocal(origin.clone());
    const from=visual.worldToLocal(heel.clone()).sub(pivot).normalize();
    const to=visual.worldToLocal(goal.clone()).sub(pivot).normalize();
    const arc=new THREE.Quaternion().setFromUnitVectors(from,to);
    const turn=this.modelRotation(top).premultiply(arc);
    const next=shift ? visual.worldToLocal(origin.clone().add(shift)) : pivot.clone();
    const pole=jointOrigin(visual,top.parent);
    // After a stick clash, the original lower-hand station may no
    // longer be reachable. Share the correction across BOTH shoulders
    // before rotating the wrists. Do not lower the heel through the ice.
    if(this.freeArm<.055 && this.gripOffset && top.parent.parent && lower.parent.parent){
      const near=jointOrigin(visual,top.parent.parent),far=jointOrigin(visual,lower.parent.parent);
      const fore=jointOrigin(visual,lower.parent);
      const arm=near.distanceTo(pole)+pole.distanceTo(pivot);
      const reach=.938*(far.distanceTo(fore)+fore.distanceTo(jointOrigin(visual,lower)));
      const offset=this.gripOffset.clone().applyQuaternion(slider.quaternion).applyQuaternion(turn);
      const span=THREE.MathUtils.clamp(this.seatedSpan??this.palmSpacing??.311,.228,.44);
      const y=next.y;
      seatGuide(next,next.clone().addScaledVector(to,1.39),near,far,.37*arm,.935*arm,reach,offset,span,1,y);
      next.y=y;
      // The collision solve runs after the ordinary grip. Preserve space
      // for the cage when an opponent presses the top glove back in.
      const face=this.bones.get("Head");
      if(face){
        const chin=jointOrigin(visual,face);
        const dx=next.x-chin.x,dz=next.z-chin.z;
        const safe=.218*.218-(next.y-chin.y)**2;
        if(safe>0 && dx*dx+dz*dz<safe){
          const room=Math.sqrt(safe)-Math.hypot(dx,dz);
          const outward=new THREE.Vector3(dx,0,dz);
          if(outward.lengthSq()<.0001)outward.set(near.z-far.z,0,far.x-near.x);
          next.addScaledVector(outward.normalize(),Math.min(.068,room));
        }
      }
    }
    if(next.distanceToSquared(pivot)>1e-7){
      this.reachArm("R",next,pole,to);
      pivot.copy(jointOrigin(visual,top));
    }
    this.saveRotation(top);this.saveRotation(slider);
    top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn));
    const grip=this.wristLinks.find(w=>w.hand===top);
    if(grip)this.wristFit.apply(top,grip.axis,grip.inverse,slider,0,grip.handle,grip.motion);
    if(knob){
      this.saveRotation(knob);
      knob.quaternion.copy(slider.quaternion);
      knob.position.copy(slider.position);
    }
    this.rigidEquipment();
    const force=Math.min(1,Math.hypot(arc.y*11,lift*8));
    this.shaftPulse=force;
    if(this.freeArm<.055 && this.gripOffset && this.gripRotation){
      const offset=this.gripOffset.clone().applyQuaternion(slider.quaternion);
      const socket=visual.worldToLocal(top.localToWorld(offset));
      const span=this.seatedSpan??this.palmSpacing??.311;
      // Cushion the clash by sliding the lower glove a little towards
      // the knob. Use its actual reach sphere to avoid opening the palm.
      const palm=jointOrigin(visual,lower);
      const elbow=jointOrigin(visual,lower.parent);
      const upper=this.bones.get("UpperArm.L");
      const target=socket.addScaledVector(to,Math.max(.209,span-.024*this.shaftLoad)-socket.clone().sub(pivot).dot(to));
      if(upper){
        const shoulder=jointOrigin(visual,upper);
        const reach=.938*(elbow.distanceTo(palm)+elbow.distanceTo(shoulder));
        const arm=target.clone().sub(shoulder);
        const parallel=arm.dot(to);
        const room=Math.sqrt(Math.max(0,reach*reach-arm.lengthSq()+parallel*parallel));
        // A check can make the near end *or* the far end unreachable.
        // Do not trap the bottom glove on the wrong side of the reach arc.
        const station=target.clone().sub(pivot).dot(to);
        const delta=THREE.MathUtils.clamp(0,-parallel-room,-parallel+room);
        target.addScaledVector(to,THREE.MathUtils.clamp(delta,.208-station,.50-station));
      }
      this.reachArm("L",target,elbow,to);
      this.saveRotation(lower);
      lower.quaternion.copy(this.modelRotation(lower.parent).invert().multiply(this.modelRotation(slider)).multiply(this.gripRotation));
      const link=this.wristLinks.find(w=>w.hand===lower);
      if(link){
        this.transportForearm(link);
        this.wristFit.apply(lower,link.axis,link.inverse,undefined,0,link.handle,link.motion);
      }
      if(this.clothMeshes.length)this.sweater.fitHem(this.clothMeshes[0],this.bones,visual);
    }
  }
  private thirdLoad=0;
  private denyExit=0;
  private thirdSide=0;
  private thirdDrive=0;
  private thirdTurn=0;
  private thirdTuck=0;
  private digSet=0;
  private digSwipe=0;
  private digTurn=0;
  private recoverSweep=0;
  private padAngle=0;
  private braceRoll=0;
  private closeGap?:number;
  private wristLoad=0;
  private wristCross=0;
  private wallReach=new THREE.Vector2();
  private wallBrace=0;
  private wallTurn=0;
  private clearGripHistory(){
    this.moves.reset();
    this.stroke.release.reset();
    for(const link of this.wristLinks){link.motion.reset();link.roll=0;}
    this.padResponse.reset();
    this.posture.reset();
    this.upperGrip=undefined;
    this.lanePosture.reset();
    this.unitPosture.reset();this.receiveLoad.reset();
    this.postArc=0;
    this.slotPose.reset();
    this.gripBearing=undefined;
    this.gripTurnRate=0;
    this.shaftRoll=undefined;
    this.gripRetreat.set(0,0);
    this.previousTop=undefined;
    this.shinOffset.set(0,0,0);
    this.lastDrag=undefined;
    this.dragActive=false;
    this.lastSlide=0;
    this.bladeApproach.reset();
    this.lastEnd=undefined;this.carryReach=0;
    this.lastButt=undefined;this.gatherHandle=0;this.carryInset=0;
    this.releaseRay=undefined;this.pickupBlend=0;
    this.freeArm=0;
    this.handExchange.reset();
    this.carryTurn=0;
    this.openStrideTime=0;
    this.palmSpacing=this.palmStart=this.seatedSpan=undefined;
    this.shaftPulse=this.shaftLoad=0;
    this.guardPressure.setScalar(0);this.yieldingHand.setScalar(0);
    this.pokeTime=this.contactTuck=this.escapeSide=this.padApproach=this.openAfterHit=0;
    this.guard.reset();
    this.elbowAxes.L.set(0,0,0);this.elbowAxes.R.set(0,0,0);
    this.axisStart.L.set(0,0,0);this.axisStart.R.set(0,0,0);
    this.elbowPlanes.L.set(0,0,0);this.elbowPlanes.R.set(0,0,0);
    this.bendStart.L.set(0,0,0);this.bendStart.R.set(0,0,0);
    this.edgeCross=this.boxWeight=this.boardWeight=0;
    this.wallReach.set(0,0);
    this.wallBrace=this.wallTurn=0;
    this.denyExit=this.thirdLoad=this.thirdSide=this.thirdDrive=this.thirdTurn=this.thirdTuck=0;
    this.digSet=this.digSwipe=this.digTurn=this.wristLoad=this.wristCross=0;
    this.recoverSweep=this.padAngle=this.braceRoll=0;
    this.closeGap=undefined;
  }
  private press=0;
  private shove=0;
  private legDrive=0;
  private padCrush=0;
  private shoulderRoll=0;
  private armFollow=0;
  private releaseStep=0;
  private recoil=0;
  private hipSide=0;
  private frontLoad=0;
  private padShift=new THREE.Vector2();
  private spill=0;
  private slipSide=1;
  private readonly gathered:{mesh:THREE.SkinnedMesh;index:number;side:number}[]=[];
  private lanePosture=new LanePosture();
  private unitPosture=new UnitPosture();
  private receiveLoad=new ReceiveLoad();
  private slotPose=new CreasePose();
  private challengeWeight=0;
  private challengeSide=0;
  private stickCycle=0;
  private setTimer=0;
  private setWeight=0;
  private flightRead?:ReturnType<typeof readFlight>;
  private shotPlane?:ReturnType<typeof readFlight>;
  private squareYaw=0;
  private freezePose=false;
  private nearPost=0;
  private postClearance=0;
  private arrival=.18;
  private initialSeal=0;
  private beatenAge=2;
  private beatenSide=1;
  private maskYaw=0;
  private savePose?:SaveMotion;
  private readonly padSlide=new PadSlide();
  prepareForShot(path?:KeeperFlight,screened=false){
    this.setTimer=.42;
    this.flightRead=path ? readFlight(path,screened):undefined;
  }
  private resetCrease(){
    this.flightRead=this.shotPlane=this.savePose=undefined;
    this.freezePose=false;
    this.postClearance=this.nearPost=this.postSeal=this.rushSet=0;
    this.arrival=.18;
    this.reboundAge=this.saveReachAge=this.coverAge=1;
    this.setWeight=this.setTimer=this.initialSeal=this.butterflyWeight=0;
    this.saveAcross=this.saveHeight=0;
    this.beatenAge=2;
    this.maskYaw=this.maskPitch=0;
    this.catchClosed=false;
    const glove=this.catcher;
    if(glove && glove.mesh.morphTargetInfluences){
      const shape=glove.mesh.morphTargetInfluences;
      shape[glove.index]=0;
      if(glove.curve!==undefined)shape[glove.curve]=0;
    }
  }
  private saveHeight=0;
  private officialRelease=0;
  private announceTime=0;
  private palmSocket?:THREE.Vector3;
  private palmSurface:{mesh:THREE.SkinnedMesh;points:number[]}|undefined;
  private palmSample=new THREE.Vector3();
  private palmBasis?:THREE.Quaternion;
  private gripFold=0;
  private postArc=0;
  private gatherHandle=0;
  private carryTurn=0;
  private turnIntoGrip(input:RigInput,dt:number){
    const v=this.visual,spine=this.bones.get("Spine"),chest=this.bones.get("Chest");
    const a=this.bones.get("UpperArm.R"),b=this.bones.get("UpperArm.L");
    if(!v || !spine || !chest || !a || !b)return;
    const blade=input.bladeAim;
    const active=this.currentState==="play" && blade && (input.hasPuck || input.receiving || input.passDelivery) &&
      !input.dig && !this.drawTime && !input.brace && !input.strike;
    if(!active && !this.carryTurn)return;
    const ease=THREE.MathUtils.smoothstep;
    let desired=0;
    if(active && blade){
      const high=jointOrigin(v,a),guide=jointOrigin(v,b);
      const axis=guide.clone().sub(high);
      const heading=Math.atan2(-axis.z,axis.x);
      const hit=v.worldToLocal(new THREE.Vector3(blade.x,.02,blade.z));
      const pelvis=this.bones.get("Pelvis");
      if(pelvis){
        const hip=jointOrigin(v,pelvis);
        hit.x-=.55*hip.x;hit.z-=.55*hip.z;
      }
      const tight=1-ease(Math.hypot(hit.x,hit.z),.59,1.21);
      const bearing=Math.atan2(hit.x,Math.max(.15,hit.z));
      const angle=bearing-heading-(.785+.24*tight);
      const release=this.wristAge<WRIST_END ? ease(this.wristAge,WRIST_RELEASE-.19,WRIST_RELEASE) : 0;
      const settled=input.passDelivery ? 1-ease(input.passDelivery.age,-.09,.12) : 1-release;
      desired=THREE.MathUtils.clamp(angle,-.943,.32)*settled*(1-.48*this.contactTuck)*(blade.weight??1);
    }
    const change=(desired-this.carryTurn)*(1-Math.exp(-dt*17));
    this.carryTurn+=THREE.MathUtils.clamp(change,-6*dt,6*dt);
    if(Math.abs(this.carryTurn)<.001 && !active){this.carryTurn=0;return;}
    // Open the ribcage before reaching. The neck counterturns to keep
    // the eyes on the play. All rotations are in the mirrored rig frame.
    for(const [bone,share] of [[spine,.55],[chest,.45],[this.bones.get("Neck"),-.38],[this.bones.get("Head"),-.32]] as const){
      if(!bone?.parent)continue;
      this.saveRotation(bone);
      const local=new THREE.Vector3(0,1,0).applyQuaternion(this.modelRotation(bone.parent).invert());
      bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local,this.carryTurn*share));
    }
  }
  private carryInset=0;
  private carryBlend=0;
  private carryReach=0;
  private upperGrip?:THREE.Vector3;
  private chestBindInverse?:THREE.Quaternion;
  private gazeBind?:THREE.Vector3;
  private headOffset?:THREE.Vector3;
  private paddle?:{hand:THREE.Bone;sole:THREE.Vector3[];mid?:THREE.Vector3};
  private wristLinks:{fore:THREE.Object3D; hand:THREE.Object3D; inverse:THREE.Quaternion; axis:THREE.Vector3; handle?:THREE.Vector3; roll:number; motion:WristMotion}[]=[];
  private wristDelta=new THREE.Quaternion();
  private forearmTwist=new THREE.Quaternion();
  private forearmModel=new THREE.Quaternion();

  private transportForearm(link:typeof this.wristLinks[number]){
    const q=this.forearmModel.copy(link.fore.quaternion);
    for(let p=link.fore.parent;p && p!==this.visual;p=p.parent)q.premultiply(p.quaternion);
    link.motion.transportArm(q,link.axis,link.fore.quaternion,link.hand.quaternion);
  }
  private handoff=new PoseHandoff();
  private displayedPose=new Map<THREE.Object3D,THREE.Quaternion>();
  private filteredJoints:THREE.Object3D[]=[];
  private drawTime=0;
  private drawWinner=false;
  private drawDot=new THREE.Vector3();
  private drawYaw=0;
  private drawExit=0;
  private impact=0;
  private bodyContact?:ContactBase;
  private hitPad=0;
  private absorbingHit=false;
  private loadKnees=0;
  private loadShoulder=0;
  private runningDrop=0;
  private checkEntry=0;
  private tapeShade={value:1};
  private contactWeight=1;
  private contactDuration=.5;
  private edgeSet=0;
  private driveWeight=0;
  private supportSide=0;
  private upperFollow=0;
  private overlay?: keyof typeof benchMotion;
  private overlayTime=0;
  private overlayWeight=1;
  private fadeRemaining=0;
  private overlayRotation=new THREE.Quaternion();
  private overlayNext=new THREE.Quaternion();
  signalLine(){this.startOverlay("lineCall")}
  private startOverlay(name:keyof typeof benchMotion,weight=1){
    this.overlay=name;
    this.overlayTime=0;
    this.overlayWeight=weight;
    this.fadeRemaining=0;
  }
  finishSave(direction?: {x:number;z:number}, height=this.saveHeight, contact?: {x:number;z:number}){
    // At a cut directly to contact there may be no preceding release.
    // Begin a short reaction instead of inheriting the last rebound.
    if(this.flightRead || this.saveReachAge>=.72)this.trigger("save",contact,height);
    this.flightRead=undefined;
    this.arrival=Math.max(.083,Math.min(this.arrival,this.saveReachAge));
    if(contact){
      const yaw=this.motion.yaw;
      this.saveHeight=height;
      this.saveAcross=THREE.MathUtils.clamp(contact.x*Math.cos(yaw)-contact.z*Math.sin(yaw),-.86,.86);
    }
    this.coverAge=direction?1:0;
    this.catchClosed=!direction && (height<.35 || this.saveAcross>=-.12);
    if(!direction){
      this.startOverlay(height<.35?"coverLow":"cradle",.30);
      return;
    }
    const lateral=direction.x*Math.cos(this.motion.yaw)-direction.z*Math.sin(this.motion.yaw);
    this.reboundAge=0;this.reboundSide=lateral;
    this.startOverlay(lateral>0?"pushLeft":"pushRight",.13+.25*Math.min(1,Math.abs(lateral)));
  }
  private updateOverlay(dt:number){
    if(!this.overlay)return;
    const clip=benchMotion[this.overlay];
    this.overlayTime+=dt;
    const frame=this.overlayTime*clip.fps;
    if(frame>=clip.frames-1){this.overlay=undefined;return}
    const remaining=(clip.frames-1-frame)/clip.fps;
    let weight=this.overlayWeight*THREE.MathUtils.smoothstep(this.overlayTime,0,.065)*THREE.MathUtils.smoothstep(remaining,0,.10);
    if(this.fadeRemaining>0){
      this.fadeRemaining=Math.max(0,this.fadeRemaining-dt);
      weight*=this.fadeRemaining/.14;
      if(!this.fadeRemaining){this.overlay=undefined;return}
    }
    const index=Math.floor(frame)*4;
    for(const [name,keys] of Object.entries(clip.bones)){
      const bone=this.bones.get(name);
      if(!bone)continue;
      this.saveRotation(bone);
      this.overlayRotation.fromArray(keys,index).slerp(this.overlayNext.fromArray(keys,index+4),frame%1);
      this.overlayNext.identity().slerp(this.overlayRotation,weight);
      bone.quaternion.multiply(this.overlayNext);
    }
  }
  private sideLoad=0;
  private engagement=0;
  private protect=0;
  private impactSide=1;
  private impactFore=0;
  private impactAcross=0;
  private shoulderLoad=0;
  private saveReachAge=1;
  private saveAcross=0;
  private saveForward=.36;
  private butterflyWeight=0;
  private readonly legPads:{bone:THREE.Bone;points:THREE.Vector3[];rest:THREE.Vector3}[]=[];
  private readonly compressible:{mesh:THREE.SkinnedMesh;index:number;side:number}[]=[];
  private catcher?:{mesh:THREE.SkinnedMesh;index:number;curve?:number};
  private catchClosed=false;
  private coverAge=1;
  private readonly goaliePalmBasis=new Map<string,THREE.Quaternion>();
  private catcherSocket?:THREE.Vector3;
  heldPuckPoint(target:THREE.Vector3){
    const hand=this.bones.get("Hand.L");
    if(!this.catchClosed || !hand || !this.catcherSocket)return false;
    // A catch is carried by the web. A low puck stays down until the
    // glove has arrived; interpolating to the lifted wrist made it jump.
    if(this.saveHeight<.35){
      if(!this.shotPlane)return false;
      target.set(this.shotPlane.x,.018,this.shotPlane.z);
      return true;
    }
    hand.localToWorld(target.copy(this.catcherSocket));
    target.y=Math.max(.018,target.y);
    return true;
  }
  private shoulderCompression=[0,0];
  private pinned=false;
  private identity?: RigIdentity;
  private faceMaterial?: THREE.Material;
  private head?: PlayerHead;
  private hasSurface={value:0};
  private cheekColor=new THREE.Color();
  private strapDrop={value:0};
  private beardDensity={value:0};

  private personalMaterials:THREE.Material[]=[];
  private jerseyInk:{value:THREE.Texture|null}={value:null};
  private inkMirror={value:1};
  private lettering?: THREE.MeshStandardMaterial;
  private catchTime=0;
  private catchSide=0;
  private catchForce=.55;
  private catchBody=false;
  private catchForward=0;
  private offerBlade=0;
  private shaftMesh?:THREE.SkinnedMesh;
  receivePuck(vx:number,vz:number,contact:"trap"|"deflection"|"body"){
    const speed=Math.hypot(vx,vz);
    const direction={x:vx/(speed||1),z:vz/(speed||1)};
    this.trigger("receive",direction);
    this.catchForce=(.26+.74*THREE.MathUtils.smoothstep(speed,2,17))*(contact==="deflection"?.65:1);
    this.catchBody=contact==="body";
    this.catchForward=direction.x*Math.sin(this.motion.yaw)+direction.z*Math.cos(this.motion.yaw);
  }
  private backhandAge=1;
  turnBladeOver(){this.backhandAge=0;}
  private tieWeight=0;
  private tieSide=0;
  private maskLean=0;
  private postSeal=0;
  private refRetreat=0;
  private signal=0;
  private gesture=0;
  private readTablet=0;
  private applaud=0;
  private outletAge=1;
  private reboundAge=1;
  private reboundSide=0;
  private blockTime=0;
  private runners: {side:string;bone:THREE.Bone;points:THREE.Vector3[]}[]=[];
  private readonly supportingEdge=new Map<string,THREE.Vector3>();
  private readonly runnerPoint=new THREE.Vector3();
  private readonly edgeDirection=new THREE.Vector3();
  fitContactFabric(opponent?:RigLike,other?:RigLike){
    if(this.clothMeshes.length)
      this.sweater.panels.fit(this.clothMeshes[0],this.root.position,opponent,other);
  }
  contactJoint(name:string,target:THREE.Vector3){
    const bone=this.bones.get(name);
    if(!bone || !this.visual)return false;
    bone.getWorldPosition(target);
    return true;
  }
  skateContact(side:"L"|"R",target:THREE.Vector3,direction?:THREE.Vector3){
    const runner=this.runners.find(r=>r.side===side);
    if(!runner)return false;
    runner.bone.updateWorldMatrix(true,false);
    const matrix=runner.bone.matrixWorld;
    const lowest=lowestContact(runner.points,matrix);
    if(lowest>.037 || lowest<-.08)return false;
    if(!runnerCentre(runner.points,matrix,lowest,target))return false;
    if(direction)direction.subVectors(runner.points[runner.points.length-1],runner.points[0]).transformDirection(matrix);
    return true;
  }
  private gripOffset?:THREE.Vector3;
  private buttSocket?:THREE.Vector3;
  private tapeCentre?:THREE.Vector3;
  private gripRotation?:THREE.Quaternion;
  private shaftRest?:THREE.Vector3;
  private wristFit=new WristFit();
  private gearSkin?:THREE.SkinnedMesh;
  private wristLining?:THREE.Object3D;
  private looseGloves?:ReturnType<typeof releaseGloves>;
  get fallenGloves(){return this.looseGloves?.centres}
  private recoverEquipment(){
    this.looseGloves?.restore();
    this.looseGloves=undefined;
  }
  private cuff?:ReturnType<typeof makeCuff>;
  private toeRest?:THREE.Vector3;
  private palmRest?:THREE.Quaternion;
  private gripBearing?:number;
  private gripTurnRate=0;
  private stridePhase=0;
  private shaftRoll?:number;
  private armRest=new Map<THREE.Object3D,THREE.Quaternion>();
  private shotTime = 0;
  private shotLength = .45;
  private shotTurn = 0;
  private passTime = 0;
  private trackedPass=false;
  private passDirection = new THREE.Vector3();
  private busy = 0;
  private offset = 0;
  private released = false;
  constructor(
    private driver: HockeyRig,
    private role: Role,
    private kit: TeamKit,
    model: Promise<GLTF>,
    fabric: (kind: string) => THREE.Texture,
    palette: Map<THREE.Material, THREE.Material>,
    knitFinish:{value:number},
    finishMaps:Promise<FinishMaps>,
    motionBank:Promise<MotionBank|undefined>,
    private readonly names:Map<string,THREE.CanvasTexture>,
    faces?: THREE.Texture,
    crest?: THREE.Texture,
    heads?: Promise<HeadSurfaces | undefined>,
  ) {
    this.root = driver.root;
    void Promise.all([model,heads,finishMaps,motionBank])
      .then(([g,headData,maps,bank]) => {
        if (this.released) return;
        this.moves.bank=bank;
        this.visual = clone(g.scene);
        this.visual.name = "Match Night " + role;

        let faceCarrier: THREE.SkinnedMesh | undefined;
        const staffMaterials=new Map<THREE.Material,THREE.MeshStandardMaterial>();
        this.visual.traverse((o) => {
          if(o instanceof THREE.Bone){
            // GLTFLoader sanitizes periods for its animation binding paths.
            this.bones.set(o.userData.name ?? o.name,o);
            this.bones.set(o.name.replace(/^(UpperArm|Forearm|Hand|Thigh|Shin|Foot)([LR])$/, "$1.$2"),o);
          }
          if (!(o instanceof THREE.Mesh)) return;
          // SkeletonUtils clones a skeleton per material primitive. Share the
          // bone texture only when the bind pose and every bone match.
          if (o instanceof THREE.SkinnedMesh) {
            const current = o.skeleton;
            const shared = [...this.skeletons].find(other =>
              current.boneInverses === other.boneInverses &&
              current.bones.length === other.bones.length &&
              current.bones.every((bone,i) => bone === other.bones[i]));
            if (shared) o.skeleton = shared;
            else {
              this.skeletons.add(current);
            }
          }
          if(role==="skater" && o instanceof THREE.SkinnedMesh && !Array.isArray(o.material)){
            if(o.material.name==="skater Equipment")this.gearSkin=o;
            if(o.material.name==="skater Wrist gusset")this.wristLining=o;
          }
          if(role==="official" && o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name==="official Equipment"){
            const hand=o.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")==="HandR");
            const joints=o.geometry.attributes.skinIndex;
            const points=[...new Set<number>(o.geometry.index?.array)].filter(i=>joints.getX(i)===hand);
            this.palmSurface={mesh:o,points};
          }
          if(o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name.endsWith("Blade tape")){
            const pos=o.geometry.attributes.position;
            let best=Infinity;
            for(let i=0;i<pos.count;i++){
              const score=Math.abs(pos.getX(i)-.80)+Math.abs(pos.getY(i)-.025)*4;
              if(pos.getY(i)<.055 && pos.getX(i)>pos.getX(this.toe))this.toe=i;
              if(score<best){best=score;this.heel=i;}
            }
            const weights=o.geometry.attributes.skinWeight,indices=o.geometry.attributes.skinIndex;
            this.profile=bladeProfile(o,this.heel,this.toe,indices.getX(this.heel));
            this.bladeAnchors=[this.heel,this.toe].map(vertex=>{
              const anchors=[];
              for(let i=0;i<4;i++){
                const weight=weights.getComponent(vertex,i);
                if(weight===0)continue;
                const joint=indices.getComponent(vertex,i);
                anchors.push({weight,bone:o.skeleton.bones[joint],local:new THREE.Vector3()
                  .fromBufferAttribute(pos,vertex).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[joint])});
              }
              return anchors;
            });
          }
          if((role==="skater" || role==="goalie") && o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name===role+" Equipment"){
            const {position,skinWeight,skinIndex}=o.geometry.attributes;
            if(role==="goalie"){
              const idx=o.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")==="HandR");
              if(idx>=0){
                let sole=paddleContacts.get(o.geometry);
                if(!sole){
                  sole=keeperContacts(o,idx,true);
                  paddleContacts.set(o.geometry,sole);
                }
                if(sole.length)this.paddle={hand:o.skeleton.bones[idx],sole};
              }
            }
            let contacts=soleContacts.get(o.geometry);
            if(!contacts){contacts=new Map();soleContacts.set(o.geometry,contacts);}
            for(const side of ["L","R"]){
              const joint=o.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")==="Foot"+side);
              if(joint<0)continue;
              const cached=contacts.get(joint);
              if(cached){this.runners.push({side,bone:o.skeleton.bones[joint],points:cached});continue;}
              // A rolled boot can land on the side of the holder or the toe
              // cap. Keep the whole rigid foot, not just its upright rocker.
              const bind=o.skeleton.boneInverses[joint].clone().multiply(o.bindMatrix);
              const vertices:THREE.Vector3[]=[];
              const unique=new Set<string>();
              for(let i=0;i<position.count;i++){
                if(skinIndex.getX(i)!==joint || skinWeight.getX(i)<.98)continue;
                const p=new THREE.Vector3().fromBufferAttribute(position,i);
                const key=[p.x,p.y,p.z].map(x=>Math.round(x*1e4)).join("/");
                if(!unique.has(key)){unique.add(key);vertices.push(p)}
              }
              // Preserve two rail endpoints for the lateral edge constraint.
              const rail=vertices.filter(v=>v.y<.03).sort((a,b)=>a.z-b.z);
              const points=vertices.map(v=>v.clone().applyMatrix4(bind));
              if(rail.length>1){
                points.unshift(rail[0].applyMatrix4(bind));
                points.push(rail[rail.length-1].applyMatrix4(bind));
              }
              contacts.set(joint,points);
              if(points.length)this.runners.push({side,bone:o.skeleton.bones[joint],points});
            }
            if(role==="goalie"){
              let cached=gearContacts.get(o.geometry);
              if(!cached){
                cached=new Map();
                for(const side of ["L","R"]){
                  const j=o.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")==="Pad"+side);
                  if(j<0)continue;
                  const support=keeperContacts(o,j,false);
                  if(support.length)cached.set(j,support);
                }
                gearContacts.set(o.geometry,cached);
              }
              for(const [j,points] of cached){
                const bone=o.skeleton.bones[j];
                this.legPads.push({bone,points,rest:bone.position.clone()});
              }
            }
          }
          if(o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name.includes("Cloth ")){
            markSweaterPanels(o);
            const geometry=o.geometry;
            if(geometry.hasAttribute("_hem_drag")){
              geometry.morphTargetsRelative=true;
              geometry.morphAttributes.position=["_hem_drag","_hem_turn"].map(key=>geometry.getAttribute(key));
              geometry.morphAttributes.normal=["_hem_drag_n","_hem_turn_n"].map(key=>geometry.getAttribute(key));
              for(const key of ["_hem_drag","_hem_turn","_hem_drag_n","_hem_turn_n"])geometry.deleteAttribute(key);
            }
            if((geometry.morphAttributes.position?.length??0)>=2){
              o.updateMorphTargets();
              this.clothMeshes.push(o);
            }
          }
          if(o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && /Cloth |Sock$/.test(o.material.name)){
            const g=o.geometry, sleeve=o.material.name.includes("Cloth ");
            const first=sleeve?2:0;
            if(g.hasAttribute("_pad_l")){
              g.morphTargetsRelative=true;
              for(const attr of ["position","normal"] as const){
                const suffix=attr==="position"?"":"_n";
                const targets=g.morphAttributes[attr]??=[];
                for(const key of ["_pad_l","_pad_r"]){
                  targets.push(g.getAttribute(key+suffix));g.deleteAttribute(key+suffix);
                }
              }
            }
            if((g.morphAttributes.position?.length??0)>=first+2){
              o.updateMorphTargets();
              for(const [i,side] of ["L","R"].entries()){
                const pivot=o.skeleton.bones.find(b=>(b.userData.name??b.name)===(sleeve?"Forearm.":"Shin.")+side);
                const end=o.skeleton.bones.find(b=>(b.userData.name??b.name)===(sleeve?"Hand.":"Foot.")+side);
                if(pivot && end)this.paddedJoints.push({mesh:o,index:first+i,joint:pivot,
                  upper:pivot.position.clone().normalize(),lower:end.position.clone().normalize()});
              }
            }
          }
          if(o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) &&
            (o.material.name.includes("Cloth ") || o.material.name==="goalie Equipment")){
            const g=o.geometry;
            let slots=contactMorphs.get(g);
            if(!slots){
              slots=new Map();
              for(const key of ["_check_l","_check_r","_catch_fold","_catch_curve","_zone_l","_zone_r"]){
                if(!g.hasAttribute(key))continue;
                g.morphTargetsRelative=true;
                slots.set(key,(g.morphAttributes.position??=[]).length);
                g.morphAttributes.position.push(g.getAttribute(key));
                (g.morphAttributes.normal??=[]).push(g.getAttribute(key+"_n"));
                g.deleteAttribute(key);g.deleteAttribute(key+"_n");
              }
              contactMorphs.set(g,slots);
            }
            if(slots.size)o.updateMorphTargets();
            for(const [key,index] of slots){
              if(key==="_catch_fold")this.catcher={mesh:o,index,curve:slots.get("_catch_curve")};
              else if(key==="_catch_curve")continue;
              else if(key.startsWith("_zone"))this.gathered.push({mesh:o,index,side:key.endsWith("l")?0:1});
              else this.compressible.push({mesh:o,index,side:key==="_check_l"?0:1});
            }
          }
          const tint = (m: THREE.MeshStandardMaterial) => {
            if(m.name==="skater Composite shaft" && o instanceof THREE.SkinnedMesh){
              const geometry=o.geometry;
              if(geometry.hasAttribute("_shaft_flex")){
                geometry.morphTargetsRelative=true;
                geometry.morphAttributes.position=[geometry.getAttribute("_shaft_flex")];
                geometry.deleteAttribute("_shaft_flex");
              }
              o.updateMorphTargets();
              this.shaftMesh=o;
            }
            if(faces && m.name.endsWith("Cornea")){
              // The photograph already carries the catchlight from the eyes.
              o.visible=false;
            }
            if (m.name.endsWith("Roster lettering")) {
              this.lettering = m.clone();
              this.lettering.opacity = 1;
              this.paintLettering();
              if(role==="skater" || role==="goalie")o.visible=false;
              return this.lettering;
            }
            let copy = palette.get(m);
            if (!copy) {
              const local = m.clone();
              if(/visor/i.test(m.name)) {
                // Both walls of the moulded lens are in the GLB. Keep a
                // single external specular interface and discard the old
                // polygon-by-polygon highlights on the scan's inner wall.
                local.side=THREE.FrontSide;
                local.transparent=true;
                local.depthWrite=false;
                local.opacity=1;
                local.roughness=.21;
                local.metalness=0;
                local.color.set(0xa6c9e6);
                local.onBeforeCompile=shader=>{
                  shader.vertexShader="varying vec3 shieldBind;\n"+shader.vertexShader
                    .replace("#include <beginnormal_vertex>",`
                      #include <beginnormal_vertex>
                      // Distinct sagittal and lateral radii, blended into a
                      // shallow vertical camber. Skinning handles both hands.
                      shieldBind=position;
                      float panel=clamp((position.z-.29)/.134,0.,1.);
                      float rise=position.y-1.724+.022*pow(panel,1.53);
                      objectNormal=normalize(vec3((position.x+.0388)/.107,
                        rise*6.8+.022,(position.z-.289)/.168));
                    `).replace("#include <begin_vertex>",`
                      #include <begin_vertex>
                      transformed.y+=rise*.37-.0025*panel;
                      transformed.z+=panel*(.0034-2.5*rise*rise);
                    `);
                  shader.fragmentShader="varying vec3 shieldBind;\n"+shader.fragmentShader
                    .replace("#include <opaque_fragment>",`
                      vec3 v=normalize(vViewPosition);
                      float rim=1.-abs(dot(normal,v));
                      vec3 reflected=inverseTransformDirection(reflect(-v,normal),viewMatrix);
                      vec2 hit=reflected.xz/max(.13,reflected.y);
                      float scatter=length(fwidth(hit));
                      float lamp=abs(fract(hit.x*2.35+.5)-.5);
                      float ribbon=smoothstep(.15,.55,reflected.y)*
                        (1.-smoothstep(.006,.057+min(.2,scatter),abs(abs(hit.y)-.82)));
                      float bars=(1.-smoothstep(.079,.20+min(.2,scatter),lamp))*ribbon;
                      float strip=exp(-abs(reflected.y-.046)*51.);
                      float lower=1.-smoothstep(-.40,-.18,reflected.y);
                      float p=clamp((shieldBind.z-.29)/.134,0.,1.);
                      float glassY=shieldBind.y-1.724+.022*pow(p,1.53);
                      float bevel=smoothstep(.0167,.0195,abs(glassY));
                      float edge=pow(clamp(rim,0.,1.),2.);
                      // The visor has a gently tinted lip and a wide soft image
                      // of the ice. Keep the centre transparent over the eyes.
                      float field=exp(-abs(reflected.y+.19)*5.8);
                      float light=.78*bars+.22*ribbon+.104*lower+.133*strip+.083*field;
                      outgoingLight=vec3(.11,.161,.20)+vec3(.90,.975,1.)*
                        (.62*edge+light*1.49+.77*bevel);
                      diffuseColor.a=clamp(.054+.36*edge+.43*bevel+.32*light,.046,.68);
                      #include <opaque_fragment>
                    `);
                };
              }
              if(m.name.includes("Cloth ")) jerseyPanels(local,kit,knitFinish,fabric("Bands"),maps,crest,role==="goalie");
              if(m.name.endsWith("Knit collar")){
                local.side=THREE.DoubleSide;
                local.onBeforeCompile=shader=>{
                  shader.vertexShader="varying vec2 ribPos;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nribPos=uv;");
                  shader.fragmentShader="varying vec2 ribPos;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float yarn=atan(ribPos.x,ribPos.y)*155.;
                    diffuseColor.rgb*=.82+.14*cos(yarn)*(1.-smoothstep(.6,3.,fwidth(yarn)));
                  `);
                  const {yoke,piping,road}=patternFor(kit);
                  const redCollar=kit.abbr==="NYR" && road;
                  shader.uniforms.neckBinding={value:new THREE.Color(redCollar?piping:yoke).multiplyScalar(.92)};
                  shader.uniforms.neckPiping={value:new THREE.Color(redCollar?yoke:yoke===kit.trim?kit.jersey:kit.trim)};
                  shader.vertexShader="uniform vec3 neckBinding,neckPiping;\n"+shader.vertexShader.replace("#include <color_vertex>","#include <color_vertex>\nvColor.rgb=color.r<0.?vec3(.024,.027,.035):mix(neckBinding,neckPiping,step(.5,color.r));");
                };
              }
              if (m.name.endsWith("Jersey")) local.color.set(kit.jersey);
              if (m.name.endsWith("Trim")) local.color.set(kit.trim);
              if (m.name === "skater Equipment" || m.name === "goalie Equipment") {
                // The pearl shell shares a vertex-painted primitive with skin,
                // hardware and hair. Re-dye only its original paint swatch.
                local.onBeforeCompile = shader => {
                  shader.uniforms.helmetPaint = {value:new THREE.Color(kit.helmet)};
                  shader.uniforms.padTrim={value:new THREE.Color(kit.jersey).getHSL({h:0,s:0,l:0}).l>.65?new THREE.Color(kit.trim):new THREE.Color(kit.jersey)};
                  shader.vertexShader="attribute vec4 _relief;varying vec4 gearMap;varying vec3 bindPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ngearMap=_relief;bindPoint=position;");
                  shader.fragmentShader="varying vec4 gearMap; varying vec3 bindPoint;uniform vec3 padTrim,guardAccent;uniform float roadGuard;\n"+shader.fragmentShader
                    .replace("#include <lights_fragment_end>",`
                      #include <lights_fragment_end>
                      float cavity=mix(gearMap.x,1.,.34*step(.5,pantCut.z));
                      reflectedLight.indirectDiffuse*=cavity*cavity;
                      reflectedLight.indirectSpecular*=cavity;
                      reflectedLight.directDiffuse*=mix(1.,cavity,.52);
                    `)
                    .replace("#include <color_fragment>",`
                      #include <color_fragment>
                      // Pad channels, stitched rails and bonded club-colour inserts
                      // run in the shin's bind basis and rotate with the butterfly.
                      if(abs(gearMap.w-1.)<.1 && diffuseColor.r>.51){
                        float u=gearMap.y,v=gearMap.z;
                        float stripe=v-.54*u+.19;
                        float aa=max(.002,fwidth(stripe));
                        float rail=1.-smoothstep(.007,.007+aa,abs(u-.079));
                        float ridge=1.-smoothstep(.003,.003+aa,abs(u-.058));
                        float edge=1.-smoothstep(.004,.004+aa,abs(u+.093));
                        float wear=smoothstep(.04,.31,.31-v)*(.5+.5*sin(u*230.+9.*sin(v*66.)));
                        diffuseColor.rgb*=1.-.26*ridge-.38*edge-.14*wear;
                        float insert=1.-smoothstep(.028,.028+aa,abs(stripe));
                        float welt=1.-smoothstep(.003,.003+aa,abs(stripe+.048));
                        float seam=1.-smoothstep(.0012,.003+aa,abs(mod(v+.035,.083)-.0415));
                        diffuseColor.rgb=mix(diffuseColor.rgb,padTrim,.86*max(max(welt,insert),rail));
                        diffuseColor.rgb*=1.-.25*seam;
                      }
                      if(abs(gearMap.w-2.)<.1 && diffuseColor.r<.18){
                        vec2 boot=vec2(bindPoint.z+bindPoint.y*.52,bindPoint.y-bindPoint.x*.6)*870.;
                        float resolved=1.-smoothstep(.2,3.,length(fwidth(boot)));
                        float q=gearMap.z+.28*gearMap.y;
                        float badge=abs(q-.18+.013*cos(gearMap.y*32.));
                        float bootAA=clamp(fwidth(q),.0006,.009);
                        float bootStripe=1.-smoothstep(.0019,.003+bootAA,badge);
                        float laceRow=1.-smoothstep(.0007,.0013+bootAA,abs(badge-.006));
                        float bootPanel=smoothstep(-.105,-.051,gearMap.y)*(1.-smoothstep(.045,.087,gearMap.y));
                        diffuseColor.rgb+=vec3(.33,.37,.4)*bootPanel*(bootStripe+.49*laceRow*(.5+.5*cos(862.*gearMap.y)));
                        float toe=smoothstep(.081,.158,gearMap.y)*(1.-smoothstep(.122,.183,gearMap.z));
                        float edging=abs(gearMap.z-.108-.016*smoothstep(.116,.208,gearMap.y));
                        float rand=sin(40.*gearMap.y+8.*gearMap.z);
                        float leatherLip=1.-smoothstep(.0012,.0027+fwidth(edging),edging);
                        float quarter=gearMap.z-.16+.46*gearMap.y-.007*rand;
                        float heelSeam=1.-smoothstep(.002,.003+fwidth(quarter),abs(quarter));
                        float midsole=1.-smoothstep(.098,.108,gearMap.z);
                        float raised=smoothstep(.115,.145,gearMap.z)*(1.-smoothstep(.213,.228,gearMap.z));
                        diffuseColor.rgb*=.79+.15*resolved*sin(boot.x)*cos(boot.y)-.19*toe-.21*midsole;
                        diffuseColor.rgb+=vec3(.044,.048,.052)*(leatherLip*.87+heelSeam*raised*.6);
                      }
                      if(abs(gearMap.w-6.)<.1){
                        // A slightly greyed nylon holder against the ice.
                        float lip=abs(gearMap.z-.041);
                        float edge=1.-smoothstep(.0012,.003+fwidth(lip),lip);
                        diffuseColor.rgb*=.79-.19*edge;
                      }
                      if(abs(gearMap.w-7.)<.1){
                        float bevel=1.-smoothstep(.001,.0035+fwidth(gearMap.z),gearMap.z);
                        diffuseColor.rgb=mix(vec3(.244,.268,.299),vec3(.72,.79,.84),bevel);
                      }
                      if((abs(gearMap.w-4.)<.1 || pantCut.z<-1.5) && gloveLeather>.15){
                        float grain=sin(480.*bindPoint.y)*cos(370.*(bindPoint.x+bindPoint.z));
                        float crease=gearMap.y+.084+.008*sin(12.*gearMap.z);
                        float aa=max(.0006,fwidth(crease));
                        float piping=1.-smoothstep(.0012,.002+aa,abs(crease));
                        float thread=1.-smoothstep(.0005,.001+aa,abs(crease-.005));
                        float detail=1.-smoothstep(.001,.006,length(fwidth(bindPoint)));
                        diffuseColor.rgb*=.94+.10*grain*detail-.47*piping;
                        diffuseColor.rgb+=vec3(.15)*thread*detail*(.59+.41*sin(780.*gearMap.z));
                        ${gauntletStitch}
                      }
                      // Articulated pad faces, pocket and blocker. Map into
                      // the piece's own rest frame so the stitches stay on a
                      // leather edge even when a glove closes over the puck.
                      // Factory-coloured inserts were exported in gold on
                      // every kit. Keep the underlying foam and tan pocket
                      // laces, but match those inserts to the club's pads.
                      if(gearMap.w>7.9 && distance(vColor.rgb,vec3(.708,.347,.076))<.004)
                        diffuseColor.rgb=.90*padTrim+.003;
                      if(abs(gearMap.w-8.)<.1 && distance(vColor.rgb,vec3(.823,.791,.651))<.004)
                        diffuseColor.rgb*=vec3(.95,.88,.79);
                      // Cover the stock diagonal inlays, not the rear straps.
                      // The left pad sits farther forward in the rest pose.
                      bool shinTape=bindPoint.y>.103 && bindPoint.y<.405 &&
                        bindPoint.z>(bindPoint.x<0. ? .251 : .169);
                      bool inlay=roadGuard>.5 && (gloveLeather>.15 || shinTape) && abs(gearMap.w-5.)<.1;
                      if(abs(gearMap.w-8.)<.1 && pantCut.z< -2.5){
                        ${catcherFinish}
                      }else if(gearMap.w>=4.9 && gearMap.w<9.1 && (diffuseColor.b>.58 || inlay) &&
                         (abs(gearMap.w-5.)<.1 || gearMap.w>7.9)){
                        float v=gearMap.z;
                        float u=gearMap.y;
                        bool pad=gearMap.w<5.5;
                        bool blocker=gearMap.w>8.5;
                        float edge=0., channel=0., zone=0.;
                        if(pad){
                          u+=v*.225;
                          edge=abs(u)-.117;
                          channel=v-u*.41-.094;
                          zone=smoothstep(.18,.47,.02-v);
                        }else if(blocker){
                          edge=max(abs(u)-.104,abs(v)-.174);
                          channel=v-.46*u+.079;
                          zone=1.-smoothstep(-.19,.04,v);
                        }else{
                          edge=length(vec2(u-.048,v-.071))-.125;
                          channel=v+.6*u-.097;
                          zone=1.-smoothstep(-.12,.01,v);
                        }
                        float aa=clamp(fwidth(edge),.00065,.016);
                        float face=1.-smoothstep(-.005,.006,edge);
                        float binding=1.-smoothstep(.0015,.003+aa,abs(edge));
                        float thread=1.-smoothstep(.00055,.001+aa,abs(edge+.008));
                        float fillet=1.-smoothstep(.0018,.003+aa,abs(channel-.014));
                        float trim=1.-smoothstep(.006,.008+aa,abs(channel));
                        float leather=sin(u*663.+sin(v*267.))*sin(v*743.+cos(u*191.));
                        float grain=1.-smoothstep(.001,.006,fwidth(u)+fwidth(v));
                        float dots=.5+.5*sin(u*766.+v*588.);
                        float mark=abs(sin(v*22.+u*67.+2.7*sin(u*18.))+.4*sin(v*92.));
                        float rub=(1.-smoothstep(.0,.32,mark))*zone;
                        // Irregular puck rubs and shallow blade cuts: localized
                        // around boots and pocket, fixed in leather space.
                        vec2 scar=vec2(u+.047,v+(pad?.32:blocker?.083:-.032));
                        float scuffZone=1.-smoothstep(.019,.084,length(scar));
                        float scratch=abs(scar.y+scar.x*.54+.004*sin(73.*scar.x));
                        float slash=1.-smoothstep(.001,.0026+aa,scratch);
                        float puckScuff=scuffZone*slash*(.37+.53*grain*dots);
                        float seamTop=1.-smoothstep(.001,.002+aa,abs(edge+.014));
                        float foam=1.-smoothstep(.012,.036,abs(edge));
                        float fold=cos(v*61.+sin(u*37.));
                        // A tapered twill insert bridges the blocker, leg
                        // shield and trapper with matching piping. Leave the
                        // segmented knee rolls and pocket lacings legible.
                        float width=mix(.005,pad?.023:.030,smoothstep(-.097,.097,u));
                        float gusset=smoothstep(-width-aa,-width+aa,channel)*
                            (1.-smoothstep(.007,.009+aa,channel));
                        float welt=1.-smoothstep(.0015,.003+aa,abs(channel+width+.009));
                        vec3 edgeDye=mix(clubBreezers,vec3(.008,.015,.029),.44);
                        float darkEdge=max(welt,1.-smoothstep(.003,.005+aa,abs(edge+.004)));
                        diffuseColor.rgb=mix(diffuseColor.rgb,edgeDye,.78*darkEdge*face);
                        // Team-coloured inlays across the flat leather, in the same
                        // bind coordinates on the rolled knee and boot as on the thigh.
                        if(roadGuard>.5 && (pad || blocker)){
                          float t=pad?(.302-v)/.82:(.174-v)/.348;
                          float x=pad?u/.234:u/.208;
                          float feather=clamp(aa/.215,.004,.048);
                          float a=x+.38-1.10*t;
                          float b=x+.70-1.16*t;
                          float point=abs(a)-.102*clamp(1.0-t/.76,0.,1.);
                          float tail=abs(b)-.106*clamp((t-.21)/.79,0.,1.);
                          float split=abs(x+.015+1.23*(t-.48))-.030;
                          float strike=min(max(point,t-.76),max(tail,.21-t));
                          float pin=min(abs(strike-.028)-.012,max(split,abs(t-.46)-.218));
                          vec3 surface=vec3(.895,.897,.873);
                          surface=mix(surface,guardAccent,1.-smoothstep(-feather,feather,pin));
                          surface=mix(surface,padTrim,1.-smoothstep(-feather,feather,strike));
                          diffuseColor.rgb=mix(diffuseColor.rgb,surface,face*(1.-binding));
                        }else{
                          ${maps.keeper?"/* keeper-panel */":"diffuseColor.rgb=mix(diffuseColor.rgb,padTrim,.93*max(gusset,max(fillet,trim))*face);"}
                        }
                        // Bias grain and edge binding down at broadcast
                        // distance to prevent thin lines from sparkling.
                        diffuseColor.rgb*=1.-.34*binding-thread*grain*(.13+.21*dots)
                          +.072*leather*grain-.15*rub-.09*zone-.41*puckScuff
                          +.054*foam*fold-.089*foam+.087*seamTop;
                      }
                    `);
                  const primary=new THREE.Color(kit.jersey),trim=new THREE.Color(kit.trim);
                  const piping=patternFor(kit);
                  shader.uniforms.pantTape={value:new THREE.Color(piping.tape)};
                  shader.uniforms.pantWelt={value:new THREE.Color(piping.welt)};
                  shader.uniforms.clubBreezers={value:new THREE.Color(kit.pants)};
                  const brightness=(c:THREE.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
                  shader.uniforms.gloveShell={value:brightness(primary)<brightness(trim)?primary:trim};
                  shader.uniforms.maskStripe={value:primary};
                  shader.uniforms.maskAccent={value:trim};
                  shader.uniforms.guardAccent={value:new THREE.Color(kit.away?(kit.accent??kit.trim):kit.trim)};
                  shader.uniforms.roadGuard={value:kit.away && kit.abbr==="NYR"?1:0};
                  shader.vertexShader = "uniform vec3 gloveShell,helmetPaint,maskStripe,maskAccent; attribute vec3 _shell_cut; varying vec3 pantCut; varying vec2 shellSurface; varying float gloveLeather;\n"+shader.vertexShader.replace("#include <color_vertex>",`
                    #include <color_vertex>
                    shellSurface=vec2(0.);
                    pantCut=_shell_cut;
                    gloveLeather=0.;
                    if(abs(color.r-.105)<.001 && color.b>.60 && color.b<.67){
                      vColor.rgb=color.b<.635?maskStripe:maskAccent;
                      gloveLeather=.66;
                    }
                    if(abs(color.r-.105)<.001 && color.g>.4 && color.b>.30 && color.b<.55){
                      vec3 hide=vec3(.24,.18,.115);
                      vec3 nylon=mix(gloveShell,vec3(.019,.024,.032),.42);
                      vec3 dyed=color.b<.35?hide:color.b<.42?nylon*.75:color.b<.50?nylon:mix(maskAccent,nylon,.36);
                      vColor.rgb=dyed*color.g;
                      gloveLeather=color.b<.35?1.:.55;
                    }
                    if(distance(color.rgb,vec3(.037,.051,.076))<.0001) vColor.rgb=.016+.47*gloveShell;
                    if(distance(color.rgb,vec3(.061,.081,.111))<.0001) vColor.rgb=.024+.63*gloveShell;
                    if(position.y>1.50){
                      if(distance(color.rgb,vec3(.738,.791,.799))<.003){vColor.rgb=helmetPaint;shellSurface.x=1.;}
                      if(distance(color.rgb,vec3(.791,.831,.799))<.003)shellSurface.x=1.;
                      if(distance(color.rgb,vec3(.017,.19,.32))<.003){vColor.rgb=maskStripe;shellSurface.x=1.;}
                      if(distance(color.rgb,vec3(.09,.29,.45))<.003){vColor.rgb=maskAccent;shellSurface.x=1.;}
                      if(distance(color.rgb,vec3(.371,.429,.451))<.003)shellSurface.y=1.;
                    }
                  `);
                  shader.fragmentShader="varying vec2 shellSurface; varying vec3 pantCut; varying float gloveLeather; uniform vec3 maskAccent,clubBreezers,pantTape,pantWelt;\n"+shader.fragmentShader
                    .replace("#include <color_fragment>",`
                      #include <color_fragment>
                      if(pantCut.z>.5){
                        // A single strip down the outside of each thigh, never
                        // mirrored onto the inner seams. Sew into ripstop nylon.
                        float v=pantCut.y, u=pantCut.x-.018+.009*sin(3.2*v);
                        float aa=clamp(fwidth(u),.0008,.029);
                        float facing=smoothstep(1.031,1.087,pantCut.z);
                        float seam=abs(u);
                        float binding=1.-smoothstep(.001,.002+aa,abs(seam-.043));
                        float tape=1.-smoothstep(.012,.012+aa,seam);
                        float welt=1.-smoothstep(.002,.003+aa,abs(seam-.024));
                        float insert=1.-smoothstep(.05,.075,seam);
                        float roll=sin(22.*v+3.1*abs(u))+sin(22.*u-.83*v);
                        float weave=sin(590.*u)*cos(290.*v);
                        float matte=1.-smoothstep(.003,.022,aa+fwidth(v));
                        vec3 shell=mix(clubBreezers,vec3(.008,.012,.024),.34);
                        diffuseColor.rgb=shell*(.90+insert*facing*.09+.044*roll+.08*weave*matte);
                        diffuseColor.rgb=mix(diffuseColor.rgb,pantTape,facing*.92*tape);
                        diffuseColor.rgb=mix(diffuseColor.rgb,pantWelt,facing*.93*welt);
                        diffuseColor.rgb*=1.-facing*binding*.33;
                      }
                    `)
                    .replace("#include <roughnessmap_fragment>",`
                      #include <roughnessmap_fragment>
                      roughnessFactor=mix(roughnessFactor,.88,step(.5,pantCut.z));
                      roughnessFactor=mix(roughnessFactor,${role==="goalie"&&faces?"mix(.272,.86,liner)":".272"},shellSurface.x);
                      roughnessFactor=mix(roughnessFactor,.35,shellSurface.y);
                      if(gloveLeather>0.)roughnessFactor=.48+.31*gloveLeather;
                      if(abs(gearMap.w-2.)<.1)roughnessFactor=.52;
                      if(gearMap.w>4.9)roughnessFactor=.545;
                      if(abs(gearMap.w-7.)<.1)roughnessFactor=.227;
                    `)
                    .replace("#include <metalnessmap_fragment>",`
                      #include <metalnessmap_fragment>
                      metalnessFactor=mix(metalnessFactor,.83,shellSurface.y);
                      if(abs(gearMap.w-7.)<.1)metalnessFactor=.86;
                    `)
                    .replace("#include <opaque_fragment>",`
                      // Lacquer reflects the two rows of roof lamps. Use a
                      // world-space ray so the highlights travel with the head.
                      vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
                      vec3 roofRay=ray/max(.12,ray.y);
                      float strip=abs(abs(roofRay.z)-.64);
                      float spread=min(.3,fwidth(strip));
                      float widthLamp=.117+spread;
                      float bar=(1.-smoothstep(.0,widthLamp,strip))*smoothstep(.22,.6,ray.y);
                      float cells=.59+.41*cos(16.*roofRay.x)*exp(-5.*fwidth(roofRay.x));
                      float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
                    float crossBank=abs(abs(roofRay.x)-1.12);
                    float sideStrip=(1.-smoothstep(.0,.046+min(.19,fwidth(crossBank)),crossBank))*smoothstep(.20,.6,ray.y);
                    // Finite light banks on painted polycarbonate. Reduce the peak of
                    // a sub-pixel reflection as its filter footprint expands.
                    float falloff=1.-smoothstep(.46,2.1,abs(roofRay.x));
                    float lamps=bar*(.11+.42*falloff*cells)*(.12/(.12+spread));
                    float boxLight=smoothstep(.35,.76,ray.y)*exp(-abs(roofRay.z)*3.1);
                    outgoingLight+=vec3(.78,.89,1.)*shellSurface.x*${role==="goalie"&&faces?"(1.-liner)*":""}(lamps+.105*grazing+.078*sideStrip+.104*boxLight);
                      // A soft moving field reflected from the ice beneath
                      // the shell and narrow highlights on the finger rolls.
                      float iceBand=smoothstep(.12,.48,-ray.y)*(1.-smoothstep(.76,1.,-ray.y));
                      float bankAA=1.-smoothstep(.26,1.3,length(fwidth(roofRay.xz)));
                      float diffuser=exp(-abs(abs(roofRay.z)-.66)*5.6)*smoothstep(.14,.43,ray.y);
                      outgoingLight+=shellSurface.x*vec3(.73,.84,1.)*(.151*iceBand+.214*diffuser*bankAA);
                      outgoingLight+=gloveLeather*vec3(.138,.15,.187)*(grazing+.32*diffuser);
                      outgoingLight+=vec3(.24,.27,.31)*smoothstep(.76,1.,shellSurface.y)*grazing;
                      if(abs(gearMap.w-2.)<.1)outgoingLight+=vec3(.056,.064,.071)*(grazing+.32*bar);
                      if(abs(gearMap.w-7.)<.1){
                        vec3 metal=mix(vec3(.044,.058,.068),vec3(.32,.43,.53),smoothstep(-.39,.33,ray.y));
                        outgoingLight+=metal+vec3(.57,.65,.78)*bar*cells;
                      }
                      #include <opaque_fragment>
                    `);
                  if(maps.shell) hardSurface(shader,maps.shell);
                };
              }
              if(m.name==="skater Composite shaft"){
                local.roughness=.38;local.metalness=.22;
                local.onBeforeCompile=shader=>{
                  shader.uniforms.shaftAccent={value:new THREE.Color(kit.trim)};
                  shader.vertexShader="varying vec2 shaftChart;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
                    #include <begin_vertex>
                    // Bind the weave to the unloaded composite before shaft flex.
                    vec3 handle=position-vec3(-.25,1.289,.345);
                    shaftChart=vec2(dot(handle,vec3(.633,-.772,.043)),
                        dot(handle,vec3(.774,.633,.31)));
                  `);
                  shader.fragmentShader="varying vec2 shaftChart; uniform vec3 shaftAccent;\n"+shader.fragmentShader
                    .replace("#include <color_fragment>",`
                      #include <color_fragment>
                      float lengthwise=shaftChart.x;
                      float skew=lengthwise-1.42*shaftChart.y;
                      float lineAA=max(.00056,fwidth(skew)*.76);
                      vec2 weaveST=shaftChart*vec2(1610.,1850.);
                      float carbon=sin(weaveST.x+weaveST.y)*sin(weaveST.x-weaveST.y);
                      vec3 fiber=vec3(.012,.017,.024)*(1.+.32*carbon*
                        (1.-smoothstep(.72,3.8,length(fwidth(weaveST)))));
                      float band=1.-smoothstep(.007,.007+lineAA,abs(skew-.656));
                      float chevron=1.-smoothstep(.0025,.0025+lineAA,abs(abs(skew-.704)-.022));
                      float trim=1.-smoothstep(.0012,.0012+lineAA,abs(shaftChart.y-.006));
                      float inlay=smoothstep(.71,.755,skew)*(1.-smoothstep(1.11,1.25,skew));
                      vec3 paint=mix(vec3(.58,.65,.71),shaftAccent,.77);
                      vec3 base=mix(fiber,paint,.89*max(band,chevron));
                      base=mix(base,vec3(.49,.53,.56),inlay*trim*.78);
                      float gripWrap=1.-smoothstep(.177,.18,lengthwise);
                      float tapeBand=sin(584.*(lengthwise+.18*shaftChart.y));
                      vec3 wrapDye=vec3(.084,.093,.106)*(1.+.18*tapeBand*(1.-smoothstep(.001,.005,lineAA)));
                      diffuseColor.rgb=mix(base,wrapDye,gripWrap);
                    `).replace("#include <roughnessmap_fragment>",`
                      #include <roughnessmap_fragment>
                      roughnessFactor=mix(roughnessFactor,.83,gripWrap);
                    `);
                };
              }
              if(m.name.endsWith("Blade tape")){
                local.roughness=.96;
                local.onBeforeCompile=shader=>{
                  shader.vertexShader="varying vec3 tapePoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ntapePoint=position;");
                  shader.fragmentShader="varying vec3 tapePoint;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float wrap=tapePoint.x*75.+tapePoint.y*20.+tapePoint.z*24.;
                    float detail=1.-smoothstep(.08,.48,fwidth(wrap));
                    float overlap=1.-smoothstep(.02,.14,abs(fract(wrap)-.5));
                    diffuseColor.rgb*=1.-.19*overlap*detail;
                  `);
                };
              }
              if(m.name.endsWith("twill trousers")){
                local.color.set("#262931");local.metalness=0;local.roughness=.91;
              }
              if(m.name.endsWith("Ref shell")){local.color.set("#15191d");local.roughness=.44;}
              if(m.name.endsWith("Official stripes")){
                local.color.set(0xffffff);
                local.onBeforeCompile=shader=>{
                  shader.uniforms.armband={value:new THREE.Color(kit.trim)};
                  shader.vertexShader="attribute float refCuff;varying float cuff;varying vec3 refereePanel;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nrefereePanel=position;cuff=refCuff;");
                  shader.fragmentShader="varying float cuff;varying vec3 refereePanel;uniform vec3 armband;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float seam=refereePanel.x+.0026*sin(refereePanel.y*52.+refereePanel.x*24.);
                    float stripe=.5+.5*clamp(-sin(seam*138.23)/max(.165,fwidth(seam)*98.),-1.,1.);
                    vec3 cloth=mix(vec3(.015,.019,.023),vec3(.84),stripe);
                    float fold=.5+.5*sin(refereePanel.y*76.+sin(refereePanel.z*37.)+refereePanel.x*21.);
                    cloth*=.94+.08*fold;
                    // Linesmen wear uninterrupted stripes. Referees have two bands.
                    float sleeve=smoothstep(.208,.248,abs(refereePanel.x+.037))*step(.45,armband.r);
                    float band=smoothstep(1.23,1.24,refereePanel.y)*(1.-smoothstep(1.35,1.36,refereePanel.y));
                    float collar=smoothstep(1.523,1.535,refereePanel.y-.83*pow(abs(refereePanel.x+.04),1.46));
                    float rib=max(collar,smoothstep(.72,.76,cuff));
                    vec3 edge=vec3(.014,.017,.023)*(.94+.14*fold);
                    vec3 suit=mix(mix(cloth,armband,sleeve*band),edge,rib);
                    // Bound V-neck, narrow zipper tape, woven chest patches.
                    vec2 front=refereePanel.xy+vec2(.037,-1.429);
                    float frontPanel=smoothstep(.13,.21,refereePanel.z);
                    float zipLine=(1.-smoothstep(.005,.007,abs(front.x)))*
                      smoothstep(-.075,-.068,front.y)*frontPanel;
                    suit=mix(suit,vec3(.025,.027,.031),zipLine);
                    float glint=(1.-smoothstep(.0008,.0023,abs(front.x)))*zipLine;
                    suit+=vec3(.2,.22,.26)*glint*(.66+.34*step(0.,sin(front.y*1450.)));
                    vec2 breastTag=(front-vec2(.092,-.041))/vec2(.041,.045);
                    float rim=max(max(abs(breastTag.x)+.62*max(0.,-breastTag.y-.39),abs(breastTag.y)),breastTag.y+.24*abs(breastTag.x));
                    float inner=1.-smoothstep(.71,.81,rim);
                    float iceMark=1.-smoothstep(.23,.36,abs(breastTag.y-.52*breastTag.x));
                    vec3 crest=mix(vec3(.44,.49,.56),mix(edge,vec3(.33,.4,.51),iceMark),inner);
                    suit=mix(suit,crest,(1.-smoothstep(.90,1.,rim))*frontPanel);
                    diffuseColor.rgb*=suit;
                  `);
                };
              }
              if (/Knit|Sock|Jersey|Trim|Official stripes/.test(m.name)){local.roughness=.95;local.metalness=0;}
              const fabricName = m.name.slice(role.length + 1);
              if (["Knit", "Sock"].includes(fabricName))
                local.map = fabric(fabricName);
              if(fabricName==="Sock"){
                local.onBeforeCompile=shader=>{
                  shader.vertexShader="attribute vec3 shinChart; varying vec3 stockingPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",
                    "#include <begin_vertex>\nstockingPoint=shinChart;");
                  shader.fragmentShader="varying vec3 stockingPoint;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    vec2 weave=vec2(stockingPoint.x+stockingPoint.z*.65,stockingPoint.y)*vec2(880.,660.);
                    float yarn=sin(weave.x+.65*cos(weave.y))*cos(weave.y);
                    float woven=1.-smoothstep(.6,3.,length(fwidth(weave)));
                    float crease=sin(stockingPoint.y*116.+1.8*sin(25.*stockingPoint.x)+5.*stockingPoint.z);
                    float ankle=smoothstep(.22,.38,stockingPoint.y);
                    float patella=1.-smoothstep(.055,.122,abs(stockingPoint.y));
                    float padSide=1.-smoothstep(.006,.026,abs(stockingPoint.z-.024));
                    float sideSeam=abs(stockingPoint.z+.043);
                    float tape=abs(abs(stockingPoint.y-.204)-.064);
                    float thread=1.-smoothstep(.0012,.002+fwidth(sideSeam),sideSeam);
                    float wrap=1.-smoothstep(.006,.009+fwidth(tape),tape);
                    float elastic=.065*crease*(ankle+padSide*.47)+.067*patella;
                    diffuseColor.rgb*=1.+yarn*.085*woven+elastic-.083*padSide-.165*thread-.053*wrap;
                    // Overlapping transparent shin tape holds the sock to the
                    // pad. Both tape and crease shading travel on the chart.
                    float arc=stockingPoint.y+.117*stockingPoint.x+.018*stockingPoint.z;
                    float over=abs(arc-.157),under=abs(arc-.276-.063*stockingPoint.x);
                    float roll=min(over,under);
                    float aa=clamp(fwidth(roll),.0004,.013);
                    float vinyl=1.-smoothstep(.010,.011+aa,roll);
                    float rim=1.-smoothstep(.0006,.0012+aa,abs(roll-.009));
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.805,.854),.054*vinyl+.04*rim*woven);
                  `).replace("#include <roughnessmap_fragment>",`
                    #include <roughnessmap_fragment>
                    roughnessFactor=mix(.89,.34,vinyl);
                  `);
                };
              }
              copy = local;
              palette.set(m, copy);

            }
            if(role==="skater" && m.name.endsWith("Blade tape")){
              const tape=copy.clone() as THREE.MeshStandardMaterial;
              const wrap=copy.onBeforeCompile.bind(copy);
              tape.userData.seatTape=this.tapeShade;
              tape.customProgramCacheKey=()=>"stick-tape-wear";
              tape.onBeforeCompile=(shader,renderer)=>{
                wrap(shader,renderer);
                shader.uniforms.tapeShade=this.tapeShade;
                shader.fragmentShader="uniform float tapeShade;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=1.-.19*overlap*detail;",`
                  float edge=1.-smoothstep(.017,.039,tapePoint.y);
                  float scuffed=.025*edge*(.5+.5*detail*sin(wrap*4.));
                  float yarn=sin(3000.*tapePoint.y+wrap*.44)*cos(88.*wrap);
                  float heel=fract(wrap*.176+tapePoint.y*5.7);
                  float wax=smoothstep(.33,.9,heel)*smoothstep(.0,.018,tapePoint.y);
                  float thread=1.-smoothstep(.009,.058,abs(fract(wrap)-.64));
                  diffuseColor.rgb=vec3(.92,.97,1.)*(tapeShade*(1.-.37*edge)+scuffed)*(1.-.36*overlap*detail);
                  diffuseColor.rgb*=1.+detail*(.163*yarn-.24*wax+.18*thread);
                  diffuseColor.rgb+=vec3(.046,.052,.058)*detail*thread;
                `);
              };
              this.personalMaterials.push(tape);return tape;
            }
            // Both cuts use ink on the deformed cloth. A separate nameplate
            // can stand centimetres off the keeper's back in a butterfly.
            if((role==="skater" || role==="goalie") && m.name.includes("Cloth ")){
              const cloth=copy.clone() as THREE.MeshStandardMaterial;
              const base=copy.onBeforeCompile.bind(copy);
              cloth.customProgramCacheKey=()=>"knit-with-roster-"+Boolean(crest);
              cloth.onBeforeCompile=(shader,renderer)=>{
                base(shader,renderer);
                this.sweater.install(shader);
                shader.uniforms.rosterInk=this.jerseyInk;
                shader.uniforms.contrastArm={value:kit.away && kit.abbr==="DET"?1:0};
                shader.uniforms.nameTape={value:new THREE.Color(kit.jersey)};
                shader.uniforms.readDirection=this.inkMirror;
                shader.fragmentShader="uniform sampler2D rosterInk; uniform float readDirection,contrastArm; uniform vec3 nameTape;\n"+shader.fragmentShader.replace("diffuseColor.rgb*=dye;",`
                  diffuseColor.rgb*=dye;
                  // Unroll around the outer biceps in bind space. Avoid
                  // ghost digits on the forearm when the wrist bends back.
                  if(bodyPanel<.47 && cut.z>.14 && cut.y>.103 && cut.y<.23){
                    float arc=atan(cut.x,cut.z);
                    vec2 digits=vec2(.5-.425*arc*readDirection,.56+(cut.y-.166)/.184);
                    if(digits.x>.04 && digits.x<.96 && digits.y>.283 && digits.y<.844){
                      vec4 mark=texture2D(rosterInk,digits);
                      diffuseColor.rgb=mix(diffuseColor.rgb,mix(mark.rgb,vec3(.92),contrastArm),mark.a);
                    }
                  }
                  vec2 uvInk=vec2(.5-(patternPoint.x+.037)*readDirection/.408,(1.502-patternPoint.y)/.46);
                  // The letter sits above the crest on the player's left.
                  // Use the physical coordinates of the bib on mirrored rigs.
                  if(bodyPanel>.5 && patternPoint.z>.025+.68*(patternPoint.y-1.22)){
                    vec2 localLetter=vec2((patternPoint.x+.037)*readDirection-.124,1.412-patternPoint.y);
                    vec2 markUV=vec2(.5,.922)+localLetter*vec2(2.04,1.91);
                    if(abs(markUV.x-.5)<.087 && abs(markUV.y-.922)<.069){
                      vec4 badgeInk=texture2D(rosterInk,markUV);
                      diffuseColor.rgb=mix(diffuseColor.rgb,badgeInk.rgb,badgeInk.a);
                    }
                  }
                  // Test against the sloping back, not a fixed Z plane:
                  // a flat cutoff clips the first letters over a raised pad.
                  float backDepth=patternPoint.z-.66*(patternPoint.y-1.22);
                  if(all(greaterThanEqual(uvInk,vec2(0.))) && all(lessThanEqual(uvInk,vec2(1.,.839))) && bodyPanel>.5 && backDepth<-.016){
                    vec2 tapeDist=abs(uvInk-vec2(.5,.117))-vec2(.483,.075);
                    float edgeDist=max(tapeDist.x,tapeDist.y);
                    float edgeAA=clamp(fwidth(edgeDist),.001,.014);
                    float facing=1.-smoothstep(-edgeAA,edgeAA,edgeDist);
                    float hemThread=1.-smoothstep(.001,.0035+edgeAA,abs(edgeDist+.006));
                    diffuseColor.rgb=mix(diffuseColor.rgb,nameTape*(.89-.18*hemThread),.67*facing);
                    vec4 ink=texture2D(rosterInk,uvInk);
                    float sewn=texture2D(rosterInk,uvInk-vec2(.0028,.004)).a;
                    float braid=sin(uvInk.x*451.+uvInk.y*588.)*
                      (1.-smoothstep(.002,.011,length(fwidth(uvInk))));
                    diffuseColor.rgb*=1.-.56*sewn*(1.-ink.a);
                    diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*(1.+.092*braid+.18*(1.-sewn)),ink.a);
                  }`);
              };
              if(role==="skater")registerCloth(cloth,copy.uuid,this.jerseyInk,this.inkMirror,this.sweater);
              this.personalMaterials.push(cloth);
              return cloth;
            }
            if(role==="coach"){
              const shared=staffMaterials.get(copy);
              if(shared)return shared;
              const mat=copy.clone() as THREE.MeshStandardMaterial;
              staffMaterials.set(copy,mat);
              const seed=stableHash(this.identity?.id ?? "staff");
              const support=this.identity?.name==="Athletic trainer"||this.identity?.name==="Equipment manager";
              const profile=faceData.profiles[("r"+seed%PORTRAIT_COUNT) as keyof typeof faceData.profiles];
              const skin=new THREE.Color().setRGB(profile[1],profile[2],profile[3],THREE.SRGBColorSpace);
              mat.metalness=0;
              if(/wool|trousers|worsted lapel/.test(m.name)){
                mat.color.set(kit.jersey);
                mat.color.multiplyScalar(m.name.endsWith("lapel") ? 1.4 : 1);
                mat.roughness=.92;
              }
              else if(m.name.includes("Skin |") || m.name.endsWith("hands"))mat.color.copy(skin);
              else if(/Espresso|hair|Hair|Eyebrows|cropped/.test(m.name)){
                mat.color.set(["#393331","#574033","#817770","#302721"][seed%4]);
                mat.roughness=.86;
              }
              else if(m.name.endsWith("collar") || m.name.includes("sclera"))mat.color.set("#d5dadc");
              else if(m.name.endsWith("teal")){
                mat.color.set(kit.trim).multiplyScalar(.57);
                mat.roughness=.54;
                mat.onBeforeCompile=shader=>{
                  shader.vertexShader="varying float weave;\n"+shader.vertexShader.replace("#include <begin_vertex>",
                    "#include <begin_vertex>\nweave=(position.y-.64*position.x)*51.;");
                  shader.fragmentShader="varying float weave;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float stripe=1.-smoothstep(.012,.065+min(.21,fwidth(weave)),abs(fract(weave)-.5));
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.62,.56),stripe*.57*(1.-smoothstep(.16,.53,fwidth(weave))));
                  `);
                };
              }
              else mat.color.set(m.name.endsWith("wool") || m.name.endsWith("lapel") ? kit.jersey : "#262931");
              if(support && /wool|worsted lapel|collar/.test(m.name)){
                // Medical and equipment staff wear club warmups. This also
                // closes the very bright shirt triangle on a tieless jacket.
                mat.color.set("#1c222c").lerp(new THREE.Color(kit.trim),.16);
                mat.roughness=.74;
                mat.onBeforeCompile=shader=>{
                  shader.uniforms.clubThread={value:new THREE.Color(kit.trim)};
                  shader.vertexShader="varying vec3 jacket;\n"+shader.vertexShader.replace("#include <begin_vertex>",
                    "#include <begin_vertex>\njacket=position;");
                  shader.fragmentShader="varying vec3 jacket;uniform vec3 clubThread;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    float ft=smoothstep(.058,.096,jacket.z);
                    float placket=abs(jacket.x);
                    float threadAA=clamp(fwidth(placket),.001,.022);
                    float zip=ft*(1.-smoothstep(.002,.005+threadAA,placket));
                    float seam=abs(jacket.y-1.292-.39*placket);
                    float piping=1.-smoothstep(.003,.005+threadAA,seam);
                    float yoke=smoothstep(.002,.015,jacket.y-1.286-.39*placket);
                    float sleeve=1.-smoothstep(.34,.55,jacket.y);
                    float arm=abs(jacket.y-.172);
                    float band=1.-smoothstep(.008,.009+threadAA,arm);
                    diffuseColor.rgb=mix(diffuseColor.rgb,clubThread,.42*yoke+.67*band*sleeve);
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.70,.79),.6*piping+.43*zip);
                    diffuseColor.rgb*=1.-.39*(1.-smoothstep(.018,.049,placket))*ft*(1.-zip);
                  `);
                };
              }
              if(m.name.includes("Corneal")){mat.transparent=true;mat.opacity=.09;mat.depthWrite=false;}
              if(m.name.includes("Skin |") && faces){
                mat.onBeforeCompile=shader=>{
                  shader.uniforms.portraits={value:faces};
                  shader.uniforms.staffTile={value:new THREE.Vector2(profile[0]%faceData.columns,Math.floor(profile[0]/faceData.columns))};
                  shader.vertexShader="varying vec3 headPos;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nheadPos=position;");
                  shader.fragmentShader="varying vec3 headPos; uniform sampler2D portraits; uniform vec2 staffTile;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                    #include <color_fragment>
                    vec2 uv=vec2(.5+(headPos.x-.002)/.17,.354+(.21-headPos.y)/.20);
                    float mask=(1.-smoothstep(.7,1.,length((uv-vec2(.5,.50))*vec2(2.,1.7))))*smoothstep(.025,.083,headPos.z);
                    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(portraits,(staffTile+clamp(uv,.01,.99))/vec2(${faceData.columns}.0,${faceData.rows}.0)).rgb,mask*.9);`);
                };
              }
              this.personalMaterials.push(mat);
              return mat;
            }
            if(faces && (m.name==="skater Equipment" || m.name==="goalie Equipment" || m.name==="official Equipment") && o instanceof THREE.SkinnedMesh){
              faceCarrier=o;
              const material=copy.clone() as THREE.MeshStandardMaterial;
              const base=copy.onBeforeCompile.bind(copy);
              material.customProgramCacheKey=()=>"head-underlay-"+role+"-"+Boolean(maps.keeper);
              material.onBeforeCompile=(shader,renderer)=>{
                base(shader,renderer);
                if(role==="goalie")paintMask(shader,this.jerseyInk,crest,maps.keeper);
                if(role==="skater"){
                  shader.uniforms.helmetDigits=this.jerseyInk;
                  shader.uniforms.digitDirection=this.inkMirror;
                  shader.vertexShader="varying vec3 shellPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
                    shellPoint=position;
                    // Flared temples, pressed side rails and a flatter crown.
                    float shellTop=smoothstep(1.70,1.79,position.y);
                    float centreLine=abs(position.x+.0388);
                    float ridge=1.-smoothstep(.002,.012,abs(centreLine-.043));
                    float sidePad=smoothstep(.058,.093,centreLine);
                    float headgear=shellSurface.x*smoothstep(1.643,1.734,position.y);
                    transformed.x+=headgear*sign(position.x+.0388)*sidePad*.005;
                    transformed.y+=headgear*(.0042*ridge*shellTop-.0045*(1.-sidePad)*(1.-shellTop)+.0018*shellTop);
                    transformed.z+=headgear*smoothstep(.339,.403,position.z)*(.004+.003*ridge);
                    // Stiff return flange over the temples and a stepped shell
                    // above the ear cups. Retain the visor and strap mounts.
                    vec2 temple=vec2(position.z-.286,position.y-1.727);
                    float flange=headgear*sidePad*(1.-smoothstep(.028,.070,abs(temple.x)));
                    float lipLine=temple.y-.28*temple.x;
                    transformed.x+=sign(position.x+.0388)*flange*(
                      .005*(1.-smoothstep(.002,.013,abs(lipLine)))+
                      .003*smoothstep(.008,.04,lipLine));
                    float spineLine=abs(centreLine-.021-.066*temple.x);
                    transformed.y+=headgear*shellTop*(.004*smoothstep(.006,.016,spineLine)-.002)
                      *(1.-smoothstep(.058,.093,centreLine));
                  `);
                  shader.fragmentShader="varying vec3 shellPoint;uniform sampler2D helmetDigits;uniform float digitDirection;\n"+shader.fragmentShader
                    .replace("#include <color_fragment>",`#include <color_fragment>
                      vec2 numberUV=vec2(.5+(shellPoint.x+.038)*digitDirection/.032,.56-(shellPoint.y-1.764)/.034);
                      // Injection moulded side plates with a stepped seam,
                      // three channels and visor fasteners in the shell's UV frame.
                      if(shellSurface.x>.84&&abs(shellPoint.x+.0388)>.065){
                        vec2 panel=vec2(shellPoint.z-.286,shellPoint.y-1.727);
                        float px=clamp(length(fwidth(panel)),.00045,.012);
                        float nearSide=(1.-smoothstep(.004,.012,px))*
                          (1.-smoothstep(.058,.079,abs(panel.x)));
                        float joint=panel.y-.28*panel.x;
                        float hollow=1.-smoothstep(.0008,.0016+px,abs(joint));
                        float rimLine=1.-smoothstep(.0004,.0012+px,abs(joint-.003));
                        float offsetY=joint-.02;
                        vec2 slot=vec2(max(0.,abs(panel.x+.014-.32*offsetY)-.013),
                          offsetY-.012*clamp(floor(offsetY/.012+.5),0.,2.));
                        float radius=length(slot);
                        float vent=1.-smoothstep(.0024,.0034+px,radius);
                        float trimLine=1.-smoothstep(.0007,.0016+px,abs(radius-.0041));
                        diffuseColor.rgb*=1.+nearSide*(.27*rimLine-.63*hollow+.27*trimLine);
                        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.011,.016),nearSide*vent);
                        vec2 lug=vec2(panel.x-.039,abs(joint+.016)-.009);
                        float boss=length(lug);
                        float cut=1.-smoothstep(.0004,.0008+px,min(abs(lug.x),abs(lug.y)));
                        float brightness=.39-.26*cut+.17*clamp(lug.y/.005,-1.,1.);
                        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017),nearSide*(1.-smoothstep(.005,.006+px,boss)));
                        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.97,1.)*brightness,nearSide*(1.-smoothstep(.003,.004+px,boss)));
                      }
                      // Back number on the shell itself. Reverse the local
                      // chart for the view from behind and keep the player's
                      // actual jersey ink on both sides of the helmet.
                      if(shellSurface.x>.85&&shellPoint.z<.246){
                        vec2 n=vec2(.5-(shellPoint.x+.038)*digitDirection/.074,.56-(shellPoint.y-1.719)/.074);
                        float d=abs(shellPoint.x+.038);
                        float h=shellPoint.y-1.726;
                        float aa=clamp(fwidth(h)+fwidth(d),.0004,.012);
                        float detail=1.-smoothstep(.004,.012,aa);
                        float lip=abs(shellPoint.y-1.67-.017*smoothstep(.04,.112,d));
                        float rail=abs(d-.062+.27*h);
                        float join=1.-smoothstep(.0008,.0015+aa,lip);
                        float channel=(1.-smoothstep(.0012,.0023+aa,rail))*smoothstep(-.046,-.016,h);
                        float bevel=1.-smoothstep(.0005,.0013+aa,abs(rail-.0034));
                        float hole=length(vec2(max(0.,abs(d-.041-.24*h)-.010),h-.022));
                        float shadow=1.-smoothstep(.003,.004+aa,hole);
                        diffuseColor.rgb*=1.+detail*(.19*bevel*step(-.021,h)-.36*channel-.64*join);
                        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.01,.014),shadow*detail);
                        if(n.x>0.&&n.x<1.&&n.y>.27&&n.y<.85){
                          vec4 label=texture2D(helmetDigits,n);
                          diffuseColor.rgb=mix(diffuseColor.rgb,label.rgb,label.a);
                        }
                      }
                      // Recessed front vents and moulded rails follow the
                      // curvature of the helmet. Fade small edges at distance.
                      if(shellSurface.x>.8 && shellPoint.z>.317){
                        float lateral=abs(shellPoint.x+.038);
                        float h=shellPoint.y-1.762;
                        float side=lateral-.046-.25*h;
                        float px=clamp(fwidth(side)+fwidth(h),.0005,.008);
                        vec2 slot=vec2(max(0.,abs(side)-.008),h-.004);
                        float d=length(slot);
                        // Second pair of intake slots and a recessed lower lip.
                        vec2 brow=vec2(max(0.,abs(lateral-.059)-.009),h+.010-.18*(lateral-.059));
                        d=min(d,length(brow));
                        float groove=abs(lateral-.067+.32*h);
                        float frame=1.-smoothstep(.004,.005+px,d);
                        float cut=1.-smoothstep(.0025,.0039+px,d);
                        float rail=(1.-smoothstep(.001,.002+px,groove))*smoothstep(-.012,.003,h);
                        float edge=1.-smoothstep(.0004,.0016+px,abs(groove-.0035));
                        float close=1.-smoothstep(.003,.008,px);
                        diffuseColor.rgb*=1.+close*(.21*edge*step(.0,h)-.49*rail+.34*frame);
                        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.007,.013),cut*close);
                      }
                      if(shellSurface.x>.9 && shellPoint.z>.375 && numberUV.x>0. && numberUV.x<1. && numberUV.y>.27 && numberUV.y<.85){
                        vec4 numberInk=texture2D(helmetDigits,numberUV);
                        diffuseColor.rgb=mix(diffuseColor.rgb,numberInk.rgb,numberInk.a);
                      }`);
                }
                shader.uniforms.cheekColor={value:this.cheekColor};
                shader.uniforms.hasSurface=this.hasSurface;
                shader.uniforms.strapDrop=this.strapDrop;
                shader.uniforms.beardDensity=this.beardDensity;
                // Officials share the bind pose, but don't have the painted
                // blocker and skate relief channels of the two playing rigs.
                if(role==="official"){
                  shader.vertexShader="varying vec3 bindPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nbindPoint=position;");
                  shader.fragmentShader="varying vec3 bindPoint;\n"+shader.fragmentShader;
                }
                shader.vertexShader="uniform float hasSurface,strapDrop; varying float skinSide;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
                  #include <begin_vertex>
                  float skin=float(color.r>color.g*1.16 && color.g>color.b*1.035);
                  float x=abs(position.x+.037);
                  float eyes=(1.-smoothstep(.050,.057,x))*(1.-smoothstep(.010,.018,abs(position.y-1.705)))
                    *smoothstep(.339,.36,position.z)*(1.-smoothstep(.383,.395,position.z));
                  skinSide=skin*smoothstep(.08,.2,color.r)*smoothstep(1.48,1.56,position.y)*(1.-smoothstep(1.74,1.765,position.y));
                  // Keep the original ears, neck, helmet hardware, strap and cage.
                  // Retract only the stock face behind the photographic surface.
                  float cheekEdge=smoothstep(.22,.297,position.z)*(1.-smoothstep(1.605,1.667,position.y));
                  float front=max(skin,eyes)*max(cheekEdge,smoothstep(.252,.325,position.z))*smoothstep(1.56,1.602,position.y)
                    *(1.-smoothstep(1.737,1.763,position.y))*hasSurface;
                  transformed.z-=.067*front;
                  transformed.x-=(position.x+.037)*(.21+.26*cheekEdge)*front;
                  ${role==="skater"?`
                  // The black chin strap is part of the shared equipment.
                  // Leave the rivet fixed and clear the moving mandible.
                  float tape=1.-step(.004,distance(color.rgb,vec3(.01229,.01681,.02315)));
                  tape*=smoothstep(.255,.293,position.z)*smoothstep(1.562,1.575,position.y)*
                    (1.-smoothstep(1.628,1.66,position.y))*hasSurface;
                  float under=smoothstep(.29,.348,position.z);
                  transformed.x+=tape*.004*clamp((position.x+.039)/.056,-1.,1.);
                  transformed.y-=tape*(.0028+under*(-.0028+strapDrop*.94));
                  transformed.z+=tape*.002*under;
                  `:""}
                `);
                shader.fragmentShader="uniform vec3 cheekColor; uniform float beardDensity; varying float skinSide;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
                  #include <color_fragment>
                  float beneathChin=1.-smoothstep(1.58,1.67,bindPoint.y);
                  float nape=1.-smoothstep(.178,.26,bindPoint.z);
                  float hairline=smoothstep(1.627,1.663,bindPoint.y)*nape;
                  float tendon=abs(abs(bindPoint.x+.037)-.039-.38*(bindPoint.y-1.54));
                  float collarAO=1.-smoothstep(1.514,1.574,bindPoint.y);
                  vec3 skinTint=cheekColor*(1.-.21*beneathChin-.12*collarAO);
                  float throat=smoothstep(.218,.328,bindPoint.z)*(1.-smoothstep(1.591,1.62,bindPoint.y));
                  float underJaw=throat*smoothstep(1.546,1.595,bindPoint.y);
                  skinTint*=1.-.29*throat-.26*underJaw;
                  skinTint=mix(skinTint,vec3(.039,.022,.018),beardDensity*underJaw*.81);
                  skinTint*=vec3(1.035,.989,.96)*(1.+beneathChin*.069*exp(-tendon*168.));
                  diffuseColor.rgb=mix(diffuseColor.rgb,mix(skinTint,vec3(.041,.024,.016),hairline*.86),.92*skinSide);
                `);
              };
              if(role==="skater")registerShell(material,copy.uuid,this.jerseyInk,this.inkMirror,{
                tone:this.cheekColor,strap:this.strapDrop,beard:this.beardDensity,face:this.hasSurface
              });
              this.faceMaterial=material;
              return material;
            }
            return copy;
          };
          o.material = Array.isArray(o.material)
            ? o.material.map(tint)
            : tint(o.material);
          if (o instanceof THREE.SkinnedMesh) {
            // Personal ink gives each player a different material id. Without
            // grouping, Three rebinds the knit, shell and face programs for
            // every single skater in both the broadcast and reflection views.
            // Keep the glass, decals, shadows and any explicit layers intact.
            const m=o.material;
            if(!Array.isArray(m) && !m.transparent && m.depthWrite && m.depthTest && !o.renderOrder){
              if(m.name==="skater Equipment")o.renderOrder=-.72;
              else if(m.name.startsWith("skater Cloth "))o.renderOrder=-.73;
            }
            this.bounds.add(o);
            if(Array.isArray(o.material))o.material.forEach(skipEmptyBones);
            else skipEmptyBones(o.material);
          }
          o.frustumCulled = !(o instanceof THREE.SkinnedMesh);
          o.userData.shared = true;
        });
        if(faces && headData && faceCarrier){
          const joint=faceCarrier.skeleton.bones.findIndex(b=>(b.userData.name??b.name)==="Head");
          if(joint>=0){
            this.head=new PlayerHead(headData,faces,faceCarrier,joint,false,maps.complexion);
            if(role==="skater"){
              this.releaseMount=attachHelmetFittings(this.head.mesh);
              this.flow=new HelmetFlow(this.head.mesh);
            }
            if(this.identity)this.assignHead(this.identity);
          }
        }
        if(role==="coach"){
          // The coach uses rigid GLB pivots. The free hand is opposite the tablet.
          this.visual.traverse(node=>{
            const name:string=node.userData.name??node.name;
            if(name.startsWith("Coach head pivot")){
              this.bones.set("Head",node);
              const traits=stableHash(this.identity?.id ?? "staff");
              node.scale.multiply(new THREE.Vector3(.90+(traits&255)/1200,.94+((traits>>>8)&255)/2000,.92+((traits>>>16)&255)/1550));
            }
            const support=this.identity?.name==="Athletic trainer" || this.identity?.name==="Equipment manager";
            if((support || this.identity?.name==="Head coach") && /tablet/i.test(name))node.visible=false;
            if(support && /Woven club tie/i.test(name))node.visible=false;
            if(name.startsWith("Coach shoulder")){
              const side=node.position.x>0?"L":"R";
              this.bones.set("UpperArm."+side,node);
              node.traverse(child=>{
                const label:string=child.userData.name??child.name;
                if(label.startsWith("Coach elbow"))this.bones.set("Forearm."+side,child);
                if(label.startsWith("Coach hand"))this.bones.set("Hand."+side,child);
              });
            }
          });
          const pivot=this.bones.get("Head");
          if(pivot && headData && faces && this.identity){
            for(const old of pivot.children)old.visible=false;
            const key=stableHash(this.identity.id);
            pivot.scale.set(1.022+(key&255)/2400,.984+((key>>>8)&255)/3800,1.006);
            this.head=new PlayerHead(headData,faces,pivot,-1,true,maps.complexion);
            this.assignHead(this.identity);
            this.releaseMount=staffHead(pivot,this.cheekColor,key,this.identity.name==="Head coach");
          }
        }
        const top=this.bones.get("Hand.R"), lower=this.bones.get("Hand.L");
        if(role==="official" && top?.parent){
          // Same longitudinal axis and palm face used to build the bare hand.
          const wrist=top.getWorldPosition(new THREE.Vector3());
          const finger=wrist.clone().sub(top.parent.getWorldPosition(new THREE.Vector3())).normalize();
          const across=new THREE.Vector3(0,1,0).cross(finger).normalize().negate();
          const normal=finger.clone().cross(across).normalize();
          if(normal.z<0)normal.negate();
          this.palmSocket=top.worldToLocal(wrist.addScaledVector(finger,.024).addScaledVector(normal,.03015));
          const inverse=top.getWorldQuaternion(new THREE.Quaternion()).invert();
          normal.applyQuaternion(inverse);finger.applyQuaternion(inverse);
          this.palmBasis=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4()
            .makeBasis(normal.clone().cross(finger),normal,finger)).invert();
        }
        if(role==="official"){
          for(const wrist of [top,lower])if(wrist)this.armRest.set(wrist,wrist.quaternion.clone());
          const head=this.bones.get("Head");
          if(head)this.gazeBind=new THREE.Vector3(0,0,1).applyQuaternion(this.modelRotation(head).invert());
        }
        if(role==="skater" || role==="goalie"){
          const chest=this.bones.get("Chest");
          if(chest)this.chestBindInverse=this.modelRotation(chest).invert();
          const head=this.bones.get("Head");
          if(head){
            this.gazeBind=new THREE.Vector3(0,0,1).applyQuaternion(this.modelRotation(head).invert());
            this.headOffset=head.position.clone();
          }
          for(const side of ["L","R"]){
            const boot=this.bones.get("Foot."+side);
            if((role==="skater" || role==="goalie") && boot)this.skateRest.set(boot,this.modelRotation(boot));
            const hand=this.bones.get("Hand."+side),fore=this.bones.get("Forearm."+side);
            if(role==="goalie" && hand){
              const rest=this.modelRotation(hand);
              this.goaliePalmBasis.set(side,rest);
              // Palm coordinates of the web between the two pocket stays.
              if(side==="L")this.catcherSocket=new THREE.Vector3(.021,.124,.052).applyQuaternion(rest.clone().invert());
            }
            if(fore && hand?.parent===fore){
              const shell=this.cuff?this.cuff.clone():(this.cuff=makeCuff(kit.jersey,kit.trim,role==="goalie"));
              shell.name="Floating glove cuff "+side;
              shell.position.copy(hand.position);
              shell.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),hand.position.clone().normalize());
              if(role==="skater"){
                // The exported forearm ends at the wrist crease, but Hand
                // targets the centre of a closed glove. Offset the pivot and
                // its cuff together. Never scale the shaft or hand geometry.
                for(const bone of [fore,hand]){
                  const offset=bone.position.clone().multiplyScalar(bone===fore?1.073:1.274);
                  this.armLinks.push({bone,offset});
                  if(bone===hand){
                    shell.position.copy(offset);
                    positionUnderCuff(shell,side==="L");
                    shell.scale.y*=1.24;
                  }
                }
              }
              fore.add(shell);
            }
            if(fore && hand?.parent===fore)this.wristLinks.push({
              fore,hand,inverse:hand.quaternion.clone().invert(),axis:hand.position.clone().normalize(),roll:0,motion:new WristMotion()
            });
          }
        }
        if(role==="skater" && top && lower){
          this.gripOffset=top.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
          this.gripRotation=top.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(lower.getWorldQuaternion(new THREE.Quaternion()));
          const heel=new THREE.Vector3();
          if(this.bladePoint(heel)){
            this.bladeRoll=1;const toe=new THREE.Vector3();this.bladePoint(toe);this.bladeRoll=0;
            this.toeRest=toe.sub(heel).normalize();
            this.shaftRest=heel.sub(top.getWorldPosition(new THREE.Vector3()));
            this.palmRest=top.getWorldQuaternion(new THREE.Quaternion());
            // In the skater GLB the tape and carbon have distinct bind
            // centres. The grip belongs in the crook of the thumb. Measure
            // its transverse offset in the glove, not in the turning stick.
            const inv=this.palmRest.clone().invert();
            this.buttSocket=new THREE.Vector3(.001,.001,.012).applyQuaternion(inv);
            this.tapeCentre=new THREE.Vector3(-.004,-.003,.041).applyQuaternion(inv);
            for(const link of this.wristLinks){
              const rest=link.hand.getWorldQuaternion(new THREE.Quaternion());
              link.handle=this.shaftRest.clone().normalize().applyQuaternion(rest.invert());
            }
            for(const side of ["L","R"])for(const joint of ["UpperArm","Forearm","Hand"]){
              const bone=this.bones.get(joint+"."+side);
              if(bone)this.armRest.set(bone,bone.quaternion.clone());
            }
          }
        }
        if(role==="skater" || role==="goalie"){
          const parts=role==="goalie"?["Spine","Chest","Neck","Head"]:
            ["Pelvis","Spine","Chest","Neck","Head","Thigh.L","Thigh.R","Shin.L","Shin.R","Foot.L","Foot.R","UpperArm.L","UpperArm.R","Forearm.L","Forearm.R"];
          for(const name of parts){
            const bone=this.bones.get(name);
            if(bone)this.filteredJoints.push(bone);
          }
        }
        driver.useModelJoints();
        this.root.add(this.visual);
        this.projected.bind(this.visual);
        // Keep all armature transforms live for animation, but don't ask
        // WebGLRenderer to traverse bone-only branches in every colour,
        // shadow and mirror pass. Preserve branches carrying accessories.
        const boneOnly=(node:THREE.Object3D):boolean=>
          node instanceof THREE.Bone && node.children.every(boneOnly);
        for(const bone of this.bones.values()){
          if(boneOnly(bone))bone.visible=false;
        }
        deferBoneEuler(this.bones.values());
        cachePoseTransforms(this.root,this.bones.values());
        cacheModelQueries(this.root,this.visual);
        shareSkinFrame(this.visual);
        // A rendered slot can dress many different players. Take the
        // reference pose once, before the first clip or procedural solve.
        for(const bone of this.bones.values()){
          this.restPose.push({bone,position:bone.position.clone(),rotation:bone.quaternion.clone()});
        }
        if(this.iceShadows)this.setIceShadows(this.iceShadows);
        this.mixer = new THREE.AnimationMixer(this.visual);
        for (const clip of g.animations)
          this.actions.set(clip.name, this.mixer.clipAction(clip));
        this.root.userData.matchNight = role;
        this.play("Watching play");
      })
      .catch((error) =>
        console.error("Could not load Match Night " + role, error),
      );
  }
  // Two-link reach for the referee: keep the elbow on its natural side and
  // bring one glove onto the opposite wrist for the holding signal.
  private reachArm(side:"L"|"R", target:THREE.Vector3, pole:THREE.Vector3, rod?:THREE.Vector3) {
    const upper=this.bones.get("UpperArm."+side),fore=this.bones.get("Forearm."+side),hand=this.bones.get("Hand."+side);
    if(!upper || !fore || !hand || !this.visual)return;
    const visual=this.visual;
    const point=(bone:THREE.Object3D)=>jointOrigin(visual,bone);
    const origin=point(upper),elbow=point(fore),end=point(hand);
    const chest=this.bones.get("Chest");
    if(chest && (this.role==="skater" || this.role==="goalie")){
      const sternum=point(chest),sign=side==="L"?1:-1;
      const clearance=THREE.MathUtils.clamp(1-Math.abs(target.y-sternum.y)/.34,0,1);
      if(clearance>0 && Math.abs(target.x-sternum.x)<.23){
        target.z=Math.max(target.z,sternum.z+(.19-Math.abs(target.x-sternum.x)*.28)*clearance);
      }
      pole.x=sternum.x+sign*Math.max(.23,sign*(pole.x-sternum.x));
    }
    const l1=origin.distanceTo(elbow),l2=elbow.distanceTo(end),axis=target.clone().sub(origin);
    // Prevent a folded elbow from meeting the shoulder, and retain a little
    // bend at full extension. The shoulder, elbow and wrist remain connected.
    const minBend=this.role==="goalie"?.395:.36;
    const d=THREE.MathUtils.clamp(axis.length(),Math.max(Math.abs(l1-l2)+.001,minBend*(l1+l2)),(l1+l2)*(this.role==="skater"?.945:.975));
    if(axis.lengthSq()<1e-8)return;
    axis.normalize();
    const x=(l1*l1-l2*l2+d*d)/(2*d);
    const bend=pole.sub(origin);bend.addScaledVector(axis,-bend.dot(axis));
    if(this.role==="skater" || this.role==="goalie"){
      // Carry the bend plane with the rotating shoulder line. Parallel
      // transport through a folded arm instead of flipping the elbow pole.
      const other=this.bones.get(side==="L"?"UpperArm.R":"UpperArm.L");
      const out=other?origin.clone().sub(point(other)):new THREE.Vector3(side==="L"?1:-1,0,0);
      out.y=0;out.normalize();
      const tucked=Math.max(0,(side==="L"?1:-1)*this.hipSide)*this.press;
      const cross=this.role==="skater" && this.currentState==="play" ?
        THREE.MathUtils.smoothstep(-axis.dot(out),.34,.81) : 0;
      const lead=cross>0 ? new THREE.Vector3(-out.z,0,out.x).multiplyScalar((side==="L"?1:-1)*(rod && side==="L"?.17:.49)*cross) : undefined;
      const bias=out.clone().multiplyScalar(this.role==="goalie"?.24:.17-.065*tucked).add(new THREE.Vector3(0,-.099-.12*tucked,-.047+.088*tucked));
      // When the lower glove crosses the crest, take the elbow in
      // front of the ribs rather than letting it fold through the pads.
      if(lead)bias.add(lead);
      bend.addScaledVector(bias.addScaledVector(axis,-bias.dot(axis)),1);
      if(rod)wrapElbow(bend,axis,rod,l2,d-x,Math.sqrt(Math.max(0,l1*l1-x*x)),side==="R");
      // Re-solving the lower hand after correcting the shaft must not
      // apply several frames' worth of bend in a single displayed frame.
      const old=this.bendStart[side].clone();
      if(this.role==="skater")transportBend(old,this.axisStart[side],axis);
      else old.addScaledVector(axis,-old.dot(axis));
      if(old.lengthSq()>.001){
        old.normalize();
        if(bend.lengthSq()<.002)bend.copy(old);
        else{
          bend.normalize();
          // Constrain the elbow's angular speed on the circle around the
          // shoulder-to-wrist axis, including when a hand crosses the chest.
          const sin=old.clone().cross(bend).dot(axis);
          const turn=Math.atan2(sin,old.dot(bend));
          const rate=this.role==="goalie"?13:10;
          const dt=this.armStep;
          const angle=THREE.MathUtils.clamp(turn*(1-Math.exp(-22*dt)),-rate*dt,rate*dt);
          bend.copy(old).applyAxisAngle(axis,angle);
        }
      }
      const guard=this.guard;
      if(this.role==="skater" && guard.weight>.01){
        // The elbow can swivel round the shoulder-to-hand axis. Keep the
        // grip fixed and fold the sleeve out of the other skater's lane.
        // Limit the projection in that circle, not in world coordinates:
        // moving the elbow on its own would change both bone lengths.
        const radius=Math.sqrt(Math.max(0,l1*l1-x*x));
        const normal=new THREE.Vector3(guard.x,0,guard.z);
        const along=axis.dot(normal);
        const centre=origin.dot(normal)+x*along;
        const tangent=normal.addScaledVector(axis,-along);
        const room=guard.gap*.5-.112-centre;
        const span=radius*tangent.length();
        if(span>.015 && room<span){
          tangent.normalize();bend.normalize();
          const current=bend.dot(tangent);
          const goal=Math.max(-.52,room/span);
          if(current>goal){
            const rot=bend.clone().addScaledVector(tangent,-current);
            if(rot.lengthSq()>.0001){
              const next=THREE.MathUtils.lerp(current,goal,guard.weight);
              bend.copy(rot).setLength(Math.sqrt(Math.max(0,1-next*next))).addScaledVector(tangent,next);
            }
          }
        }
      }
      const pelvis=this.bones.get("Pelvis");
      if(this.role==="skater" && chest && pelvis && this.currentState==="play"){
        visual.updateWorldMatrix(true,false);
        const inverse=this.jointMatrix.copy(visual.matrixWorld).invert();
        this.elbowRoom.correct(bend,old,axis,origin,d,x,Math.sqrt(Math.max(0,l1*l1-x*x)),chest,pelvis,inverse,this.armStep,rod,side==="R",out);
      }
      this.elbowAxes[side].copy(axis);
      this.elbowPlanes[side].copy(bend).normalize();
    }
    bend.normalize();
    const joint=origin.clone().addScaledVector(axis,x).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-x*x)));
    const turn=(bone:THREE.Object3D,child:THREE.Object3D,to:THREE.Vector3)=>{
      const localTarget = jointLocal(visual,bone.parent!,to.clone());
      const from = child.position.clone().applyQuaternion(bone.quaternion).normalize();
      const direction = localTarget.sub(bone.position).normalize();
      this.saveRotation(bone);
      bone.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from, direction));
    };
    turn(upper,fore,joint);turn(fore,hand,origin.clone().addScaledVector(axis,d));
  }
  releaseWrist(toward?: {x:number; z:number}){
    // A replay can begin after the windup. Still show the follow-through.
    if(this.wristAge>=WRIST_END)this.trigger("wrist",toward);
    if(toward && toward.x*toward.x+toward.z*toward.z>.001)this.wristAim=Math.atan2(toward.x,toward.z);
    this.wristAge=Math.max(this.wristAge,WRIST_RELEASE);
  }
  // Both arms reach one rigid shaft. Solve in the unmirrored model basis:
  // extracting world quaternions past a negative scale reverses wrist twist.
  private balanceMotion=new TorsoBalance();
  private elbowRoom=new ElbowRoom();
  private armStep=1/60;
  private maskPitch=0;
  // Measure the composed animation, not individual clip angles. A ready
  // stance, a shuffle and a save used to each bend the torso independently.
  private fitSpine(keeper:boolean,celebrating:boolean,pressure:number){
    const pelvis=this.bones.get("Pelvis"),spine=this.bones.get("Spine"),chest=this.bones.get("Chest");
    const neck=this.bones.get("Neck"),head=this.bones.get("Head"),v=this.visual;
    if(!pelvis||!spine||!chest||!neck||!head||!v)return;
    const a=jointOrigin(v,pelvis);
    const axis=jointOrigin(v,neck).sub(a);
    const angle=Math.atan2(Math.hypot(axis.x,axis.z),axis.y);
    const cover=keeper && this.savePose ? this.savePose.low*this.savePose.settle:0;
    // Let a set goalie hinge from the waist without folding the mask
    // over the pads. Keep the low cover independent of the ready stance.
    const threatLean=Math.max(this.readyLoad,this.setWeight)*(1-this.butterflyWeight);
    const limit=keeper?.375+.146*threatLean+.056*this.butterflyWeight+.51*cover:
      celebrating?.265:.745+.063*pressure-.585*this.posture.rise;
    const correction=THREE.MathUtils.clamp((angle-limit)*(keeper?.92:celebrating?.76:.82),
      keeper?-.045-.48*cover:0,.51);
    if(Math.abs(correction)<.0001)return;
    const right=new THREE.Vector3(axis.z,0,-axis.x).normalize();
    for(const [joint,f] of [[spine,-.72],[chest,-.28],[neck,.42],[head,.40]] as const){
      this.saveRotation(joint);
      const local=right.clone().applyQuaternion(this.modelRotation(joint.parent!).invert());
      joint.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local,f*correction));
    }
  }
  private modelRotation(bone:THREE.Object3D){
    const q=bone.quaternion.clone();
    for(let p=bone.parent;p && p!==this.visual;p=p.parent)q.premultiply(p.quaternion);
    return q;
  }
  // The contact solver above uses a variable wrist-to-ice ray. It is
  // only a proposal for the heel, not a dimension of the rendered stick.
  // Fit both arms to a rigid handle before wrist roll and sleeve skinning.
  private closeHandle(dt:number,draw:boolean,holding:boolean,pressure=Infinity,control?:RigInput['bladeAim'],approach=false,gather=false,releasing=false,snap=false){
    const v=this.visual,stick=this.bones.get("StickSlide"),top=this.bones.get("Hand.R");
    const lower=this.bones.get("Hand.L"),shoulder=this.bones.get("UpperArm.R");
    const guide=this.bones.get("UpperArm.L");
    if(!v || !stick || !top?.parent || !lower?.parent || !shoulder || !guide ||
       !this.shaftRest || !this.palmRest || !this.gripRotation || !this.gripOffset)return;
    const axis=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert());
    const dir=axis.clone().applyQuaternion(this.modelRotation(stick));
    const radius=this.handleRadius(dir);
    const ray=this.shaftRest.length()+stick.position.dot(axis);
    const extra=radius-ray;
    const at=(joint:THREE.Object3D)=>jointOrigin(v,joint);
    const start=at(top), low=at(lower), high=at(shoulder), far=at(guide);
    const heel=start.clone().addScaledVector(dir,ray);
    const faceoff=draw || this.drawTime>0 && !control;
    const eye=this.bones.get("Head");
    const forehead=eye?at(eye):undefined;
    const elbow=at(top.parent),fore=at(lower.parent);
    const outer=.939*(high.distanceTo(elbow)+elbow.distanceTo(start));
    const inner=.365*outer/.939;
    const reach=.938*(far.distanceTo(fore)+fore.distanceTo(low));
    const span=this.palmSpacing??low.distanceTo(start);
    const wanted=start.clone();
    const orientation=this.modelRotation(top);
    const localGrip=this.gripOffset.clone().applyQuaternion(orientation);
    localGrip.addScaledVector(dir,-localGrip.dot(dir));
    const free=this.freeArm>.055;
    const last=this.lastButt;
    let slide=0,weight=0;
    if(holding || faceoff){
      // A receiver may put the puck almost under his skates. In a draw
      // or tight drag only, let both hands move down the rigid handle.
      if(faceoff)slide=.82*Math.max(0,extra);
      else if(this.wristAge>=WRIST_END && this.passTime<=0){
        const distance=Math.hypot(heel.x,heel.z);
        const close=1-THREE.MathUtils.smoothstep(distance,.28,.52);
        // Only choke up on a steep, short drag. Keep the glove below
        // the visor without taking the heel off the puck.
        const steep=THREE.MathUtils.smoothstep(-dir.y,.66,.89);
        const tuck=(1-THREE.MathUtils.smoothstep(distance,.565,.64))*steep*
          THREE.MathUtils.smoothstep(extra,.09,.205);
        const lift=start.y-dir.y*extra-Math.max(high.y,far.y)+.024;
        slide=Math.max(close*Math.max(0,extra-.165)*.72,tuck*THREE.MathUtils.clamp(lift,0,.135));
      }
      const front=far.clone().sub(high);front.y=0;front.normalize();
      front.set(-front.z,0,front.x);
      // In a two-hand carry draw the butt towards the outside hip.
      // Keep the stick lying across the body even under a check. The
      // upper hand should never have to reach up to the shoulder pad.
      // The first preparation frame of a wrister still belongs to the
      // carry. Give the shot control continuously as the load builds.
      const relaxed=!faceoff && !free;
      const loading=THREE.MathUtils.smoothstep(this.gripAction?.weight??0,.08,.8);
      if(control && relaxed && loading<1 && this.bladeEnds(this.lipA,this.bladeToe)){
        const centre=this.lipA.lerp(this.bladeToe,.16+.27*THREE.MathUtils.smoothstep(Math.hypot(heel.x,heel.z),.56,.94));
        const delta=v.worldToLocal(new THREE.Vector3(control.x,centre.y,control.z)).sub(v.worldToLocal(centre));
        // A receiver being checked may have to reach to the other side
        // of the skates. Give the elbow solve the real target first. The
        // sweep budget below still limits travel each frame.
        const radius=approach || gather ? 1.48 : .42;
        heel.addScaledVector(delta.clampLength(0,radius),(1-loading)*(control.weight??1));
      }
      // In a cross-body drag the puck may sit directly beneath the
      // top elbow. Extend forward instead of spearing the grip upwards.
      const under=1-THREE.MathUtils.smoothstep(Math.hypot(heel.x-high.x,heel.z-high.z),.14,.42);
      // The pad line is a limit even on open ice. In traffic the hands
      // have a smaller pocket, but a close touch on a rush also needs
      // room to slide instead of pushing the knob over the visor.
      const ceiling=Math.min(high.y-.15+.078*under,(high.y+far.y)*.5-.105+.038*under);
      const crowd=1-THREE.MathUtils.smoothstep(pressure,1.42,3.8);
      weight=relaxed?1-loading:0;
      const outside=high.clone().sub(far);outside.y=0;outside.normalize();
      const hand=wanted.clone(),rod=dir.clone(),delta=new THREE.Vector3();
      if(last && dt>0 && !faceoff)wanted.lerp(last,Math.exp(-dt*29));
      // Project each palm into its own reach sphere, then restore the
      // full length from the heel. The corrections move both elbows.
      for(let j=0;j<7;j++){
        rod.subVectors(heel,wanted).normalize();
        const length=this.handleRadius(rod)-slide;
        wanted.copy(heel).addScaledVector(rod,-length);
        if(weight>0 && wanted.y>ceiling){
          const excess=weight*(wanted.y-ceiling);
          wanted.addScaledVector(outside,.95*excess*(1-under));
          wanted.addScaledVector(front,.96*excess*under);
          wanted.y-=.91*excess;
        }
        if(!free){
          // Allow the guide hand to move towards the knob while
          // crossing the chest. The final grip uses the available reach.
          hand.copy(wanted).addScaledVector(rod,span).add(localGrip).sub(far);
          const d=hand.length();
          if(d>reach)wanted.addScaledVector(hand,(reach/d-1)*1.32);
        }
        if(forehead && wanted.distanceToSquared(forehead)<.262**2)
          wanted.sub(forehead).setLength(.262).add(forehead);
        const depth=delta.subVectors(wanted,high).dot(front);
        if(depth<.14)wanted.addScaledVector(front,.14-depth);
        wanted.sub(high).clampLength(inner,outer).add(high);
        if(weight>0 && wanted.y>ceiling){
          wanted.y-=weight*(wanted.y-ceiling);
          const shortfall=length-wanted.distanceTo(heel)-.19;
          if(shortfall>0)wanted.addScaledVector(front,weight*under*.46*shortfall);
        }
      }
      if(weight>0 && (slide>0 || wanted.y>high.y+.02)){
        // Slide along the solved shaft rather than forcing the heel
        // sideways into the shin when the top hand nears the shoulder.
        const excess=wanted.y-(high.y-.072+.042*under);
        if(excess>0){
          rod.subVectors(heel,wanted).normalize();
          const move=Math.min(.20,excess/Math.max(.45,-rod.y))*Math.max(
            THREE.MathUtils.smoothstep(slide,0,.03),
            THREE.MathUtils.smoothstep(wanted.y-high.y,.02,.08)*(1-THREE.MathUtils.smoothstep(heel.x,.08,.23)));
          wanted.addScaledVector(rod,move*weight);
          slide+=move*weight;
        }
      }
      // In traffic the grip used to float outside the elbow as the shaft
      // turned vertical. Carry the upper glove forward of the elbow and
      // below the ribs in shoulder space, independent of shooting side.
      if(weight>0){
        const mid=hand.lerpVectors(high,far,.5);
        delta.subVectors(wanted,mid);
        const lateral=delta.dot(outside);
        const wide=THREE.MathUtils.smoothstep(lateral,.28,.46);
        const depth=delta.dot(front);
        wanted.addScaledVector(outside,-weight*Math.max(0,lateral-.382));
        // Open a lane inside the high glove before the shaft passes
        // through vertical, so the heel cannot flip behind the puck.
        const cross=delta.subVectors(heel,mid).dot(outside);
        const backhand=control ? 0 : THREE.MathUtils.smoothstep(cross,-.128,.175);
        const slip=weight*(1-THREE.MathUtils.smoothstep(delta.dot(front),.46,.89))*
          (1-THREE.MathUtils.smoothstep(-cross,.4,.7));
        const forward=THREE.MathUtils.lerp(.19,.406,backhand)+.204*4*backhand*(1-backhand);
        // Keep the butt outside the ribs on forehand touches. Only
        // cross the wrists when the puck really passes the upper skate.
        const lane=THREE.MathUtils.lerp(.472,-.256,backhand);
        wanted.addScaledVector(outside,(lane-Math.min(.382,lateral))*slip);
        wanted.addScaledVector(front,(forward-depth)*slip);
        const space=THREE.MathUtils.smoothstep(heel.x,.05,.33);
        const reserve=THREE.MathUtils.smoothstep(radius-wanted.distanceTo(heel),.12,.27);
        wanted.addScaledVector(front,weight*(1-slip)*Math.max(0,.228+.043*wide+.079*reserve*(1-space)-depth));
        const ceiling=mid.y-.126-.018*crowd+.063*reserve*(1-space);
        const travel=Math.max(0,radius-wanted.distanceTo(heel));
        const rise=THREE.MathUtils.smoothstep(travel,.16,.31);
        wanted.y+=weight*Math.min(ceiling-wanted.y,.094*rise);
        // Keep the butt near the end of the glove. For a puck between
        // the feet, turn the shoulder and extend *away* from the blade.
        // Leave the forearm flexed to absorb the next touch.
        if(control){
          const strength=weight*THREE.MathUtils.smoothstep(control.weight??1,.04,.96);
          carryPocket(wanted,mid,outside,front,heel,radius,this.handExchange,strength);
          wanted.addScaledVector(front,.064*strength*this.carryReach);
        }
        const lack=radius-.083-wanted.distanceTo(heel);
        if(lack>0 && !control){
          const room=Math.min(.34,lack*weight*1.09);
          const outward=delta.subVectors(wanted,heel);
          outward.y=0;
          outward.addScaledVector(front,Math.max(0,.055+.126*backhand-outward.dot(front)));
          wanted.addScaledVector(outward.normalize(),room);
          wanted.y+=Math.min(.117*weight,Math.max(0,mid.y-.024-wanted.y)*weight,room*.58);
          wanted.sub(high).clampLength(inner,outer).add(high);
          rod.subVectors(heel,wanted).normalize();
          hand.copy(wanted).addScaledVector(rod,Math.min(span,.356)).add(localGrip).sub(far);
          if(hand.length()>reach)wanted.addScaledVector(hand,reach/hand.length()-1);
        }
      }
    }
    const brace=!holding && !faceoff && this.stickRank<2 && this.currentState==="play" ?
      Math.max(this.contactTuck,.76*this.guard.weight,.65*Math.abs(this.padApproach)) : 0;
    if(brace>.015){
      braceHandle(wanted,heel,high,far,brace);
      wanted.sub(high).clampLength(inner,outer).add(high);
    }
    if(control && !faceoff && this.wristAge>=WRIST_END && this.shotTime<=0 && this.passTime<=0){
      // A low pass can be farther from the upper hand than the entire
      // shaft. Take up the deficit with both arms on approach, before
      // limiting the speed of the butt and solving the guide elbow.
      // Keep a few centimetres of elbow travel for the blade roll and
      // the last separation pass against a nearby checker.
      const distance=wanted.distanceTo(heel);
      const reserve=.058*THREE.MathUtils.smoothstep(distance-radius,-.09,.025);
      if(distance>radius-reserve){
        wanted.lerp(heel,Math.min(.29,distance-radius+reserve)/distance);
        wanted.sub(high).clampLength(inner,outer).add(high);
      }
    }
    // A collision correction can call us twice in a frame. Do not spend
    // a second frame's worth of wrist travel on the same puck sample.
    if(last && !faceoff)wanted.sub(last).clampLength(0,dt>0?dt*4.4:.018).add(last);
    const request=control && weight>0?THREE.MathUtils.lerp(span,this.workingSpan,.72*weight):span;
    // Gather the guide before the elbow reaches extension on the wall.
    // Leaving the hands at shooting width here would bury the knob in
    // the chest protector when the defender leans in.
    const jam=faceoff || this.shotTime>0 ? 0 : Math.max(this.boardWeight*this.contactTuck,.75*brace);
    const compact=THREE.MathUtils.lerp(request,Math.min(request,.266),jam);
    const dock=faceoff || this.gripAction ? 0 : this.handExchange.recovery(this.freeArm).slide;
    const station=slideStation(this.seatedSpan,Math.max(.233,compact-dock),dt);
    // A new recovery assignment can jump from one side of the skater
    // to the other. Sweep into the passing lane before the first touch.
    // Once the puck arrives its physical path takes priority.
    if((approach || gather) && this.releaseRay && dt>0){
      sweepPickup(heel,wanted,this.releaseRay,radius,dt*(gather?12.8:10.4));
    }
    const engaged=1-THREE.MathUtils.smoothstep(this.handExchange.recovery(this.freeArm).travel,.018,.58);
    // During the follow-through the top elbow used to unfold across the
    // chest, leaving both glove sockets pointing away from the stick.
    const recoil=this.shotTime>0 ? THREE.MathUtils.smoothstep(1-this.shotTime/this.shotLength,.03,.35) : 0;
    if(recoil>0){
      const outside=high.clone().sub(far);outside.y=0;outside.normalize();
      const lane=wanted.clone().sub(high).dot(outside);
      wanted.addScaledVector(outside,recoil*Math.max(0,-.116-lane));
    }
    // On the backhand the knob leads across the chest. On the forehand
    // keep it outside the top shoulder. A short reach otherwise puts
    // the butt vertically under the chin in a crowd.
    const action=this.gripAction;
    if(action && holding && !faceoff && action.weight>.01){
      const cross=far.clone().sub(high);cross.y=0;cross.normalize();
      const out=new THREE.Vector3(-cross.z,0,cross.x);
      const hand=wanted.clone().sub(high);
      const lateral=hand.dot(cross),forward=hand.dot(out);
      const target=action.reverse ? .265 : -.116;
      const weight=action.weight*(1-THREE.MathUtils.smoothstep(Math.hypot(heel.x-wanted.x,heel.z-wanted.z),.47,.96));
      wanted.addScaledVector(cross,(target-lateral)*weight);
      const forwardGoal=action.reverse ? .333 : .213;
      wanted.addScaledVector(out,THREE.MathUtils.clamp(forwardGoal-forward,-.18,.21)*weight);
      wanted.y+=THREE.MathUtils.clamp(high.y-.147-wanted.y,-.12,.08)*weight;
      wanted.sub(high).clampLength(inner,outer).add(high);
    }
    const ceiling=faceoff || !dt || this.wristAge<WRIST_END ?
      Infinity : (high.y+far.y)*.5-(this.shotTime>0 ? .162*recoil : .125+.053*jam);
    if(engaged>0)seatGuide(wanted,heel,high,far,inner,outer,reach,localGrip,station,engaged,ceiling);
    // Choked-up draw grip. Move the butt in front of the shoulder
    // before rolling the wrist inside. The shoulder itself travels as
    // the centre leans in, so measure clearance in the shoulder frame.
    if(this.drawTime>0 && !faceoff && this.lastStation>.09){
      const cross=far.clone().sub(high);cross.y=0;cross.normalize();
      const out=new THREE.Vector3(-cross.z,0,cross.x);
      const hand=wanted.clone().sub(high);
      const rod=heel.clone().sub(wanted).normalize();
      const extension=Math.min(.35,this.lastStation+.04);
      const near=1-THREE.MathUtils.smoothstep(Math.abs(hand.dot(cross)-extension*rod.dot(cross)),.14,.32);
      const gap=.135+extension*rod.dot(out)-hand.dot(out);
      wanted.addScaledVector(out,Math.max(0,gap)*near*THREE.MathUtils.smoothstep(this.drawTime,0,.15));
      wanted.sub(high).clampLength(inner,outer).add(high);
    }
    // The lower arm can ask for more reach as it reattaches to the
    // handle. Gather over several frames rather than yanking both elbows.
    if(last && !faceoff && (approach || gather || releasing || this.stickRank<3))
      wanted.sub(last).clampLength(0,dt>0?dt*(releasing?6.8:4.4):.018).add(last);
    if(start.distanceToSquared(wanted)>1e-8){
      if(control && weight>0){
        const outward=high.clone().sub(far);outward.y=0;outward.normalize();
        const lead=new THREE.Vector3(outward.z,0,-outward.x);
        elbow.lerp(high.clone().addScaledVector(outward,.29).addScaledVector(lead,-.16)
          .add(new THREE.Vector3(0,-.17,0)),weight);
      }
      this.reachArm("R",wanted,elbow,dir);
      top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(orientation));
    }
    const actual=at(top);
    this.lastButt=actual.clone();
    const aim=heel.clone().sub(actual);
    const residual=this.handleRadius(aim.clone().normalize())-heel.distanceTo(actual);
    // A near-vertical stick can change bearing abruptly as the heel
    // passes beneath the wrist. Ease pressure off the knob by distance,
    // not by the sign of a tiny wrist error at that singularity.
    const short=holding && this.wristAge>=WRIST_END && this.passTime<=0 ?
      1-THREE.MathUtils.smoothstep(Math.hypot(heel.x,heel.z),.615,.755) : 0;
    // Within the padding of the upper glove the knob stays seated.
    let inset=Math.max(0,residual)*THREE.MathUtils.smoothstep(residual,.003,.012)*
      Math.max(short,THREE.MathUtils.smoothstep(slide,0,.014),
        weight*THREE.MathUtils.smoothstep(residual,.003,.026));
    // A secondary contact clip can re-ground the blade later in the
    // same frame. Keep the existing hand station on that second solve.
    if(!holding && !dt && !faceoff)inset=Math.max(0,extra);
    if(last && dt>0 && weight>0){
      // A switch through the backhand can reverse the vertical lever
      // between two simulation samples. Limit the slide, retaining room
      // for the blade to sit flat. The pitch solve consumes the difference.
      const speed=(3.47+1.35*THREE.MathUtils.smoothstep(this.catchTime,0,.13))*dt;
      const smooth=THREE.MathUtils.clamp(inset,Math.max(0,this.carryInset-speed),Math.min(.42,this.carryInset+speed));
      const room=Math.max(0,radius-Math.abs(aim.y)-.006);
      inset=THREE.MathUtils.lerp(inset,Math.min(room,smooth),weight);
    }
    // Persist the requested grip, not the sole correction. Feeding the
    // floor adjustment back into the next frame can ratchet the hand
    // back to the very end of the shaft during a loose-puck pickup.
    if(dt>0)this.carryInset=faceoff?0:inset;
    const drop=aim.y;
    aim.normalize();
    // Recover the vertical component if the wrist has hit its reach limit.
    // Pitch about the upper glove, without scaling the tool to the gap.
    const settled=weight*(approach ? .86 : THREE.MathUtils.smoothstep(this.carryBlend,.29,.88));
    const orient=()=>{
      const swing=new THREE.Quaternion().setFromUnitVectors(dir,aim);
      const turn=orientation.clone().premultiply(swing);
      if(settled>0 && control && this.toeRest && control.lift<.025){
        const toe=this.toeRest.clone().applyQuaternion(this.palmRest!.clone().invert()).applyQuaternion(turn);
        const roll=settleBlade(aim,toe)*settled;
        if(roll)turn.premultiply(new THREE.Quaternion().setFromAxisAngle(aim,roll));
      }
      top.quaternion.copy(this.modelRotation(top.parent!).invert().multiply(turn));
      stick.position.copy(axis).multiplyScalar(-inset);
      stick.scale.setScalar(this.handleRadius(aim)/this.shaftRest!.length());
      return turn;
    };
    const pitch=(height:number)=>{
      for(let j=0;j<2;j++){
        const r=this.handleRadius(aim)-inset;
        const y=THREE.MathUtils.clamp(height/r,-.9999,.9999);
        aim.y=0;
        if(aim.lengthSq()<1e-10)aim.z=1;
        aim.setLength(Math.sqrt(1-y*y));aim.y=y;
      }
    };
    // The flight replaces the final contact sample on the next frame.
    // Carry the angular momentum through the wrist rollover instead of
    // instantly snapping back to the rest target after the release.
    if(this.releaseRay && dt>0 && !faceoff && !holding &&
       (this.wristAge>WRIST_RELEASE && this.wristAge<WRIST_END || this.shotTime<=0 && this.passTime<=0)){
      if(this.wristAge>=WRIST_END)pitch(drop);
      const theta=this.releaseRay.angleTo(aim);
      const limit=dt*(this.wristAge<WRIST_END ? 9.8 : 10.8-4.9*brace);
      if(theta>limit){
        const arc=new THREE.Quaternion().setFromUnitVectors(this.releaseRay,aim);
        aim.copy(this.releaseRay).applyQuaternion(new THREE.Quaternion().slerp(arc,limit/theta));
      }
    }else if(!faceoff && (!holding || Math.abs(residual-inset)>.008))pitch(drop);
    // The top glove steers the sweep through a turn. In particular a dig
    // can be re-solved after skater separation with no elapsed time. Keep
    // its original bearing, including on the second solve of a pickup.
    const transit=this.releaseRay && !faceoff && (approach || gather || releasing || snap || this.stickRank<3);
    // On the forward sweep of a snap shot the shaft can feed through
    // the palm as the lie changes. Constrain the edge first: restricting
    // both height and hand position at impact would lever it off the ice.
    const slip=dt>0 ? (snap ? .45 : (releasing ? 3.8 : approach ? 2.85 : 2.15)*dt) : .002;
    const minInset=transit ? Math.max(0,this.lastStation-slip) : 0;
    const maxInset=transit ? Math.min(.45,this.lastStation+slip) : .45;
    if(transit && this.releaseRay){
      // A faceoff starts with the hand far down the handle. Rate-limit
      // the actual knob offset too, including a late re-fit at dt=0.
      inset=THREE.MathUtils.clamp(inset,minInset,maxInset);
      const travel=dt>0 ? (snap?18.8:releasing?15.6:approach?10.2:gather || this.stickRank===2?10.3:7.1-1.35*brace)*dt : .012;
      const lever=this.handleRadius(aim)-inset;
      sweepBearing(this.releaseRay,aim,lever,travel);
      // Keep orientation in rink space but move the old tip along with
      // the skates. Otherwise during a fast pivot a skater can outrun the
      // blade and pin it behind their own hip for several strides.
      const prior=v.worldToLocal(this.lastSole.clone().add(this.root.position));
      const target=aim.clone().multiplyScalar(lever).add(actual);
      const step=travel;
      const delta=target.sub(prior);
      if(delta.lengthSq()>step*step && delta.lengthSq()<9){
        const edge=delta.setLength(step).add(prior).sub(actual);
        const length=edge.length();
        if(length>.4){
          aim.copy(edge).multiplyScalar(1/length);
          const reach=this.handleRadius(aim);
          // Slip only within the padded top glove. The stick stays rigid.
          inset=THREE.MathUtils.clamp(reach-length,minInset,maxInset);
          pitch(edge.y);
        }
      }
    }
    let turn=orient();
    // Rolling the wrists moves the playable part of the blade in an arc.
    // Re-centre it in the ice plane before the sole check. Keep secondary
    // contacts and intended gaps intact, and never move the simulated puck.
    if(!approach && control && settled>0 && this.bladeEnds(this.lipA,this.bladeToe)){
      // Slide the working point along the tape toward the trailing
      // edge. The blade leads the stride without pushing the puck forward
      // in the renderer or moving either contact across the shaft.
      const along=v.worldToLocal(this.bladeToe.clone()).sub(v.worldToLocal(this.lipA.clone())).normalize().z;
      const edge=this.lipA.lerp(this.bladeToe,.46-.285*along*this.carryReach);
      const delta=v.worldToLocal(new THREE.Vector3(control.x,edge.y,control.z)).sub(v.worldToLocal(edge));
      const d=delta.length();
      if(d>.018 && d<.34){
        const lever=this.handleRadius(aim)-inset;
        const arc=(1-.015/d)*settled*(control.weight??1);
        aim.multiplyScalar(lever).addScaledVector(delta.clampLength(0,.115),arc);
        const length=aim.length();
        aim.normalize();
        inset=THREE.MathUtils.clamp(this.handleRadius(aim)-length,Math.max(minInset,inset-.072),Math.min(maxInset,inset+.072));
        turn=orient();
      }
    }
    if(this.profile){
      for(let j=0;j<2;j++){
        stick.updateWorldMatrix(true,false);
        const floor=lowestContact(this.profile.sole,stick.matrixWorld);
        if(floor>=-.0003 || faceoff && floor>-.009){
          if(settled && control && inset>.01 && floor>control.lift+.008 && aim.y<-.4){
            inset-=settled*Math.min(inset-minInset,(floor-control.lift-.002)/(-v.scale.y*aim.y));
            turn=orient();
          }
          break;
        }
        // When the toe is low on a tight drag, pitching the whole stick
        // sends the blade away from the puck. Take up the vertical error
        // on the handle first and let pitch cover only the remainder.
        const lift=(.002-floor)/v.scale.y;
        const slideUp=Math.min(Math.max(0,maxInset-inset),lift/Math.max(.5,-aim.y))*weight;
        const drop=aim.y*(this.handleRadius(aim)-inset);
        inset+=slideUp;
        pitch(drop+lift);
        turn=orient();
      }
    }
    this.lastStation=inset;
    v.localToWorld(this.lastSole.copy(aim).multiplyScalar(this.handleRadius(aim)-inset).add(actual)).sub(this.root.position);
    (this.releaseRay??=new THREE.Vector3()).copy(aim);
    if(this.freeArm>=.94){
      this.seatedSpan=undefined;
      return;
    }
    const mount=this.gripOffset.clone().applyQuaternion(turn);
    const offset=mount.addScaledVector(aim,-mount.dot(aim));
    const base=actual.clone().add(offset);
    const delta=base.clone().sub(far),proj=delta.dot(aim);
    const space=Math.sqrt(Math.max(0,reach*reach-delta.lengthSq()+proj*proj))-proj;
    // The guide may slip towards the knob on an extreme reach. Never
    // force it beyond the elbow's limit to maintain a preferred span.
    const gap=Math.min(station,Math.max(.203,space));
    this.seatedSpan=gap;
    if(control && weight>0){
      const outward=far.clone().sub(high);outward.y=0;outward.normalize();
      const lead=new THREE.Vector3(-outward.z,0,outward.x);
      fore.lerp(far.clone().addScaledVector(outward,.128).addScaledVector(lead,-.152)
        .add(new THREE.Vector3(0,-.28,0)),weight);
    }
    this.reachArm("L",base.addScaledVector(aim,gap),fore,aim);
    lower.quaternion.copy(this.modelRotation(lower.parent).invert().multiply(turn).multiply(this.gripRotation));
  }

  private lastButt?:THREE.Vector3;
  private releaseRay?:THREE.Vector3;
  private readonly lastSole=new THREE.Vector3();
  private lastStation=0;
  private pickupBlend=0;

  // Project a fixed length in rink metres into the non-uniform skater
  // transform. A player's build scales torso width and height differently.
  private handleRadius(dir:THREE.Vector3){
    const s=this.visual!.scale;
    // Grip centre to heel. The taped end above the wrist is a separate
    // part of the mesh. Use the same length for every pose and contact.
    return 1.388*Math.abs(s.y)/Math.max(.001,Math.hypot(s.x*dir.x,s.y*dir.y,s.z*dir.z));
  }

  // Final shooting constraint in rink space. Contact separation, the
  // forearm limits and the fixed shaft all affect the point that can hit
  // the disc. Use the low portion of the tape and refit both glove sockets.
  private seatStrike(top:THREE.Object3D,slider:THREE.Object3D,aim:NonNullable<RigInput["bladeAim"]>,
                     age:number,tip:boolean,axisX:number,axisZ:number){
    const v=this.visual,lower=this.bones.get("Hand.L");
    const blend=strikeFit(age,tip);
    if(!blend || !v || !top.parent || !lower?.parent || !this.shaftRest || !this.palmRest || !this.profile)return;
    const axis=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert());
    const base=jointOrigin(v,top), elbow=jointOrigin(v,top.parent);
    const guide=jointOrigin(v,lower), pole=jointOrigin(v,lower.parent);
    const hand=this.modelRotation(lower);
    const handle=axis.clone().applyQuaternion(slider.quaternion);
    const inset=slider.position.dot(handle);
    const first=this.modelRotation(top);
    const turn=first.clone(),delta=new THREE.Quaternion();
    const point=new THREE.Vector3(),goal=new THREE.Vector3(),offset=new THREE.Vector3();
    const shaft=new THREE.Vector3(),origin=base.clone();
    const from=this.lipA,to=this.bladeToe;
    const step=1-Math.pow(1-blend,1/6);
    for(let i=0;i<6;i++){
      if(!this.bladeEnds(from,to))break;
      // A reverse sweep can leave the heel high and the toe pointing
      // through the ice. Roll around the rigid shaft before finding the
      // low contact, never by rotating an isolated glove afterwards.
      if(i<5 && !tip && Math.abs(from.y-to.y)>.05){
        const toe=v.worldToLocal(to.clone()).sub(v.worldToLocal(from.clone()));
        shaft.copy(handle).applyQuaternion(turn);
        const roll=THREE.MathUtils.clamp(settleBlade(shaft,toe),-.155,.155)*blend;
        if(Math.abs(roll)>.002){
          turn.premultiply(delta.setFromAxisAngle(shaft,roll));
          top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn));
          this.rigidEquipment();
          if(!this.bladeEnds(from,to))break;
        }
      }
      const floor=lowestContact(this.profile.sole,slider.matrixWorld);
      const h=from.y-to.y;
      // Use the toe for a raised heel, the heel for an open face. Move
      // the contact continuously along the tape instead of flipping ends.
      const k=THREE.MathUtils.clamp((tip?.68:.49)+h*4,.10,.9);
      point.lerpVectors(from,to,k);
      const lift=aim.lift+.0015-floor;
      const tape=tapeOffset(to.x-from.x,to.z-from.z,axisX,axisZ,age);
      offset.set(aim.x+tape.x-point.x,lift,aim.z+tape.z-point.z);
      if(offset.lengthSq()<.000004)break;
      // Iterate fully inside the contact window. At the edges of the
      // window only spend the fraction left for this iteration.
      goal.copy(point).addScaledVector(offset,step);
      v.worldToLocal(goal).sub(origin);
      v.worldToLocal(point).sub(origin);
      shaft.copy(handle).applyQuaternion(turn);
      const proj=point.dot(shaft);
      const slide=Math.sqrt(Math.max(0,goal.lengthSq()-point.lengthSq()+proj*proj))-proj;
      const now=slider.position.dot(handle);
      const shift=THREE.MathUtils.clamp(now+slide,Math.max(-.52,inset-.36*blend),Math.min(0,inset+.26*blend))-now;
      slider.position.addScaledVector(handle,shift);
      point.addScaledVector(shaft,shift);
      // In tight the puck can be directly under the hands. Take the
      // excess length back through the high glove, with the shoulder
      // limiting the pull. Never let the heel follow the glove up.
      if(i===0 && !tip && now+shift<-.11 && top.parent.parent){
        const high=jointOrigin(v,top.parent.parent);
        const travel=Math.min(.175,Math.max(0,high.y+.015-origin.y),(-now-shift-.11)*.72)*blend;
        if(travel>.002){
          const pull=goal.clone().normalize().multiplyScalar(-travel);
          const want=origin.clone().add(pull);
          if(lower.parent.parent){
            const target=goal.clone().add(origin);
            releasePocket(want,high,jointOrigin(v,lower.parent.parent),target,
              !!this.gripAction?.reverse,blend*THREE.MathUtils.smoothstep(travel,.002,.048));
            shaft.subVectors(target,want).normalize();
          }
          this.reachArm("R",want,elbow.clone(),shaft);
          const moved=jointOrigin(v,top);
          goal.add(origin).sub(moved);
          origin.copy(moved);
          const back=Math.min(-now-shift,Math.max(0,goal.length()-point.length()));
          slider.position.addScaledVector(handle,back);
          point.addScaledVector(shaft,back);
        }
      }
      // If the shaft cannot span the distance, translate the upper hand
      // inside its elbow reach. Keep the rod rigid and the blade grounded.
      const extra=goal.length()-point.length();
      if(Math.abs(extra)>.002){
        const requested=origin.clone().addScaledVector(goal,extra/Math.max(.1,goal.length()));
        requested.sub(base).clampLength(0,.125*blend).add(base);
        requested.y=Math.min(requested.y,Math.max(base.y,1.19));
        this.reachArm("R",requested,elbow.clone(),shaft);
        const moved=jointOrigin(v,top);
        goal.add(origin).sub(moved);
        origin.copy(moved);
      }
      delta.setFromUnitVectors(point.normalize(),goal.normalize());
      turn.premultiply(delta);
      top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn));
      this.rigidEquipment();
    }
    // Do not trade penetration for reach when both elbows saturate.
    // Move the entire rigid stick in its socket by the remaining rise.
    slider.updateWorldMatrix(true,false);
    const sole=lowestContact(this.profile.sole,slider.matrixWorld);
    if(sole<0){
      const rise=(.001-sole)/Math.max(.35,-handle.clone().applyQuaternion(turn).y*v.scale.y);
      slider.position.addScaledVector(handle,-Math.min(.10,rise));
    }
    delta.copy(turn).multiply(first.invert());
    guide.sub(base).applyQuaternion(delta);
    shaft.copy(handle).applyQuaternion(turn);
    const gap=guide.dot(shaft);
    const minGap=Math.min(.375,this.gripAction?.span??.35);
    let station=gap+Math.max(0,minGap-gap)*blend;
    if(lower.parent.parent){
      const high=jointOrigin(v,lower.parent.parent);
      const reach=.941*(high.distanceTo(pole)+pole.distanceTo(jointOrigin(v,lower)));
      const start=guide.clone().addScaledVector(shaft,-gap).add(origin).sub(high);
      const dot=start.dot(shaft);
      const available=Math.sqrt(Math.max(0,reach*reach-start.lengthSq()+dot*dot));
      station=THREE.MathUtils.clamp(station,Math.max(.226,-dot-available),Math.max(.226,-dot+available));
    }
    guide.addScaledVector(shaft,station-gap).add(origin);
    this.reachArm("L",guide,pole,shaft);
    lower.quaternion.copy(this.modelRotation(lower.parent).invert().multiply(hand.premultiply(delta)));
    this.refitPalms(top,slider);
    // Next frame's speed limiter must start at the actual solved pose.
    this.lastButt=origin;
    const ray=axis.applyQuaternion(this.modelRotation(slider));
    this.lastStation=slider.position.length();
    this.releaseRay?.copy(ray);
    v.localToWorld(this.lastSole.copy(ray).multiplyScalar(this.handleRadius(ray)-this.lastStation)
      .add(origin)).sub(this.root.position);
  }

  private followEdge(top:THREE.Object3D,slider:THREE.Object3D,disc:NonNullable<RigInput["liveDisc"]>,
                     aim:NonNullable<RigInput["bladeAim"]>){
    const lower=this.bones.get("Hand.L"), v=this.visual;
    if(!v || !top.parent || !lower?.parent || !this.shaftRest || !this.palmRest || !this.profile)return;
    const origin=jointOrigin(v,top),guide=jointOrigin(v,lower);
    const pose=this.modelRotation(lower);
    const handle=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert())
      .applyQuaternion(slider.quaternion);
    const inset=slider.position.dot(handle);
    let moved=false;
    for(let i=0;i<3;i++){
      if(!this.bladeEnds(this.lipA,this.bladeToe))break;
      const correction=bladeReach(this.lipA,this.bladeToe,disc,aim);
      // Preserve the vertical clearance of a lifted blade as it rolls
      // over the puck. Slide on the shaft if the pitch would dig into ice.
      const sole=lowestContact(this.profile.sole,slider.matrixWorld);
      const lift=THREE.MathUtils.clamp(aim.lift*(1-disc.impact)+.002-sole,-.045,.055);
      if(!correction && (lift<=.002 || sole>0) && (disc.impact<.15 || Math.abs(lift)<.005))break;
      const edge=this.lipA.lerp(this.bladeToe,.46);
      const goal=edge.clone().add(new THREE.Vector3(correction?.x??0,lift,correction?.z??0));
      v.worldToLocal(goal).sub(origin);
      v.worldToLocal(edge).sub(origin);
      const shaft=handle.clone().applyQuaternion(this.modelRotation(top));
      const proj=edge.dot(shaft);
      const slide=Math.sqrt(Math.max(0,goal.lengthSq()-edge.lengthSq()+proj*proj))-proj;
      const now=slider.position.dot(handle);
      const shift=THREE.MathUtils.clamp(now+slide,inset-.054,Math.min(0,inset+.054))-now;
      slider.position.addScaledVector(handle,shift);
      edge.addScaledVector(shaft,shift);
      const angle=new THREE.Quaternion().setFromUnitVectors(edge.normalize(),goal.normalize());
      const delta=new THREE.Quaternion().rotateTowards(angle,.105);
      const turn=this.modelRotation(top).premultiply(delta);
      top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn));
      guide.sub(origin).applyQuaternion(delta).add(origin);
      pose.premultiply(delta);
      this.rigidEquipment();
      moved=true;
    }
    if(moved){
      const rod=handle.clone().applyQuaternion(this.modelRotation(top));
      this.reachArm("L",guide,jointOrigin(v,lower.parent),rod);
      lower.quaternion.copy(this.modelRotation(lower.parent).invert().multiply(pose));
      // Reaching the edge of a loose puck is a late correction too.
      // Keep the new blade location, but spend no extra wrist rotation.
      this.refitPalms(top,slider);
    }
  }

  private refitPalms(top:THREE.Object3D,slider?:THREE.Object3D){
    for(const link of this.wristLinks){
      this.transportForearm(link);
      this.wristFit.apply(link.hand,link.axis,link.inverse,link.hand===top?slider:undefined,0,link.handle,link.motion);
    }
    this.rigidEquipment();
  }

  // Face-offs, catches, swings and congestion all produce provisional
  // blade lines. Turn their axial offsets into actual shoulder/elbow motion
  // once, after the last contact solve. Keep the whole rigid tool on the
  // upper glove. Only the guide hand may change stations on the shaft.
  private readonly bladeApproach=new BladeApproach();
  private shotTape?:RigInput["strike"];
  private pickupSeat?:RigInput["liveDisc"];
  private lastEnd?:THREE.Vector3;
  private seatHeldStick(){
    const refit=this.refitStrike;
    if(refit)this.refitStrike=()=>{refit();this.pinEnd()};
    else if(this.pickupSeat)this.refitStrike=()=>this.pinEnd();
    else this.pinEnd();
  }
  private pinEnd(){
    this.pinShaft();
    if(!this.seatGloves)return;
    const slide=this.bones.get("StickSlide"),guide=this.bones.get("Hand.L");
    if(!slide||!this.shaftRest||!this.palmRest||!this.buttSocket||!this.tapeCentre)return;
    // The wrist can roll again during the late blade pass. Correct the
    // resulting transverse error about the heel before seating the guide.
    this.palmSeat.pin(slide,this.shaftRest,this.palmRest,this.buttSocket,this.tapeCentre);
    // The local rig scale differs across axes. Re-evaluate the physical
    // length after the last palm rotation, including the taped butt.
    this.rigidEquipment();
    if(this.handlingDrag&&this.visual&&this.bladeEnds(this.dragHeel,this.dragToe)){
      this.visual.worldToLocal(this.dragHeel);
      this.visual.worldToLocal(this.dragToe);
      this.dragActive=true;
    }
    // Do not pull a swinging glove to the shaft while its fingers are still
    // open. The final few centimetres seat as the guide hand closes.
    const grip=1-THREE.MathUtils.smoothstep(this.freeArm,.045,.36);
    if(guide?.parent?.parent&&this.gripOffset&&grip>.001){
      this.saveRotation(guide.parent.parent);this.saveRotation(guide.parent);this.saveRotation(guide);
      this.palmSeat.fit(guide,slide,this.gripOffset,this.shaftRest,this.palmRest,grip);
      // Re-seating changes the elbow angle. Limit only the excess swing
      // at the cuff, retaining the forearm roll and solved finger position.
      for(const link of this.wristLinks)if(link.hand===guide){
        const aim=this.wristTarget.copy(link.axis).applyQuaternion(this.wristDelta.copy(guide.quaternion).multiply(link.inverse));
        const flex=aim.angleTo(link.axis);
        if(flex>.51){
          aim.cross(link.axis);
          if(aim.lengthSq()>1e-10)guide.quaternion.premultiply(this.wristDelta.setFromAxisAngle(aim.normalize(),flex-.51));
        }
      }
    }
  }
  private readonly wristTarget=new THREE.Vector3();
  private seatGloves=false;
  private handlingDrag=false;
  private dragActive=false;
  private readonly dragHeel=new THREE.Vector3();
  private readonly dragToe=new THREE.Vector3();
  private readonly toeArc=new THREE.Vector3();
  // A pull through the middle puts the heel closer to the skates than
  // the toe. Reserve a lane in front of BOTH shin pads on the final
  // fixed-length lever, after the guide arm and edge have been fitted.
  private openDragLane(wrist:THREE.Vector3,edge:THREE.Vector3,rod:THREE.Vector3,
    shoulder:THREE.Vector3,reach:number,radius:number){
    if(edge.z>.78||edge.z<-.38||rod.y>-.51||Math.abs(edge.x)>.99)return;
    const v=this.visual!,span=this.handleRadius(rod);
    const hy=wrist.y+rod.y*span;
    let hx=wrist.x+rod.x*span,hz=wrist.z+rod.z*span;
    // The animation clip can change under a backhand. Compare in the
    // player's frame so skating speed never counts as a stick sweep.
    const dt=this.armStep,last=this.lastEnd;
    if(this.dragActive&&dt>0&&last){
      // During a roll the heel can barely move while the toe changes
      // side. Budget both ends, preserving the angle of the blade.
      for(let end=0;end<2;end++){
        const dx=end?edge.x+this.toeArc.x-this.dragToe.x:hx-this.dragHeel.x;
        const dz=end?edge.z+this.toeArc.z-this.dragToe.z:hz-this.dragHeel.z;
        const travel=Math.hypot(dx,dz),limit=(end?6.6:6.9)*dt;
        if(travel>limit&&travel<.85){
          const trim=1-limit/travel;
          edge.x-=trim*dx;edge.z-=trim*dz;
          hx-=trim*dx;hz-=trim*dz;
        }
      }
    }
    const before=wrist.z;
    const armRoom=shoulder.z+Math.sqrt(Math.max(.01,reach*reach-
      (wrist.x-shoulder.x)**2-(wrist.y-shoulder.y)**2))-.018;
    let lead=0,push=0;
    for(const side of ["R","L"]){
      const shin=this.bones.get("Shin."+side),boot=this.bones.get("Foot."+side);
      if(!shin||!boot)continue;
      const knee=jointOrigin(v,shin),ankle=jointOrigin(v,boot);
      // Cross sections along the moving pad. A wider lateral envelope
      // starts opening the arms before the shaft reaches the kneecap.
      for(let j=0;j<=5;j++){
        const w=j*.2;
        const u=THREE.MathUtils.clamp((knee.y+(ankle.y-knee.y)*w-hy)/(wrist.y-hy),.04,.94);
        const dx=hx+(wrist.x-hx)*u-knee.x-(ankle.x-knee.x)*w;
        const lane=1-THREE.MathUtils.smoothstep(Math.abs(dx),.073,.32);
        const gap=knee.z+(ankle.z-knee.z)*w+.152-(hz+(wrist.z-hz)*u);
        if(gap<=0||!lane)continue;
        const arm=Math.max(0,Math.min(armRoom-wrist.z,gap/(u+.035)));
        lead=Math.max(lead,arm*lane);
        push=Math.max(push,Math.min(.18,(gap-u*arm)/(1-u))*lane);
      }
    }
    wrist.z+=lead;
    // Keep the glove on its arc when the kneecap advances in mid-stride.
    // Share any residual clearance with the lower end of the lever.
    if(this.dragActive&&dt>0&&last){
      const cap=last.z+4.9*dt;
      if(wrist.z>cap){
        push=Math.max(push,Math.min(.10,(wrist.z-cap)*.88));
        wrist.z=Math.max(before,cap);
      }
    }
    edge.z+=push;
    wrist.y=edge.y+Math.sqrt(Math.max(.09,radius*radius-(wrist.z-edge.z)**2-(wrist.x-edge.x)**2));
    // The usual elbow clamp moves a tightly folded wrist off the
    // stick's arc. Solve the intersection of shoulder reach and shaft
    // length here, while the contact point is still fixed. Otherwise a
    // buried toe is kicked forward by the subsequent ice constraint.
    const min=reach*(.367/.938);
    const handDistance=wrist.distanceTo(shoulder);
    if(handDistance<min||handDistance>reach){
      const arm=THREE.MathUtils.clamp(handDistance,min,reach);
      const axis=edge.clone().sub(shoulder),distance=axis.length();
      if(distance<.001||distance+arm<radius||distance>arm+radius)return;
      axis.multiplyScalar(1/distance);
      const along=(distance*distance+arm*arm-radius*radius)/(2*distance);
      wrist.sub(shoulder);
      wrist.addScaledVector(axis,-wrist.dot(axis));
      if(wrist.lengthSq()<1e-8)wrist.set(-1,0,0).addScaledVector(axis,axis.x);
      wrist.setLength(Math.sqrt(Math.max(0,arm*arm-along*along))).addScaledVector(axis,along).add(shoulder);
    }
  }
  private pinShaft(){
    const v=this.visual,stick=this.bones.get("StickSlide");
    if(!v || !stick || !this.shaftRest || !this.palmRest || (!this.handlingDrag && stick.position.lengthSq()<1e-10)){this.bladeApproach.reset();this.lastEnd=undefined;return;}
    const axis=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert()).applyQuaternion(stick.quaternion);
    const slide=stick.position.dot(axis);
    // A live-disc correction can use up the entire grip inset before
    // this pass. A zero inset does not mean the shaft clears the pads.
    if(!this.handlingDrag && Math.abs(slide)<.00001){this.bladeApproach.reset();this.lastEnd=undefined;return;}
    const top=stick.parent,low=this.bones.get("Hand.L");
    if(!top?.parent?.parent || !low?.parent?.parent || !this.bladeEnds(this.lipA,this.bladeToe))return;
    const at=(joint:THREE.Object3D)=>jointOrigin(v,joint);
    const high=at(top.parent.parent),other=at(low.parent.parent);
    const elbow=at(top.parent),fore=at(low.parent);
    const origin=at(top),guide=at(low);
    const reach=.938*(high.distanceTo(elbow)+elbow.distanceTo(origin));
    const guideReach=.937*(other.distanceTo(fore)+fore.distanceTo(guide));
    const rotation=this.modelRotation(top),lower=this.modelRotation(low);
    const shaft=axis.clone().applyQuaternion(rotation);
    const grip=origin.clone().addScaledVector(shaft,slide);
    const k=THREE.MathUtils.clamp(.5+(this.lipA.y-this.bladeToe.y)*4,.08,.92);
    const seat=this.pickupSeat;
    const edge=v.worldToLocal(this.lipA.lerp(this.bladeToe,k));
    if(this.handlingDrag)v.worldToLocal(this.toeArc.copy(this.bladeToe)).sub(edge);
    const radius=edge.clone().sub(grip);
    if(this.currentState==="play"){
      v.localToWorld(edge);
      if(seat){
        this.bladeApproach.cushion(edge,this.root.position,this.armStep,seat);
      }
      this.bladeApproach.follow(edge,this.root.position,this.armStep,this.stickRank>=3);
      v.worldToLocal(edge);
    }else this.bladeApproach.reset();
    const want=endGrip(origin.clone(),high,other,edge,radius.length(),reach,-slide,this.freeArm<.055?guideReach:0);
    if(this.lastEnd && this.armStep>0 && this.lastEnd.distanceToSquared(want)<1.44){
      const step=this.armStep*(this.stickRank===3?8.2:5.7);
      want.sub(this.lastEnd).clampLength(0,step).add(this.lastEnd);
    }
    // Spend the correction along the blade arc. Constraining the hand
    // in a straight line alone can leave a release short of the puck.
    want.sub(edge).setLength(radius.length()).add(edge);
    const head=this.bones.get("Head");
    if(head && this.currentState==="play")
      clearGrip(want,high,other,at(head),edge,radius.length(),reach,this.freeArm<.055?guideReach:0,this.stickRank<3);
    const radiusLength=radius.length();
    const delta=new THREE.Quaternion().setFromUnitVectors(radius.normalize(),edge.clone().sub(want).normalize());
    const rod=shaft.clone().applyQuaternion(delta);
    // The true shaft runs to the heel, not to the point on the curved
    // blade. On a toe pickup the difference matters near full extension.
    if(this.freeArm<.055 && this.gripOffset){
      const offset=this.gripOffset.clone().applyQuaternion(stick.quaternion).applyQuaternion(rotation).applyQuaternion(delta);
      const near=want.clone().sub(other).add(offset);
      const span=THREE.MathUtils.clamp(-near.dot(rod),.224,.44);
      near.addScaledVector(rod,span-offset.dot(rod));
      if(near.lengthSq()>(guideReach-.01)**2){
        const before=want.clone();
        seatGuide(want,rod.clone().multiplyScalar(this.handleRadius(rod)).add(want),
          high,other,.39*reach,reach,guideReach,offset,span,1);
        if(this.stickRank<3){
          edge.x+=want.x-before.x;edge.z+=want.z-before.z;
        }
        want.sub(edge).setLength(radiusLength).add(edge);
        delta.setFromUnitVectors(radius,edge.clone().sub(want).normalize());
        rod.copy(shaft).applyQuaternion(delta);
      }
    }
    if(this.currentState==="play" && this.stickRank<3){
      v.localToWorld(edge);
      const bounded=this.bladeApproach.settle(edge,this.root.position,this.armStep);
      v.worldToLocal(edge);
      if(bounded){
        want.sub(edge).setLength(radiusLength).add(edge);
        delta.setFromUnitVectors(radius,edge.clone().sub(want).normalize());
        rod.copy(shaft).applyQuaternion(delta);
      }
    }
    if(this.handlingDrag){
      this.toeArc.applyQuaternion(delta);
      this.openDragLane(want,edge,rod,high,reach,radiusLength);
      delta.setFromUnitVectors(radius,edge.clone().sub(want).normalize());
      rod.copy(shaft).applyQuaternion(delta);
    }
    this.reachArm("R",want,elbow,rod);
    const pivot=at(top);
    (this.lastEnd??=new THREE.Vector3()).copy(pivot);
    delta.setFromUnitVectors(radius,edge.sub(pivot).normalize());
    stick.position.addScaledVector(axis,-slide);
    rotation.premultiply(delta);
    top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(rotation));
    this.rigidEquipment();
    if(this.profile){
      // A low toe can be the pivot of a backhand. Roll the entire handle
      // off the ice around the glove, without feeding it through the fist.
      for(let j=0;j<2;j++){
        stick.updateWorldMatrix(true,false);
        const floor=lowestContact(this.profile.sole,stick.matrixWorld);
        if(floor>=-.0003)break;
        const rod=shaft.clone().applyQuaternion(delta);
        const lateral=new THREE.Vector3(-rod.z,0,rod.x);
        if(lateral.lengthSq()<1e-6)lateral.set(1,0,0);
        const lift=new THREE.Quaternion().setFromAxisAngle(lateral.normalize(),
          Math.min(.25,(.001-floor)/(v.scale.y*Math.max(.28,Math.hypot(rod.x,rod.z)*this.handleRadius(rod)))));
        delta.premultiply(lift);
        rotation.premultiply(lift);
        top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(rotation));
        this.rigidEquipment();
      }
    }
    if(this.shotTape && this.bladeEnds(this.lipA,this.bladeToe)){
      const angle=tapeYaw(this.lipA,this.bladeToe,v.localToWorld(pivot.clone()),this.shotTape);
      if(Math.abs(angle)>.0001){
        const yaw=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),
          v.matrixWorld.determinant()<0?-angle:angle);
        delta.premultiply(yaw);
        rotation.premultiply(yaw);
        top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(rotation));
        this.rigidEquipment();
      }
    }
    if(this.freeArm<.94){
      const offset=guide.clone().sub(origin);
      const old=offset.dot(shaft);
      // Preserve the model's thumb socket, not an earlier reach error.
      offset.addScaledVector(shaft,-old);
      if(this.gripOffset && offset.lengthSq()>.033**2 && this.freeArm<.055){
        offset.copy(this.gripOffset).applyQuaternion(stick.quaternion).applyQuaternion(rotation);
        const dir=shaft.clone().applyQuaternion(delta);
        offset.addScaledVector(dir,-offset.dot(dir));
      }else offset.applyQuaternion(delta);
      shaft.applyQuaternion(delta);
      const seat=offset.add(pivot);
      const d=seat.clone().sub(other),along=d.dot(shaft);
      const room=Math.sqrt(Math.max(0,guideReach*guideReach-d.lengthSq()+along*along));
      const span=THREE.MathUtils.clamp(old-slide*.48,Math.max(.178,-along-room),Math.max(.178,-along+room));
      const weight=1-THREE.MathUtils.smoothstep(this.freeArm,.055,.94);
      this.reachArm("L",guide.lerp(seat.addScaledVector(shaft,span),weight),fore,shaft);
      const closed=this.gripRotation && this.freeArm<.055 ?
        this.modelRotation(stick).multiply(this.gripRotation) : lower.premultiply(delta);
      low.quaternion.copy(this.modelRotation(low.parent).invert().multiply(closed));
    }
    for(const link of this.wristLinks){
      const main=link.hand===top;
      if(!main && this.freeArm>=.94)continue;
      this.transportForearm(link);
      this.wristFit.apply(link.hand,link.axis,link.inverse,main?stick:undefined,
        main?0:this.handExchange.recovery(this.freeArm).align,link.handle,link.motion);
    }
    this.rigidEquipment();
  }

  private rigidEquipment(){
    const stick=this.bones.get("StickSlide"),tape=this.bones.get("StickKnob");
    if(!this.visual||!stick||!tape||!this.shaftRest||!this.palmRest)return;
    const dir=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert()).applyQuaternion(this.modelRotation(stick));
    stick.scale.setScalar(this.handleRadius(dir)/this.shaftRest.length());
    tape.scale.copy(stick.scale);
    tape.position.copy(stick.position);
    tape.quaternion.copy(stick.quaternion);
  }

  private playingGrip(target:THREE.Vector3,faceoff:boolean,carry:boolean,lift:number,input:RigInput,dt:number){
    const visual=this.visual,top=this.bones.get("Hand.R"),shoulder=this.bones.get("UpperArm.R");
    if(!visual || !top?.parent || !shoulder || !this.shaftRest || !this.palmRest)return;
    for(const [bone,rest] of this.armRest){
      this.saveRotation(bone);
      bone.quaternion.copy(rest);
    }
    visual.updateWorldMatrix(true,false);
    const origin=jointOrigin(visual,shoulder);
    this.carryBlend=THREE.MathUtils.damp(this.carryBlend,carry?1:0,9,dt);
    const openCarry=input.hasPuck && !faceoff && !input.dig && !input.passDelivery &&
      !input.shooting && !input.strike && !input.wristContact && !input.padContact;
    const openReach=openCarry ? (1-this.contactTuck)*(.5+.5*THREE.MathUtils.smoothstep(this.previousSpeed,1.3,7))*
      THREE.MathUtils.smoothstep(input.pressure??Infinity,.85,2.4) : 0;
    this.carryReach=THREE.MathUtils.damp(this.carryReach,openReach,openCarry?12:25,dt);
    const age=this.wristAge;
    const edge=input.shooting,action=input.strike;
    // Keep the hand targets stable through every secondary heel adjustment.
    const grip=this.gripAction=faceoff?undefined:
      action?.tip?shotGrip("tip",action.age,.17):
      edge?shotGrip(edge.kind,edge.age,edge.load):
      action?shotGrip(action.slap?"slap":action.reverse?"backhand":"snap",action.age,action.slap?.3:.16):
      age<WRIST_END?shotGrip("wrist",age-WRIST_RELEASE,WRIST_RELEASE):undefined;
    const windup=age<WRIST_END ? THREE.MathUtils.smoothstep(age,0,WRIST_LOAD) : 0;
    const release=THREE.MathUtils.smoothstep(age,WRIST_LOAD,WRIST_RELEASE);
    const finish=1-THREE.MathUtils.smoothstep(age,WRIST_RELEASE+.10,WRIST_END);
    const cushion=receiveGive(this.catchTime)*this.catchForce*(this.catchBody?0:1);
    const sweep=this.carryBlend*(1-windup)*this.stickStroke;
    const stride=this.upperFollow*this.driveWeight;
    const swing=stride*(1-this.carryBlend)*(1-this.tieWeight)*(1-windup);
    const pumpPower=THREE.MathUtils.smoothstep(this.previousSpeed,3,6);
    const pulse=swing*(.039+.026*pumpPower);
    const freeReach=faceoff?0:(1-windup)*(1-this.tieWeight)*(1-this.contactTuck)*(1-cushion)*(.62+.38*this.driveWeight);
    const desiredFold=faceoff ? .30 : this.wristAge<WRIST_END ? .86*(1-THREE.MathUtils.smoothstep(this.wristAge,WRIST_LOAD,WRIST_RELEASE))
      : carry ? .5+.40*sweep+.18*cushion : .28+.17*Math.sin(this.motionTime*3+this.offset*6);
    this.gripFold=THREE.MathUtils.damp(this.gripFold,desiredFold,12,dt);
    const load=windup*(1-release);
    const drive=release*finish;
    // Let the blade finish into the actual shooting lane, including a
    // shot across the body. Mirror the lane once, in the skater's basis.
    const relative=this.wristAim-this.motion.yaw;
    const lane=age<WRIST_END ? THREE.MathUtils.clamp(
      Math.atan2(Math.sin(relative),Math.cos(relative))*this.driver.skeletonSource().hs,-.94,.76) : 0;
    const shotBearing=THREE.MathUtils.lerp(1.75,.145+.85*lane,release);
    // The top hand sweeps across the chest and pulls the knob back at release.
    // The lower hand pushes the shaft through the puck around that moving pivot.
    const hand=new THREE.Vector3(
      .105+sweep*.071+.035*cushion*this.catchSide*this.driver.skeletonSource().hs+.105*swing+.083*load-.142*drive,
      faceoff?-.24:-.165-.066*freeReach+pulse-.057*load+.063*drive,
      faceoff?.29:.333+.049*freeReach-.098*this.gripFold+sweep*.022-.075*cushion+(.098+.072*pumpPower)*swing+.135*load-.019*drive);
    hand.z+=.088*this.offerBlade+.063*cushion*this.catchForward;
    // Keep relaxed gloves below the ribs even on a tall, straight glide.
    const rest=this.posture.rise*(1-.68*this.carryBlend);
    hand.y-=.151*rest;
    hand.z-=.018*rest;
    // The carrier keeps his lower hand away from pressure. The checker
    // shortens the gap, extending his stick without opening up his elbow.
    if(!faceoff && !windup){
      hand.x-=this.sideLoad*(.11*this.protect-.043);
      hand.y-=this.engagement*.053;
      hand.z+=this.engagement*(.102-.15*this.protect);
    }
    hand.y-=.036*this.offerBlade;
    // The authored arm rotations are reset above to solve the two hands
    // together. Apply the lane read to the top palm itself, before IK.
    const laneHands=!faceoff && !carry && !input.receiving && !input.padContact &&
      !input.insideFight && this.shotTime<=0 && this.passTime<=0 && age>=WRIST_END && this.pokeTime<=0;
    const read=this.lanePosture;
    if(laneHands){
      hand.y-=.089*read.reach+.031*read.offer;
      hand.z+=.099*read.reach+.032*read.offer;
      hand.x+=.083*read.side;
    }
    if(!faceoff && !carry && !input.receiving && !input.bladeAim && this.shotTime<=0 &&
       this.passTime<=0 && age>=WRIST_END && this.pokeTime<=0 && this.impact<=0){
      const slot=this.slotPose;
      hand.y-=.034*slot.load+.057*slot.reach+.022*slot.post;
      hand.z+=.101*slot.reach+.036*slot.block-.052*slot.seal;
      hand.x+=.061*slot.turn+.129*slot.sweep-.044*slot.slip;
    }
    // Load the pass in the upper glove, drive through the lower and let
    // both wrists settle before the next skating cycle takes over.
    if(this.passTime>0 && !faceoff){
      const t=1-this.passTime/.46,e=THREE.MathUtils.smoothstep;
      const wind=e(t,0,.24)*(1-e(t,.24,.53));
      const feed=e(t,.21,.56)*(1-e(t,.62,1));
      hand.z+=.088*feed-.072*wind;
      hand.x+=.052*wind-.074*feed;
      hand.y+=.043*feed-.039*wind;
      if(input.passDelivery){
        const {wind,drive,x,z}=input.passDelivery;
        const across=(x*Math.cos(this.motion.yaw)-z*Math.sin(this.motion.yaw))*this.driver.skeletonSource().hs;
        hand.x+=across*(.087*wind-.111*drive);
        hand.z+=.049*wind-.086*drive;
        hand.y+=.072*drive;
      }
    }
    if(this.impact>0){
      const t=1-this.impact/this.contactDuration;
      const tuck=Math.sin(Math.PI*t)*this.contactWeight;
      hand.z-=tuck*(this.absorbingHit?.058:.028);
      // Keep the stick clear of the rival's near skate as the
      // free glove rides up on the initial compression.
      const shield=this.hitPad*(this.absorbingHit?.68:1);
      hand.x-=tuck*this.impactAcross*.122+.119*this.impactSide*shield;
      hand.z-=.074*shield;
      hand.y+=tuck*.061+.076*shield;
      if(this.pinned){
        const {seat,fold,peel,outside}=wallLatch(t,this.contactWeight,this.absorbingHit,this.impactSide,
          boardEdge(input.x,input.z).distance);
        hand.x+=outside*(.106*fold-.188*peel);
        hand.z+=.14*peel-(this.absorbingHit?.119:.044)*seat;
        hand.y+=.093*fold-.081*peel;
      }
      // The arms lag behind the torso until the far skate takes the load.
      const recover=THREE.MathUtils.smoothstep(t,.16,.41)*(1-THREE.MathUtils.smoothstep(t,.45,.85));
      const catchup=recover*this.spill;
      hand.z+=.13*catchup;
      hand.y-=.113*catchup;
      hand.x+=.125*this.impactSide*catchup;
    }
    if(input.strike && !faceoff){
      const {x,z,wind,drive,slap,reverse,tip}=input.strike;
      const across=(x*Math.cos(this.motion.yaw)-z*Math.sin(this.motion.yaw))*this.driver.skeletonSource().hs;
      const power=tip?.53:slap?1.19:1;
      hand.x+=power*((reverse?-1:1)*(.069*wind-.086*drive)+across*(.065*wind-.088*drive));
      hand.y+=power*((slap?.161:reverse?-.067:-.039)*wind+(reverse?.143:tip?.027:.091)*drive);
      hand.z+=power*((slap?.061:.091)*wind-(tip?.02:reverse?.064:.118)*drive);
      // Put the lower hand down the shaft and reach into the incoming
      // lane with the upper hand before the deflection, not on recoil.
      if(tip){
        const {blade,age}=input.strike;
        const w=THREE.MathUtils.smoothstep(age,-.23,-.047)*(1-THREE.MathUtils.smoothstep(age,.021,.185));
        const dx=blade.x-input.x,dz=blade.z-input.z,yaw=this.motion.yaw;
        const d=Math.max(.6,Math.hypot(dx,dz));
        hand.x+=.143*w*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/d*this.driver.skeletonSource().hs;
        hand.z+=.143*w*(dx*Math.sin(yaw)+dz*Math.cos(yaw))/d;
        hand.y-=.162*w;
      }
    }
    const brace=faceoff || age<WRIST_END || this.passTime>0 || this.shotTime>0 ? 0 : this.tieWeight;
    // Keep both palms on the shaft while drawing it under the inside elbow.
    // The defender reaches low, the carrier draws the puck behind the near hip.
    const shield=this.shieldLean*this.driver.skeletonSource().hs;
    hand.x+=brace*(input.hasPuck ? .055*shield : -.025*this.tieSide);
    hand.z+=brace*(input.hasPuck ? -.085 : .065);
    hand.y-=brace*(input.hasPuck ? .025 : .05);
    if(!faceoff && !windup){
      hand.z-=.043*this.wristLoad;
      hand.y+=.019*this.wristLoad;
      hand.x-=.056*this.wristCross;
      hand.y-=.068*this.digSet+.052*this.digSwipe;
      hand.z+=.049*this.digSet+.113*this.digSwipe;
      // Draw the shaft back into the free pocket after the jab. Apply
      // before solving both grips so it cannot pull one hand off the shaft.
      const gather=Math.max(0,this.recoverSweep-this.digSwipe);
      hand.x+=(.052+.124*gather)*this.digTurn-.099*this.padAngle;
      // Guard the stick with the free shoulder. The forearm is pulled
      // towards the ribs before the supporting skater reaches across.
      hand.x-=.113*this.thirdSide+.046*this.thirdTurn;
      hand.z-=.105*this.thirdTuck+.061*this.thirdDrive;
      hand.y+=.078*this.thirdTuck-.037*this.thirdLoad;
      hand.z-=.122*gather+.067*this.braceRoll;
      hand.y+=.072*gather-.031*this.braceRoll;
      const cross=this.hipSide;
      const shield=this.boardWeight*(1-this.boxWeight);
      hand.y+=.048*this.armFollow+.021*this.recoil+.052*this.spill-.076*shield-.038*Math.abs(this.edgeCross);
      hand.z+=.056*this.shove-.016*this.recoil+.032*this.boxWeight;
      hand.z+=.058*this.boxWeight*this.armFollow-.067*this.padCrush-.043*shield;
      hand.x-=.081*this.shoulderRoll;
      hand.y+=.043*this.padCrush+.031*this.boxWeight*this.armFollow;
      hand.x+=cross*(.047*this.armFollow-.074*this.recoil-.052*shield)
        -.063*this.slipSide*this.spill+.085*this.releaseStep+.063*this.edgeCross;
    }
    // Take contact on the pad, keeping the stick on the free side of the hips.
    const pair=input.padContact;
    const poke=this.pokeTime>0 && !faceoff && age>=WRIST_END && this.shotTime<=0 && this.passTime<=0?
      Math.sin(Math.PI*THREE.MathUtils.smoothstep(1-this.pokeTime/.43,0,1)) : 0;
    hand.z+=.118*poke;
    hand.y-=.068*poke;
    const freeGrip=!faceoff && !input.strike && !edge && age>=WRIST_END && this.shotTime<=0 && this.passTime<=0;
    // On a pursuit the top hand carries the stick. The free glove swings
    // opposite the same-side skate and finds its socket before a catch.
    // Gate on distance and traffic so a rush through a crowd stays compact.
    const freeToCoast=freeGrip && !carry && !input.receiving && !input.expectingPass && this.currentState==="play" &&
      !input.padContact && !input.insideFight && this.catchTime<=0 && this.pokeTime<=0 &&
      this.impact<=0 && this.blockTime<=0 && !this.driver.skeletonSource().stopping;
    const ease=THREE.MathUtils.smoothstep;
    const loose=ease(rest,.56,.88)*ease(this.previousSpeed,.7,1.9);
    const preparing=input.showingStick ? 1:Math.max(ease(input.laneRead?.weight??0,.2,.9),
      this.unitPosture.show,this.unitPosture.reach,this.unitPosture.brace);
    const room=freeToCoast ? ease(Math.hypot(input.puckX-input.x,input.puckZ-input.z),3.7,6.1)*
      ease(input.pressure??6,1.35,2.77)*Math.max(loose,ease(this.previousSpeed,4.1,6.8))*
      (1-this.edges.reverse)*(1-this.tieWeight)*(1-preparing) : 0;
    // Let a shot or pass settle before changing grip. Brief openings
    // between two defenders shouldn't trigger a reach and an instant grab.
    this.openStrideTime=room>.1 ? Math.min(.38,this.openStrideTime+dt) : 0;
    const exchange=this.handExchange;
    if(faceoff || this.currentState!=="play")exchange.reset();
    const check=exchange.update(dt,input,this.motion.yaw,this.driver.skeletonSource().hs,cushion,
      freeToCoast,grip?.weight??0,this.contactTuck);
    const reachLane=Math.max(exchange.cover,exchange.wall);
    const targetReach=input.expectingPass || input.receiving || exchange.gathering ? 0 :
      Math.max(room*ease(this.openStrideTime,.245,.37),check);
    // A long pass gives the off hand time to come back around the hip.
    // Close up faster only if contact or the catch itself is imminent.
    const urgent=input.receiving || input.hasPuck || !freeGrip || input.padContact || input.loadCheck;
    this.freeArm=exchange.exchangeGrip(this.freeArm,targetReach,dt,
      !!urgent,!!input.expectingPass || exchange.gathering);
    if(faceoff || this.currentState!=="play")this.freeArm=this.openStrideTime=0;
    const recovery=exchange.recovery(this.freeArm);
    const strideReach=ease(this.freeArm,.055,.94);
    hand.x-=(.109+.116*rest)*strideReach;
    hand.z+=(.100+.12*reachLane)*strideReach;
    hand.y-=.036*strideReach;
    // The defender rolls the shaft up on the free side, the puck carrier
    // shields it below the forearm. Release the upper hand out of the
    // pocket as soon as the players separate, not after the recovery step.
    const arrival=freeGrip && input.loadCheck ? (input.loadCheck.receiving?-1:1)*input.loadCheck.weight:0;
    this.padApproach=THREE.MathUtils.damp(this.padApproach,arrival,arrival?17:6.5,dt);
    const returning=freeGrip && this.impact>0 && !this.pinned && !input.hasPuck && !input.receiving
      ? ease(1-this.impact/this.contactDuration,.14,.53)*ease(input.pressure??4,.88,1.35):0;
    this.openAfterHit=THREE.MathUtils.damp(this.openAfterHit,returning,returning?16:9,dt);
    const open=this.openAfterHit;
    const loadPad=freeGrip?Math.max(pair?.load??0,this.press,this.impact>0?this.contactWeight*(1-open):0):0;
    const angle=pair?Math.atan2(pair.x-input.x,pair.z-input.z)-this.motion.yaw:0;
    const across=pair?Math.sin(angle)*this.driver.skeletonSource().hs:this.impactAcross;
    const escape=Math.abs(across)>.27?-Math.sign(across):Math.sign(this.escapeSide||1);
    this.escapeSide=THREE.MathUtils.damp(this.escapeSide,loadPad>.04?escape:0,13,dt);
    this.contactTuck=THREE.MathUtils.damp(this.contactTuck,Math.min(1,loadPad),loadPad>0?19:8,dt);
    hand.x+=(.10+.109*Math.abs(this.padApproach))*this.escapeSide*this.contactTuck;
    hand.y+=.046*this.padApproach-.081*open;
    hand.z+=.115*open-.03*Math.abs(this.padApproach);
    // A pin loads the near shoulder while both gloves protect the
    // shaft on the open side. On release the lower hand can slide
    // back down before the blade sweeps out of the board lane.
    const roll=this.edgeCross*(1-this.boxWeight);
    const post=this.armFollow*this.boxWeight;
    const absorb=this.padCrush+.51*this.spill;
    hand.z+=.072*post-.061*absorb+.069*Math.abs(roll)-.017*this.contactTuck;
    hand.y-=.036*this.contactTuck+.078*this.boardWeight;
    hand.y+=.041*absorb+.045*post;
    hand.x+=.094*roll+.049*this.escapeSide*absorb;
    // The top elbow clears the ribs as the low arm punches out. On a
    // short touch in traffic the knob stays near the hip.
    const flare=grip?.flare??0,pull=grip?.pull??0;
    const passSet=input.passDelivery?1-ease(Math.abs(input.passDelivery.age),.04,.21):
      this.passTime>0?Math.sin(Math.PI*ease(this.passTime,0,.46)):0;
    const squeeze=Math.min(1,this.contactTuck+.39*this.engagement+.43*this.padCrush+.36*this.shaftLoad)*(1-.52*this.carryBlend);
    const driveSet=grip?.weight??(this.shotTime>0?Math.sin(Math.PI*this.shotTime/this.shotLength):0);
    this.workingSpan=handleSpan(this.carryBlend,this.offerBlade,this.gripFold,squeeze,passSet,
      faceoff?1:ease(this.drawTime,0,.44),driveSet,grip?.span??.472);
    if(!faceoff && !this.drawTime)this.workingSpan+=exchange.guide*(1-driveSet)*(1-strideReach);
    // Keep the butt on the top-hand side. On receiving, draw it in with
    // the puck; start a pass by opening a pocket under the elbow.
    const twoHands=(1-strideReach)*(1-.73*squeeze);
    hand.x-=(.062+.035*this.carryBlend+.037*passSet)*twoHands;
    hand.z+=twoHands*(-.034+.067*passSet-.031*cushion);
    hand.y+=twoHands*(.028*driveSet-.023*(1-this.carryBlend));
    const readyHands=twoHands*(1-driveSet)*(1-passSet)*(1-.8*cushion)*(faceoff?0:1);
    hand.y-=readyHands*(.075-.04*rest);
    hand.x+=(.119*exchange.roll-.038)*readyHands;
    hand.z+=readyHands*(.107*exchange.roll+.73*exchange.guide);
    hand.z-=.066*pull;
    hand.x-=.036*pull;
    hand.y-=.036*flare+.022*this.carryBlend*(1-this.contactTuck);
    if(this.upperGrip)this.upperGrip.lerp(hand,1-Math.exp(-(16+6*flare)*dt));
    else {this.upperGrip=hand;this.previousTop=undefined;}
    // Filter the reach in chest space so a moving shoulder carries the glove.
    const gripTarget=this.upperGrip.clone(),pole=new THREE.Vector3(
      -.351-.088*flare-.035*this.carryBlend-.078*exchange.roll,-.171+.149*flare+.054*passSet+.084*readyHands,-.018-.19*pull-.088*flare);
    gripTarget.z+=.021;
    const chest=this.bones.get("Chest");
    if(chest && this.chestBindInverse){
      const turn=this.modelRotation(chest).multiply(this.chestBindInverse);
      gripTarget.applyQuaternion(turn);pole.applyQuaternion(turn);
    }
    gripTarget.add(origin);
    // Both arms have to reach the *same* stick. If the upper hand drives
    // too far forward, the lower glove runs out of arm before release.
    const lowerShoulder=this.bones.get("UpperArm.L"),lowerElbow=this.bones.get("Forearm.L"),lowerPalm=this.bones.get("Hand.L");
    // Centres finish the draw with both hands stacked near one hip.
    // Carry the actual hand target and elbow pole across the end of the
    // draw clip. The chest safety plane fades in as the shaft clears.
    this.drawExit=faceoff?.133:Math.max(0,this.drawExit-dt);
    const unwrap=faceoff?0:THREE.MathUtils.smoothstep(this.drawExit,0,.133);
    let clearKnob:((p:THREE.Vector3)=>void)|undefined;
    if(lowerShoulder && lowerElbow && lowerPalm){
      const shoulderPoint=jointOrigin(visual,lowerShoulder);
      const elbowPoint=jointOrigin(visual,lowerElbow);
      const palmPoint=jointOrigin(visual,lowerPalm);
      const reach=.928*(shoulderPoint.distanceTo(elbowPoint)+elbowPoint.distanceTo(palmPoint));
      const angle=age<WRIST_END ? shotBearing : this.gripBearing??.65;
      const spacing=this.workingSpan;
      const lowerTarget=new THREE.Vector3(.74*Math.sin(angle),-.67,.74*Math.cos(angle)).multiplyScalar(spacing).add(gripTarget);
      const excess=lowerTarget.sub(shoulderPoint);
      if(!faceoff && excess.lengthSq()>reach*reach)gripTarget.addScaledVector(excess,reach/excess.length()-1);
      if(faceoff){
        const d=drawStance(this.drawTime>0?.44-this.drawTime:-(input.drawIn??.3),this.offset,this.drawWinner);
        const mid=origin.clone().lerp(shoulderPoint,.5);
        // Keep the extension of the shaft beside the near elbow.
        gripTarget.x=mid.x-.351-.031*d.wrist;
        gripTarget.y=mid.y-.161+.03*d.tap+.045*d.wrist;
        gripTarget.z=mid.z+.07+.019*d.wrist-.085*d.torque;
        pole.set(mid.x-.25,mid.y-.084,mid.z-.66);
      }
      if(!faceoff && this.currentState==="play"){
        // Carry a front plane with the shoulder line. The final heel and
        // lever corrections used to undo this constraint and lift the knob
        // into the chin. All passes share the same clearance and speed limit.
        const across=shoulderPoint.clone().sub(origin);across.y=0;across.normalize();
        const front=new THREE.Vector3(-across.z,0,across.x);
        const mid=origin.clone().lerp(shoulderPoint,.5);
        const relative=new THREE.Vector3();
        const previous=this.previousTop;
        if(unwrap>0)pole.lerp(new THREE.Vector3(mid.x-.25,mid.y-.084,mid.z-.66),unwrap);
        // During a hit the torso is moving too. Reserve part of the travel
        // for its recoil rather than doubling it at the wrists.
        const maxStep=Math.min(.066,dt)*(age<WRIST_END||this.shotTime>0?4.7:this.impact>0?2.15:3.85);
        clearKnob=(p)=>{
          if(previous && maxStep>0){
            relative.copy(p).sub(previous);
            if(relative.lengthSq()>maxStep*maxStep)p.copy(previous).add(relative.setLength(maxStep));
          }
          relative.copy(p).sub(mid);
          // A pass arriving between the skates must leave enough reach
          // for the far elbow to pass around the front of the sweater.
          const lateral=relative.dot(across);
          const crossed=THREE.MathUtils.smoothstep(-lateral,.17,.30);
          const limit=-.296-(.086-.018*(input.passDelivery?.wind??0))*this.carryBlend;
          if(lateral<limit)p.addScaledVector(across,limit-lateral);
          const side=Math.abs(Math.max(limit,lateral));
          const outside=THREE.MathUtils.smoothstep(side,.149,.39);
          // In open skating keep the butt alongside the lower ribs. A
          // loaded wrister, a steep toe drag or a check can still lift it.
          const pocket=.122*readyHands*(1-.46*this.gripFold);
          p.y=Math.min(p.y,mid.y-.071+.027*outside-(.206*rest+pocket)*(1-.91*this.carryBlend));
          const high=THREE.MathUtils.smoothstep(p.y-mid.y,-.405,-.098);
          const clearance=Math.max(.214*crossed,(.153+.103*high+.016*this.contactTuck)*(1-.41*outside));
          const depth=relative.dot(front);
          if(depth<clearance)p.addScaledVector(front,clearance-depth);
          const guard=this.guard;
          if(freeGrip && !carry && guard.weight>.003){
            // Slide *along* the chest rather than backing both gloves
            // through the sweater when the players meet shoulder first.
            const side=across.x*guard.x+across.z*guard.z;
            const excess=p.x*guard.x+p.z*guard.z-.5*guard.gap+.15;
            if(excess>0 && Math.abs(side)>.32){
              const shift=THREE.MathUtils.clamp(excess/side,-.18,.18);
              const desired=-shift*guard.weight*ease(Math.abs(side),.32,.68);
              // Each correction sees the same start-of-frame palm.
              // Keep a rapid shoulder switch from teleporting the glove.
              const travelled=previous?relative.copy(p).sub(previous).dot(across):0;
              const budget=previous?maxStep:1;
              const remaining=Math.max(0,budget-Math.sign(desired)*travelled);
              p.addScaledVector(across,THREE.MathUtils.clamp(desired,-remaining,remaining));
            }
          }
          if(unwrap>0 && previous){
            // Preserve a small arc around the ribs. Do not cut through
            // the chest on the way from the hip back to the ready pose.
            const step=dt*(input.hasPuck?4.95:4.08);
            relative.copy(p).sub(previous);
            if(relative.length()>step){
              const move=THREE.MathUtils.lerp(relative.length(),step,Math.min(1,unwrap*2.7));
              p.copy(previous).add(relative.setLength(move));
            }
          }
        };
      }
    }
    let retreatX=0,retreatZ=0;
    if(freeGrip && this.drawTime<=0){
      // Screen the whole two-hand grip against nearby hips, including a
      // third skater or the first instant before the duel is registered.
      const angle=this.gripBearing??.65;
      const ux=Math.sin(angle),uz=Math.cos(angle);
      const gripSpan=this.workingSpan;
      for(const rival of input.stickObstacles??[]){
        if((rival.x-input.x)**2+(rival.z-input.z)**2>1.49**2)continue;
        const body=visual.worldToLocal(new THREE.Vector3(rival.x,.83,rival.z));
        const px=gripTarget.x-body.x,pz=gripTarget.z-body.z;
        const along=THREE.MathUtils.clamp(-px*ux-pz*uz,0,gripSpan);
        const near=Math.hypot(px+along*ux,pz+along*uz);
        const space=THREE.MathUtils.clamp((rival.goalie?.51:.413)-near,0,.152);
        if(space*space<=retreatX*retreatX+retreatZ*retreatZ)continue;
        const radius=Math.max(.15,Math.hypot(px,pz));
        retreatX=space*px/radius;
        retreatZ=space*pz/radius;
      }
    }
    // A challenge is a discrete simulation event. Ease out of the protected
    // pocket as the opponent disengages, even if his link ends in one tick.
    const relax=retreatX**2+retreatZ**2>this.gripRetreat.lengthSq()?42:18;
    this.gripRetreat.x=THREE.MathUtils.damp(this.gripRetreat.x,retreatX,relax,dt);
    this.gripRetreat.y=THREE.MathUtils.damp(this.gripRetreat.y,retreatZ,relax,dt);
    if(freeGrip && !carry && !faceoff && !input.strike)gripTarget.add(this.yieldingHand);
    gripTarget.x+=this.gripRetreat.x;
    gripTarget.z+=this.gripRetreat.y;
    pole.add(origin);
    // Work back from the moving blade face. A close puck needs a
    // steeper shaft and a higher knob, a long reach drops the top hand.
    // Keep an elbow bend and surrender unreachable strokes.
    // Keep the puck in the blade lane throughout preparation. Follow-through
    // is released by possession ending, not by the earlier windup cue.
    // On a draw the body stays in the brace clip, but the winning blade
    // must follow the actual sweep until the pass leaves the heel.
    const wonDraw=this.drawTime>0 && liveDrawGrip(input,this.drawWinner);
    const delivery=input.passDelivery;
    const plant=delivery ? 1-ease(Math.abs(delivery.age),.017,.1) : 0;
    const follow=!faceoff && (input.hasPuck||input.receiving||delivery||input.brace) && input.bladeAim && (this.drawTime<=0 || wonDraw)
      ? (input.bladeAim.weight??1)*(1-.075*this.contactTuck)*(input.strike?.settle??(delivery?1-ease(delivery.age,.075,.2):1)) : 0;
    let tuck=0;
    if(follow){
      lift+=input.bladeAim!.lift;
      const want=visual.worldToLocal(target.clone());
      // On a pass into the skates, clear the kneecaps with the upper
      // glove. A knob directly over the puck has no stable sweep angle.
      tuck=(1-THREE.MathUtils.smoothstep(Math.hypot(want.x,want.z),.22,.55))*follow;
      const path=want.sub(gripTarget);
      const straight=Math.hypot(path.x,path.z);
      const room=THREE.MathUtils.clamp((straight-.29)/.42,0,1);
      // Keep the knob off the sternum as the puck crosses the front
      // skate. Drive the turn with the upper hand, keep the low elbow soft.
      const cross=(1-ease(straight,.34,.92))*(1-plant)*(1-windup);
      const inside=THREE.MathUtils.clamp(path.x*.15-.121-.057*cross,-.192,.076);
      gripTarget.z-=.043*cross*follow;
      gripTarget.y+=.036*cross*follow;
      gripTarget.x+=inside*follow;
      gripTarget.z+=THREE.MathUtils.clamp((path.z-.73)*.51,-.175,.135)*follow;
      gripTarget.x-=THREE.MathUtils.clamp(gripTarget.x+.312,0,.163)*tuck;
      gripTarget.z-=THREE.MathUtils.clamp(gripTarget.z-.165,0,.17)*tuck;
      const gap=visual.worldToLocal(target.clone()).sub(gripTarget);
      // Make room for a steep shaft by moving the knob across the body,
      // not straight up towards the face. Keep the lower hand on its side.
      const working=this.shaftRest.length()-.091+.033*cross-.029*readyHands;
      const span=Math.sqrt(Math.max(.23,working*working-(origin.y-.127)**2));
      const shortfall=THREE.MathUtils.clamp(span-Math.hypot(gap.x,gap.z),0,.267+.071*cross);
      const shift=shortfall*THREE.MathUtils.smoothstep(gap.x,-.14,.28)*follow;
      gripTarget.x-=shift;
      gap.x+=shift;
      const h=Math.sqrt(Math.max(.4,working*working-gap.x*gap.x-gap.z*gap.z));
      const height=THREE.MathUtils.clamp(h+lift+.024,origin.y-.42,origin.y-.082+.044*tuck);
      gripTarget.y+=THREE.MathUtils.clamp(height-gripTarget.y,-.15,.235)*follow;
      // On a cross-body release the top glove leads the puck. Let
      // the palm travel towards the target while the heel stays behind
      // the disc. Tucking both gloves under the chin makes the shaft
      // vertical, lifting the heel off the ice.
      if(input.strike&&!input.strike.tip){
        const {x,z,age}=input.strike;
        const through=visual.worldToLocal(new THREE.Vector3(input.x+x,0,input.z+z))
          .sub(visual.worldToLocal(new THREE.Vector3(input.x,0,input.z))).normalize();
        const stroke=ease(age,-.245,-.04)*(1-ease(age,.026,.188));
        const cut=stroke*(1-ease(straight,.43,1.12));
        gripTarget.addScaledVector(through,.22*cut);
        gripTarget.z+=.084*cut;
        gripTarget.y-=.107*cut;
      }
      // Lead a pass from close to the skates with the upper hand.
      // Route the shaft around the knee before resolving the ice contact,
      // so the last pad clearance doesn't flick the puck off the blade.
      if(delivery && plant>0){
        const edge=visual.worldToLocal(target.clone());
        const lane=edge.clone().sub(gripTarget);
        const length2=lane.lengthSq();
        for(const side of ["L","R"]){
          const shin=this.bones.get("Shin."+side);
          if(!shin)continue;
          const knee=jointOrigin(visual,shin);
          const t=THREE.MathUtils.clamp(knee.clone().sub(gripTarget).dot(lane)/Math.max(.001,length2),0,1);
          const gap=gripTarget.clone().addScaledVector(lane,t).sub(knee);
          const shift=THREE.MathUtils.clamp((.205-gap.length())/Math.max(.26,1-t),0,.14);
          gripTarget.z+=plant*shift;
        }
        gripTarget.y+=plant*.074*(1-ease(straight,.24,.63));
      }
      pole.x-=.058*(1-room);
    }
    // With a short puck the initial reach estimate points straight down.
    // Work back up the actual shot line from the low hand. Move the top
    // glove into reach of the other shoulder before shortening the lever.
    if(!faceoff && twoHands>.001 && lowerShoulder && lowerPalm && lowerElbow){
      const onRig=(b:THREE.Object3D)=>jointOrigin(visual,b);
      const joint=onRig(lowerShoulder),fore=onRig(lowerElbow);
      const reach=.893*(joint.distanceTo(fore)+fore.distanceTo(onRig(lowerPalm)));
      const heel=follow?visual.worldToLocal(target.clone()):undefined;
      if(heel){
        heel.y+=lift;
        const anchor=twoHands*follow*(1-.82*plant)*(1-.73*windup);
        setHandleLane(gripTarget,origin,joint,heel,this.shaftRest.length()-.07,anchor,delivery?.wind??0);
        if(!delivery)clearKnob?.(gripTarget);
      }
      const bearing=this.gripBearing??.72;
      const axis=new THREE.Vector3(.685*Math.sin(bearing),-.728,.685*Math.cos(bearing));
      fitHandle(gripTarget,joint,origin,axis,heel,this.workingSpan,reach,twoHands);
    }
    // Reserve room on the blade side for the low hand. Without this
    // shoulder-relative pocket the off-puck skater stacks both gloves
    // on the midline as soon as the torso turns to close the gap.
    const ready=freeGrip && !follow && !carry && !input.receiving && this.drawTime<=0 ?
      (1-poke)*(1-strideReach)*(1-unwrap) : 0;
    let forehand=0;
    if(ready>0 && lowerShoulder){
      const other=jointOrigin(visual,lowerShoulder);
      const mid=other.clone().lerp(origin,.5);
      const across=other.sub(origin);across.y=0;across.normalize();
      const front=new THREE.Vector3(-across.z,0,across.x);
      const delta=gripTarget.clone().sub(mid);
      const out=THREE.MathUtils.clamp(delta.dot(across),-.282,-.193);
      const depth=THREE.MathUtils.clamp(delta.dot(front),.209,.289);
      mid.addScaledVector(across,out).addScaledVector(front,depth);
      mid.y=Math.min(mid.y-.215-.054*rest,gripTarget.y);
      gripTarget.lerp(mid,ready);
      pole.copy(origin).addScaledVector(across,-.201).addScaledVector(front,-.094);
      pole.y-=.232;
      forehand=Math.atan2(front.x,front.z)+1.016;
    }
    clearKnob?.(gripTarget);
    if(ready>.001 && lowerShoulder && lowerElbow && lowerPalm){
      // A low shoulder after a check can leave the guide glove beyond
      // full reach. Bring the high hand across instead of detaching it.
      const far=jointOrigin(visual,lowerShoulder),elbow=jointOrigin(visual,lowerElbow);
      const reach=.894*(far.distanceTo(elbow)+elbow.distanceTo(jointOrigin(visual,lowerPalm)));
      const theta=this.gripBearing??forehand;
      const axis=new THREE.Vector3(.69*Math.sin(theta),-.724,.69*Math.cos(theta));
      fitHandle(gripTarget,far,origin,axis,undefined,Math.min(.337,this.workingSpan),reach,ready*(1-this.tieWeight));
    }
    const gripAxis=twoHands>.01 && follow ? visual.worldToLocal(target.clone()).sub(gripTarget).normalize() : undefined;
    this.reachArm("R",gripTarget,pole.clone(),gripAxis);
    const palm=jointOrigin(visual,top);
    const local=visual.worldToLocal(target.clone());
    const puckBearing=THREE.MathUtils.clamp(Math.atan2(local.x-palm.x,Math.max(.12,local.z-palm.z)),-.52,1.02);
    // Let the handling rhythm drive the wrists. Track the puck through a
    // limited arc, keeping the forehand lane during a sharp change of edge.
    const carryLane=.78+.12*this.edgeLean*visual.scale.x/Math.abs(visual.scale.x);
    const targetBearing=input.hasPuck && !faceoff ? carryLane+.28*THREE.MathUtils.clamp(puckBearing-carryLane,-.44,.44) : puckBearing;
    const waiting=laneHands?.84-.48*read.weight+.54*read.side+.16*read.offer:.84;
    const aim=THREE.MathUtils.lerp(waiting,targetBearing,faceoff?1:this.carryBlend);
    // Draw the heel outside the rear hip, then sweep through the shooting lane.
    const skatingBearing=THREE.MathUtils.lerp(aim,.134+reachLane*(puckBearing-.134),strideReach)+(faceoff?0:sweep*.16)+
      brace*(input.hasPuck ? .24*shield : .28*(puckBearing-aim));
    let desired=THREE.MathUtils.lerp(skatingBearing,shotBearing,windup*finish);
    // The final two-hand IK owns the shaft; feed action trajectories to
    // this solve so resetting the arms cannot erase the pass or draw.
    if(this.passTime>0 && !faceoff){
      const phase=1-this.passTime/.46;
      const sweep=THREE.MathUtils.smoothstep(phase,0,.34)*(1-THREE.MathUtils.smoothstep(phase,.48,1));
      const yaw=this.motion.yaw, hs=this.driver.skeletonSource().hs;
      const passLane=hs*(this.passDirection.x*Math.cos(yaw)-this.passDirection.z*Math.sin(yaw));
      desired+=sweep*(THREE.MathUtils.clamp(passLane,-1,1)*.52-.36);
    }else if(this.shotTime>0 && !faceoff){
      const phase=1-this.shotTime/this.shotLength;
      desired-=.61*Math.sin(Math.PI*phase)*(this.shotLength>.5?1:.64);
    }else if(this.drawTime>0 && !follow){
      const phase=1-this.drawTime/.44;
      const pull=THREE.MathUtils.smoothstep(phase,.06,.52)*(1-THREE.MathUtils.smoothstep(phase,.62,1));
      desired+=pull*(this.drawWinner?.78:-.26);
    }
    if(!faceoff && (age>=WRIST_END||follow) && (this.drawTime<=0 || wonDraw)){
      if(follow){
        // Keep a shallow forehand arc as a toe drag crosses behind the
        // upper hand. A straight atan2 there can flip the stick by pi.
        const pull=freeGrip ? (1-ease(Math.hypot(local.x,local.z),.27,.55))*
          (1-ease(local.z,-.04,.32))*ease(palm.z-local.z,.11,.41) : 0;
        const lane=Math.atan2(local.x-palm.x+.18*pull,Math.max(-.12-.31*pull,local.z-palm.z));
        desired=THREE.MathUtils.lerp(THREE.MathUtils.clamp(desired,.48,1.8),
          THREE.MathUtils.clamp(lane,-1.03,1.98+.50*pull),follow);
      }
      const crowded:LaneBody[]=[];
      for(const b of input.stickObstacles??[]){
        if((b.x-input.x)**2+(b.z-input.z)**2>5.29)continue;
        const p=visual.worldToLocal(new THREE.Vector3(b.x,.7,b.z));
        // Off the puck include the outside skate, not just the centre of
        // the hips. Keep room for a closer touch when actually carrying.
        const clearance=freeGrip&&!follow?.465+.096*this.guard.weight:.385;
        crowded.push({x:p.x-palm.x,z:p.z-palm.z,r:b.goalie?.51:clearance});
      }
      const world=visual.localToWorld(palm.clone());
      const edge=boardEdge(world.x,world.z),m=visual.matrixWorld.elements;
      const freeLane=freeGrip&&!carry&&!input.receiving;
      // Allow for the curved toe beyond the line through the shaft.
      const wall=edge.distance<1.85?{x:m[0]*edge.nx+m[2]*edge.nz,z:m[8]*edge.nx+m[10]*edge.nz,
        r:edge.distance-(freeLane?.245:.165)}:undefined;
      const extent=Math.sqrt(Math.max(.12,this.shaftRest.lengthSq()-(palm.y-local.y-lift)**2));
      if(freeGrip){
        desired=THREE.MathUtils.lerp(desired,puckBearing,.81*poke);
        desired+=(follow?.08:.33)*this.escapeSide*this.contactTuck;
        if(!input.hasPuck)lift+=.082*this.shove+.046*this.contactTuck;
        if(!follow && !carry)desired=this.guard.lane(desired);
      }
      // When the hands are free, reserve room for the leading knee on
      // both sides while scoring the lanes, including at the boards.
      if(ready>0)desired=THREE.MathUtils.lerp(desired,
        THREE.MathUtils.clamp(desired,forehand-.21,forehand+.22),ready);
      const safeArc=freeLane ? 1.32 : 2.05;
      const clear=clearLane(desired,this.gripBearing??desired,extent+(freeGrip&&!follow?.17:.08),crowded,wall,safeArc);
      desired=follow?desired+THREE.MathUtils.clamp(clear-desired,-.27,.27):clear;
    }
    const prev=this.gripBearing??desired;
    // At the boards, switching between opposite open lanes may exceed
    // half a turn. Wrapping through the shorter arc would sweep the
    // shaft behind the skater and through both shin pads.
    const delta=desired-prev;
    // Critically damp angle and angular velocity together when the lane changes.
    const rate=faceoff?32:follow?76:age<WRIST_END || this.passTime>0 || this.shotTime>0 ? 38 : 17+8*this.contactTuck;
    const decay=Math.exp(-rate*dt);
    const drift=this.gripTurnRate-rate*delta;
    const turnStep=delta*(1-decay)+drift*dt*decay;
    const maxTurn=follow?dt*(input.receiving?10.2:wonDraw?12.4:9.6):freeGrip?
      dt*(5.25+2.10*this.guard.weight):age<WRIST_END?dt*8.6:Math.PI;
    const bearing=prev+THREE.MathUtils.clamp(turnStep,-maxTurn,maxTurn);
    this.gripTurnRate=(this.gripTurnRate-rate*drift*dt)*decay;
    if(Math.abs(turnStep)>maxTurn)this.gripTurnRate=Math.sign(turnStep)*5.25;
    this.gripBearing=bearing;
    const full=this.shaftRest.length(),slider=this.bones.get("StickSlide");
    const lie=this.toeRest ? this.toeRest.dot(this.shaftRest)/full : .6;
    const flatLength=(palm.y-local.y-lift)/Math.sqrt(Math.max(.1,1-lie*lie))+.025;
    const shaftGap=local.clone().sub(palm);shaftGap.y+=lift;
    // Choke up on the handle when the puck is close to the toes.
    // The taped end stays in the upper palm. Recover the working length
    // progressively after receiving an underfoot puck.
    const remaining=!faceoff && !follow ? Math.max(0,this.lastSlide-1.6*dt) : 0;
    // The projected lever arm collapses as the puck crosses under the glove.
    // Use the glove-to-puck gap as well as the distance to the skates:
    // on a backhand these can differ by half a metre. Avoid forcing the
    // elbow straight, especially while switching to the forehand.
    const underHands=follow*(1-ease(Math.hypot(shaftGap.x,shaftGap.z),.29,.68));
    // A close backhand needs a shorter lever. Gradually return to full
    // shooting leverage during the drive, without snapping at WRIST_LOAD.
    const handling=freeGrip || delivery?1:1-ease(age,WRIST_LOAD+.045,WRIST_RELEASE-.036);
    const dragLimit=full-.56;
    const maxSlide=.22+.101*follow*(1-ease(Math.hypot(local.x,local.z),.49,.78))+
      (.096+.132*handling)*underHands;
    // Reserve the final four centimetres for the grounded correction,
    // where a nearly upright shaft can otherwise pass through the knee.
    let shortest=Math.max(dragLimit+.04,full-Math.max(remaining,maxSlide));
    // Centres choke up on the same rigid shaft. A normal skating
    // lever overshoots the dot by nearly a blade length when they crouch.
    // Slide both hands back to their skating grip as the draw finishes.
    if(faceoff)shortest=full-.49;
    const requested=slider && faceoff ? THREE.MathUtils.clamp(shaftGap.length(),shortest,full) :
      slider ? follow ? THREE.MathUtils.clamp(shaftGap.length(),shortest,full) :
      Math.min(full,Math.max(input.hasPuck?full:local.distanceTo(palm),flatLength,full-.065)) : full;
    const length=Math.min(requested,Math.max(full-remaining,palm.y-local.y-lift+.012));
    if(slider)slider.position.copy(this.shaftRest).multiplyScalar(length/full-1).applyQuaternion(this.palmRest.clone().invert());
    const dy=THREE.MathUtils.clamp(local.y+lift-palm.y,-length+.001,length-.001);
    const reach=Math.sqrt(length*length-dy*dy);
    const direction=new THREE.Vector3(Math.sin(bearing)*reach,dy,Math.cos(bearing)*reach).normalize();
    const axis=this.shaftRest.clone().normalize();
    const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),bearing-Math.atan2(axis.x,axis.z));
    turn.premultiply(new THREE.Quaternion().setFromUnitVectors(axis.applyQuaternion(turn),direction));
    if(this.toeRest){
      const tangent=this.toeRest.clone().applyQuaternion(turn);
      const axial=direction.dot(tangent);
      const perpendicular=tangent.addScaledVector(direction,-axial);
      const a=perpendicular.y,b=direction.clone().cross(perpendicular).y;
      const phase=Math.atan2(b,a),amplitude=Math.hypot(a,b);
      if(amplitude>.001){
        const theta=Math.acos(THREE.MathUtils.clamp((.035-direction.y*axial)/amplitude,-1,1));
        const choices=[phase-theta,phase+theta].map(v=>Math.atan2(Math.sin(v),Math.cos(v)));
        const previous=this.shaftRoll??0;
        const deltas=choices.map(v=>Math.atan2(Math.sin(v-previous),Math.cos(v-previous)));
        // Of the two flat-blade solutions keep the toe on the stick side.
        // The mirrored rig applies the same choice to the opposite hand.
        const toe=tangent.copy(this.toeRest).applyQuaternion(turn);
        const first=toe.clone().applyAxisAngle(direction,choices[0]).x;
        const second=toe.applyAxisAngle(direction,choices[1]).x;
        const nearest=Math.abs(first-second)<.01 ? (Math.abs(deltas[0])<Math.abs(deltas[1])?deltas[0]:deltas[1]) : deltas[first>second?0:1];
        const roll=previous+nearest*(this.shaftRoll===undefined?1:1-Math.exp(-18*dt));
        this.shaftRoll=roll;
        turn.premultiply(new THREE.Quaternion().setFromAxisAngle(direction,roll));
        // Square the face for a cross-body feed. Rotate about the actual
        // shaft, preserving both grips and the normal lie during recovery.
        if(delivery){
          const yaw=this.motion.yaw,hs=this.driver.skeletonSource().hs;
          const across=hs*(delivery.x*Math.cos(yaw)-delivery.z*Math.sin(yaw));
          const along=delivery.x*Math.sin(yaw)+delivery.z*Math.cos(yaw);
          const tangent=this.toeRest.clone().applyQuaternion(turn).normalize();
          const inline=tangent.x*across+tangent.z*along;
          const weight=ease(delivery.age,-.24,-.056)*(1-ease(delivery.age,.035,.175));
          const rollIn=weight*ease(Math.abs(inline),.18,.88)*ease(Math.abs(across),.32,.82)*.96;
          turn.premultiply(new THREE.Quaternion().setFromAxisAngle(direction,rollIn));
        }
      }
    }
    top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn).multiply(this.palmRest));
    if(follow){
      // Reconcile the actual taped edge (not a line through the shaft)
      // with the requested sweep. Move the two hands, never the disc.
      const edge=new THREE.Vector3(),n=new THREE.Vector3();
      if(this.puckContact(edge,n)){
        edge.addScaledVector(n,-.0381);
        const blade=visual.worldToLocal(edge);
        const correction=local.clone().sub(blade);
        correction.y=0;
        correction.clampLength(0,.192).multiplyScalar(follow*.85);
        const wrist=palm.clone().add(correction);
        // Make room for the bottom hand before the blade passes under
        // the knob. Use the same lateral limit on the next wrist fit.
        const littleRoom=handling*(1-ease(Math.hypot(shaftGap.x,shaftGap.z),.22,.47))*ease(local.x,-.19,.12);
        const across=local.x-.39;
        wrist.x-=Math.max(0,wrist.x-across)*littleRoom;
        wrist.z=Math.max(wrist.z,origin.z+.13-.115*tuck);
        clearKnob?.(wrist);
        this.reachArm("R",wrist,pole.clone(),gripAxis);
        // Let the wrists absorb the remaining angular error. Resolve
        // about the upper glove so lever length and handedness survive.
        const knob=jointOrigin(visual,top);
        const arm=blade.sub(palm);
        const wanted=local.clone().sub(knob);wanted.y+=lift;
        const tipAngle=new THREE.Quaternion().setFromUnitVectors(arm.normalize(),wanted.normalize());
        const fraction=follow*Math.min(.98,.229/Math.max(.001,2*Math.acos(Math.min(1,tipAngle.w))));
        turn.premultiply(new THREE.Quaternion().slerp(tipAngle,fraction));
        top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn).multiply(this.palmRest));
        // The rotating heel changes the effective contact surface. Re-sample
        // the blade itself and take up the residual on the top hand, within
        // a short reachable arc. Never transform the puck to fit the stick.
        if(this.bladeEnds(edge,this.bladeToe)){
          edge.lerp(this.bladeToe,.4+.46*this.bladeRoll);
          const gap=local.clone().sub(visual.worldToLocal(edge));
          gap.y=0;
          const error=gap.length();
          if(error>.037 && error<.6){
            const adjusted=jointOrigin(visual,top);
            const allowed=.068*follow*THREE.MathUtils.smoothstep(error,.037,.157);
            adjusted.addScaledVector(gap,Math.min(.6,allowed/error));
            adjusted.x-=Math.max(0,adjusted.x-across)*littleRoom;
            adjusted.z=Math.max(adjusted.z,origin.z+.13-.115*tuck);
            clearKnob?.(adjusted);
            this.reachArm("R",adjusted,pole.clone(),gripAxis);
            top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn).multiply(this.palmRest));
          }
        }
      }
    }
    // Only steer an idle stick. A pass, shot or puck touch must keep
    // the simulator's actual contact point. Resolve knees after the net.
    if(freeGrip && !carry && !input.bladeAim && !input.receiving && !input.hasPuck &&
       Math.abs(input.x)>RINK.goalLine-2.6 && Math.abs(input.z)<3.6 &&
       this.bladeEnds(this.lipA,this.bladeToe)){
      this.postArc=freeStickArc(top.getWorldPosition(new THREE.Vector3()),this.lipA,this.bladeToe,this.postArc,dt);
      if(Math.abs(this.postArc)>.0005){
        const up=new THREE.Vector3(0,1,0).transformDirection(visual.matrixWorld.clone().invert());
        turn.premultiply(new THREE.Quaternion().setFromAxisAngle(up,this.postArc*Math.sign(visual.scale.x)));
        top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn).multiply(this.palmRest));
      }
    }else this.postArc=0;
    if(freeGrip && this.guard.weight>.015 && this.bladeEnds(this.lipA,this.bladeToe)){
      // Check the posed boots and knees in the same model frame as
      // the shaft. Rotate the whole stick about the glove *before*
      // solving the lower palm, preserving both grip and blade lie.
      const knob=jointOrigin(visual,top);
      const pads:THREE.Vector3[]=[];
      for(const name of ["Shin.L","Shin.R","Foot.L","Foot.R"]){
        const bone=this.bones.get(name);
        if(bone)pads.push(jointOrigin(visual,bone).sub(knob));
      }
      if(!carry && !input.receiving && this.guard.gap<1.38){
        // Opponent legs have not necessarily been posed yet. Reserve
        // their stance on the far side of the common shoulder plane
        // without depending on which team is drawn first.
        const {x,z,gap}=this.guard;
        const centre=gap-.16;
        for(const side of [-.23,.23]){
          const dx=centre*x+side*z,dz=centre*z-side*x;
          pads.push(new THREE.Vector3(dx,.45,dz).sub(knob),new THREE.Vector3(dx,.09,dz).sub(knob));
        }
      }
      const arc=this.guard.avoidSkates(visual.worldToLocal(this.lipA).sub(knob),
        visual.worldToLocal(this.bladeToe).sub(knob),pads,carry,dt)*ease(this.guard.weight,.015,.19);
      if(Math.abs(arc)>.0005){
        turn.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),arc));
        top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turn).multiply(this.palmRest));
      }
    }
    const handleDrag=follow>0 && handling>0;
    if(!handleDrag){this.shinOffset.set(0,0,0);this.lastDrag=undefined;}
    this.followShaft(handleDrag?pole.clone():pole,follow?local:undefined,clearKnob);
    // On a very close drag the shaft, not just the blade, can cross the
    // leading leg. Re-fit both gloves and the sole after a correction.
    for(let pass=0;pass<2 && slider?.parent===top && this.profile;pass++){
      slider.updateWorldMatrix(true,false);
      const floor=lowestContact(this.profile.sole,slider.matrixWorld);
      const sole=.001+follow*(input.bladeAim?.lift??0);
      if(floor<.001 || ((input.hasPuck || input.strike || input.dig && follow>.9 || delivery && delivery.age<=0) && (lift<.001 || follow) && Math.abs(sole-floor)>.002)){
        // Keep the shaft through the palm. Moving the slide vertically
        // detached both gloves from the stick on a loaded shot. Instead
        // turn about the knob and let it slip only along its own axis.
        const handle=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert());
        const normal=new THREE.Vector3(),ray=new THREE.Vector3();
        let delta=sole-floor;
        for(let i=0;i<3 && Math.abs(delta)>.00032;i++){
          const m=top.matrixWorld.elements;
          normal.set(m[1],m[5],m[9]);
          const current=full+slider.position.dot(handle);
          ray.copy(handle).multiplyScalar(current).addScaledVector(normal,delta/normal.lengthSq());
          const length=THREE.MathUtils.clamp(ray.length(),shortest,full);
          if(ray.lengthSq()>full*full || ray.lengthSq()<shortest*shortest){
            normal.normalize();
            const vertical=ray.dot(normal);
            const y=THREE.MathUtils.clamp(vertical,-length+.001,length-.001);
            ray.addScaledVector(normal,-vertical).setLength(Math.sqrt(length*length-y*y)).addScaledVector(normal,y);
          }
          slider.position.copy(handle).multiplyScalar(length-full);
          top.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(handle,ray.normalize()));
          slider.updateWorldMatrix(true,false);
          delta=sole-lowestContact(this.profile.sole,slider.matrixWorld);
        }
      }
      if(pass || !handleDrag || !this.clearShins(top,slider,full,dragLimit,dt,local,lift,handling,plant,
        input.hasPuck&&!delivery?visual.worldToLocal(new THREE.Vector3(input.puckX,.018,input.puckZ)):undefined))break;
      shortest=dragLimit;
      this.followShaft(pole,undefined,clearKnob);
    }
    // The leg guard and grounded-edge pass can both alter the blade.
    // Close the residual at the actual taped edge, including the last
    // centimetres of shaft travel through the upper glove. A rotation
    // about the grip preserves stick length and the lower hand is re-fit
    // to the resulting shaft below. The simulation owns the disc.
    const finishGrip=()=>{
      if(!this.shaftRest||!this.palmRest)return;
      // Settle a check on the same part of the blade used by the collision
      // sweep, even if the body was separated from another skater after IK.
      const swing=input.strike;
      const aim=swing?.blade??input.wristContact??(input.dig && follow ? input.bladeAim : undefined);
      if(aim && slider?.parent===top && this.profile && !faceoff){
        const weight=swing?ease(swing.age,-.26,-.048)*(1-ease(swing.age,.068,.247))
          :input.wristContact?.weight??(ease(input.dig!.load,.16,.98)*follow);
        const handle=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert())
          .applyQuaternion(slider.quaternion);
        const edge=new THREE.Vector3(),toe=new THREE.Vector3(),goal=new THREE.Vector3();
        const rot=new THREE.Quaternion(),identity=new THREE.Quaternion();
        const sole=.001+aim.lift;
        for(let j=0;j<4 && weight>.002;j++){
          if(!this.bladeEnds(edge,toe))break;
          const floor=lowestContact(this.profile.sole,slider.matrixWorld);
          const toeRoll=THREE.MathUtils.clamp((edge.y-toe.y)*4.1,-.28,.37);
          edge.lerp(toe,swing?.tip?.68:.47+toeRoll);
          const errX=aim.x-edge.x,errZ=aim.z-edge.z;
          if(Math.hypot(errX,errZ,sole-floor)<.0015)break;
          const travel=Math.min(1,.32/Math.max(.001,Math.hypot(errX,errZ)))*weight;
          goal.copy(edge);
          goal.x+=errX*travel;goal.z+=errZ*travel;
          goal.y+=(sole-floor)*(floor<0?1:weight);
          top.worldToLocal(goal);top.worldToLocal(edge);
          const proj=edge.dot(handle);
          const along=Math.sqrt(Math.max(0,goal.lengthSq()-edge.lengthSq()+proj*proj))-proj;
          const old=slider.position.dot(handle);
          const shift=THREE.MathUtils.clamp(old+along,dragLimit-full,0)-old;
          slider.position.addScaledVector(handle,shift);
          edge.addScaledVector(handle,shift);
          rot.setFromUnitVectors(edge.normalize(),goal.normalize());
          top.quaternion.multiply(identity.identity().slerp(rot,Math.min(1,.18/Math.max(.001,2*Math.acos(Math.min(1,rot.w))))));
          slider.updateWorldMatrix(true,false);
        }
      }
      // The grounded shaft can rotate after the two-arm solve. Seat the
      // lower palm on the final line without changing the heel, the knob,
      // or the distance already slid along the shaft on this frame.
      if(lowerPalm?.parent && this.gripOffset && this.gripRotation && strideReach===0){
        const axis=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert());
        const offset=this.gripOffset.clone();
        if(slider)offset.applyQuaternion(slider.quaternion);
        const socket=visual.worldToLocal(top.localToWorld(offset));
        if(slider)axis.applyQuaternion(slider.quaternion);
        axis.applyQuaternion(this.modelRotation(top));
        const palm=jointOrigin(visual,lowerPalm);
        socket.addScaledVector(axis,palm.clone().sub(socket).dot(axis));
        const error=socket.distanceTo(palm);
        if(error>.003){
          const pole=jointOrigin(visual,lowerPalm.parent);
          this.reachArm("L",palm.lerp(socket,ease(error,.003,.012)),pole);
          lowerPalm.quaternion.copy(this.modelRotation(lowerPalm.parent).invert()
            .multiply(this.modelRotation(slider??top)).multiply(this.gripRotation));
        }
      }
    };
    finishGrip();
    // Separation from a nearby screen can translate the entire rig after
    // animation. Re-seat a live stroke in world space with both palms.
    const touch=follow>.001 || !!input.wristContact || !!input.strike;
    // A tip can first appear almost a third of a second before the
    // shot arrives. During preparation there is no contact to pin in
    // world space. Keep the final tenth of a second for the strike.
    const liningUpTip=!!input.strike?.tip && input.strike.age<-.105;
    // Wind and recover through a continuous arc. Preserve the final
    // contact interval for the physical strike and its immediate exit.
    const actionAge=input.strike?.age ?? input.shooting?.age ?? input.passDelivery?.age;
    const releasing=actionAge!==undefined && (actionAge<-.105 || actionAge>.064);
    const snap=!releasing && input.shooting?.kind==="snap" && !!input.strike && !input.strike.tip;
    const control=(input.hasPuck || input.receiving) && !input.dig && !input.strike ? input.bladeAim : undefined;
    const shotAim=input.strike?.blade??input.wristContact;
    const shotAge=input.strike?.age??input.shooting?.age;
    const tip=!!input.strike?.tip;
    if(shotAim && shotAge!==undefined && strikeFit(shotAge,tip)>0 && slider && !faceoff){
      const axis=input.strike??input.shooting?.axis;
      this.shotTape=input.strike;
      this.refitStrike=()=>this.seatStrike(top,slider,shotAim,shotAge,tip,axis?.x??0,axis?.z??0);
    }else if(input.liveDisc && slider && input.bladeAim && !faceoff && this.freeArm<.055){
      // The collision pass moves both skaters after IK. Only then is the
      // separation from the physical sweep known. Never pull on a flight.
      const disc=input.liveDisc,aim=input.bladeAim;
      if(input.dig && input.hasPuck)this.pickupSeat=disc;
      else this.refitStrike=()=>this.followEdge(top,slider,disc,aim);
    }else if(input.strike && !liningUpTip || input.wristContact || input.dig && follow){
      const x=this.root.position.x,z=this.root.position.z;
      this.refitStrike=()=>{
        if(Math.hypot(x-this.root.position.x,z-this.root.position.z)<.001)return;
        // Return the wrist compensation to the hand before solving the
        // new world contact, then constrain BOTH wrists again after IK.
        if(slider){
          top.quaternion.multiply(slider.quaternion);
          slider.position.applyQuaternion(slider.quaternion.invert());
          slider.quaternion.identity();
          slider.scale.setScalar(1);
        }
        finishGrip();
        this.closeHandle(0,faceoff,true,input.pressure,control,approach,gather,releasing,snap);
        this.refitPalms(top,slider);
      };
    }
    this.previousTop=clearKnob||faceoff?jointOrigin(visual,top):undefined;
    if(handleDrag && this.bladeEnds(this.lipA,this.bladeToe)){
      this.lastDrag??=new THREE.Vector3();
      this.lastDrag.copy(visual.worldToLocal(this.lipA.lerp(this.bladeToe,.55)));
    }
    this.lastSlide=slider?.position.length()??0;
    const approach=liningUpTip || !!input.receiving && !input.hasPuck && !input.strike && !input.dig && !input.wristContact;
    const gather=!faceoff && !!(input.dig || input.hasPuck) && this.pickupBlend<.085 &&
      !input.passDelivery && !input.strike && !input.wristContact && !input.shooting &&
      this.wristAge>=WRIST_END && this.shotTime<=0 && this.passTime<=0;
    this.pickupBlend=input.hasPuck?Math.min(.1,this.pickupBlend+dt):0;
    this.closeHandle(dt,faceoff,touch || !!input.hasPuck,input.hasPuck ? input.pressure ?? input.challengeGap : undefined,control,approach,gather,releasing,snap);
    if(strideReach>0 && lowerShoulder && lowerPalm){
      // Start at the solved grip and go *around* the shaft. Beginning
      // from bind pose would pop the hand whenever the stick changes lie.
      const shoulder=jointOrigin(visual,lowerShoulder);
      const from=jointOrigin(visual,lowerPalm);
      // Stop pumping the arm before the palm meets the moving handle.
      const finding=exchange.closing;
      const pump=-this.upperFollow*(1-.82*rest)*(1-reachLane)*(1-.83*finding);
      // The return stroke passes the hip before coming up in front of the ribs.
      // Keep the elbow behind the wrist throughout the recovery, even part way
      // between the shaft and a full swing. A lateral pole flares the sleeve.
      const arm=new THREE.Vector3(.101-.039*pump,-.481+.072*pump*pump,.131+.399*pump).add(shoulder);
      arm.y-=.065*rest;
      arm.z-=.066*rest;
      // The free glove balances a defender's lateral glide or posts
      // against a check along the boards. Never pump through the shaft.
      arm.x+=.151*exchange.cover+.095*exchange.wall;
      arm.y+=.136*exchange.cover+.30*exchange.wall;
      arm.z+=.065*exchange.cover+.24*exchange.wall;
      // The trailing arm first clears the pants, then curves inward.
      // Keep the palm leading the cuff as the elbow comes forward.
      const travel=recovery.travel;
      from.lerp(arm,travel);
      const sweep=4*travel*(1-travel);
      from.x+=(.088-.035*finding)*sweep;
      from.y+=(.091*finding-.033)*sweep;
      from.z+=(.071+.046*finding)*sweep;
      const pole=shoulder.add(new THREE.Vector3(.083,-.308,-.46+.092*pump));
      this.reachArm("L",from,pole);
      const neutral=this.armRest.get(lowerPalm);
      if(neutral)lowerPalm.quaternion.slerp(neutral,recovery.align);
    }
  }
  /** Steer the shaft around the posed shin, then let the existing sole
   * and glove constraints do the final fit. All axes are in rig space,
   * so the same clearance applies to left and right shots. */
  private clearShins(top:THREE.Object3D,slider:THREE.Object3D,full:number,dragLimit:number,dt:number,
    goal:THREE.Vector3,lift:number,handling:number,plant:number,disc?:THREE.Vector3){
    if(!this.bladeEnds(this.lipA,this.bladeToe))return false;
    const visual=this.visual!;
    const parent=this.modelRotation(top.parent!);
    const handle=this.shaftRest!.clone().normalize().applyQuaternion(this.palmRest!.clone().invert());
    const dir=handle.clone().applyQuaternion(top.quaternion).applyQuaternion(parent);
    const length=full+slider.position.dot(handle);
    const offset=this.shinOffset;

    // Grounding can rotate a steeply pitched blade away from the simulated
    // stroke. Find the nearest point on its edge, favouring the end on the
    // ice. A puck gliding ahead of the stick is never used as a target.
    const heel=visual.worldToLocal(this.lipA),edge=visual.worldToLocal(this.bladeToe).sub(heel);
    const push=goal.clone().sub(heel);
    push.y+=lift;
    // On a steep push pass the heel may be off the ice. Fit the part
    // of the blade that can actually touch the rim during delivery.
    const vertical=1.2+plant*6;
    const along=THREE.MathUtils.clamp((push.dot(edge)+vertical*push.y*edge.y)/Math.max(.0001,edge.lengthSq()+vertical*edge.y*edge.y),0,1);
    push.addScaledVector(edge,-along);
    push.y=0;
    push.multiplyScalar(handling*THREE.MathUtils.lerp(.88*THREE.MathUtils.smoothstep(push.length(),.016,.06),1,plant));
    if(disc && lift<.028){
      // A centre-of-blade target can put the toe straight through the
      // puck. Find the closest part of the actual edge and keep the
      // entire swept segment on the stroke side until the blade lifts.
      const side=goal.clone().sub(disc);side.y=0;
      if(side.lengthSq()>.0001 && side.lengthSq()<.0196){
        const edge2=edge.clone();edge2.y=0;
        const toDisc=disc.clone().sub(heel).sub(push);toDisc.y=0;
        const t=THREE.MathUtils.clamp(toDisc.dot(edge2)/Math.max(.0001,edge2.lengthSq()),0,1);
        const radial=toDisc.addScaledVector(edge2,-t).negate();
        const dist=radial.length();
        if(dist<.046){
          if(t>.001&&t<.999){
            radial.set(edge2.z,0,-edge2.x);
            if(radial.dot(side)<0)radial.negate();
          }else if(radial.dot(side)<=0)radial.copy(side);
          push.addScaledVector(radial.normalize(),Math.min(.039,.046-dist)*(1-lift/.028));
        }
      }
    }
    push.clampLength(0,.27).sub(offset).clampLength(0,(6.4+3.1*plant)*dt).add(offset);
    if(this.lastDrag && goal.z<.6){
      // A crossing puck may switch the nearest side within one frame.
      // Bound the sweep of the blade in the skater's frame, not world speed.
      const travel=heel.addScaledVector(edge,.55).sub(this.lastDrag).add(push);
      travel.y=0;
      const excess=travel.length()-9.2*dt;
      if(excess>0)push.sub(travel.setLength(excess*(1-THREE.MathUtils.smoothstep(goal.z,.38,.6))));
    }
    push.clampLength(0,.29).sub(offset).clampLength(0,(7.5+3.1*plant)*dt).add(offset);

    // Test the reachable shaft *after* speed limits. Applying the limits
    // after separation lets the shaft cut through a pad during reversals.
    const next=new THREE.Vector3();
    const fit=()=>{
      next.copy(dir).multiplyScalar(length).add(push);
      const reach=THREE.MathUtils.clamp(next.length(),dragLimit,full);
      const y=next.y;
      next.y=0;
      next.setLength(Math.sqrt(Math.max(.001,reach*reach-y*y)));
      next.y=y;
      next.normalize();
      return reach;
    };
    let reach=fit();
    if(next.z<.28 && next.y<-.36){
      const knob=jointOrigin(visual,top);
      const shaft=new THREE.Ray(knob,next),hit=new THREE.Vector3(),pad=new THREE.Vector3();
      const radius=.14;
      for(const side of ["L","R"]){
        const shin=this.bones.get("Shin."+side),foot=this.bones.get("Foot."+side);
        if(!shin || !foot)continue;
        const knee=jointOrigin(visual,shin);
        const ankle=jointOrigin(visual,foot);
        // The lever can reach its shortest length mid-correction. Re-test
        // the resulting shaft once before fitting both hands to it.
        for(let pass=0;pass<2;pass++){
          const d2=shaft.distanceSqToSegment(knee,ankle,hit,pad);
          if(d2>=radius*radius)break;
          const leverage=Math.max(.26,hit.distanceTo(knob)/length);
          hit.sub(pad);hit.y=0;
          hit.z+=.05*(1-THREE.MathUtils.smoothstep(d2,.0002,.0049));
          const depth=radius-Math.sqrt(Math.max(0,d2));
          push.add(hit.setLength(Math.min((pass?4.8:10.4)*dt,1.15*depth/leverage)));
          reach=fit();
        }
      }
    }
    if(push.lengthSq()>.39*.39){
      push.setLength(.39);
      reach=fit();
    }
    offset.copy(push);
    if(offset.lengthSq()<1e-6)return false;
    const pivot=new THREE.Quaternion().setFromUnitVectors(dir,next);
    top.quaternion.premultiply(parent.clone().invert().multiply(pivot).multiply(parent));
    slider.position.copy(handle).multiplyScalar(reach-full);
    return true;
  }
  private followShaft(topPole:THREE.Vector3,bladeGoal?:THREE.Vector3,clearKnob?:(p:THREE.Vector3)=>void) {
    const top=this.bones.get("Hand.R"),lower=this.bones.get("Hand.L"),elbow=this.bones.get("Forearm.L");
    if(!top || !lower || !elbow || !this.visual || !this.gripOffset || !this.gripRotation)return;
    const target=this.visual.worldToLocal(top.localToWorld(this.gripOffset.clone()));
    const upper=this.bones.get("UpperArm.L");
    if(upper && this.shaftRest && this.palmRest){
      const shoulder=jointOrigin(this.visual,upper);
      const fore=jointOrigin(this.visual,elbow);
      const wrist=jointOrigin(this.visual,lower);
      const axis=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert()).applyQuaternion(this.modelRotation(top));
      target.addScaledVector(axis,.10-.135*this.gripFold-.054*this.contactTuck+.032*this.shove);
      const offset=target.clone().sub(shoulder),along=offset.dot(axis);
      const reach=(.933-.114*this.gripFold)*(shoulder.distanceTo(fore)+fore.distanceTo(wrist));
      const available=Math.sqrt(Math.max(0,reach*reach-offset.lengthSq()+along*along));
      target.addScaledVector(axis,THREE.MathUtils.clamp(-along+available,-.20,0));
      // A loaded shot needs leverage between the gloves. Preserve the bind
      // offset across the shaft while sliding the lower glove along it.
      const topPoint=jointOrigin(this.visual,top);
      const gap=target.clone().sub(topPoint).dot(axis);
      const lever=THREE.MathUtils.smoothstep(this.wristAge,0,.156)*
        (1-THREE.MathUtils.smoothstep(this.wristAge,WRIST_RELEASE+.055,WRIST_END));
      const shot=this.shotTime>0?Math.sin(Math.PI*this.shotTime/this.shotLength):0;
      // Leave space between the cuffs for leverage. The lower glove
      // slides down to drive a shot and back up to absorb a check.
      const grip=this.gripAction;
      const drive=grip?.weight??Math.max(lever,shot);
      const desiredGap=this.workingSpan+.027*this.openAfterHit+.024*Math.abs(this.edgeCross);
      // The lower glove can slide up the shaft as the wrists turn over.
      // Use the reachable intersection even when the shot lever asks for
      // more. Forcing a long lever there pulls the glove off the shaft.
      const maxArm=(.941+.004*drive)*(shoulder.distanceTo(fore)+fore.distanceTo(wrist));
      const base=target.clone().addScaledVector(axis,-gap).sub(shoulder);
      const projected=base.dot(axis);
      const space=Math.sqrt(Math.max(0,maxArm*maxArm-base.lengthSq()+projected*projected))-projected;
      let achievable=Math.max(.234,Math.min(space,desiredGap));
      const guard=this.guard;
      if(!bladeGoal && !drive && !lever && !shot && guard.weight>.12){
        // Close the hands slightly when the lower glove would otherwise
        // be trapped between jerseys. Slide it along the rigid shaft,
        // leaving enough room between the cuffs for both hands.
        const toward=axis.x*guard.x+axis.z*guard.z;
        if(toward>.12){
          const room=.5*guard.gap-.143-topPoint.x*guard.x-topPoint.z*guard.z;
          const safe=THREE.MathUtils.clamp(room/toward,Math.min(.279,achievable),achievable);
          achievable=THREE.MathUtils.lerp(achievable,safe,guard.weight);
        }
      }
      // Re-solving after blade correction must not advance the slide twice.
      const span=this.palmStart===undefined ? achievable :
        THREE.MathUtils.clamp(achievable,this.palmStart-1.6*this.armStep,this.palmStart+1.23*this.armStep);
      this.palmSpacing=span;
      target.addScaledVector(axis,span-gap);
    }
    const axisFit=bladeGoal?target.clone().sub(jointOrigin(this.visual,top)).normalize():undefined;
    const point=(bone:THREE.Object3D)=>jointOrigin(this.visual!,bone);
    if(bladeGoal || target.distanceToSquared(point(lower))>.000025){
      const punch=this.gripAction?.pull??0;
      const pole=upper?point(upper).add(new THREE.Vector3(.163+.057*this.contactTuck+.044*punch+.055*this.shaftLoad,
        -.31+.037*punch+.086*this.shaftLoad,-.129+.15*punch-.038*this.shaftLoad)):point(elbow);
      this.reachArm("L",target.clone(),pole.clone(),axisFit);
      // When the lower arm reaches its limit, move the knob with it. Both
      // gloves belong to a single rigid shaft throughout the loading phase.
      const error=point(lower).sub(target);
      // Only a reaching arm needs to move the knob. Aiming the blade
      // must work on both sides of that threshold, or a few millimetres
      // of glove drift switch the entire wrist pivot on and off.
      const extend=error.lengthSq()>.000064;
      if((extend || bladeGoal) && top.parent){
        const rotation=this.modelRotation(top),start=point(top);
        if(extend){
          const corrected=start.clone().add(error);
          clearKnob?.(corrected);
          this.reachArm("R",corrected,topPole,axisFit);
          top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(rotation));
        }
        const newTop=point(top);
        target.add(newTop.clone().sub(start));
        // Let the handle pivot in the top glove when the low hand reaches
        // full extension. Its socket travels on the very same arc.
        if(bladeGoal && this.bladeEnds(this.lipA,this.bladeToe)){
          const end=this.lipA.lerp(this.bladeToe,.4+.46*this.bladeRoll);
          const oldRay=this.visual.worldToLocal(end).sub(newTop);
          const newRay=bladeGoal.clone().sub(newTop);
          newRay.y=oldRay.y;
          const mismatch=oldRay.distanceTo(newRay);
          if(mismatch>.018){
            const arc=new THREE.Quaternion().setFromUnitVectors(oldRay.normalize(),newRay.normalize());
            const limit=.157/Math.max(.001,2*Math.acos(Math.min(1,arc.w)));
            // Behind the boot the knee-safe route takes precedence.
            const sweep=THREE.MathUtils.smoothstep(mismatch,.018,.062)*
              THREE.MathUtils.smoothstep(bladeGoal.z,.012,.108);
            const pivot=new THREE.Quaternion().slerp(arc,Math.min(.94,limit)*sweep);
            target.sub(newTop).applyQuaternion(pivot).add(newTop);
            rotation.premultiply(pivot);
            top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(rotation));
          }
        }
        this.reachArm("L",target,pole,axisFit);
      }
    }
    // Resolve relative rotations in model space so mirrored left shots carry the same grip.
    this.saveRotation(lower);
    lower.quaternion.copy(this.modelRotation(elbow).invert().multiply(this.modelRotation(top)).multiply(this.gripRotation));
  }
  /** Resolve both palms after grounding. The web, not the wrist, receives
   * the shot. During a save the free hand still protects the other side. */
  private presentGloves(s:SaveMotion) {
    const visual=this.visual,chest=this.bones.get("Chest");
    if(!visual || !chest || this.outletAge<1)return;
    const clamp=THREE.MathUtils.clamp;
    const ease=THREE.MathUtils.smoothstep;
    const at=(joint:THREE.Object3D)=>jointOrigin(visual,joint);
    const c=at(chest),lift=visual.position.y;
    const sx=Math.max(.6,Math.abs(visual.scale.x)),sy=Math.max(.6,Math.abs(visual.scale.y));
    // The crease tracker can still be sliding when a shot arrives.
    // Express the planned contact in the displayed frame, not the pose
    // the goalie occupied when the shot was released.
    const contact=this.shotPlane && s.reach>.001 ?
      visual.worldToLocal(new THREE.Vector3(this.shotPlane.x,this.shotPlane.height*GOAL_HEIGHT,this.shotPlane.z)):undefined;
    const across=contact?.x??this.saveAcross/sx;
    const height=(GOAL_HEIGHT*this.saveHeight-lift)/sy;
    const depth=clamp(contact?.z??this.saveForward/Math.max(.6,visual.scale.z),.197,.56);
    const scoop=s.settle*s.low;
    const reach=s.reach*(1-s.low);
    const blockerSide=1-ease(across,-.26,-.04);
    const load=Math.min(1,this.readyLoad+this.setWeight+.56*this.creaseSet);
    // Present the gloves on the shot line as the outside runner loads.
    // The final few centimetres of a save still use the real intercept.
    const leadHand=this.maskTrack*.083*load*(1-this.postSeal)*(1-s.load);
    const rush=this.rushSet*(1-s.load)*(1-this.butterflyWeight);
    const turn=this.reboundSide*s.turn;
    for(const [side,sign] of [["L",1],["R",-1]] as const) {
      const glove=this.bones.get("Hand."+side),knee=this.bones.get("Shin."+side);
      const palm=this.goaliePalmBasis.get(side);
      if(!glove?.parent || !knee || !palm)continue;
      const catcher=side==="L";
      const slide=Math.max(0,sign*this.seamDrive);
      const openPad=s.low*s.reach*(1-s.settle);
      const follow=Math.max(0,sign*this.padSlide.travel)*(1-reach)*(1-s.settle);
      const chase=Math.max(0,turn*sign);
      const post=Math.max(0,sign*this.nearPost)*(1-s.load);
      const active=reach*(catcher?1-blockerSide:blockerSide);
      const pad=at(knee);
      const target=new THREE.Vector3();
      if(catcher){
        // Show the pocket, not the edge of the finger roll. Cushion the
        // catch into the forearm only after the puck reaches the web.
        const receive=this.catchClosed && this.saveHeight>=.35 ?
          ease(this.coverAge,.015,.15)*(1-ease(this.coverAge,.26,.56)):0;
        const track=(1-s.load)*(1-this.butterflyWeight)*this.maskTrack;
        const face=new THREE.Quaternion().setFromEuler(new THREE.Euler(
          .058+1.57*scoop+.17*s.settle*(1-s.low)-.10*s.high*active+.14*receive,
          -.16-.27*s.side*active+.25*turn+.24*track-.12*receive,
          .29-.12*load-.23*s.settle-.31*s.low*s.reach+.19*receive
        )).multiply(palm);
        // Carry the web outside the sweater in the upright stance.
        // Release this offset before tracking the actual shot plane.
        const relaxed=(1-load)*(1-this.butterflyWeight)*(1-s.load)*(1-this.postSeal);
        target.set(c.x+.433+.029*relaxed+.077*slide+.083*chase+.044*load-.125*post+leadHand,
          c.y-.073-.079*relaxed+.037*load+.054*slide-.045*s.low*s.reach-.162*post+.074*rush,
          c.z+.355+.079*slide+.076*load+.044*chase+.045*rush+.057*s.low*s.read);
        const web=this.catcherSocket?.clone().applyQuaternion(face)??new THREE.Vector3();
        target.lerp(new THREE.Vector3(across-web.x,height-web.y,depth-web.z-.064*s.absorb),active);
        // Keep the puck off the body and out of the knee block on the way
        // in. A chest catch is tucked; a pad save gets a downward cover.
        const tuck=new THREE.Vector3(c.x+.135,c.y-.045,c.z+.329);
        tuck.lerp(new THREE.Vector3(clamp(across,.036,.275),(.194-lift)/sy,.56),s.low);
        target.lerp(tuck,s.settle);
        target.y-=.162*s.restAfterGoal;
        target.y+=((.131-lift)/sy-target.y)*s.sprawl;
        target.x-=.06*s.sprawl;
        target.x+=.052*openPad+.055*follow;
        target.y+=.041*openPad+.026*follow;
        target.z+=.045*follow+.012*s.sprawl;
        target.z-=.078*s.restAfterGoal+.035*receive;
        target.x=Math.max(c.x+.073,target.x);
        this.saveRotation(glove);
        this.clearKeeperArm(side,target,pad,c);
        glove.quaternion.copy(this.modelRotation(glove.parent).invert().multiply(face));
      }else{
        const atIce=(1-ease(height,.30,.72))*active;
        target.set(c.x-.448-.058*slide-.071*chase-.026*load+.121*post+leadHand*.84,
          (1.012-lift)/sy-.195*this.butterflyWeight-.056*load+.035*chase-.123*scoop-.097*post,
          c.z+.268+.060*load+.055*slide-.076*this.butterflyWeight+.087*rush+.076*s.low*s.reach);
        // Keep the paddle in front of the knee roll. A fixed world-space
        // wrist height leaves the shorter rigs with the blade above the
        // ice and a vertical shaft passing through the right leg.
        const setBlocker=(1-this.butterflyWeight)*(1-s.load)*(1-post);
        const guardHeight=Math.min(1.012*KEEPER_SCALE,.99*sy);
        target.y-=(1.012-guardHeight)*setBlocker/sy;
        target.z+=Math.max(0,pad.z+.392-target.z)*setBlocker;
        target.x+=.048*rush-.052*openPad-.046*follow;
        target.z+=.032*follow;
        target.y-=.036*rush;
        target.x+=.12*s.low*s.reach*s.side;
        target.lerp(new THREE.Vector3(
          Math.min(-.20,across-.032),Math.max(.593,height-.026),depth+.12*atIce-.04*s.absorb
        ),active);
        target.x=Math.min(c.x-.211,target.x);
        target.y-=.082*s.restAfterGoal;
        target.z+=.083*s.restAfterGoal;
        this.clearKeeperArm(side,target,pad,c);
      }
    }
  }

  private clearKeeperArm(side:"L"|"R",hand:THREE.Vector3,pad:THREE.Vector3,chest:THREE.Vector3){
    const sign=side==="L"?1:-1;
    const ribs=Math.sqrt(Math.max(0,1-((hand.y-chest.y)/.45)**2-((hand.x-chest.x)/.445)**2));
    const block=Math.sqrt(Math.max(0,1-((hand.y-pad.y)/.385)**2-((hand.x-pad.x)/.32)**2));
    if(ribs>0)hand.z=Math.max(hand.z,chest.z+.357*ribs);
    if(block>0)hand.z=Math.max(hand.z,pad.z+.295*block);
    // On a low blocker save the shaft runs diagonally beside the
    // forearm. Keep the elbow tucked behind the grip, otherwise
    // the butt end passes straight through the elbow pad.
    const tuck=side==="R"?1-THREE.MathUtils.smoothstep(hand.y-chest.y,-.18,.065):0;
    this.reachArm(side,hand,new THREE.Vector3(
      chest.x+sign*(.512-.126*tuck),chest.y-.282,chest.z-.016-.58*tuck));
  }

  /** Solve legs in model metres after the clip mixer. A pad is attached
   * to the shin, with its long axis along local +Y. Moving its distal end
   * alone lets the thigh rise cut through the opposite knee. Work from
   * the two knee blocks outwards, then rotate the skate independently. */
  private sealPads(save:SaveMotion) {
    const visual=this.visual,pelvis=this.bones.get("Pelvis");
    const left=this.bones.get("Thigh.L"),right=this.bones.get("Thigh.R");
    if(!visual || !pelvis?.parent || !left || !right)return;
    const at=(joint:THREE.Object3D)=>jointOrigin(visual,joint);
    const orient=(joint:THREE.Object3D,q:THREE.Quaternion)=>{
      this.saveRotation(joint);
      joint.quaternion.copy(this.modelRotation(joint.parent!).invert().multiply(q));
    };
    const clamp=THREE.MathUtils.clamp;
    const blend=THREE.MathUtils.lerp;
    const post=this.nearPost*(1-save.load);
    const w=this.butterflyWeight;
    const load=clamp(.91*this.readyLoad+.83*this.setWeight+.31*this.creaseSet,0,1);
    const push=this.goaliePush*(1-save.load);
    const chase=save.turn*this.reboundSide;
    const slide=save.push*this.reboundSide;
    const lead=this.reboundAge<1?Math.sign(this.reboundSide||1):Math.sign(this.saveAcross||1);
    const recover=lead*save.recover;
    const glide=Math.sin(this.shufflePhase)*Math.abs(push);
    const drive=save.side*save.edge*save.load;
    const center=at(pelvis);
    this.pelvisRest??=pelvis.position.clone();
    const carry=this.padSlide.travel*(1-this.postSeal)*w;
    const arrest=this.padSlide.brake*w;
    center.x=.058*carry+.04*arrest+.076*push+.159*drive+save.side*(.046*save.slide-.038*save.compression)+.064*chase+.052*slide+.049*recover-.123*post;
    const rush=this.rushSet*(1-save.load);
    center.y=blend(.861-.116*load-.034*Math.abs(push)-.035*this.postSeal-.055*rush-.063*save.compression,
      .513-.022*save.absorb-.096*save.low*save.settle-.021*save.kick-.088*save.sprawl,w)-.043*Math.abs(post);
    center.y-=.022*Math.abs(arrest);
    center.z=blend(-.119-.065*load,-.072+.096*save.low*save.settle,w)+.106*Math.abs(post);
    pelvis.position.copy(jointLocal(visual,pelvis.parent,center.clone()));

    // Keep hip sockets square to the crease even when the shoulders turn
    // through a screen. Preserve the independent chest/neck solve.
    const spine=this.bones.get("Spine");
    const keep=spine && this.modelRotation(spine);
    const across=at(left).sub(at(right)).normalize();
    const axis=new THREE.Vector3(1,.019*push,.046*push+.018*chase).normalize();
    orient(pelvis,new THREE.Quaternion().setFromUnitVectors(across,axis).multiply(this.modelRotation(pelvis)));
    if(spine && keep)orient(spine,keep);

    for(const [side,sign] of [["L",1],["R",-1]] as const) {
      const hip=side==="L"?left:right,knee=this.bones.get("Shin."+side),ankle=this.bones.get("Foot."+side);
      const boot=ankle && this.skateRest.get(ankle);
      if(!knee || !ankle || !boot)continue;
      const origin=at(hip),length=at(knee).distanceTo(origin);
      // Reverse-VH: the near pad seals the ice while only the far
      // skate is loaded for a push back through the blue paint.
      // The pushing knee lifts first. The leading pad keeps its seal.
      const stagger=sign*save.side*save.slide*(1-this.postSeal);
      const outside=Math.max(0,-sign*carry);
      const inside=Math.max(0,sign*carry);
      const driving=outside*(1-save.absorb)*(1-save.settle)*(1-save.reach*.8);
      const rise=clamp(w-.16*driving+.235*stagger-.21*Math.max(0,-sign*slide)-.13*sign*recover+(sign*post>0?.19:.80)*sign*post,0,1);
      const kick=save.flare*Math.max(0,save.side*sign);
      const leading=Math.max(0,sign*push);
      const set=.5+.5*glide*sign;
      const width=.339+.046*load+.035*leading+.027*this.postSeal+.043*rush;
      const kneeX=center.x+sign*blend(width,.246+.049*inside-.029*outside+.083*kick+.061*Math.max(0,sign*slide),rise);
      // The boot and the knee block use different bind offsets on L/R.
      const block=side==="L"?.159:.130;
      // The high leg in the post seal angles down and out from the
      // hip, leaving room for the bottom of the jersey to fold over it.
      const raised=Math.max(0,-sign*post);
      const kneeY=blend(.554-.068*load-.023*Math.abs(push)+.017*glide*sign-.042*raised,block,rise);
      const dx=kneeX-origin.x;
      const dy=Math.max(kneeY-origin.y,-Math.sqrt(Math.max(.01,length*length-dx*dx-.007)));
      const dz=Math.sqrt(Math.max(.001,length*length-dx*dx-dy*dy));
      const goal=new THREE.Vector3(dx,dy,dz).normalize();
      const direction=at(knee).sub(origin).normalize();
      orient(hip,new THREE.Quaternion().setFromUnitVectors(direction,goal).multiply(this.modelRotation(hip)));
      const hinge=at(knee);

      // Outside edge powers the push, inside skate opens first. Do not
      // carry a standing skate's pitch through a butterfly.
      const roll=sign*blend(.10+.068*load+.084*leading,1.35,rise);
      // Roll onto the medial edge, keeping the ankle cuff facing the
      // knee. Let the toe settle onto the ice behind the boot roll.
      const turn=sign*blend(.14+.24*leading+.11*Math.abs(this.seamDrive),.07+.042*inside-.03*outside+.044*kick-.046*Math.max(0,sign*post),rise);
      const blade=new THREE.Quaternion().setFromEuler(new THREE.Euler(.234*rise,turn,roll,"YXZ")).multiply(boot);
      const sole=this.runners.find(r=>r.side===side);
      const min=sole?lowestContact(sole.points,new THREE.Matrix4().makeRotationFromQuaternion(blade)):-.19;
      const ice=-min+.014*leading*set;
      const split=.444+.061*load+.064*leading+.024*glide*sign+.126*raised;
      const footX=sign*blend(split-width,.425+.011*kick-.057*Math.max(0,sign*post),rise);
      const shin=ankle.position.y;
      let footY=blend(ice-hinge.y,0,rise);
      const along=new THREE.Vector3(),front=new THREE.Vector3(),out=new THREE.Vector3();
      const face=new THREE.Quaternion(),basis=new THREE.Matrix4();
      // Project the curved blade contact back to the ice while keeping
      // the rigid pad face square, even if its ankle socket is off-axis.
      for(let j=0;j<3;j++){
        const y=clamp(footY,-shin*.978,shin*.6);
        const x=sign*Math.min(Math.abs(footX),Math.sqrt(Math.max(.001,shin*shin-y*y-.004)));
        along.set(x,y,-Math.sqrt(Math.max(.001,shin*shin-x*x-y*y))).normalize();
        front.set(0,0,-1).addScaledVector(along,along.z).normalize();
        out.crossVectors(along,front);
        face.setFromRotationMatrix(basis.makeBasis(out,along,front));
        const soleY=hinge.y+ankle.position.clone().applyQuaternion(face).y;
        footY+=(ice-soleY)*(1-rise);
      }
      orient(knee,face);
      orient(ankle,blade);
      // The boot strap slides up the shin in a crouch. Seat the roll
      // above the actual runner, then let the inside rail take the ice
      // during the drop. Keep the pad rigid throughout.
      const pad=this.legPads.find(p=>p.bone.parent===knee);
      if(pad){
        const {bone,points}=pad;
        const free=1-THREE.MathUtils.smoothstep(rise,.12,.87);
        if(free>0 && along.y<-.12){
          bone.position.z+=free*(side==="L"?.011:.052);
          const offset=out.y*bone.position.x+along.y*bone.position.y+front.y*bone.position.z;
          basis.makeBasis(out.multiplyScalar(bone.scale.x),along,front);
          const bottom=hinge.y+offset+lowestContact(points,basis);
          const lift=clamp((.048-bottom)/(-along.y),0,.255);
          bone.position.y-=lift*free;
        }
      }
    }
  }
  private readonly seatHip=new THREE.Vector3();
  private benchSeat?:number;
  private perch=0;
  /** Seat, rubber floor and ice use three distinct heights. Keep the
   * thighs on the cushion and the skates in front of its leading edge. */
  // Lift a skate by flexing its own hip and knee. The rail carries the
  // pelvis between the last push on the bench floor and the first edge
  // on the ice. All targets refer to the real board, never to the camera.
  private crossRail(input:RigInput,t:number,hs:number){
    const v=this.visual,hip=this.bones.get("Pelvis");
    if(!v || !hip)return;
    const ease=(a:number,b:number)=>THREE.MathUtils.smoothstep(t,a,b);
    const across=-13.25;
    const blend=1-ease(.882,1);
    const turn=ease(.015,.33)*(1-ease(.58,.93));
    const onTop=ease(.11,.38)*(1-ease(.62,.85));
    const plant=1-ease(.729,.96);
    const base=hip.getWorldPosition(new THREE.Vector3());
    // Shift onto the trailing leg, then sit across the cap. The torso
    // reaches forward as the lead skate takes the weight on the far side.
    const height=1.13-.046*ease(0,.09)+.115*ease(.08,.33)+.037*onTop-.305*ease(.64,.87);
    v.position.y+=(height-base.y)*blend;
    const at=(joint:THREE.Object3D)=>jointOrigin(v,joint);
    const kneePole=new THREE.Vector3();
    const aim=(from:THREE.Object3D,to:THREE.Object3D,dir:THREE.Vector3)=>{
      if(!from.parent)return;
      const rotation=new THREE.Quaternion().setFromUnitVectors(at(to).sub(at(from)).normalize(),dir.normalize());
      const target=this.modelRotation(from.parent).invert().multiply(rotation).multiply(this.modelRotation(from));
      this.saveRotation(from);
      from.quaternion.slerp(target,blend);
    };
    for(const side of ["R","L"] as const){
      const upper=this.bones.get("Thigh."+side),shin=this.bones.get("Shin."+side),foot=this.bones.get("Foot."+side);
      if(!upper || !shin || !foot)continue;
      const lead=side==="R",sign=lead?-1:1;
      const travel=lead?ease(.222,.444):ease(.582,.811);
      const up=lead?ease(.035,.253)*(1-ease(.412,.76)):ease(.432,.612)*(1-ease(.754,.968));
      const swing=lead?ease(.02,.24)*(1-ease(.37,.76)):ease(.397,.59)*(1-ease(.72,.989));
      const x=input.x+hs*sign*(.205+.32*swing+.027*travel);
      const z=across-.47+(lead?1.14:1.04)*travel;
      const y=.396-.195*travel+up*(1.028+.136*travel);
      const h=at(upper),k=at(shin),a=at(foot);
      const len1=h.distanceTo(k),len2=k.distanceTo(a);
      const axis=v.worldToLocal(new THREE.Vector3(x,y,z)).sub(h);
      const d=THREE.MathUtils.clamp(axis.length(),.119,len1+len2-.002);
      axis.normalize();
      // Keep the knee outside the boards as the boot sweeps past.
      kneePole.set(.19*sign+(lead?.86:.33)*turn,.68*swing,1-(lead?.8:.27)*turn);
      kneePole.addScaledVector(axis,-axis.dot(kneePole)).normalize();
      const f=(len1*len1-len2*len2+d*d)/(2*d);
      const along=axis.clone().multiplyScalar(f).addScaledVector(kneePole,Math.sqrt(Math.max(0,len1*len1-f*f)));
      aim(upper,shin,along.clone());
      aim(shin,foot,axis.multiplyScalar(d).sub(along));
      const rest=this.skateRest.get(foot);
      if(rest){
        const sole=new THREE.Quaternion().setFromEuler(new THREE.Euler(.12*swing,turn*.34+sign*.94*swing,sign*.15*swing,"YXZ"));
        this.saveRotation(foot);
        foot.quaternion.slerp(this.modelRotation(shin).invert().multiply(sole).multiply(rest),blend);
      }
    }
    // Blend in the loaded skating pose on the first runner. Rotations
    // interpolate on an arc so the midpoint can dip through the ice.
    if(t>.70){
      let lowest=Infinity;
      for(const runner of this.runners){
        runner.bone.updateWorldMatrix(true,false);
        lowest=Math.min(lowest,lowestContact(runner.points,runner.bone.matrixWorld));
      }
      if(lowest<.002)v.position.y+=.002-lowest;
    }
    const palm=this.bones.get("Hand.L");
    if(palm && plant>0){
      // Keep the glove on the centre side of the passing knee. Release
      // before the trailing leg folds, carrying the wrist ahead of it.
      const off=ease(.437,.707);
      const support=v.worldToLocal(new THREE.Vector3(input.x+(.223-.125*off)*hs,
        1.19+.338*off-.207*ease(.738,.936),across+.886*off+.288*ease(.675,.932)));
      this.reachArm("L",at(palm).lerp(support,plant),new THREE.Vector3(.55,1.18,.05));
      const neutral=this.armRest.get(palm);
      if(neutral){this.saveRotation(palm);palm.quaternion.slerp(neutral,.85*plant);}
    }
  }

  private restOnBench(input:RigInput,dt:number){
    const v=this.visual,hip=this.bones.get("Pelvis");
    if(!v || !hip?.parent)return;
    const state=this.currentState;
    const seated=state==="seated"||state==="bench-dejected"||state==="box";
    const sit=this.benchSeat=THREE.MathUtils.damp(this.benchSeat??Number(seated),Number(seated),seated?8:11,dt);

    const floor=input.railStep??.2;
    const breath=Math.sin(this.motionTime*2.35+this.offset*31);
    const lean=input.benchLean??0;
    this.perch=THREE.MathUtils.damp(this.perch,lean,4,dt);
    const toes=Math.sin(this.offset*35);
    const h=jointOrigin(v,hip,this.seatHip);
    // Keep head/arm travel individual while maintaining a level hip line.
    const height=THREE.MathUtils.lerp(1.13,.862+.013*toes+.025*this.perch,sit);
    v.position.y=height-h.y*v.scale.y+floor-.20;
    const at=(joint:THREE.Object3D)=>jointOrigin(v,joint);
    const turn=(from:THREE.Object3D,n:THREE.Vector3,axis:THREE.Vector3)=>{
      if(!from.parent)return;
      n.normalize();
      const rot=new THREE.Quaternion().setFromUnitVectors(n,axis.normalize());
      this.saveRotation(from);
      from.quaternion.copy(this.modelRotation(from.parent).invert().multiply(rot).multiply(this.modelRotation(from)));
    };
    for(const [suffix,side] of [["L",1],["R",-1]] as const){
      const leg=this.bones.get("Thigh."+suffix),knee=this.bones.get("Shin."+suffix),foot=this.bones.get("Foot."+suffix);
      if(!leg||!knee||!foot)continue;
      const ankle=this.modelRotation(foot);
      const hipPt=at(leg),kneePt=at(knee);
      const thigh=hipPt.distanceTo(kneePt),calf=kneePt.distanceTo(at(foot));
      const shinX=.026*side,shinZ=.052*toes*side* sit-.11*(1-sit)+.04*sit;
      const drop=Math.sqrt(Math.max(.01,calf*calf-shinX*shinX-shinZ*shinZ));
      const down=THREE.MathUtils.clamp(hipPt.y-(floor+.196-v.position.y)/v.scale.y-drop,-.034,thigh-.036);
      const width=side*(.068+.029*toes);
      const ext=Math.sqrt(Math.max(.002,thigh*thigh-width*width-down*down));
      turn(leg,kneePt.sub(hipPt),new THREE.Vector3(width,-down,ext));
      turn(knee,at(foot).sub(at(knee)),new THREE.Vector3(shinX,-drop,shinZ));
      this.saveRotation(foot);
      foot.quaternion.copy(this.modelRotation(knee).invert().multiply(ankle));
    }
    const top=this.bones.get("Hand.R"),slider=this.bones.get("StickSlide");
    if(!top?.parent || !slider || !this.shaftRest || !this.palmRest || this.role!=="skater")return;
    // Keep the stick in the player's own lane. His free glove can drum
    // on the dasher, or stay on the raised knee between shifts.
    const ready=state==="bench-ready"||state==="bench-reach"||state==="bench-stand";
    const pulse=.5+.5*Math.cos(this.motionTime*15+this.offset*34);
    const knock=(input.stickTap??0)*pulse**3;
    const c=at(this.bones.get("Chest")!);
    const set=ready?THREE.MathUtils.smoothstep(input.z,-14.91,-13.89):0;
    const right=new THREE.Vector3(-.232,c.y-.103+.049*toes+.018*breath+.049*knock,c.z+.312);
    right.lerp(new THREE.Vector3(-.27,1.33,.36),set);
    this.reachArm("R",right,new THREE.Vector3(-.51,c.y-.19,c.z-.12));
    const hand=at(top);
    const up=state==="bench-cheer";
    const left=new THREE.Vector3(.222,c.y-.22+.09*knock+.055*toes,c.z+.38);
    if(input.railTap){
      const tap=input.railTap;
      left.set(.23,1.19,c.z+.36).lerp(v.worldToLocal(new THREE.Vector3(tap.x,tap.y,tap.z)),tap.weight);
    }
    else if(up)left.set(.25,c.y+.40+.16*breath,c.z+.38);
    else if(ready)left.set(.223,1.18-v.position.y,c.z+.407);
    this.reachArm("L",left,new THREE.Vector3(.46,c.y-.23,c.z+.07));
    const shaft=this.shaftRest;
    const down=Math.max(.56,hand.y-(floor+.048+.052*knock-v.position.y)/v.scale.y);
    // Lift the blade before the skater reaches the wall. Keep the
    // shaft above the boards through the handoff to the on-ice rig.
    const z=ready?-.38:.58+.09*toes;
    const dir=new THREE.Vector3(.03,-down,Math.sign(z)*Math.sqrt(Math.max(.04,1.468**2-down*down)));
    dir.normalize();
    if(state==="bench-ready" && set>0){
      const launch=v.worldToLocal(new THREE.Vector3(input.x-.48*this.driver.skeletonSource().hs,1.43,-12.04));
      dir.lerp(launch.sub(hand).normalize(),set);
    }
    const turnGrip=new THREE.Quaternion().setFromUnitVectors(shaft.clone().normalize(),dir.normalize());
    const toe=this.toeRest?.clone().applyQuaternion(turnGrip);
    if(toe && set<1){
      const right=new THREE.Vector3().crossVectors(dir,new THREE.Vector3(0,0,1)).normalize();
      const front=right.clone().cross(dir);
      turnGrip.premultiply(new THREE.Quaternion().setFromAxisAngle(dir,-(1-set)*Math.atan2(toe.dot(right),toe.dot(front))));
    }
    this.saveRotation(top);
    top.quaternion.copy(this.modelRotation(top.parent).invert().multiply(turnGrip).multiply(this.palmRest));
    slider.position.set(0,0,0);
  }
  /** The root is a point in the crease. Allow for the width of
   * the flared boot, easing off as the slide clears the post. */
  private seatAtPost(dt:number){
    const end=Math.sign(this.root.position.x),out=RINK.goalLine-Math.abs(this.root.position.x);
    if((out<.16 || out>1.04 || Math.abs(this.root.position.z)>2.1) && this.postClearance<.001)return;
    const pelvis=this.bones.get("Pelvis");
    if(!pelvis?.parent)return;
    let shift=0;
    const radius=POST_RADIUS+.006;
    const inspect=(support:{bone:THREE.Object3D;points:readonly THREE.Vector3[]})=>{
      support.bone.updateWorldMatrix(true,false);
      const m=support.bone.matrixWorld.elements;
      for(const p of support.points){
        const x=end*(m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12])-RINK.goalLine;
        if(x+radius<=shift)continue;
        const dz=Math.abs(m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14])-GOAL_HALF_WIDTH;
        if(Math.abs(dz)<radius)shift=Math.max(shift,x+Math.sqrt(radius*radius-dz*dz));
      }
    };
    if(out>=.16 && out<1.04){
      for(const part of this.runners)inspect(part);
      for(const part of this.legPads)inspect(part);
    }
    this.postClearance=Math.min(.21,Math.max(shift,this.postClearance*Math.exp(-dt*12)));
    if(this.postClearance>.0005){
      const point=pelvis.getWorldPosition(new THREE.Vector3());
      point.x-=end*this.postClearance;
      pelvis.position.copy(pelvis.parent.worldToLocal(point));
    }
  }
  /** Move the hips while keeping each animated skate's position and edge angle. */
  private adjustHipHeight(metres: number, trail=0, stride=0, bank=0, transfer=0, hipPitch=0, stance=0, correction?:THREE.Vector2, creaseFloor?:[number,number],base?:ContactBase,opponent?:RigInput["padContact"],brace?:RigInput["brace"]) {
    const pelvis = this.bones.get("Pelvis");
    const basis = pelvis?.parent;
    if (!pelvis || !basis || (!base && !correction && Math.max(Math.abs(metres),trail,stride,Math.abs(bank),Math.abs(transfer),Math.abs(hipPitch),Math.abs(stance)) < .002)) return;
    basis.updateWorldMatrix(true,false);
    const inverse=this.jointMatrix.copy(basis.matrixWorld).invert();
    const rival=opponent && base ?
      new THREE.Vector3(opponent.x,0,opponent.z).applyMatrix4(inverse):undefined;
    const gap=rival ? Math.hypot(rival.x,rival.z) : Infinity;
    // Work in the pelvis parent’s frame. Querying the scene root again for each joint
    // used to re-walk the same transforms during every leg solve on both benches.
    const point=(bone:THREE.Object3D)=>jointOrigin(basis,bone);
    const rotation = (bone: THREE.Object3D) => {
      bone.updateWorldMatrix(true, false);
      const relative = new THREE.Matrix4().multiplyMatrices(inverse,bone.matrixWorld);
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(relative));
    };
    const stanceFeet=base ? this.runners.map(({bone})=>point(bone).y) : undefined;
    const plantedY=stanceFeet?.length ? Math.min(...stanceFeet) : undefined;
    const legs = (["L", "R"] as const).flatMap(side => {
      const thigh = this.bones.get("Thigh."+side), shin = this.bones.get("Shin."+side), foot = this.bones.get("Foot."+side);
      if (!thigh || !shin || !foot) return [];
      const hip = point(thigh), knee = point(shin), ankle = point(foot);
      const upper = hip.distanceTo(knee), lower = knee.distanceTo(ankle);
      const sign = side === "L" ? 1 : -1;
      // Take the knee pole from the incoming pose. Moving the hips first can
      // flip the bend plane when the incoming leg is almost straight.
      const beforeAxis=ankle.clone().sub(hip).normalize();
      const kneePole=knee.clone().sub(hip);
      kneePole.addScaledVector(beforeAxis,-kneePole.dot(beforeAxis));
      if(kneePole.lengthSq()<.0001){
        kneePole.set(.10*sign,0,1);
        kneePole.addScaledVector(beforeAxis,-kneePole.dot(beforeAxis));
      }
      if(stance){
        ankle.x+=.048*sign*stance;
        ankle.z+=.078*sign*stance;
      }
      const edge=rotation(foot);
      if(stride>.001){
        // Resolve roll, toe and bank around the actual ground face of the steel.
        // Measuring the foot bone alone puts the toe through the ice at toe-off.
        const sole=this.runners.find(r=>r.bone===foot);
        const rest=this.skateRest.get(foot);
        if(sole && rest){
          const step=this.stroke.runner(sign);
          this.poseAngles.set(step.pitch,step.yaw,step.roll,"YXZ");
          const q=this.poseRotation.setFromEuler(this.poseAngles).multiply(rest);
          edge.slerp(q,stride);
          ankle.x=THREE.MathUtils.lerp(ankle.x,step.x,stride);
          ankle.z=THREE.MathUtils.lerp(ankle.z,step.z,stride);
          const rock=this.edgeTransform.makeRotationFromQuaternion(edge).setPosition(ankle.x,0,ankle.z)
            .premultiply(basis.matrixWorld);
          const floor=lowestContact(sole.points,rock);
          const soleY=(.002+step.lift-floor)/Math.max(.5,basis.matrixWorld.elements[5]);
          ankle.y=THREE.MathUtils.lerp(ankle.y,soleY,stride);
          // The knee follows the edge, never the rotating upper body.
          const free=this.stroke.hipYaw+Math.atan(step.knee);
          const steer=step.yaw+THREE.MathUtils.clamp((free-step.yaw)*.53,-.196,.196);
          kneePole.lerp(new THREE.Vector3(Math.sin(steer),0,Math.cos(steer)).multiplyScalar(.24),stride);
        }
      }
      if(base && plantedY!==undefined){
        // Move the unweighted runner before solving the knee. Rotating
        // an already planted shin produces a kick through the ice.
        const near=.5+.5*sign*base.side;
        const post=1-near;
        ankle.x=sign*THREE.MathUtils.lerp(ankle.x*sign,.293,base.set*.63)
          +sign*(base.widen*(.74+.45*post)-near*(base.insideRecovery??0));
        ankle.y=THREE.MathUtils.lerp(ankle.y,plantedY,base.set)+near*base.step;
        // Push off one edge and post on the other. Move the free
        // skate in front while the power leg extends behind the hips.
        ankle.z+=(.24+.76*near)*base.slide+(near-post)*(base.stagger??0);
        if(rival && gap>.1 && gap<1.17){
          // Leave room for both boots under a leaning shoulder. Initial
          // spacing comes from the skate tracks, not the shifted chest.
          const x=rival.x/gap,z=rival.z/gap;
          const crossing=x*ankle.x+z*ankle.z+.106+.032*Math.abs(z)-.5*gap;
          const inset=Math.min(.165,Math.max(0,crossing))*Math.min(1,1.7*base.set);
          ankle.x-=inset*x;
          ankle.z-=inset*z;
          kneePole.x-=inset*x*.37;
        }
        const turn=.128*post*base.catch+.068*near*base.set;
        edge.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),sign*turn));
        kneePole.x+=.028*sign*base.set+.048*base.bank;
      }
      if(this.role==="skater" && this.guard.weight>.01){
        // The glide out of the clinch can outlast the contact cue. Keep
        // room for the holder and toe until the other skater is clear.
        const g=this.guard;
        const crossing=ankle.x*g.x+ankle.z*g.z+.121+.046*Math.abs(g.z)-g.gap*.5;
        if(crossing>0){
          const shift=Math.min(.13,crossing)*g.weight;
          ankle.x-=shift*g.x;
          ankle.z-=shift*g.z;
        }
      }
      if(brace){
        // Roll onto the toe of the trailing skate. Set the other foot
        // wide as an outrigger. Solve both legs once from the same pelvis.
        const sink=brace.weight*brace.depth;
        const trailing=sign===brace.side;
        const sole=this.runners.find(r=>r.bone===foot);
        const rest=this.skateRest.get(foot);
        if(sole && rest && sink>.001){
          const q=this.poseRotation.setFromEuler(this.poseAngles.set(
            trailing?1.09:0,sign*(trailing?.13:.49),sign*(trailing?.15:.07),"YXZ")).multiply(rest);
          edge.slerp(q,sink);
          ankle.x+=(sign*(trailing?.275:.435)-ankle.x)*sink;
          ankle.z+=((trailing?-.49:.22)-ankle.z)*sink;
          const rock=this.edgeTransform.makeRotationFromQuaternion(edge).setPosition(ankle.x,0,ankle.z)
            .premultiply(basis.matrixWorld);
          const soleY=(.002-lowestContact(sole.points,rock))/Math.max(.5,basis.matrixWorld.elements[5]);
          ankle.y+=(soleY-ankle.y)*sink;
          kneePole.lerp(new THREE.Vector3(sign*.09,trailing?-.55:.03,trailing?.25:.30),sink);
        }
      }
      if(creaseFloor)ankle.y-=creaseFloor[side==="L"?0:1];
      if(side==="R" && trail>0){ankle.z-=.29*trail;ankle.x-=.085*trail;ankle.y+=.045*trail;}

      const reach = upper + lower - .006;
      const lateral = Math.hypot(hip.x-ankle.x, hip.z-ankle.z);
      const lift = Math.sqrt(Math.max(0, reach*reach - lateral*lateral)) - (hip.y-ankle.y);
      return [{ thigh, shin, foot, kneePole, ankle, upper, lower, lift, edge }];
    });
    if (legs.length !== 2) return;
    this.pelvisRest ??= pelvis.position.clone();
    pelvis.position.x += (stride?this.stroke.transfer:0) + .055*bank + .064*transfer;
    pelvis.position.z += (stride?this.stroke.forward:0) + .082*transfer;
    if(correction){
      const offset=new THREE.Vector3(correction.x,0,correction.y);
      const local=offset.applyMatrix4(inverse).sub(new THREE.Vector3().applyMatrix4(inverse));
      pelvis.position.add(local);
    }
    pelvis.position.y += creaseFloor?Math.max(-.155,Math.min(metres, ...legs.map(leg=>leg.lift))):
        metres < 0 ? metres : Math.max(0, Math.min(metres, ...legs.map(leg => leg.lift)));
    if(this.role==="skater" && this.currentState==="play"){
      // Stopping, protecting the puck and absorbing a shove all share
      // one squat. Don't stack three independent full knee bends.
      const drop=this.pelvisRest.y-pelvis.position.y;
      if(drop>.148)pelvis.position.y=this.pelvisRest.y-.148-.065*Math.tanh((drop-.148)/.065);
      if(brace){
        // The pad supports the low side. Blend from the actual running
        // stance, so braking cannot add a second squat on top of it.
        const sink=brace.weight*brace.depth;
        const floor=-basis.matrixWorld.elements[13]/Math.max(.5,basis.matrixWorld.elements[5]);
        pelvis.position.y+=(floor+.515-pelvis.position.y)*sink;
        pelvis.position.x+=brace.side*.035*sink;
      }
    }
    // Pitch the whole trunk from the hips, then solve both legs back to the planted skates.
    if(hipPitch){
      this.saveRotation(pelvis);
      pelvis.rotateX(hipPitch);
    }
    const turn = (joint: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) => {
      const localTarget = jointLocal(basis,joint.parent!,target.clone());
      const from = child.position.clone().applyQuaternion(joint.quaternion).normalize();
      const to = localTarget.sub(joint.position).normalize();
      this.saveRotation(joint);
      joint.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from, to));
    };
    for (const { thigh, shin, foot, kneePole, ankle, upper, lower, edge } of legs) {
      const hip = point(thigh);
      const axis = ankle.clone().sub(hip);
      // Keep the folded shin clear of the thigh and the planted ankle
      // reachable. The solved point, not the unreachable input, drives the calf.
      const distance = THREE.MathUtils.clamp(axis.length(),.39*(upper+lower),upper+lower-.004);
      axis.normalize();
      const bend = kneePole;
      bend.addScaledVector(axis, -bend.dot(axis));
      const pole=new THREE.Vector3(thigh.name.endsWith("L")?.12:-.12,0,1);
      pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      if(bend.dot(pole)<0) bend.addScaledVector(pole,-bend.dot(pole));
      bend.addScaledVector(pole,.034).normalize();
      const along = (upper*upper - lower*lower + distance*distance) / (2*distance);
      const joint = hip.clone().addScaledVector(axis, along)
        .addScaledVector(bend, Math.sqrt(Math.max(0, upper*upper - along*along)));
      turn(thigh, shin, joint);
      turn(shin, foot, hip.clone().addScaledVector(axis,distance));
      this.saveRotation(foot);
      foot.quaternion.copy(rotation(shin).invert().multiply(edge));
    }
  }
  // The goal clip already raises a skate, but can change the support
  // side mid-gesture. Guide each segment in skater space, not in the
  // varying bone roll of the source animation. Preserve bone lengths.
  private goalEdge(beat:ReturnType<typeof glideBeat>){
    const {knee,kick}=beat;
    if(knee<.001)return;
    const aim=(bone:THREE.Object3D,child:THREE.Object3D,toward:THREE.Vector3)=>{
      const local=toward.normalize().applyQuaternion(this.modelRotation(bone.parent!).invert());
      const axis=child.position.clone().applyQuaternion(bone.quaternion).normalize();
      const rot=new THREE.Quaternion().setFromUnitVectors(axis,local);
      this.saveRotation(bone);
      bone.quaternion.premultiply(new THREE.Quaternion().slerp(rot,knee));
    };
    for(const side of ["L","R"]){
      const thigh=this.bones.get("Thigh."+side),shin=this.bones.get("Shin."+side),foot=this.bones.get("Foot."+side);
      if(!thigh || !shin || !foot)continue;
      const up=side==="L";
      aim(thigh,shin,up?new THREE.Vector3(.26,-.21+.215*kick,1):new THREE.Vector3(.055,-.95,.32));
      aim(shin,foot,up?new THREE.Vector3(.06,-.93+.49*kick,-.19+.93*kick):new THREE.Vector3(.13,-.965,-.25));
      const neutral=this.skateRest.get(foot);
      if(neutral){
        const edge=new THREE.Quaternion().setFromEuler(new THREE.Euler(up?.21-.57*kick:0,up?.17:-.05,up?-.09:.045));
        const local=this.modelRotation(shin).invert().multiply(edge).multiply(neutral);
        this.saveRotation(foot);
        foot.quaternion.slerp(local,knee);
      }
    }
  }
  // Preserve travel along the rocker. Only take up sideways drift on the
  // loaded edge; the recovering skate and a deliberate skid remain free.
  private settleEdge(runner:typeof this.runners[number],floor:number,dt:number){
    const foot=runner.bone,sole=runner.points,visual=this.visual;
    if(!visual || sole.length<2)return;
    const gap=lowestContact(sole,foot.matrixWorld)-floor;
    // At low speed a shove needs a base. The near foot digs in, the free
    // one can take a short recovery step while the shoulder rolls away.
    const side=runner.side==="L"?1:-1;
    const footwork=this.bodyContact;
    const planted=Math.max(footwork?.set??0,THREE.MathUtils.smoothstep(this.press,.12,.70)*
      (1-THREE.MathUtils.smoothstep(this.previousSpeed,.65,3.8)));
    const lift=footwork?.step ? (.5+.5*footwork.side*side)*footwork.step : 0;
    const drop=Math.min(.108,Math.max(0,gap-.003-lift))*planted;
    const previous=this.supportingEdge.get(runner.side);
    if(gap-drop>(previous?.040:.023) && drop<.002){
      this.supportingEdge.delete(runner.side);
      return;
    }
    const heel=sole[0],toe=sole[sole.length-1];
    const mid=this.runnerPoint.copy(heel).lerp(toe,.5).applyMatrix4(foot.matrixWorld);
    if(!previous){this.supportingEdge.set(runner.side,mid.clone());return;}
    const forward=this.edgeDirection.copy(toe).sub(heel).transformDirection(foot.matrixWorld);
    const length=Math.hypot(forward.x,forward.z);
    if(length<.1 || previous.distanceToSquared(mid)>.45*.45){previous.copy(mid);return;}
    const nx=forward.z/length,nz=-forward.x/length;
    const drift=(previous.x-mid.x)*nx+(previous.z-mid.z)*nz;
    const shift=THREE.MathUtils.clamp(drift,-.11,.11)*
      Math.exp(-dt*2.8)*(1-THREE.MathUtils.smoothstep(gap-drop,.008,.040))*
      (1-this.stroke.weight*(1-planted));
    previous.copy(mid);
    if(Math.abs(shift)<.001 && drop<.001)return;
    const shin=foot.parent,hip=shin?.parent;
    if(!hip || !shin)return;
    const point=(bone:THREE.Object3D)=>jointOrigin(visual,bone);
    const a=point(hip),b=point(shin),c=point(foot);
    const dest=foot.getWorldPosition(new THREE.Vector3());
    dest.x+=nx*shift;dest.z+=nz*shift;dest.y-=drop;
    visual.worldToLocal(dest);
    dest.x=side*Math.max(Math.min(.086,side*c.x),side*dest.x);
    const axis=dest.clone().sub(a);
    const thigh=a.distanceTo(b),calf=b.distanceTo(c);
    const distance=THREE.MathUtils.clamp(axis.length(),Math.abs(thigh-calf)+.002,thigh+calf-.002);
    axis.normalize();
    const bend=b.sub(a);bend.addScaledVector(axis,-bend.dot(axis));
    if(bend.lengthSq()<.00002)return;
    const along=(thigh*thigh-calf*calf+distance*distance)/(2*distance);
    const knee=a.clone().addScaledVector(axis,along).addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,thigh*thigh-along*along)));
    const edge=this.modelRotation(foot);
    const rotate=(joint:THREE.Object3D,child:THREE.Object3D,target:THREE.Vector3)=>{
      const local=joint.parent!.worldToLocal(visual.localToWorld(target)).sub(joint.position).normalize();
      const old=child.position.clone().applyQuaternion(joint.quaternion).normalize();
      this.saveRotation(joint);
      joint.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(old,local));
    };
    rotate(hip,shin,knee);rotate(shin,foot,a.addScaledVector(axis,distance));
    this.saveRotation(foot);
    foot.quaternion.copy(this.modelRotation(shin).invert().multiply(edge));
    foot.updateWorldMatrix(true,false);
    previous.copy(heel).lerp(toe,.5).applyMatrix4(foot.matrixWorld);
  }
  private readonly poseAngles=new THREE.Euler();
  private readonly poseRotation=new THREE.Quaternion();
  prepareView(view:THREE.Frustum){
    if(this.root.visible)this.head?.prepareView(view);
  }
  updateRenderBounds() {
    if (!this.root.visible) return;
    this.bounds.update();
    this.looseGloves?.include();
  }
  discardShaft(){
    // Tool bones are restored at the beginning of each new pose.
    // Collapse only their geometry after the final hand and contact solve.
    this.bones.get("StickSlide")?.scale.setScalar(.00001);
    this.bones.get("StickKnob")?.scale.setScalar(.00001);
  }
  handPoint(target:THREE.Vector3){
    const hand=this.bones.get("Hand.R");
    if(!hand)return false;
    if(!this.palmSocket)return false;
    hand.localToWorld(target.copy(this.palmSocket));
    if(this.palmSurface){
      const {mesh,points}=this.palmSurface;
      let support=-Infinity;
      for(const i of points){
        const v=mesh.getVertexPosition(i,this.palmSample).applyMatrix4(mesh.matrixWorld);
        if((v.x-target.x)**2+(v.z-target.z)**2<.0381**2)support=Math.max(support,v.y);
      }
      if(Number.isFinite(support))target.y=support;
    }
    target.y+=.0128;
    return true;
  }
  bladePoint(target:THREE.Vector3) {
    if(!this.bladeAnchors.length)return false;
    for(let i=0;i<(this.bladeRoll>0 ? 2 : 1);i++){
      const result=i===0 ? target : this.bladeToe;
      result.set(0,0,0);
      for(const {bone,local,weight} of this.bladeAnchors[i]){
        bone.updateWorldMatrix(true,false);
        result.addScaledVector(this.bladeSample.copy(local).applyMatrix4(bone.matrixWorld),weight);
      }
    }
    if(this.bladeRoll>0)target.lerp(this.bladeToe,this.bladeRoll);
    return true;
  }
  bladeEnds(target:THREE.Vector3,toe:THREE.Vector3){
    if(!this.bladeAnchors.length)return false;
    target.set(0,0,0);toe.set(0,0,0);
    for(const [i,anchors] of this.bladeAnchors.entries())for(const a of anchors){
      a.bone.updateWorldMatrix(true,false);
      (i?toe:target).addScaledVector(this.bladeSample.copy(a.local).applyMatrix4(a.bone.matrixWorld),a.weight);
    }
    return true;
  }
  eyeLine(position:THREE.Vector3,direction:THREE.Vector3){
    const face=this.head?.mesh;
    if(!face?.visible)return false;
    face.updateWorldMatrix(true,false);
    position.fromBufferAttribute(face.geometry.attributes.position,168).applyMatrix4(face.matrixWorld);
    direction.set(0,0,1).transformDirection(face.matrixWorld);
    return true;
  }
  puckContact(target:THREE.Vector3,normal?:THREE.Vector3){
    if(!this.bladeEnds(target,this.bladeToe))return false;
    const dx=this.bladeToe.x-target.x,dz=this.bladeToe.z-target.z,span=Math.hypot(dx,dz);
    if(span<.001)return false;
    const side=(this.profile?.forehand??1)*(this.visual && this.visual.scale.x<0?-1:1);
    const section=14+this.bladeRoll*23;
    target.lerp(this.bladeToe,.12+.02*section);
    const nx=-side*dz/span,nz=side*dx/span;
    normal?.set(nx,0,nz);
    const sections=this.profile?.sections,bone=this.bladeAnchors[0][0].bone;
    let face=-Infinity;
    // A curved blade may touch the circular rim slightly ahead of the
    // chosen centre section. Include the width of the entire puck.
    if(sections)for(let j=Math.max(0,Math.floor(section)-9);j<=Math.min(sections.length-1,Math.ceil(section)+9);j++){
      const rim=sections[j];
      for(let i=0;i<rim.length;i+=2){
        const a=this.lipA.copy(rim[i]).applyMatrix4(bone.matrixWorld);
        const b=this.lipB.copy(rim[i+1]).applyMatrix4(bone.matrixWorld);
        if(Math.max(a.y,b.y)<.0053 || Math.min(a.y,b.y)>.0307)continue;
        for(const y of [.0053,.0307]){
          const t=THREE.MathUtils.clamp((y-a.y)/(b.y-a.y || 1e-9),0,1);
          const x=a.x+(b.x-a.x)*t-target.x,z=a.z+(b.z-a.z)*t-target.z;
          const along=(x*dx+z*dz)/span;
          if(Math.abs(along)<.0381)face=Math.max(face,x*nx+z*nz+Math.sqrt(.0381**2-along*along));
        }
      }
    }
    const offset=.0012+(Number.isFinite(face)?face:.0381);
    target.x+=nx*offset;target.z+=nz*offset;
    return true;
  }
  private play(name: string, once = false) {
    const next = this.actions.get(name);
    if (!next || (!once && this.active === next && next.isRunning())) return;
    const blend=once?.16:.28;
    next
      .reset()
      .setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.timeScale = 1;
    next.time = once ? 0 : (name==="Stride" ? this.stridePhase : this.offset) * next.getClip().duration;
    this.blend.to(next,blend);
    this.active = next;
    this.busy = once ? Math.max(0, next.getClip().duration - 0.12) : 0;
  }
  get currentState() {
    return this.driver.currentState;
  }
  get motion() {
    const s = this.driver.skeletonSource();
    return {
      phase:this.stroke.phase,
      drive:this.role==="skater"?this.stroke.drive*this.stroke.weight:0,
      speed: s.speed,
      stopping: s.stopping,
      x: this.driver.x,
      z: this.driver.z,
      yaw: s.yaw,
    };
  }
  private paintLettering() {
    const material=this.lettering, id=this.identity;
    if (!material) return;
    material.visible=!!id;
    if (!id) return;
    const mirrored=this.role==="skater" && this.driver.hs<0;
    const patch=leadershipPatch(this.kit,id.id);
    // Both bench and ice uniforms use the same immutable nameplate. A
    // captain change, new number or reversed stick must get a new print.
    const key=JSON.stringify([id.id,id.name,id.number,patch,mirrored]);
    let texture=this.names.get(key);
    if(!texture){
      texture=this.printName(id,patch,mirrored);
      this.names.set(key,texture);
    }
    if(!material.map)material.needsUpdate=true;
    material.map=texture;
    this.jerseyInk.value=texture;
    this.inkMirror.value=mirrored?-1:1;
  }

  private printName(id:RigIdentity,patch:ReturnType<typeof leadershipPatch>,mirrored:boolean){
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext("2d")!;
    ctx.scale(2,2);
    const print=patternFor(this.kit);
    ctx.fillStyle=print.ink;
    ctx.strokeStyle=print.outline;
    ctx.lineJoin="round"; ctx.textAlign="center"; ctx.textBaseline="middle";
    const surname=familyName(id.name).toUpperCase();
    ctx.font="900 31px Arial";ctx.letterSpacing="1.25px";ctx.lineWidth=2;
    ctx.save();ctx.fillStyle=print.name;ctx.strokeStyle=print.name==="#f3f5f4"?"#101829":"#f4f4f5";ctx.lineWidth=1.6;
    ctx.strokeText(surname,128,30,236);ctx.fillText(surname,128,30,236);ctx.restore();
    sewNumber(ctx,String(id.number),print.border);
    // Reserve the bottom of the same ink atlas for the leadership patch.
    if(patch){
      ctx.font="900 40px Arial";ctx.letterSpacing="0px";ctx.lineWidth=3.5;
      ctx.strokeText(patch,128,236,36);ctx.fillText(patch,128,236,36);
    }
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.flipY=false;
    texture.anisotropy=8;
    texture.repeat.x=mirrored?-1:1;
    texture.offset.x=mirrored?1:0;
    return texture;
  }
  private flow?:HelmetFlow;
  private releaseMount?:()=>void;
  private assignHead(id: RigIdentity) {
    if(this.role!=="goalie" && this.role!=="skater" && this.role!=="official" && this.role!=="coach")return;
    const seed=stableHash(id.id);
    this.tapeShade.value=seed%4===0?.60:.044;
    const nhlId=id.externalId ?? id.id.match(/^nhl-.*-(\d+)$/)?.[1];
    const profiles:Record<string,number[]>=faceData.profiles;
    const natural=profiles[String(nhlId)];
    const generated="r"+(this.role==="coach"?seed%PORTRAIT_COUNT:id.portraitIndex??regenPortraitIndex(id.id));
    const key=natural?String(nhlId):profiles[generated]?generated:"r"+regenPortraitIndex(id.id);
    const [tile,r,g,b]=profiles[key];
    this.beardDensity.value=faceData.features[tile][0]/255;
    this.flow?.assign(stableHash(key),helmetCut(key));
    this.cheekColor.setRGB(r,g,b,THREE.SRGBColorSpace);
    if(this.head){
      this.head.assign(tile,natural ? undefined : seed,this.role==="skater" && this.driver.skeletonSource().hs<0);
      this.hasSurface.value=1;
    }
  }
  setIdentity(id: RigIdentity, pos: string) {
    if (this.root.userData.playerId === id.id) return;
    this.clearGripHistory();
    this.recovery.reset();this.edges.reset();
    this.driver.setIdentity(id, pos);
    this.identity=id;
    this.moves.setPlayer(id.id,id.heightCm,id.weightKg);
    this.assignHead(id);
    this.paintLettering();
    this.trackedWrist=false;this.wristAge=WRIST_END;this.bladeRoll=0;this.gripBearing=undefined;this.gripTurnRate=0;this.gripFold=0;this.carryBlend=0;this.upperGrip=undefined;this.displayedPose.clear();this.handoff.reset();this.shaftRoll=undefined;this.stridePhase=0;
    this.drawExit=0;
    this.blockTime=this.drawTime=this.impact=this.edgeSet=0;
    this.bodyContact=undefined;this.hitPad=0;this.friction.reset();
    this.supportingEdge.clear();
    this.catchClosed=false;this.coverAge=1;this.shoulderCompression.fill(0);
    if(this.role==="goalie")this.resetCrease();
    this.blend.reset();
    this.mixer?.stopAllAction();
    // A clip activated after a change of personnel captures the current
    // transforms as its original state. Never let a crouch, a checking
    // rotation or the shoulder offsets of the departing player become
    // the neutral pose of his replacement.
    this.previousRotations.clear();
    this.scapulaRest.clear();
    this.pelvisRest=undefined;
    for(const {bone,position,rotation} of this.restPose){
      bone.position.copy(position);
      bone.quaternion.copy(rotation);
    }
    if(this.role==="skater"){
      // Watching play binds all skater tracks. Keep its bindings alive
      // at zero influence while skating is procedural. Even a one-shot
      // cue arriving between render updates now starts from rest.
      const idle=this.actions.get("Watching play");
      if(idle){
        idle.reset().play();
        idle.enabled=false;
      }
    }
    this.active = undefined;
    this.overlay=undefined;
    this.trackedPass=false;
    this.shotTime = this.busy = this.catchTime = this.passTime = this.glide = 0;
    this.edgeLean = this.supportSide = this.upperFollow = this.driveWeight = this.maskPitch = 0;
    this.lanePosture.reset();
    this.unitPosture.reset();this.receiveLoad.reset();
    this.postArc=0;
    this.slotPose.reset();
    this.brace=this.leadShoulder=this.challengeWeight=this.challengeSide=0;
    this.reactionAge=this.reactionTime=0;this.reactionState="";
    this.sideLoad=this.engagement=this.protect=0;
    this.runningDrop=this.checkEntry=this.loadKnees=this.loadShoulder=0;
    this.sweater.reset();this.balanceMotion.reset();this.padShift.set(0,0);
    this.shoulderRise.fill(0);this.stickStroke=this.creaseSet=this.shufflePhase=0;
    this.press=this.shove=this.recoil=this.hipSide=this.frontLoad=this.spill=0;
    this.legDrive=this.armFollow=this.releaseStep=0;
    this.padCrush=this.shoulderRoll=0;
    this.clothLoad.fill(0);this.shoulderCompression.fill(0);
    this.shieldLean=this.tieWeight=this.tieSide=this.maskLean=this.postSeal=this.refRetreat=this.signal=0;
    this.outletAge=this.reboundAge=this.backhandAge=1;
    this.offset = (id.number * 0.61803398875) % 1;
    this.stroke.reset(this.offset); this.edgeBalance.reset();
    this.releaseSteps.reset();
    this.root.userData.playerId = id.id;
  }
  place(x: number, z: number, yaw: number) {
    this.clearGripHistory();
    this.recovery.reset();this.edges.reset();
    this.stroke.reset(this.offset); this.edgeBalance.reset();
    this.releaseSteps.reset();
    this.driver.place(x, z, yaw);
    this.supportingEdge.clear();
    this.previousYaw=yaw;
    this.sightline.reset();
    this.previousSpeed=this.plantedLoad=this.goaliePush=this.gazeTurn=this.readyLoad=0;
    this.seamDrive=this.maskTrack=this.maskLean=0;
    this.padSlide.reset();
    this.shoulderRise.fill(0);this.stickStroke=this.creaseSet=this.shufflePhase=0;
    this.hemDrag=this.hemTurn=0;
    this.catchClosed=false;this.coverAge=1;this.shoulderCompression.fill(0);
    if(this.role==="goalie")this.resetCrease();
    this.offerBlade=this.catchForward=this.shoulderLoad=this.butterflyWeight=0;this.catchBody=false;this.catchForce=.55;this.saveReachAge=1;
  }
  setState(state: RigState, variant?: number, side?: number) {
    this.driver.setState(state, variant, side);
  }
  setVisible(v: boolean) {
    if(!v && this.looseGloves)this.recoverEquipment();
    if(!v && this.root.visible){this.displayedPose.clear();this.handoff.reset();this.supportingEdge.clear();this.clearGripHistory();}
    this.driver.setVisible(v);
  }
  trigger(
    kind: RigActionKind,
    toward?: { x: number; z: number },
    height?: number,
    pinned=false,
  ) {
    if(this.role==="skater" && (kind==="draw" || kind==="tie-up")){
      if(toward) this.drawDot.set(toward.x,.038,toward.z);
      this.drawTime=.44;
      this.drawWinner=kind==="draw";
      this.drawYaw=this.motion.yaw;
      return;
    }
    if(this.role==="official" && kind==="drop"){
      this.officialRelease=.55;
      return;
    }
    if(this.role==="goalie" && kind==="pass"){this.outletAge=0;return;}
    // A trapped pass can report first contact and secured possession on consecutive ticks.
    if(this.role==="skater" && kind==="receive" && this.catchTime>.19)return;
    // The fallback rig animates its whole root through a check (+45 cm
    // for the hitter, -34 cm for the receiver). On the imported skater
    // this doubles the simulated travel and tears the skates off the track.
    if(this.role!=="skater" || (kind!=="check" && kind!=="checked"))
      this.driver.trigger(kind, toward, height);
    if(this.role==="skater" && (kind==="wrist" || kind==="shot")){
      this.wristAge=0;
      this.wristAim=toward?Math.atan2(toward.x,toward.z):this.motion.yaw;
      this.blockTime=this.catchTime=this.passTime=this.shotTime=0;
      // Keep the skating cycle underneath the upper-body shot.
      if(this.active && ![this.actions.get("Stride"),this.actions.get("Brake")].includes(this.active)){
        this.blend.to(undefined,.20);this.active=undefined;
      }
      this.busy=WRIST_END;
      return;
    }
    if(this.wristAge<WRIST_END && ["checked","fall","poke","receive","pass","slap","snap"].includes(kind)){
      this.wristAge=WRIST_END;this.bladeRoll=0;this.busy=0;
    }
    if (kind==="block" && this.role==="skater"){
      this.blockTime=.98;
      return;
    }
    if (["wrist","shot","slap","snap"].includes(kind) && this.role === "skater") {
      this.shotLength = kind === "slap" ? .65 : kind === "snap" ? .3 : .47;
      this.shotTime = this.shotLength;
      this.shotTurn = toward ? Math.sin(Math.atan2(toward.x,toward.z)-this.motion.yaw) : 0;
    }
    if (kind === "pass" && this.role === "skater") {
      this.trackedPass=false;
      this.passTime = .46;
      const yaw = this.motion.yaw;
      this.passDirection.set(toward?.x ?? Math.sin(yaw), 0, toward?.z ?? Math.cos(yaw)).normalize();
      return;
    }
    if(kind==="receive"){
      this.catchTime=.36;
      this.catchBody=false;this.catchForward=0;this.catchForce=.55;
      const yaw=this.motion.yaw;
      this.catchSide=THREE.MathUtils.clamp((toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw),-1,1);
      return;
    }
    if(kind==="poke" && this.role==="skater"){
      this.pokeTime=.43;
      return;
    }
    if(kind==="check" || kind==="checked"){
      this.pokeTime=0;
      const yaw=this.motion.yaw;
      const lateral=(toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw);
      const length=Math.hypot(toward?.x??0,toward?.z??0)||1;
      this.impactAcross=lateral/length*this.driver.hs;
      this.impactFore=((toward?.x??0)*Math.sin(yaw)+(toward?.z??0)*Math.cos(yaw))/length;
      this.impactSide=Math.sign(Math.abs(this.impactAcross)>.12 ? this.impactAcross :
        this.loadShoulder||this.leadShoulder||this.impactAcross||this.driver.hs);
      this.checkEntry=this.runningDrop;
      this.absorbingHit=kind==="checked";
      this.pinned=pinned;
      this.contactWeight=height ?? 1;
      this.slipSide=Math.sign(this.impactAcross||this.impactFore||1);
      this.spill=0;
      this.contactDuration=pinned?.69:(this.absorbingHit?.55:.39)+this.contactWeight*(this.absorbingHit?.23:.147);
      this.impact=this.contactDuration;
      // The fixed 1.33 s check clips lean to the same side on every
      // impact. Retire the stride into a procedural mirrored response,
      // and free it again as soon as the skater has caught his edge.
      if(this.role==="skater"){
        if(this.active)this.blend.to(undefined,.118);
        this.active=undefined;
        this.busy=this.contactDuration*.68;
        return;
      }
    }
    if(this.overlay && (kind==="save" || kind==="beaten"))this.fadeRemaining=.14;
    if(kind==="save"){
      this.flightRead=undefined;
      this.outletAge=1;
      this.shotPlane=undefined;
      this.freezePose=false;
      this.squareYaw=this.motion.yaw;
      this.initialSeal=this.savePose?.drop??0;
      this.arrival=.174;
      this.reboundAge=1;
      this.coverAge=1;
      this.catchClosed=false;
      this.saveHeight=height??0;
      const yaw=this.motion.yaw;
      const lateral=(toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw);
      this.beatenAge=2;
      this.saveAcross=THREE.MathUtils.clamp(lateral,-.86,.86);
      this.saveForward=(toward?.x??0)*Math.sin(yaw)+(toward?.z??0)*Math.cos(yaw);
      this.saveReachAge=0;
      if(this.role==="goalie"){
        // Keep the loaded stance under the procedural save, including
        // second attempts. A three-second clip cannot follow a quick tip.
        this.play("Watching play");
        this.busy=.74;
        return;
      }
    }
    if(kind==="beaten" && this.role==="goalie"){
      // The goal event is at the line. Never restart a dive or pull a
      // glove back to the side when the puck has already passed it.
      const late=this.saveReachAge>.42 || this.reboundAge<1 || this.coverAge<1 || !!this.flightRead;
      const yaw=this.motion.yaw;
      const across=(toward?.x??0)*Math.cos(yaw)-(toward?.z??0)*Math.sin(yaw);
      if(late){
        this.squareYaw=yaw;
        this.initialSeal=this.savePose?.drop??0;
        this.arrival=.178;
        this.saveReachAge=0;
        this.saveAcross=THREE.MathUtils.clamp(.76*across,-.68,.68);
        this.saveHeight=Math.max(0,(height??.34)-.11);
        this.saveForward=.285;
      }
      this.beatenAge=0;
      this.beatenSide=Math.sign(across || this.saveAcross || 1);
      this.outletAge=1;
      this.flightRead=undefined;
      this.shotPlane=undefined;
      this.freezePose=false;
      this.reboundAge=this.coverAge=1;
      this.catchClosed=false;
      this.play("Watching play");
      this.busy=.74;
      return;
    }
    const clip =
      this.role === "goalie"
        ? kind === "save" && (height ?? 0) > 0.48
          ? "Glove sweep"
          : "Butterfly"
        : shotClips[kind];
    if (clip) {
      this.play(clip, true);
      if(this.active && this.shotTime>0 && ["shot","slap","wrist","snap"].includes(kind)){
        const duration=this.shotLength+.22;
        this.active.timeScale=this.active.getClip().duration/duration;
        this.busy=duration;
      }
    }
  }
  // Keep the frame driver short enough for the JS engine to optimise.
  // Each stage runs at the original cadence, in solve order. Offsets
  // and joint rotations are shared until the final cloth pass.
  private blendClips(
    wrist: boolean, source: RigSource,
    drawing: boolean, retreat: number, animDt: number
  ){
    if (this.busy <= 0 || wrist) {
      const state = this.currentState;
      let clip = state==="play" && this.role==="skater" ? "" : "Watching play";
      if (this.role === "official") {
        clip =
          state === "official-washout"
            ? "Washout"
            : state === "official-point"
              ? "Goal point"
              : state === "official-arm"
                ? "Signal"
                : (state==="play" || state==="official-drop") && source.speed > 0.5
                  ? "Stride"
                  : "";
      }
      if (this.role === "coach")
        clip = state === "coach-review" ? "Coach challenge" : "";
      if (this.role === "skater") {
        if (state==="celebrate" || state==="hug" || state==="dejected")
          clip=source.speed>2 && state!=="hug" ? "Stride" : "";
        else if(state==="fist-bump")clip="Stride";
        else if (state === "bench-cheer" || state === "bench-stand")
          clip = "Rise at goal";
        else if (state === "faceoff-stance" || drawing) clip = "Brace";
        // During live play the runners are solved against the ice after
        // filtering the torso. Do not layer the baked stride over that path.
      }
      if (clip==="Brace" && (state==="faceoff-stance" || drawing)){
        if(this.active!==this.actions.get(clip) || !this.active?.paused){
          this.play(clip);
          if(this.active){
            this.active.time=this.active.getClip().duration*.32;
            this.active.paused=true;
          }
        }
      } else if (clip) this.play(clip);
      else if (this.active) {
        this.blend.to(undefined,.18);
        this.active = undefined;
      }
      if (clip === "Stride" && this.active)
        this.active.timeScale = THREE.MathUtils.damp(this.active.timeScale,THREE.MathUtils.clamp(
          (source.speed/5.05+.22*Math.max(0,this.plantedLoad))*(1-.46*this.glide)*(1-.22*retreat),
          0.32,
          1.91,
        ) * (1-2*THREE.MathUtils.smoothstep(retreat,.38,.62)),8,animDt);
    }
    if(wrist)this.busy=WRIST_END-this.wristAge;
    for(const [bone,q] of this.previousRotations) bone.quaternion.copy(q);
    this.previousRotations.clear();
    for(const [bone,rest] of this.scapulaRest)bone.position.copy(rest);
    this.bones.get("StickSlide")?.scale.setScalar(1);
    this.bones.get("StickKnob")?.scale.setScalar(1);
    this.bones.get("StickSlide")?.position.set(0,0,0);
    this.bones.get("StickKnob")?.position.set(0,0,0);
    if (this.pelvisRest !== undefined) {
      const pelvis = this.bones.get("Pelvis");
      if (pelvis) pelvis.position.copy(this.pelvisRest);
      this.pelvisRest = undefined;
    }
    this.elbowRoom.clear();
    this.armStep=Math.min(.066,Math.max(0,animDt));
    this.palmStart=this.palmSpacing;
    this.axisStart.L.copy(this.elbowAxes.L);this.axisStart.R.copy(this.elbowAxes.R);
    this.bendStart.L.copy(this.elbowPlanes.L);this.bendStart.R.copy(this.elbowPlanes.R);
    this.blend.advance(animDt);
    this.mixer!.update(animDt);
    for(const {bone,offset} of this.armLinks)bone.position.copy(offset);
    // A heavier goaltender still wears the same width pad. Keep the
    // length tied to the leg and let post clearance see the fitted pads.
    if(this.role==="goalie")for(const {bone,rest} of this.legPads){
      bone.position.copy(rest);
      bone.scale.x=1/Math.max(1,this.visual!.scale.x);
    }
    if(this.headOffset){
      this.bones.get("Head")!.position.copy(this.headOffset).multiplyScalar(this.role==="goalie"?.921:.952);
    }
    if(this.active?.getClip().name==="Stride")this.stridePhase=this.active.time/this.active.getClip().duration;
  }

  private applyMotionBank(
    input: RigInput, goalTime: number, onEdge: boolean, wrist: boolean,
    source: RigSource, retreat: number,
    pose: PoseOffset, animDt: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    // The animation bank only biases the kinetic chain. Ice, gloves and
    // shoulder clearance are solved afterwards from this adjusted pose.
    const extra=this.moves;
    if(extra.bank && (this.role==="skater" || this.role==="goalie")){
      let action="",phase=0,level=1,dir=1;
      // railStep is a height and is also supplied as zero during live
      // play. Only the actual transfer over the boards owns the whole rig.
      if(input.scrap || input.vault!=null)level=0;
      else if(this.currentState==="celebrate" || this.currentState==="bench-cheer"){
        action=input.goalReaction==="roar"?"fist":"celebrate";phase=goalTime/2.5;
      }else if(this.currentState==="seated"||this.currentState==="bench-ready"||this.currentState==="bench-stand"){
        action="bench";phase=(this.motionTime*.31+this.offset)%1;level=.83;
      }else if(this.role==="goalie"){
        const age=this.saveReachAge;
        if(age<.71){
          action=this.saveHeight>.63?"glove":"butterfly";
          phase=age<this.arrival?.31*age/this.arrival:.31+.69*(age-this.arrival)/Math.max(.25,.71-this.arrival);
          dir=this.saveAcross<0?-1:1;
        }else if(this.reboundAge<1 || this.coverAge<1){
          action="reset";phase=Math.min(this.reboundAge,this.coverAge);
        }
      }else if(this.currentState==="faceoff-stance"){
        action="draw";phase=(this.motionTime*.64+this.offset)%1;
      }else if(onEdge){
        if(this.impact>0){
          action=this.pinned?"boards":this.absorbingHit?(this.spill>.14?"tumble":"check"):"hit";
          phase=1-this.impact/this.contactDuration;level=.47+.49*this.contactWeight;dir=this.impactSide;
        }else if(input.strike){
          action=input.strike.tip?"deflect":input.strike.reverse?"reverse":input.strike.slap?"drive":"wrist";
          const a=input.strike.age;
          phase=.5+a/(a<0?.74:.67);
        }else if(wrist){
          action="wrist";phase=this.wristAge<=WRIST_RELEASE?.5*this.wristAge/WRIST_RELEASE:.5+.5*(this.wristAge-WRIST_RELEASE)/(WRIST_END-WRIST_RELEASE);
        }else if(this.shotTime>0 && this.shotLength>0){
          action=this.shotLength>.5?"drive":"wrist";phase=1-this.shotTime/this.shotLength;
        }else if(this.passTime>0){
          action="pass";phase=1-this.passTime/.41;
        }else if(this.catchTime>0){
          action="take";phase=1-this.catchTime/.36;dir=this.catchSide<0?-1:1;
        }else if(this.press>.16 || input.padContact){
          action="duel";phase=(this.motionTime*1.14+this.offset)%1;
          dir=this.hipSide<0?-1:1;level=.56+.4*this.press;
        }else if(source.stopping){
          action="brake";dir=this.edges.bank<0?-1:1;
        }else if(this.glide>.58 || source.speed<1.6){
          action="glide";phase=(this.motionTime*.44+this.offset)%1;
          level=input.hasPuck?.44:1;
        }else{
          action=retreat>.54?"backward":Math.abs(this.edges.bank)>.36?"cross":
            this.plantedLoad>.44?"burst":input.hasPuck?"carry":"stride";
          if(action==="cross")dir=this.edges.bank<0?-1:1;
          phase=this.stroke.phase;
          level=ease(source.speed,1,4)*(1-.66*this.glide);
        }
      }
      if(extra.bank.offsets.has("brace")){
        if(action==="duel"){
          action=input.padContact?"pin":input.hasPuck?"brace":"duel";
        }else if(action==="glide" && (input.showingStick||input.expectingPass)){
          action="offer";dir=this.hipSide<0?-1:1;
        }else if(action==="take" && (input.expectingPass||Math.abs(this.catchSide)>.45)){
          action="cushion";
        }else if(action==="butterfly" && Math.abs(this.saveAcross)>.32){
          action="padSlide";
        }else if(action==="reset"){
          action=this.coverAge<this.reboundAge?"smother":"lookBack";
          dir=this.reboundSide<0?-1:1;
        }else if(action==="reverse"){
          action="backhand";
        }else if(action==="carry" && (this.press>.055||this.shaftLoad>.28)){
          action="protect";
        }
      }
      extra.blend(pose,animDt,action,phase,level,dir);
    }
  }

  private loadAndRelease(
    input: RigInput, wrist: boolean, gap: number, animDt: number,
    pose: PoseOffset, pass: RigInput["passDelivery"], source: RigSource,
    onEdge: boolean
  ){
    const ease=THREE.MathUtils.smoothstep;
    const offer=!input.hasPuck && this.currentState==="play" && !wrist
      ? Math.max(input.expectingPass ? 1-ease(gap,1.2,6) : 0,
          input.showingStick ? .69*(1-ease(gap,8,14)) : 0) : 0;
    this.offerBlade=THREE.MathUtils.damp(this.offerBlade,offer,offer>this.offerBlade?13:8,animDt);
    this.backhandAge=Math.min(1,this.backhandAge+animDt/.56);
    if(this.backhandAge<1){
      const roll=Math.sin(Math.PI*this.backhandAge);
      const follow=ease(this.backhandAge,.05,.48)*(1-ease(this.backhandAge,.55,1));
      pose("Pelvis",.08*roll,-.24*roll,0);
      pose("Chest",-.1*follow,-.32*follow,-.12*roll);
      pose("Forearm.R",-.27*follow,.38*roll,0);
      pose("Hand.R",-.23*follow,.44*roll,.19*follow);
    }
    const age=this.wristAge;
    const load=ease(age,0,WRIST_LOAD)*(1-ease(age,WRIST_LOAD,WRIST_RELEASE));
    const drive=ease(age,WRIST_LOAD,WRIST_RELEASE)*(1-ease(age,.65,WRIST_END));
    this.bladeRoll=this.trackedPass && pass ? ease(pass.age,-.22,-.035)*(1-ease(pass.age,.035,.16)) :
      ease(age,WRIST_LOAD,WRIST_RELEASE)*(1-ease(age,.65,WRIST_END));
    // The inside edge receives the weight slightly before the shot leaves.
    // The heel follows on a separate beat. Keep both in the runner solver so
    // the last chest rotation cannot swing a planted skate into the ice.
    const shotBase=wrist ? ease(age,0,.16)*(1-ease(age,.61,WRIST_END)) : 0;
    const shotFinish=wrist ? ease(age,WRIST_RELEASE-.084,WRIST_RELEASE+.137)*(1-ease(age,.663,WRIST_END)) : 0;
    // The inside edge takes the weight before release. At speed the free
    // heel rises later and sweeps outside; a stationary shooter stays set.
    const strideShot=shotBase*ease(source.speed,1.3,6.1)*(1-this.press*.78);
    const glideOut=strideShot*ease(age,WRIST_RELEASE-.013,WRIST_RELEASE+.17);
    const stamp=strideShot*ease(age,WRIST_RELEASE-.16,WRIST_RELEASE+.012);
    let skateDepth=0,edgeWeight=0,skateWidth=0;
    const set=input.shooting;
    if(set && onEdge){
      // Head spots the lane first. The shoulder opens into the pivot,
      // with the hips following under a loaded inside skate.
      const turn=THREE.MathUtils.clamp(Math.sin(set.aim-set.yaw)*.62+
        (set.yaw-set.from)*.82,-1,1)*source.hs;
      const load=Math.abs(turn)*(1-ease(set.age,-.14,0));
      pose("Pelvis",.072*load,-.106*turn,.089*turn);
      pose("Spine",.027*load,.098*turn,-.05*turn);
      pose("Chest",.058*load,.227*turn,-.073*turn);
      pose("Neck",-.047*load,.155*turn,.031*turn);
      pose("Head",-.034*load,.126*turn,.035*turn);
      skateDepth-=load*.042;
    }
    if(wrist){
      const stationary=1-ease(source.speed,.8,4);
      const shootingBase=(.48+.52*stationary)*shotBase*(1-.55*shotFinish);
      skateDepth-=.092*shootingBase+.068*load+.026*drive;
      pose("Pelvis",.127*shootingBase+.061*load,0,0);
      const hipDrive=ease(age,WRIST_LOAD-.064,WRIST_RELEASE-.045)*(1-ease(age,.61,WRIST_END));
      const shoulderDrive=ease(age,WRIST_LOAD+.02,WRIST_RELEASE+.055)*(1-ease(age,.68,WRIST_END));
      // In the unmirrored rig the left glove is the lower hand. Load
      // its shoulder behind the puck, then drive it forward while the
      // opposite elbow draws the knob back across the chest.
      pose("Pelvis",.035*load,.137*(load-hipDrive),.043*load-.068*hipDrive);
      pose("Spine",.025*load,.075*load-.082*drive,-.018*drive);
      pose("Chest",.095*load,.218*load-.293*shoulderDrive,.045*load-.056*shoulderDrive);
      pose("Neck",-.035*load,.085*(shoulderDrive-load),0);
      // Pelvis leads, shoulder finishes the arc, eyes stay on the lane.
      skateDepth+=.035*glideOut-.025*stamp;
      pose("Pelvis",.045*stamp-.071*glideOut,-.092*stamp,-.072*stamp);
      pose("Spine",.058*stamp-.061*glideOut,.039*stamp,.062*glideOut);
      pose("Chest",.038*glideOut,-.14*glideOut,-.069*stamp);
      pose("Neck",-.045*stamp,.071*glideOut,.067*stamp);
      pose("Head",-.07*load,.12*(drive-load)+.06*glideOut,.04*shoulderDrive);
    }
    if(this.shaftMesh?.morphTargetInfluences){
      // The blade presses into the ice late in the load and springs back as
      // the puck leaves. Both grip points and the taped blade stay on their sockets.
      const deflect=(t:number,release:number)=>
        ease(t,release-.16,release-.025)*(1-ease(t,release-.025,release+.035))
        -.20*ease(t,release+.012,release+.048)*(1-ease(t,release+.048,release+.13));
      const swing=input.strike;
      const flex=wrist ? deflect(age,WRIST_RELEASE) : swing ?
        deflect(swing.age,0)*(swing.tip?.08:swing.slap?1:swing.reverse?.37:.69) : this.shotTime>0 ?
        deflect(this.shotLength-this.shotTime,this.shotLength*.55)*(this.shotLength>.5?1:.64) :
        this.passTime>0 ? .19*deflect(.46-this.passTime,.26) : 0;
      this.shaftMesh.morphTargetInfluences[0]=flex;
    }
    if(input.strike && this.currentState==="play" && this.role==="skater"){
      const {wind,drive,slap,reverse,tip,age:swing,x,z}=input.strike;
      const turn=(reverse?-1:1)*(.86+.14*(x*Math.cos(source.yaw)-z*Math.sin(source.yaw))*source.hs);
      const load=wind*(slap?1.25:tip?.52:.94);
      const fire=drive*(slap?1.19:tip?.39:reverse?.84:1);
      const hip=ease(swing,slap?-.158:-.108,-.009)*(1-ease(swing,.063,slap?.33:.24));
      const carryThrough=ease(swing,-.04,reverse?.096:.064)*(1-ease(swing,.107,slap?.405:.31));
      const brace=(tip?.48:1)*ease(swing,-.24,-.064)*(1-ease(swing,.01,.183));
      // Hands pull apart, the lead knee catches the load and the chest
      // follows the pelvis. A screen only rolls the wrists into the lane.
      pose("Pelvis",.055*load,turn*(.137*load-(tip?.04:.195)*hip),turn*.089*brace);
      pose("Spine",.092*load-.063*fire+.068*brace,turn*(.147*load-.166*fire),-.077*fire);
      pose("Chest",.058*load-(reverse?.132:.075)*fire,
        turn*(.26*load-(tip?.092:slap?.347:.279)*carryThrough),turn*(-.097*load+.12*fire));
      pose("Neck",-.067*load+.069*fire,turn*(-.164*load+.188*fire),.04*load);
      pose("Thigh.L",.092*load-.136*fire,0,.052*brace);
      pose("Shin.L",.134*brace,0,0);
      pose("Thigh.R",-.118*load+.109*fire,0,-.061*brace);
    }
    this.shotTime = Math.max(0,this.shotTime-animDt);
    if (this.shotTime>0) {
      const t=1-this.shotTime/this.shotLength;
      const follow=Math.sin(Math.PI*t);
      const weight=THREE.MathUtils.smoothstep(t,0,.45)*(1-THREE.MathUtils.smoothstep(t,.58,1));
      pose("Pelvis",0,.09*weight,.075*weight);
      const coil=Math.sin(Math.PI*THREE.MathUtils.clamp(t/.32,0,1));
      const drive=Math.sin(Math.PI*THREE.MathUtils.clamp((t-.22)/.78,0,1));
      const support="L";
      pose("Thigh."+support,-.17*drive+.06*coil,0,.055*drive);
      pose("Shin."+support,.16*drive,0,0);
      pose("Chest",.08*coil,(.27*drive-.19*coil),0);
      pose("Forearm.R",-.10*weight,0,.055*weight);
      pose("Chest",-.08*follow,(this.shotTurn*source.hs*.24+.12)*follow,0);
      pose("Spine",0,0,.09*follow);
    }
    this.pokeTime=Math.max(0,this.pokeTime-animDt);
    if(this.pokeTime>0 && this.currentState==="play" && !wrist){
      const thrust=Math.sin(Math.PI*ease(1-this.pokeTime/.43,0,1));
      const angle=Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw;
      const side=Math.sin(angle)*source.hs;
      this.adjustHipHeight(-.045*thrust,0,0,.24*side*thrust,.29*thrust);
      pose("Spine",.083*thrust,.11*side*thrust,0);
      pose("Chest",.067*thrust,.17*side*thrust,-.086*side*thrust);
      pose("Neck",-.13*thrust,0,0);
    }
    this.impact=Math.max(0,this.impact-animDt);
    this.bodyContact=undefined;
    this.hitPad=this.spill=0;
    return {skateWidth,skateDepth,shotBase,load,shotFinish,glideOut,edgeWeight,age};
  }

  private applyImpact(
    input: RigInput, animDt: number, source: RigSource,
    wrist: boolean, pose: PoseOffset
  ){
    const ease=THREE.MathUtils.smoothstep;
    let impactPressure=0;
    const rival=this.currentState==="play" && this.role==="skater"?input.padContact:undefined;
    this.friction.step(animDt,rival?rival.x-input.x:0,rival?rival.z-input.z:0,
      input.vx-(rival?.vx??input.vx),input.vz-(rival?.vz??input.vz),rival?.load??0);
    const shear=this.friction.shear*source.hs;
    // The lower arm takes the initial check; the shoulder yields over the
    // following frames without pulling the planted top hand off the shaft.
    if(this.shaftLoad>.001 && !wrist && this.currentState==="play"){
      const brace=this.shaftLoad*(1-this.spill);
      pose("Spine",.039*brace,.038*brace,.038*brace);
      pose("Chest",-.076*brace,.061*brace,-.065*brace);
      pose("Neck",.027*brace,-.064*brace,.034*brace);
    }
    const padLoad=this.friction.crush;
    if(Math.abs(shear)+Math.abs(padLoad)>.0001){
      // The caught shoulder rotates behind the hips, with a delayed
      // return. Counter-rotate the head to keep sight of the puck.
      pose("Pelvis",.041*padLoad,-.084*shear,.042*shear);
      pose("Spine",.076*padLoad,.081*shear,-.055*shear);
      pose("Chest",.067*padLoad,.174*shear,-.058*shear);
      pose("Neck",-.092*padLoad,-.096*shear,.032*shear);
      pose("Head",-.053*padLoad,-.057*shear,.032*shear);
    }
    if(this.impact>0 && this.role==="skater" && this.currentState==="play"){
      const side=this.impactSide, across=this.impactAcross, fore=this.impactFore;
      const r=checkResponse(this.contactDuration-this.impact,this.contactDuration,this.contactWeight,
        this.absorbingHit,this.pinned,across,fore,side);
      // Keep momentum in the hips while the torso is stopped, then
      // let the helmet catch up with the chest before the next stride.
      pose("Pelvis",.043*r.push,.28*r.sweep,.049*across*r.braceStep);
      pose("Spine",.44*r.fold,-.36*r.sweep,-.38*r.cant);
      pose("Chest",.56*r.fold,r.sweep,-.62*r.cant);
      pose("Neck",-.51*r.fold-.037*r.strike,-.45*r.sweep,.35*r.cant);
      pose("Head",-.34*r.fold-.043*r.lag,.085*side*r.lag-.18*r.sweep,.34*r.cant);
      this.hitPad=r.pad;
      // Same contact time on both jerseys, even though the receiver's
      // balance recovery lasts longer than the checker's follow-through.
      impactPressure=Math.min(1,r.pad+.39*r.hold);
      this.spill=this.absorbingHit ? r.tip : 0;
      this.bodyContact=r.base;
      // Sink through the hips, extend the checking side, then post the
      // outside foot. The leg solver holds the loaded boot on the ice.
      const dip=this.absorbingHit ? .047*r.drive+.076*r.catchEdge : .072*r.drive;
      // The hit owns both legs, but must inherit the knees from the
      // approach. Dropping the stride on this tick can pop the helmet
      // up by an entire hand span before the shoulders even connect.
      const arriving=this.checkEntry*(1-ease(this.contactDuration-this.impact,.035,.23));
      const latch=this.pinned?wallLatch(1-this.impact/this.contactDuration,this.contactWeight,
        this.absorbingHit,side,boardEdge(input.x,input.z).distance):undefined;
      const settle=Math.min(.205,r.depth+arriving*(1-.63*r.base.set)+.033*(latch?.seat??0));
      this.adjustHipHeight(-settle,0,0,r.balance,
        (.26*r.drive+.29*r.tip)*fore*(this.absorbingHit?-1:1),dip,0,undefined,undefined,r.base,input.padContact);
      if(latch){
        const {seat,fold,peel,twist,outside}=latch;
        const slip=this.absorbingHit?.19*fold:.095*seat;
        pose("Pelvis",-.065*fold,-.46*twist,.069*outside*seat);
        pose("Spine",slip-.047*peel,.49*twist,-.083*outside*fold);
        pose("Chest",.067*seat-.088*peel,.93*twist,-.119*outside*seat);
        pose("Neck",-.61*slip,-.53*twist,.12*outside*seat);
        pose("Head",-.034*fold,-.18*twist+.095*peel*outside,.038*outside*peel);
      }
      const pivot=r.turn, pitch=r.pitch, roll=r.roll;
      const protect=this.absorbingHit ? r.tip : 0;
      const lead=side*r.pad;
      // Brace with the far hip, not with the helmet. The chest stays
      // over the contact edge until the release, then follows the hip.
      const plant=r.base.stagger??0;
      const wind=side*(this.absorbingHit?-.21*r.strike:.18*r.push-.084*r.escape);
      pose("Pelvis",-.11*plant,-.64*wind,side*.16*plant);
      pose("Spine",.54*plant,.71*wind,-.33*across*plant);
      pose("Chest",.23*plant,.79*wind,-.47*across*plant);
      pose("Neck",-.44*plant,-.48*wind,.39*across*plant);
      pose("Head",-.18*plant,-.24*wind,.14*across*plant);
      const recover=this.absorbingHit ? r.recoil : -.44*r.recoil;
      pose("Pelvis",.04*r.post,.182*side*(recover-r.post),.052*across*r.post);
      pose("Chest",.067*r.post,-.139*side*recover,.103*across*recover);
      pose("Head",-.034*r.post,.101*side*(recover-r.post),-.062*across*recover);
      // Lead with the pad. The shoulder girdle turns further than the hips,
      // and the back skate resists that rotation on the way out of contact.
      pose("Pelvis",.038*pitch+.035*r.land,-.26*pivot,.036*roll);
      pose("Spine",.11*pitch+.052*r.hold+.06*r.land,.45*pivot,-.169*roll+.049*across*r.land);
      pose("Chest",.067*pitch+.049*r.catchEdge-.043*r.land,.83*pivot-.064*lead,-.158*roll-.048*lead);
      pose("Neck",-.068*pitch-.044*dip,-.53*pivot,.09*roll+.049*lead);
      // After a square hit the shoulders recoil before the helmet.
      // Look back at the loose puck as the second edge catches.
      const brace=r.brace;
      pose("Pelvis",.086*brace,side*.116*brace,0);
      pose("Spine",.14*brace+.048*r.land,-.13*side*brace,side*.083*brace);
      pose("Chest",.09*brace,-.18*side*brace,side*.081*brace);
      pose("Neck",-.13*brace,-side*.12*r.pad,0);
      pose("Head",-.034*r.drive+.041*protect-.089*brace,-.19*pivot+.14*side*r.land,.042*roll-.045*side*r.catchEdge);
    }
    if(this.role==="skater"){
      const check=input.loadCheck;
      const approach=check ? Math.sin(check.bearing-source.yaw)*source.hs : 0;
      // Keep the loaded knee through impact. Previous input disappears
      // on the simulation tick where the checking trigger takes over.
      const bend=(check?.weight??0)*(check?.receiving?.76:1);
      const rate=check?21:this.impact>0?7:11;
      this.loadKnees=THREE.MathUtils.damp(this.loadKnees,bend,rate,animDt);
      this.loadShoulder=THREE.MathUtils.damp(this.loadShoulder,bend*approach,rate,animDt);
      if(this.loadKnees>.002){
        // Stop accumulating the pre-load on top of the impact crouch.
        const pre=this.impact>0 ? 1-ease(this.contactDuration-this.impact,0,.112) : 1;
        const w=this.loadKnees*pre, s=this.loadShoulder*pre;
        this.adjustHipHeight(-.092*w);
        pose("Pelvis",.04*w,-.13*s,.035*s);
        pose("Spine",.09*w,-.069*s,-.137*s);
        pose("Chest",.073*w,-.26*s,-.122*s);
        pose("Neck",-.1*w,.18*s,.134*s);
        for(const [side,d] of [["L",1],["R",-1]] as const){
          const flex=w+.44*s*d;
          pose("Thigh."+side,-.16*flex,0,.053*d*w);
          pose("Shin."+side,.24*flex,0,0);
          pose("Foot."+side,-.08*flex,0,-.045*s);
        }
      }
    }
    return {impactPressure,shear};
  }

  private railAndPass(
    input: RigInput, drawing: boolean, dt: number, pose: PoseOffset,
    animDt: number, source: RigSource,
    pass: RigInput["passDelivery"]
  ){
    const ease=THREE.MathUtils.smoothstep;
    const vault = input.vault ?? 0;
    const lift = vault>0 && vault<1?1:0;
    this.visual!.position.y = input.railStep??0;
    // The helmet projects beyond the hips in the crouch. Set the skates
    // back on approach, then carry the weight forward through the draw.
    const setBack=this.currentState==="faceoff-stance" ? 1 : drawing ?
      THREE.MathUtils.smoothstep(this.drawTime,0,.44) : 0;
    this.visual!.position.z=THREE.MathUtils.damp(this.visual!.position.z,-.48*setBack,18,dt);
    if(lift){
      const cross=ease(vault,.015,.33)*(1-ease(vault,.58,.93));
      const load=ease(vault,0,.14)*(1-ease(vault,.69,.9));
      pose("Pelvis",-.11*cross,1.08*cross,-.06*cross);
      pose("Spine",.08*load,-.48*cross,.19*load);
      pose("Chest",.063*load,-.405*cross,.118*load);
      pose("Head",.11*load,-.19*cross,-.22*load);
    }
    this.catchTime=Math.max(0,this.catchTime-animDt);
    if (this.passTime > 0 && this.currentState === "play") {
      const age = .46-this.passTime;
      const load = Math.sin(Math.PI*age/.46);
      const shift = age<.2 ? -Math.sin(Math.PI*age/.2)*.08 : Math.sin(Math.PI*(age-.2)/.26)*.12;
      pose("Spine",0,0,shift);
      pose("Pelvis",0,shift*.85,0);
      pose("Forearm.R",-.09*load,shift*.62,0);
      const towardStick = this.passDirection.x*Math.cos(source.yaw)-this.passDirection.z*Math.sin(source.yaw);
      // Counter-rotate into the load, then let the shoulders lead the
      // lower hand through the pass. Offsets mirror with the stick side.
      const turn=pass ? (pass.drive*.28-pass.wind*.19)*towardStick*source.hs : 0;
      pose("Pelvis",0,turn*.34,0);
      pose("Chest", .08*load+.042*(pass?.wind??0), .16*load*towardStick*source.hs+turn, 0);
      const sweep=THREE.MathUtils.smoothstep(age,0,.17)*-.16+
        THREE.MathUtils.smoothstep(age,.14,.31)*.46-THREE.MathUtils.smoothstep(age,.31,.46)*.30;
      pose("UpperArm.R",-.12*load,.12*sweep,0);
      pose("Hand.R",0,.35*sweep,.22*sweep);

    }
    if(this.catchTime>0){
      const give=receiveGive(this.catchTime)*this.catchForce*(1-(input.strike?.drive??pass?.drive??0));
      const side=this.catchSide*source.hs;
      pose("Pelvis",.055*give,.09*side*give,-.06*side*give);
      pose("Spine",.07*give,-.05*side*give,.09*side*give);
      if(this.catchBody){
        const leg=side>0?"L":"R";
        pose("Thigh."+leg,-.21*give,0,.085*side*give);
        pose("Shin."+leg,.26*give,0,0);
      }
      pose("Chest",.09*give,.18*side*give,0);
      pose("Hand.R",0,.26*this.catchSide*give,.11*give);
      pose("Forearm.L",.18*give,0,.14*give);pose("Forearm.R",.14*give,0,.10*give);
    }
    if(this.offerBlade>.01){
      const relative=Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw;
      const lane=Math.sin(relative)*source.hs;
      pose("Spine",.065*this.offerBlade,.11*lane*this.offerBlade,0);
      pose("Chest",.045*this.offerBlade,.14*lane*this.offerBlade,0);
    }
    return {lift,vault};
  }

  private reactionPose(
    animDt: number, input: RigInput, pose: PoseOffset
  ){
    const ease=THREE.MathUtils.smoothstep;
    const st=this.currentState;
    if(st!==this.reactionState){this.reactionState=st;this.reactionAge=0;this.outsideStickYaw=undefined}
    this.reactionAge+=animDt;
    this.reactionTime=input.goalAge===undefined?0:THREE.MathUtils.clamp(this.reactionTime+animDt,input.goalAge,input.goalAge+.1);
    const reaction=input.goalAge===undefined?this.reactionAge:this.reactionTime;
    const variant=input.goalVariant??.5;
    const celebrating=st==="celebrate" || st==="hug";
    const lead=st==="celebrate";
    const selected=lead?input.goalReaction:undefined;
    const style=selected??(lead && input.goalAge!==undefined?goalStyle(input.goalVariant):"normal");
    const beat=(style==="flip" || style==="stride") && reaction<2.21?glideBeat(reaction,style):undefined;
    const gesture=selected?goalGesture(selected,reaction):undefined;
    // Old recordings only have the skating route in variant. Keep their
    // original poses. New goals use a separate reaction, shared by both cameras.
    const classic=lead && (!selected || style==="flip" || style==="stride");
    const punch=classic?ease(reaction,.31,.74)*(1-ease(reaction,1.26,2.18)):gesture?.fist??0;
    const crestTap=style==="crest" || (lead && !selected && variant<1/3) ? ease(reaction,.25,.60)*(1-ease(reaction,1.14,1.55)):0;
    const listen=style==="listen" || (lead && !selected && variant>=2/3) ? ease(reaction,.32,.72)*(1-ease(reaction,1.24,1.79)):0;
    const sweep=classic && style==="normal" && variant>=1/3 && variant<2/3 ? ease(reaction,.61,.94)*(1-ease(reaction,1.06,1.56)):0;
    const salute=classic?ease(reaction,1.13,1.59)*(1-ease(reaction,1.8,2.32)):0;
    if(this.role==="skater" && celebrating){
      const open=ease(reaction,.04,.65)*(1-ease(reaction,1.78,2.44))*(style==="nod"?.28:1);
      const pull=sweep;
      const group=st==="hug"?ease(this.reactionAge,0,.4):0;
      pose("Head",.14*crestTap-.09*salute,.24*listen,-.19*listen);
      pose("Spine",.14*sweep-.06*listen,-.16*crestTap+.13*salute,-.105*sweep);
      pose("Thigh.R",-.20*sweep,0,-.08*sweep);
      pose("Shin.R",.28*sweep,0,0);
      pose("Foot.R",-.08*sweep,0,0);
      const lean=variant<.33 ? -.11 : .12;
      this.adjustHipHeight(-.08*pull-.07*group+.036*open);
      pose("Pelvis",.035*pull,-.13*open,-.055*open);
      pose("Chest",-.08*open+.105*pull+.055*group,.125*open-.13*pull,lean*.48*open);
      pose("Neck",.065*open,.13*open,0);
      pose("Head",.075*open+.09*group,.14*open-.11*group,-lean*.34*open);
      pose("Thigh.L",-.17*pull,0,.08*group);
      pose("Shin.L",.22*pull,0,0);
      if(gesture){
        const {bank,wide,dip,shout,pull,salute,wave,fist,tuck,nod}=gesture;
        // Sit into both skates before opening the chest. Let the head
        // turn first towards the glass and return before the embrace.
        this.adjustHipHeight(-.124*dip-.052*tuck-.024*bank+.021*shout);
        pose("Pelvis",.05*dip,.105*bank-.13*salute,-.088*bank+.056*fist);
        pose("Spine",.14*dip-.126*shout-.103*salute+.108*tuck,-.18*bank+.093*shout-.13*fist,-.084*bank-.071*tuck);
        pose("Chest",.09*dip-.072*wide-.074*fist,.13*pull-.15*tuck-.10*salute,.105*wave-.067*fist);
        pose("Neck",.063*nod-.074*shout,.16*bank-.18*wave,0);
        pose("Head",.164*nod-.142*shout+.094*pull-.102*fist,.19*bank-.24*wave-.15*shout,-.082*wave);
        for(const side of ["L","R"]){
          const sink=.32*dip+.18*tuck;
          pose("Thigh."+side,-sink,0,(side==="L"?1:-1)*.067*dip);
          pose("Shin."+side,1.54*sink,0,0);
          pose("Foot."+side,-.54*sink,0,0);
        }
      }
      if(beat){
        const {knee,lean,wind,lift,catchLoad}=beat;
        this.adjustHipHeight(-.091*wind-.047*catchLoad,0,0,-1.23*knee);
        pose("Spine",lean,-.17*wind+.19*knee,.082*knee);
        pose("Chest",.52*lean,.18*lift-.11*wind,.064*knee);
        pose("Neck",-.083*lift,-.21*lift,.04*wind);
        pose("Head",-.094*lift+.094*catchLoad,-.23*lift,0);
        // Leg axes are solved in the final filtered pose, before ice contact.
      }
    }
    if(this.role==="skater" && st==="dejected"){
      const sink=ease(reaction,.25+this.offset*.38,1.48+this.offset*.4);
      const lookBack=(1-ease(reaction,.82,1.65))*ease(reaction,.03,.35);
      pose("Spine",.14*sink,0,0);
      pose("Neck",.135*sink,0,0);
      pose("Head",.19*sink,.49*lookBack*(this.offset>.5?1:-1),.065*sink);
    }
    if(this.role==="goalie" && st==="goalie-beaten"){
      const back=ease(reaction,.1,.56)*(1-ease(reaction,1.5,2.7));
      const side=this.beatenSide;
      const sprawl=this.savePose?.sprawl??0;
      pose("Spine",.56*sprawl,0,-.125*sprawl*side);
      pose("Chest",.095*back+.11*sprawl,0,0);
      // The base clip can finish a push on either edge. Turn the rib cage
      // towards the scoring side from the *current* twist, then the mask
      // can look over that shoulder without corkscrewing the neck.
      const chest=this.bones.get("Chest");
      if(chest?.parent && this.chestBindInverse && back>0){
        const aim=new THREE.Vector3(0,0,1).applyQuaternion(this.modelRotation(chest).multiply(this.chestBindInverse));
        const rotate=THREE.MathUtils.clamp(side*.39-Math.atan2(aim.x,aim.z),-.71,.71);
        const up=new THREE.Vector3(0,1,0).applyQuaternion(this.modelRotation(chest.parent).invert());
        chest.quaternion.premultiply(this.poseRotation.setFromAxisAngle(up,rotate*back));
      }
      pose("Head",.12*ease(reaction,.49,1.78),.25*side*back,0);
    }
    return {st,celebrating,beat,punch,sweep,salute,listen,gesture,reaction,crestTap,style};
  }

  private openIcePose(
    st: RigState, handling: boolean, lift: number, input: RigInput,
    source: RigSource, animDt: number,
    skateDepth: number, skateWidth: number, pose: PoseOffset, drawing: boolean,
    wrist: boolean
  ){
    const ease=THREE.MathUtils.smoothstep;
    const free=this.role==="skater" && st==="play" && this.busy<=0 && !handling && lift<.001;
    const slot=this.slotPose;
    const mayRead=free && !input.hasPuck && !input.receiving && !input.bladeAim &&
      this.impact<=0 && this.drawTime<=0 && !input.loadCheck && !input.shoulder;
    slot.advance(mayRead?input.slotRead:undefined,input,input.puckX,input.puckZ,source.yaw,source.hs,animDt);
    if(mayRead && (slot.load>.008 || slot.reach>.008)){
      // Sink onto the inside edges before the shot. Screeners open the
      // forehand, markers lead with their shoulder and keep the stick low.
      // During a full tie the contact solver already owns the hip depth.
      const loose=1-.78*this.press;
      const dip=(.037*slot.load+.044*slot.slip+.043*slot.reach)*loose;
      const expose=(slot.load-slot.block-.48*slot.post)*.13+.16*slot.slip;
      const turn=.24*slot.turn+.11*slot.sweep;
      const lead=.095*slot.block+.052*slot.seal;
      skateDepth-=dip;
      skateWidth=Math.max(skateWidth,.45*slot.load*loose);
      pose("Pelvis",.014*slot.load,-.41*turn-.54*expose,0);
      pose("Spine",.028*slot.block+.081*slot.slip+.055*slot.reach,.6*turn+.46*expose,-.064*slot.sweep);
      pose("Chest",.068*slot.reach-.026*slot.post,.86*turn+expose-lead,-.093*slot.slip-.074*slot.turn);
      pose("Neck",-.067*slot.slip-.048*slot.reach,-.39*turn,.042*slot.turn);
      pose("Head",-.034*slot.slip,-.25*turn,.025*slot.turn);
    }
    const lanePose=this.lanePosture;
    const available=free && !input.hasPuck && !input.receiving && !input.loadCheck &&
      !input.insideFight && !input.padContact && this.impact<=0 && this.drawTime<=0;
    lanePose.advance(available?input.laneRead:undefined,input,source.yaw,source.hs,animDt);
    if(available && lanePose.weight>.008){
      // A receiver opens his shoulders to the pass. On defence lower
      // the stick into the seam, with the head still tracking the carrier.
      const turn=.314*lanePose.side;
      const plant=(1-ease(source.speed,2.7,6.6))*(.030*lanePose.offer+.039*lanePose.reach);
      skateDepth-=plant;
      skateWidth=Math.max(skateWidth,5.7*plant);
      pose("Pelvis",.019*lanePose.offer,-.23*turn,0);
      pose("Spine",.079*lanePose.reach,.49*turn,0);
      pose("Chest",.04*lanePose.offer,.65*turn,-.055*lanePose.side);
      pose("Neck",-.037*lanePose.reach,-.41*turn,0);
      pose("Head",-.021*lanePose.reach,-.37*turn,0);
    }
    const gather=this.receiveLoad;
    const mayCatch=this.role==="skater" && st==="play" && !input.strike && !input.passDelivery &&
      !wrist && !input.dig && !input.brace && !input.loadCheck && !input.shoulder &&
      this.impact<=0 && !drawing && lift<.001;
    gather.advance(input.incomingPuck,input.hasPuck,mayCatch,source.yaw,source.hs,source.speed,animDt);
    if(gather.open+gather.give+gather.plant>.002){
      // Drop the inside knee first, let the shoulders absorb the pass,
      // and keep the gaze up as possession changes. Glove targets are
      // solved later from the physical shaft and contact sample.
      const plant=gather.plant, give=gather.give, side=gather.side;
      const turn=side*(.21*gather.open-.14*give);
      skateWidth=Math.max(skateWidth,.64*plant+.11*give);
      skateDepth-=.052*plant+.019*give;
      pose("Pelvis",.019*plant,-.28*turn,.042*side*plant);
      pose("Spine",.052*plant-.029*give,.51*turn,-.055*side*plant);
      pose("Chest",.058*gather.open-.082*give,.79*turn,-.075*side*give);
      pose("Neck",-.051*plant,-.52*turn,.027*side*plant);
      pose("Head",-.034*plant+.021*give,-.24*turn,0);
    }
    const assignment=this.unitPosture;
    assignment.advance(available && !input.shoulder && !input.brace,input,source.yaw,source.hs,source.speed,animDt);
    if(free && (!input.receiving||input.incomingPuck) && (assignment.edges+assignment.show+assignment.lean+Math.abs(assignment.look)>.004)){
      // The torso turns into a passing lane before the glove IK solve.
      // Ease out as the pickup, seal or contact takes over the same joints.
      const share=(1-.81*this.press)*(1-.68*Math.max(slot.load,lanePose.weight))*(1-gather.open);
      const planting=share*assignment.set;
      const glance=share*assignment.check;
      const edge=share*assignment.edges;
      const sweep=share*assignment.turn+.147*glance;
      const bend=share*(.142*assignment.lean+.172*assignment.reach+.068*assignment.brace-.063*assignment.show);
      const read=share*assignment.look+.265*glance;
      skateWidth=Math.max(skateWidth,.6*edge+.23*planting);
      skateDepth-=.052*edge+.022*planting;
      pose("Pelvis",.018*planting,-.085*glance,.057*planting*sweep);
      pose("Chest",.058*planting,-.083*planting*sweep,-.046*glance);
      pose("Neck",-.047*planting,0,.037*glance);
      pose("Pelvis",.011*edge,-.29*sweep,.043*sweep);
      pose("Spine",.41*bend,.43*sweep,-.06*sweep);
      pose("Chest",.59*bend,.71*sweep,-.25*sweep);
      pose("Neck",-.51*bend,.58*read,.1*sweep);
      pose("Head",-.34*bend+.049*assignment.reach,.42*read,.084*sweep);
    }
    const angle=(input.challengeBearing??source.yaw)-source.yaw;
    const close=1-ease(input.challengeGap??8,.95,4.4);
    const facing=ease(Math.cos(angle),-.35,.65);
    this.challengeWeight=THREE.MathUtils.damp(this.challengeWeight,free ? close*facing : 0,8,animDt);
    this.challengeSide=THREE.MathUtils.damp(this.challengeSide,Math.sin(angle)*source.hs,9,animDt);
    if(free && this.challengeWeight>.008){
      const w=this.challengeWeight*(input.padContact?.23:1), side=this.challengeSide;
      this.adjustHipHeight(-.095*w);
      pose("Spine",.13*w,.17*side*w,0);
      pose("Chest",-.04*w,.22*side*w,-.14*side*w);
      pose("Head",-.18*w,.11*side*w,0);
      pose("UpperArm.R",-.27*w,.18*side*w,0);
      pose("Forearm.R",-.16*w,0,.11*side*w);
      pose("Thigh.L",-.12*w,0,.13*w);
      pose("Thigh.R",-.12*w,0,-.13*w);
    }
    if(this.role==="skater" && st==="play"){
      this.stickCycle+=animDt*(5.2+Math.min(3,source.speed*.36));
      this.stickStroke=THREE.MathUtils.damp(this.stickStroke,input.stroke??Math.sin(this.stickCycle+this.offset*6),18,animDt);
    }
    if(free && input.hasPuck){
      const sweep=this.stickStroke;
      pose("Chest",.045,-.13*sweep,.055*sweep);
      pose("UpperArm.R",-.06,.16*sweep,.10*sweep);
      pose("Hand.R",.04,.18*sweep,-.08*sweep);
    }
    // Both participants read the same radial closing speed. Brake into a wide
    // stance before the bump, then let the contact clip take the upper body.
    if(this.role==="skater" && st==="play" && !drawing && lift<.001){
      let opponent:{x:number;z:number}|undefined=input.padContact;
      // The approach and release outlast a single simulation cue. Follow
      // the actual nearest skater through those frames, including a screen.
      if(!opponent){
        let nearest=2.8*2.8;
        for(const other of input.stickObstacles??[]){
          if(other.goalie)continue;
          const d=(other.x-input.x)**2+(other.z-input.z)**2;
          if(d<nearest){nearest=d;opponent=other}
        }
      }
      const local=opponent ? this.visual!.worldToLocal(new THREE.Vector3(opponent.x,.8,opponent.z)) : undefined;
      const gap=opponent?Math.hypot(opponent.x-input.x,opponent.z-input.z):0;
      const closing=Math.abs((input.pressure??6)-gap)<.17?input.closing??0:0;
      const freedom=wrist || this.shotTime>0 || this.passTime>0 ? 0 :
        input.hasPuck || input.receiving || input.expectingPass ? .27:1;
      this.elbowRoom.prepare(input.stickObstacles,input.x,input.z,this.visual!);
      this.guard.advance(local?.x??0,local?.z??0,source.hs,freedom,animDt,closing);
      const turn=this.guard.turn;
      if(Math.abs(turn)>.001){
        // Let the hips lead the approach and turn the shoulder line
        // clear of the arms. The helmet stays directed towards the play.
        pose("Pelvis",0,.26*turn,0);
        pose("Spine",0,.32*turn,0);
        pose("Chest",0,.42*turn,0);
        pose("Neck",0,-.31*turn,0);
        pose("Head",0,-.22*turn,0);
      }
    }else this.guard.reset();
    const closing=input.closing??0;
    const anticipate=free && !input.loadCheck && !input.insideFight && this.impact<=0 ? ease(closing,.85,4.7)*
      (1-ease((input.pressure??8)-Math.min(1.25,closing*.21),.84,1.65)) : 0;
    this.brace=THREE.MathUtils.damp(this.brace,anticipate,anticipate>this.brace?17:8,animDt);
    if(this.brace>.008 && this.role==="skater" && st==="play" && !wrist){
      const offset=Math.sin((input.pressureBearing??source.yaw)-source.yaw)*source.hs;
      this.leadShoulder=THREE.MathUtils.damp(this.leadShoulder,THREE.MathUtils.clamp(offset*2.7,-1,1),13,animDt);
      const load=this.brace*(input.hasPuck?1:.78), turn=this.leadShoulder*load;
      this.adjustHipHeight(-.067*load);
      pose("Thigh.L",-.125*load,0,.088*load);
      pose("Thigh.R",-.125*load,0,-.088*load);
      pose("Shin.L",.16*load,0,0);pose("Shin.R",.16*load,0,0);
      if(this.impact<=0){
        pose("Pelvis",.03*load,.115*turn,-.055*turn);
        pose("Chest",.095*load,-.26*turn,-.13*turn);
        pose("Head",-.105*load,.15*turn,.08*turn);
        pose("UpperArm.L",.08*load,0,-.09*load);
        pose("UpperArm.R",.08*load,0,.09*load);
      }
    }
    if(this.role==="skater"){
      const pair=input.shoulder;
      const weight=pair && st==="play" && !wrist && this.impact<=0 && !input.insideFight?pair.strength:0;
      const lateral=pair?Math.sin(pair.angle-source.yaw)*source.hs:0;
      const follow=weight>this.engagement?17:7;
      this.engagement=THREE.MathUtils.damp(this.engagement,weight,follow,animDt);
      this.sideLoad=THREE.MathUtils.damp(this.sideLoad,lateral*weight,follow,animDt);
      this.protect=THREE.MathUtils.damp(this.protect,pair?.carrier?1:0,10,animDt);
      if(this.engagement>.008 && st==="play"){
        const shift=this.sideLoad,base=this.engagement;
        const support=shift>0?"L":"R";
        this.adjustHipHeight(-.056*base,0,0,.26*shift);
        pose("Thigh."+support,-.105*base,0,.105*shift);
        pose("Shin."+support,.17*base,0,0);
        pose("Foot."+support,-.07*base,.116*shift,-.088*shift);
        pose("Pelvis",.045*base,.17*shift,0);
        pose("Chest",.038*base,shift*(.08-.32*this.protect),-.145*shift);
        pose("Neck",-.05*base,-.12*shift,.091*shift);
      }
    }
    const crowding=1-THREE.MathUtils.smoothstep(input.pressure??4,.85,2.5);
    const shield=input.hasPuck && st==="play" && input.pressureBearing!==undefined
      ? -Math.sin(input.pressureBearing-source.yaw)*crowding*(input.nearBoards?1:.64) : 0;
    this.shieldLean=THREE.MathUtils.damp(this.shieldLean,shield,9,animDt);
    if(Math.abs(this.shieldLean)>.008 && this.role==="skater" && this.busy<=0){
      pose("Pelvis",0,.08*this.shieldLean,.07*this.shieldLean);
      pose("Chest",.085*Math.abs(this.shieldLean),-.17*this.shieldLean,-.12*this.shieldLean);
      pose("Head",-.055*Math.abs(this.shieldLean),.12*this.shieldLean,.045*this.shieldLean);
    }
    if(this.role==="skater"){
      const close=1-ease(input.pressure??3,.85,1.65);
      const engaged=free && !input.insideFight && !input.loadCheck && !input.shoulder && (input.creaseDuel || input.nearBoards);
      this.tieWeight=THREE.MathUtils.damp(this.tieWeight,engaged ? close : 0,9,animDt);
      this.tieSide=THREE.MathUtils.damp(this.tieSide,Math.sin((input.pressureBearing??source.yaw)-source.yaw)*source.hs,8,animDt);
      if(this.tieWeight>.015 && free){
        const w=this.tieWeight,side=this.tieSide;
        // Widen the base, lead with the near shoulder, then free the lower hand.
        const shift=w*(.78+.22*Math.cos(this.motionTime*5+this.offset));
        const protect=input.hasPuck ? 1 : -1;
        this.adjustHipHeight(-.067*w,0,0,side*.43*w,0,.075*w,w);
        pose("Pelvis",.06*w,.18*side*protect*w,-.08*side*w);
        pose("Spine",.07*w,-.11*side*protect*w,0);
        pose("Thigh.L",-.17*w,0,.14*w);
        pose("Thigh.R",-.17*w,0,-.14*w);
        pose("Shin.L",.19*w,0,0);pose("Shin.R",.19*w,0,0);
        const outsideHip=input.hasPuck ? .17 : -.09;
        pose("Pelvis",0,outsideHip*side*w,-.08*side*protect*w);
        pose("Chest",(input.hasPuck?.19:.09)*w,(input.hasPuck?-.25:.28)*side*shift,.21*side*w);
        pose("Shin."+(side>0?"R":"L"),(input.hasPuck?.25:.12)*w,0,0);
        pose("UpperArm."+ (side>0?"L":"R"),-.24*shift,.14*side*w,.16*side*w);
        pose("Head",-.14*w,-.13*side*w,-.12*side*w);
      }
    }
    return {assignment,slot,lanePose,free,skateDepth,skateWidth};
  }

  private balanceAndTrack(
    animDt: number, source: RigSource,
    st: RigState, drawing: boolean, lift: number, input: RigInput,
    wrist: boolean, pose: PoseOffset
  ){
    const ease=THREE.MathUtils.smoothstep;
    const pads=this.padResponse;
    pads.advance(animDt,source.yaw,source.hs,this.role==="skater" && st==="play" && !drawing && !lift);
    const bodySpring=this.balanceMotion;
    if(this.role==="skater" && st==="play" && !drawing && !lift){
      const reaction=this.impact>0;
      const weight=reaction?this.hitPad:Math.max(this.press,this.padCrush,.64*this.digSet);
      const side=reaction?this.impactAcross:this.hipSide;
      bodySpring.advance(animDt,input.vx,input.vz,source.yaw,source.hs,weight,side);
      const {roll,nod,turnLead,rollLag,nodLag,brace}=bodySpring;
      // The hit clip owns the rigid pad-to-pad interval. Blend the
      // independent rebound in once the contact impulse has peaked.
      const keep=reaction?.14+.86*ease(this.contactDuration-this.impact,.14,.32):
        wrist||input.passDelivery?.39:1;
      const turn=turnLead*keep;
      // The checking and receiving shoulders have opposite roles.
      const plant=(this.absorbingHit&&reaction||!reaction&&!input.insideFight?.box)?1:-1;
      const drive=turn*plant;
      // The shoulder yields first, then the hip and helmet follow at
      // different rates. Keep the glove targets in world space for shots.
      if(pads.sink>.002 || Math.abs(pads.lag)>.003){
        const away=pads.roll*keep,fold=pads.fold*keep;
        pose("Pelvis",.027*pads.sink,.045*away,-.034*away);
        pose("Spine",.037*pads.sink-.055*fold,-.082*away,.077*away);
        pose("Chest",-.066*fold-.018*pads.sink,.146*away,.092*away);
        pose("Neck",.081*fold-.033*pads.sink,-.094*away,-.076*pads.lag);
        pose("Head",.012*fold,-.035*away,-.067*pads.lag);
      }
      pose("Pelvis",-.17*nod*keep,.24*drive,.32*roll*keep);
      pose("Spine",.46*nod*keep,.17*turn-.19*drive,.32*roll*keep);
      pose("Chest",(.76*nod+.055*brace)*keep,-.52*drive-.15*turn,(.70*roll-.071*side*brace)*keep);
      pose("Neck",(-.51*nodLag-.035*brace)*keep,.17*drive,-.53*rollLag*keep);
      pose("Head",(-.49*nodLag+.25*(nod-nodLag))*keep,.28*drive,(-.56*rollLag+.27*(roll-rollLag))*keep);
    }else bodySpring.reset();
    const announcing=st==="official-holding" || st==="official-roughing";
    this.announceTime=announcing?Math.min(.6,this.announceTime+animDt):0;
    if(this.role==="official" && st==="play"){
      this.refRetreat=THREE.MathUtils.damp(this.refRetreat,input.leavingDot?1:0,7,animDt);
      const bearing=Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw;
      pose("Head",-.04,.52*Math.sin(bearing),0);
      // Present a narrow shoulder when slipping past a skater. Counter
      // rotate the neck so the official can keep following the puck.
      const slip=input.evade??0, brace=Math.abs(slip);
      pose("Chest",.07+.13*this.refRetreat+.063*brace,.18*Math.sin(bearing)-.32*slip,-.096*slip);
      pose("Neck",-.054*brace,.18*slip,0);
      if(brace>.001){
        pose("Thigh.L",-.23*brace,0,.196*Math.max(slip,0));
        pose("Thigh.R",-.23*brace,0,.196*Math.min(slip,0));
        pose("Shin.L",.38*brace,0,0);
        pose("Shin.R",.38*brace,0,0);
        pose("UpperArm."+(slip>0?"L":"R"),.25*brace,0,0);
      }
      if(this.refRetreat>.01){
        const push=this.refRetreat*Math.sin(this.motionTime*8.5);
        pose("Thigh.L",-.13*push,0,.13*this.refRetreat);
        pose("Thigh.R",.13*push,0,-.13*this.refRetreat);
        pose("UpperArm.R",.26*this.refRetreat,0,0);
      }
    }
    return {announcing,pads,bodySpring};
  }

  private blendSupport(
    st: RigState, pose: PoseOffset, animDt: number, celebrating: boolean,
    drawing: boolean, input: RigInput, lift: number, handling: boolean,
    wrist: boolean, source: RigSource,
    skateDepth: number, pads: PadResponse, edgeWeight: number,
    brace: RigInput['brace'], skateWidth: number, beat: ReturnType<typeof glideBeat> | undefined
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="goalie" && st==="play" && this.setWeight>.005){
      const w=this.setWeight*(1-this.butterflyWeight);
      pose("Chest",.048*w,0,0);
      pose("Head",-.054*w,0,0);
    }
    this.updateOverlay(animDt);
    // Clearance for authored clips as well as procedural grip corrections.
    if((this.role==="goalie" || this.role==="skater") && (st==="play" || celebrating || st==="goalie-hold" || st==="faceoff-ready"))
      this.fitSpine(this.role==="goalie",celebrating,this.press);
    if ((this.role==="skater" || this.role==="goalie") && (st==="play" || drawing || this.busy>0)) {
      const chest=this.bones.get("Chest");
      if(chest){
        const center=this.visual!.worldToLocal(chest.getWorldPosition(new THREE.Vector3()));
        for(const side of ["L","R"] as const){
          const hand=this.bones.get("Hand."+side);
          if(!hand)continue;
          const glove=this.visual!.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
          const dy=(glove.y-center.y)/.30,dx=(glove.x-center.x)/.22;
          const front=Math.sqrt(Math.max(0,1-dy*dy-dx*dx))*.18;
          if(front>.025 && glove.z>center.z-.10 && glove.z<center.z+front){
            glove.z=center.z+front;
            this.reachArm(side,glove,new THREE.Vector3(center.x+(side==="L"?.34:-.34),glove.y-.09,center.z+.11));
          }
        }
      }
    }
    const meet=input.coverMotion;
    if(meet && this.role==="skater" && st==="play" && lift<.001){
      // Drop the eyes to the pads, absorb the stop through the inside
      // shoulder, then straighten. Hands are solved on the shaft below.
      const lean=meet.guard?-1:1;
      const side=meet.edge*Math.sign(input.x);
      pose("Spine",.067*lean*meet.scan,.095*side*meet.contact,.052*side*meet.scan);
      pose("Chest",.062*lean*meet.scan,.11*side*meet.contact,-.064*side*meet.contact);
      pose("Head",(meet.guard?.055:.185)*meet.scan,-.095*side*meet.contact,0);
      pose("Pelvis",0,-.076*side*meet.scan,.054*side*meet.contact);
    }
    // Close the visible gap between pads in the displayed pose. The two
    // shoulders form a capsule. A shared mid-plane stops the correction
    // at contact; replant the blades before resolving the stick and arms.
    if(this.role==="skater" && st==="play" && lift<.001){
      const pair=input.padContact;
      let tx=0,tz=0;
      const contest=input.insideFight;
      const transfer=this.guard.transfer(contest && pair && this.impact<=0?
        (contest.drive-contest.counter)*(pair.checking?1:-1):0,animDt);
      if(pair){
        const dx=pair.x-input.x, dz=pair.z-input.z, dist=Math.hypot(dx,dz);
        if(dist>.12 && dist<1.27){
          const nx=dx/dist,nz=dz/dist;
          let reach=-Infinity;
          // Include the outer shell of the shoulder pads in the contact
          // plane before solving the arms. Otherwise the elbows overlap.
          // Allow the padding to compress on impact before the rebound.
          // Using the uncompressed shell here left daylight between the
          // upper arms even at maximum load, especially at the glass.
          const shoulderRadius=.159-.009*(this.impact>0?Math.min(1,pair.load):0);
          for(const name of ["UpperArm.L","UpperArm.R","Chest"]){
            const joint=this.bones.get(name);
            if(!joint)continue;
            const p=joint.getWorldPosition(new THREE.Vector3());
            reach=Math.max(reach,(p.x-input.x)*nx+(p.z-input.z)*nz+(name==="Chest"?.197:shoulderRadius));
          }
          const striking=this.impact>0 && !this.pinned;
          // Both players solve to the same moving contact plane. During
          // a return shove the forward can take the pad back off the post.
          const impulse=striking?this.hitPad:.77*transfer;
          const amount=padShift(dist,reach,pair.checking,pair.load,striking,impulse);
          tx=nx*amount;tz=nz*amount;
        }
      }
      const compress=pair?(this.impact>0?48:26):11;
      this.padShift.x=THREE.MathUtils.damp(this.padShift.x,tx,compress,animDt);
      this.padShift.y=THREE.MathUtils.damp(this.padShift.y,tz,compress,animDt);
      const shift=this.padShift.length();
      if(shift>.002)this.adjustHipHeight(-.19*shift,0,0,0,0,0,0,this.padShift);
      // Solve against the rounded wall in the displayed pose. Move the
      // pelvis over planted feet, using the outermost pad or helmet as
      // the stop. A head can limit the movement but never leads the pin.
      const wall=boardEdge(input.x,input.z);
      let move=0,limit=.17;
      if(wall.distance<1.04){
        let pad=Infinity;
        for(const [name,radius] of [["UpperArm.L",.144],["UpperArm.R",.144],["Chest",.191],["Head",.151]] as const){
          const bone=this.bones.get(name);
          if(!bone)continue;
          const p=bone.getWorldPosition(new THREE.Vector3());
          const clearance=boardEdge(p.x,p.z).distance-radius;
          if(name!=="Head")pad=Math.min(pad,clearance);
          limit=Math.min(limit,clearance-.012);
        }
        if(contest?.zone==="boards"&&!contest.box)
          move=Math.min(.15,pad)*this.boardWeight*(1-.57*(contest.exitLoad??0));
      }
      const delta=this.wallReach;
      delta.x=THREE.MathUtils.damp(delta.x,wall.nx*move,19,animDt);
      delta.y=THREE.MathUtils.damp(delta.y,wall.nz*move,19,animDt);
      const over=Math.max(0,wall.nx*delta.x+wall.nz*delta.y-limit);
      if(over>0)delta.set(delta.x-over*wall.nx,delta.y-over*wall.nz).clampLength(0,.19);
      if(delta.lengthSq()>.000004)this.adjustHipHeight(0,0,0,0,0,0,0,delta);
    }else this.padShift.set(0,0);
    // Filter clip and procedural rotations before planting skates and solving
    // the two-hand grip. The equipment then follows the displayed pose exactly.
    const smoothing=1-Math.exp(-animDt*(this.role==="goalie"?(this.busy>0?29:19):handling?25:this.impact>0?24:16));
    const rapid=handling||this.impact>0||drawing||this.role==="goalie"&&this.busy>0;
    const mode=this.impact>0?"impact":input.strike?"strike":wrist?"shot":this.passTime>0?"pass":this.catchTime>0?"trap":
      this.press>.08?"duel":this.digSet>.08?"dig":this.active?.getClip().name??(input.hasPuck?"carry":source.stopping?"brake":"free");
    this.handoff.begin(this.currentState+"-"+mode,animDt);
    for(const joint of this.filteredJoints){
      const previous=this.displayedPose.get(joint);
      if(!previous)this.displayedPose.set(joint,joint.quaternion.clone());
      else{
        this.saveRotation(joint);
        this.handoff.filter(joint,previous,smoothing,animDt,rapid);
        joint.quaternion.copy(previous);
      }
    }
    // Work in the final, filtered pose. Even a small late hip rotation
    // sweeps a toe several centimetres on a long extension.
    if(this.role==="skater" && st==="play" && lift<.001 && !drawing && (this.busy<=0 || wrist)){
      this.runningDrop=Math.min(.156,Math.max(0,-skateDepth))*ease(source.speed,1.9,4.4);
      this.adjustHipHeight(skateDepth-.042*pads.sink,0,edgeWeight*(1-(brace?.weight??0)),0,0,0,skateWidth,
        undefined,undefined,undefined,undefined,brace);
    }else this.runningDrop=0;
    if(beat&&this.role==="skater")this.goalEdge(beat);
    // Let the socket travel with the scapula before solving the two arms.
    // Rise and protraction share a chest-local frame with the pad and neck.
    // The animation rig has no dedicated clavicle track.
  }

  private groundRunners(
    st: RigState, celebrating: boolean, punch: number, sweep: number,
    salute: number, listen: number, gesture: ReturnType<typeof goalGesture> | undefined,
    beat: ReturnType<typeof glideBeat> | undefined, wrist: boolean,
    age: number, pads: PadResponse, animDt: number, lift: number,
    drawing: boolean, assignment: UnitPosture, source: RigSource,
    handling: boolean, input: RigInput, vault: number, dt: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="skater"||this.role==="goalie"){
      for(const [side,i,sign] of [["L",0,1],["R",1,-1]] as const){
        const bone=this.bones.get("UpperArm."+side);
        if(!bone?.parent)continue;
        if(!this.scapulaRest.has(bone))this.scapulaRest.set(bone,bone.position.clone());
        const greeting=st==="hug"?ease(this.reactionAge,.04,.45):0;
        const high=i===0&&celebrating ? Math.max(.83*punch*(1-.78*sweep),salute,listen*.53,.52*greeting,
          .62*(gesture?.wide??0),.81*(gesture?.wave??0),.6*(gesture?.shout??0)) :
          i===1 && beat?.flip ? .92*beat.lift:i===1 && gesture ? .58*(gesture.salute+gesture.wide)+.31*gesture.shout:0;
        const reach=wrist ? ease(age,.18,.38)*(1-ease(age,.46,.74)) : 0;
        const near=Math.max(0,sign*this.hipSide);
        const crowd=Math.max(0,sign*pads.roll);
        const contact=sign===this.impactSide?this.hitPad:0;
        const press=Math.min(1.35,near*(.48*this.press+.63*this.shove+.42*this.padCrush)+contact*.71+.55*crowd);
        const shrug=Math.min(1,high+.32*reach+.54*press+.16*this.shoulderCompression[i]+.44*contact);
        const rise=this.shoulderRise[i]=THREE.MathUtils.damp(this.shoulderRise[i],shrug,shrug>this.shoulderRise[i]?17:9,animDt);
        // Retain a padded shoulder line in the neutral stance. The lower
        // hand reaches around the ribcage while the upper shoulder opens.
        // On a hit the near joint rotates in rather than disappearing.
        const playing=st==="play" && !lift && !drawing;
        const wrapped=playing && this.role==="skater"?1-this.freeArm:0;
        const yieldPad=near*this.padCrush+(this.absorbingHit?contact:0)+crowd*.67;
        const motion=new THREE.Vector3(sign*(.009*press-.021*rise-.011*yieldPad),
          .052*rise-.011*press-.014*yieldPad,.033*rise+.034*press+.012*reach-.034*yieldPad);
        // The planted faceoff stance uses its own narrow shoulder line.
        const suit=this.role==="goalie"?.012:playing?.007:0;
        motion.x+=sign*(suit*(1-.65*rise)-.01*crowd);
        motion.y+=.53*suit*(1-rise)+.009*crowd;
        // The leading scapula glides forward around the rib cage while
        // the trailing clavicle opens. Keep elevation separate from reach.
        const open=wrapped*assignment.turn*sign;
        const stride=wrapped*this.edgeLean*sign*(1-.78*this.press);
        motion.y+=.008*open+.009*stride+.012*rise*(1-rise);
        motion.z+=wrapped*(i===0?.029:.007)-.016*pads.fold+.038*open-.013*stride;
        motion.x-=sign*(.01*wrapped+.011*Math.abs(open))*(1-rise);
        if(playing && this.role==="skater"){
          const brace=Math.max(0,sign*this.wallTurn);
          motion.x-=sign*.023*brace;
          motion.y+=.018*brace-.011*this.wallBrace;
          motion.z+=.029*brace-.018*this.wallBrace;
        }
        bone.position.add(motion.applyQuaternion(this.modelRotation(bone.parent).invert()));
      }
    }
    if(this.role==="skater" && (st==="play" || celebrating || st==="dejected" || st==="faceoff-ready" || st==="faceoff-stance") && lift<.001 && this.runners.length){
      let lowest=Infinity;
      for(const runner of this.runners){
        runner.bone.updateWorldMatrix(true,false);
        lowest=Math.min(lowest,lowestContact(runner.points,runner.bone.matrixWorld));
      }
      const braceFoot=this.bodyContact && this.bodyContact.set>.045;
      if(st==="play" && (braceFoot || this.stroke.weight<.99 && source.speed>1.3 && !source.stopping && !handling && this.busy<=0) && animDt>0 && animDt<.12){
        for(const runner of this.runners)this.settleEdge(runner,lowest,animDt);
        lowest=Infinity;
        for(const runner of this.runners)lowest=Math.min(lowest,lowestContact(runner.points,runner.bone.matrixWorld));
      }else this.supportingEdge.clear();
      if(Number.isFinite(lowest))this.visual!.position.y+=.002+(input.railStep??0)-lowest;
    }else if(this.supportingEdge.size)this.supportingEdge.clear();
  }

  private drawAndChange(
    st: RigState, drawing: boolean, lift: number, vault: number, input: RigInput,
    source: RigSource, wrist: boolean,
    age: number, animDt: number, dt: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="skater" && (st==="faceoff-stance" || st==="faceoff-ready" || drawing ||
      st==="play" && (lift<.001 || vault>.67))){
      // The draw cue describes the initial sweep. The other centre
      // can recover the puck before that 440 ms animation ends.
      const liveDraw=drawing && liveDrawGrip(input,this.drawWinner);
      const faceoff=st==="faceoff-stance" || (drawing && !liveDraw);
      const target=drawing ? this.drawDot.clone() : new THREE.Vector3(input.puckX,.026,input.puckZ);
      if(!faceoff && input.bladeAim)target.set(input.bladeAim.x,.026,input.bladeAim.z);
      target.y=.026;
      if(faceoff){
        const yaw=drawing?this.drawYaw:source.yaw;
        const d=drawStance(drawing?.44-this.drawTime:-(input.drawIn??.3),this.offset,this.drawWinner);
        // Keep the entire blade on the centre's own side of the dot.
        // Pull through the puck only once the official has released it.
        const side=source.hs*(-.112+.015*d.wrist+.25*d.torque);
        const back=.304+.039*d.tap-.049*d.wrist+.17*d.torque;
        target.x+=side*Math.cos(yaw)-back*Math.sin(yaw);
        target.z-=side*Math.sin(yaw)+back*Math.cos(yaw);
      }
      const shotLift=wrist ? .30*ease(age,WRIST_RELEASE,.68)*(1-ease(age,.68,WRIST_END)) :
        this.shotTime>0 ? .28*Math.sin(Math.PI*(1-this.shotTime/this.shotLength)) : 0;
      if(drawing && !liveDraw)target.z-=.16*Math.sin(Math.PI*this.drawTime/.44)*Math.cos(this.drawYaw);
      // After a hit the nearest stick often reaches for a newly loose
      // puck. Retain the clearance angle until the player actually wins
      // it. Dropping the whole avoidance offset here made the blade jump.
      this.stickRank=input.hasPuck || liveDraw || input.wristContact || input.strike ||
        input.passDelivery || (input.receiving && !input.dig && input.expectingPass) || input.shooting ? 3 :
        input.expectingPass || input.receiving || input.dig || drawing && this.drawWinner ? 2 : 0;
      if(st==="play" && !drawing && !lift)this.turnIntoGrip(input,animDt);
      else this.carryTurn=0;
      this.playingGrip(target,faceoff,input.hasPuck || !!input.expectingPass,shotLift,input,dt);
    }else {
      this.previousTop=undefined;
      this.bladeApproach.reset();this.lastEnd=undefined;this.carryReach=0;
      this.lastButt=undefined;this.gatherHandle=0;this.carryInset=0;
      this.releaseRay=undefined;this.pickupBlend=0;
      this.seatedSpan=undefined;
      this.lastSlide=0;
      this.freeArm=this.openStrideTime=0;
      this.handExchange.reset();this.carryTurn=0;
    }
    if(this.role==="skater" && lift>.001 && this.shaftRest && this.palmRest){
      this.crossRail(input,vault,source.hs);
      // Stick in one hand while the other posts on the rail. Bring
      // the heel over the boards ahead of the lead foot and return
      // the lower hand to its socket before landing.
      const glove=this.bones.get("Hand.R"),slide=this.bones.get("StickSlide");
      if(glove?.parent && slide){
        const open=1-ease(vault,.78,.997);
        const grip=this.visual!.worldToLocal(glove.getWorldPosition(new THREE.Vector3()));
        const station=this.visual!.worldToLocal(new THREE.Vector3(input.x-.39*source.hs,1.48+.08*Math.sin(vault*Math.PI),input.z+.4));
        this.reachArm("R",grip.lerp(station,open),new THREE.Vector3(-.54,1.21,.06));
        const aim=this.visual!.worldToLocal(new THREE.Vector3(input.x-.48*source.hs,1.43,-12.04));
        aim.sub(this.visual!.worldToLocal(glove.getWorldPosition(new THREE.Vector3()))).normalize();
        // A shortest rotation from the bench to the ice can take the
        // blade straight through the ice. Sweep in azimuth, keeping
        // elevation independent, and retain the wrist roll on the way.
        const rest=this.shaftRest.clone().normalize();
        const shaft=rest.clone().applyQuaternion(this.palmRest.clone().invert());
        const from=shaft.clone().applyQuaternion(this.modelRotation(glove));
        const turnAngle=Math.atan2(aim.x*from.z-aim.z*from.x,aim.x*from.x+aim.z*from.z);
        const bearing=Math.atan2(from.x,from.z)+turnAngle*open;
        const height=Math.min(1,THREE.MathUtils.lerp(from.y,aim.y,open)+.16*Math.sin(open*Math.PI));
        const horizontal=Math.sqrt(Math.max(0,1-height*height));
        const direction=new THREE.Vector3(horizontal*Math.sin(bearing),height,horizontal*Math.cos(bearing));
        const pivot=new THREE.Quaternion().setFromUnitVectors(rest,aim);
        const turn=this.modelRotation(glove).slerp(pivot.multiply(this.palmRest),open);
        turn.premultiply(new THREE.Quaternion().setFromUnitVectors(shaft.applyQuaternion(turn),direction));
        this.saveRotation(glove);
        glove.quaternion.copy(this.modelRotation(glove.parent).invert().multiply(turn));
        slide.position.multiplyScalar(1-open);
      }
    }
  }

  private plantPads(
    st: RigState, animDt: number, lift: number
  ){
    if(this.role==="goalie"){
      if(this.savePose && (st==="play" || st==="goalie-hold" || st==="goalie-beaten" || st==="faceoff-ready" || st==="faceoff-stance")){
        this.butterflyWeight=this.savePose.drop+.81*Math.abs(this.nearPost)*(1-this.savePose.drop)*(1-this.savePose.load);
        this.sealPads(this.savePose);
        this.seatAtPost(animDt);
      }
      if((st==="play" || st==="goalie-hold" || st==="goalie-beaten" || st==="faceoff-ready" || st==="faceoff-stance") && lift<.001 && this.runners.length){
        let floor=Infinity;
        for(const support of this.runners){
          support.bone.updateWorldMatrix(true,false);
          floor=Math.min(floor,lowestContact(support.points,support.bone.matrixWorld));
        }
        for(const pad of this.legPads){
          pad.bone.updateWorldMatrix(true,false);
          floor=Math.min(floor,lowestContact(pad.points,pad.bone.matrixWorld));
        }
        if(Number.isFinite(floor))this.visual!.position.y+=.002-floor;
      }
      if(this.catcher?.mesh.morphTargetInfluences){
        const {mesh,index,curve}=this.catcher;
        const high=this.saveHeight>=.35;
        const hold=this.catchClosed && (this.coverAge<.62 || st==="goalie-hold");
        const w=mesh.morphTargetInfluences!;
        // Clamp the web around a high catch. For a low smother the heel
        // must stay open until the palm is over the puck on the ice.
        const close=high?THREE.MathUtils.smoothstep(this.coverAge,.006,.136):
          .39*THREE.MathUtils.smoothstep(this.coverAge,.145,.29);
        const fraction=hold?Math.max(close,w[index]*Math.exp(-24*animDt)):w[index]*Math.exp(-10*animDt);
        w[index]=fraction<.0005?0:fraction;
        if(curve!==undefined)w[curve]=4*w[index]*(1-w[index]);
      }
    }
    if(this.savePose && (st==="play" || st==="faceoff-ready" || st==="goalie-hold" || st==="goalie-beaten"))
      this.presentGloves(this.savePose);
  }

  private facePlay(
    st: RigState, drawing: boolean, wrist: boolean, gazeBearing: number,
    input: RigInput, source: RigSource,
    eyeBearing: number, slot: CreasePose, animDt: number, pose: PoseOffset,
    attending: boolean, gazeX: number, gazeZ: number, braceFace: number,
    effort: number, joy: number, bodySpring: TorsoBalance,
    assignment: UnitPosture, lanePose: LanePosture
  ){
    const ease=THREE.MathUtils.smoothstep;
    if (this.role === "skater" && st === "play" && !drawing && (this.busy <= 0 || wrist)) {
      const look = gazeBearing-this.root.rotation.y;
      const angle=Math.atan2(Math.sin(look),Math.cos(look));
      // Check for a passing option with a glance, then look back up ice.
      // Keep tracking the actual receiver throughout the delivery. Avoid
      // turning a carrier's head through both shoulders for a trailing lane.
      const scan=input.hasPuck && !wrist && !input.passDelivery && !input.insideFight;
      const path=Math.atan2(input.vx,input.vz)-this.root.rotation.y;
      const ahead=Math.sin(path)*.59*ease(source.speed,1.3,5.2);
      // Eyes acquire a lane first. Break fixation as the puck passes
      // underneath the body, or a passing option falls behind the play.
      const cycle=this.motionTime*(3.25+.49*this.offset)+this.offset*7.4;
      const glance=ease(Math.cos(cycle),-.51,.74);
      const lane=input.lookX===undefined?0:1-ease(Math.abs(angle),1.48,2.54);
      const share=(.12+.69*glance)*lane;
      if(scan)eyeBearing=this.root.rotation.y+
        THREE.MathUtils.lerp(ahead,angle,lane*(.08+.91*ease(Math.cos(cycle+.30),-.51,.74)));
      let turn=source.hs*(scan?THREE.MathUtils.lerp(ahead,angle,share):angle);
      const chest=this.bones.get("Chest");
      if(chest && this.chestBindInverse && (input.hasPuck || wrist || this.offerBlade>.1 || this.press>.06 || slot.load>.03)){
        const forward=new THREE.Vector3(0,0,1).applyQuaternion(this.modelRotation(chest).multiply(this.chestBindInverse));
        turn-=Math.atan2(forward.x,forward.z);
      }
      // Keep the jaw out of the raised pad. The eyes pick up residual
      // yaw while the upper spine clears the near shoulder.
      const compress=Math.min(1,this.wallBrace+.67*this.press+.5*this.padResponse.sink);
      const arc=.96-.29*compress;
      const dip=input.lookX===undefined && !input.hasPuck ? 1-ease(Math.hypot(input.puckX-input.x,input.puckZ-input.z),.65,3.8) : 0;
      this.gazeTurn=this.sightline.advance(turn,arc,scan,dip,animDt);
      const down=this.sightline.dip;
      const bank=THREE.MathUtils.clamp(this.sightline.rate*.009,-.047,.047);
      pose("Neck", .035*this.glide+.065*down, this.gazeTurn*.38, -.41*bank);
      pose("Head", .065*this.glide+.10*down, this.gazeTurn*.62, -.028*this.gazeTurn+.65*bank);
      // Stabilise the sightline against trunk pitch. Use the actual face
      // direction, so a player looking across his shoulder still tracks low.
      const head=this.bones.get("Head"),neck=this.bones.get("Neck");
      if(head?.parent && neck?.parent && this.gazeBind){
        const face=this.gazeBind.clone().applyQuaternion(this.modelRotation(head));
        const right=new THREE.Vector3(face.z,0,-face.x).normalize();
        const pitch=Math.asin(THREE.MathUtils.clamp(face.y,-1,1));
        const tuck=ease(Math.abs(this.gazeTurn),.29,.82);
        const goal=-.078-.20*down-(input.hasPuck?.038:0)+.105*compress+.068*tuck;
        const fix=THREE.MathUtils.clamp((pitch-goal)*.9,-.35,.41)*(1-.31*this.edgeSet);
        for(const joint of [neck,head]){
          this.saveRotation(joint);
          const axis=right.clone().applyQuaternion(this.modelRotation(joint.parent!).invert());
          joint.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,fix*(joint===neck?.39:.61)));
        }
      }
    }
    if(this.head){
      // Resolve the eyes after the final helmet rotation. A nominal neck
      // angle misses the chest twist in a screen and the tilt of a save.
      // The face atlas is unmirrored even when the skeleton shoots left.
      const bone=this.bones.get("Head");
      let lateral=0,vertical=0;
      if(attending && bone && this.gazeBind){
        const face=this.gazeBind.clone().applyQuaternion(this.modelRotation(bone));
        const hs=this.role==="skater"?source.hs:1;
        const yaw=this.root.rotation.y+hs*Math.atan2(face.x,face.z);
        const error=eyeBearing-yaw;
        const pitch=Math.asin(THREE.MathUtils.clamp(face.y,-1,1));
        const carrying=input.hasPuck && !input.insideFight && input.lookX===undefined;
        const nearEye=this.role==="goalie"?1.43-.45*this.butterflyWeight:1.55;
        const targetY=wrist?.64:input.lookX!==undefined?1.18:(input.puckY??.018);
        const desired=carrying?-.22:Math.atan2(targetY-nearEye,Math.max(.4,Math.hypot(gazeX,gazeZ)));
        const lock=carrying?.36:1;
        lateral=Math.sin(error)*1.47*lock*(1-.46*braceFace);
        vertical=THREE.MathUtils.clamp((desired-pitch)*1.7,-.82,.54);
      }
      if(this.role==="coach" && bone){
        const sight=Math.atan2((input.lookX??input.puckX)-input.x,Math.max(1,(input.lookZ??input.puckZ)-input.z));
        lateral=Math.sin(sight-bone.rotation.y)*.87*(1-this.readTablet)-.22*this.readTablet;
        vertical=-.13-.67*this.readTablet;
      }
      const staff=this.role==="coach";
      const calling=staff && (input.lookX!==undefined || st==="coach-point");
      const skating=this.role==="skater" && st==="play"?
        .51*ease(source.speed,3,9)+.22*this.driveWeight:0;
      this.flow?.update(animDt,source.yaw,source.speed,this.press);
      this.head.update(this.motionTime,Math.max(effort,.56*this.press,skating),lateral,vertical,
        staff && st==="coach-clap"?.44:joy,staff && st==="coach-despair"?.46:Math.max(braceFace,.89*bodySpring.brace,.76*this.wallBrace,.61*this.padResponse.sink),calling,
        this.role==="skater"||this.role==="goalie"?{
          read:attending?Math.max(input.hasPuck?.74:0,input.receiving||input.expectingPass||drawing?1:0,
            1-ease(Math.hypot(gazeX,gazeZ),1.2,6.6),.84*this.digSet,assignment.show,.72*assignment.lean):0,
          drive:Math.max(this.driveWeight*.81,input.strike?.drive??0,this.digSwipe,this.thirdLoad,this.impact>0?this.contactWeight:0,
            wrist?1-ease(this.wristAge,WRIST_RELEASE,WRIST_END):0),
          pressureSide:THREE.MathUtils.clamp(this.hipSide*this.press+this.impactAcross*this.spill,-1,1),
          call:attending&&!input.hasPuck ? Math.max(Math.abs(assignment.check)*.93,
            lanePose.offer>.55?lanePose.offer*(.5+.49*Math.sin(this.motionTime*9.7)):0):0
        }:undefined);
      if(this.role==="skater")this.strapDrop.value=this.head.chinDrop;
    }
  }

  private benchAndFight(
    st: RigState, input: RigInput, animDt: number, pose: PoseOffset
  ){
    if((this.role==="skater"||this.role==="goalie") && (st==="seated" || st==="box" || st.startsWith("bench-"))){
      this.restOnBench(input,animDt);
    }
    if(this.role==="skater" && st==="play" && input.railTap){
      const tap=input.railTap,v=this.visual!;
      const goal=v.worldToLocal(new THREE.Vector3(tap.x,tap.y,tap.z));
      const side=goal.x>0?"L":"R";
      const top=this.bones.get("Hand.R");
      for(const hand of ["L","R"] as const){
        const bone=this.bones.get("Hand."+hand);
        if(!bone)continue;
        const sign=hand==="L"?1:-1;
        const start=v.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
        const idle=new THREE.Vector3(.29*sign,1.03+.032*Math.sin(6*this.motionTime),.34);
        this.reachArm(hand,start.lerp(hand===side?goal:idle,tap.weight),
          new THREE.Vector3(.57*sign,1.08,.04));
      }
      // The top glove carries the shaft low and trailing. It never swings
      // through the other players when the near glove meets the bench.
      if(top?.parent && this.palmRest && this.shaftRest){
        const axis=this.shaftRest.clone().normalize();
        const hand=v.worldToLocal(top.getWorldPosition(new THREE.Vector3()));
        const length=1.468;
        const drop=THREE.MathUtils.clamp((hand.y-.062)/length,0,.998);
        const shaft=new THREE.Vector3(side==="R"?.28:-.24,0,-1).normalize()
          .multiplyScalar(Math.sqrt(1-drop*drop));
        shaft.y=-drop;
        const grip=new THREE.Quaternion().setFromUnitVectors(axis,shaft);
        if(this.toeRest){
          const toe=this.toeRest.clone().applyQuaternion(grip);
          const tangent=toe.clone().addScaledVector(shaft,-toe.dot(shaft));
          const cross=shaft.clone().cross(tangent);
          const angle=Math.atan2(cross.y,tangent.y);
          grip.premultiply(new THREE.Quaternion().setFromAxisAngle(shaft,angle));
        }
        grip.multiply(this.palmRest);
        const slide=this.bones.get("StickSlide");
        if(slide)slide.position.multiplyScalar(1-tap.weight);
        this.saveRotation(top);
        top.quaternion.slerp(this.modelRotation(top.parent).invert().multiply(grip),tap.weight);
      }
    }
    const scrap=input.scrap;
    if(scrap && this.role==="skater" && this.visual){
      const {t,index,style}=scrap;
      const {guard,lock,load,extend,recoil,pull,hook,cross,cover,dodge,drive,tie,fatigue}=fightBeat(t,index,style);
      // Stick handedness is a mirrored mesh. A jersey tie-up needs the
      // physical lead arm, otherwise mirrored rivals meet fist to fist.
      const leadSide=this.visual.scale.x<0?-1:1;
      const dip=.036*guard*Math.sin(4.34*t+index)-.052*fatigue-.065*cross;
      const weight=.082*load+.095*cross+.074*cover+.034*tie+.052*fatigue;
      const shoulder=leadSide*(.15*drive+.12*hook-.069*cover);
      pose("Pelvis",weight*.53,shoulder*.5,-.05*dodge+.057*drive);
      pose("Spine",weight+.044*tie,shoulder*.33,-.105*dodge-.057*drive);
      pose("Chest",.067*cover+.069*cross,shoulder,.069*hook-.075*dodge);
      pose("Neck",-.52*weight,-.35*shoulder,.046*dodge);
      pose("Head",.125*cover-.042*drive,-.49*shoulder+.114*cover,.056*dodge);
      const rotation=leadSide*(extend-load);
      pose("Pelvis",.06*load-.07*recoil,.11*rotation,.046*pull);
      pose("Spine",.09*lock+.075*extend-.174*recoil+dip,.15*rotation,-.06*pull);
      pose("Chest",.052*lock-.066*recoil,rotation*.33,.115*recoil-.05*pull);
      pose("Neck",-.096*lock-.11*recoil,-.12*(extend-load),.06*recoil);
      pose("Head",.05*guard-.13*recoil,.18*recoil-.095*extend,-.105*recoil);
      const v=this.visual;
      const target=v.worldToLocal(new THREE.Vector3(scrap.otherX,1.48,scrap.otherZ));
      // During a pivot the target can still be behind the shoulder line.
      // Keep the guard forward until the skates and ribs square up.
      target.x*=leadSide;
      const square=THREE.MathUtils.smoothstep(target.z,.19,.68);
      const grip=new THREE.Vector3(.24,1.37+dip+.062*cover,.46);
      grip.lerp(new THREE.Vector3(target.x+.155+.036*pull,target.y-.104+.056*pull-.065*tie,target.z-.215-.048*pull),lock*square);
      const right=new THREE.Vector3(-.286-.11*load-.125*hook,1.46+dip-.125*load+.071*hook,.24-.20*load);
      right.lerp(new THREE.Vector3(-.088,1.569+dip,.21),cover);
      right.lerp(new THREE.Vector3(target.x-.073-.058*hook,target.y+.066-.211*cross,target.z-.158-.025*hook),extend*square);
      const chest=this.bones.get("Chest");
      if(chest){
        const centre=jointOrigin(v,chest);
        centre.x*=leadSide;
        grip.x=THREE.MathUtils.clamp(grip.x,centre.x+.064,centre.x+.42);
        grip.z=Math.max(grip.z,centre.z+.337);
        right.x=THREE.MathUtils.clamp(right.x,centre.x-.535,centre.x+.074);
        const inside=1-THREE.MathUtils.smoothstep(centre.x-right.x,.16,.41);
        right.z=Math.max(right.z,centre.z+.035+.3*inside);
      }
      grip.x*=leadSide;
      right.x*=leadSide;
      // Pull the elbow back before the next punch. Keep a neutral,
      // closed wrist rather than the roll left by a stick-handling clip.
      for(const hand of ["L","R"] as const){
        const bone=this.bones.get("Hand."+hand);
        if(!bone || guard<=0)continue;
        const left=hand===(leadSide>0?"L":"R");
        const start=v.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
        this.reachArm(hand,start.lerp(left?grip:right,guard),
          new THREE.Vector3(leadSide*(left?.49:-.5-.14*extend-.19*hook),1.07+.24*extend+.18*hook-.087*cross,.09-.17*load));
        const neutral=this.armRest.get(bone);
        if(neutral){
          this.saveRotation(bone);
          bone.quaternion.slerp(neutral,guard*(left?.55:.88));
        }
      }
    }
    return {scrap};
  }

  private finishFabric(
    scrap: RigInput['scrap'], beat: ReturnType<typeof glideBeat> | undefined,
    impactPressure: number, pads: PadResponse, free: boolean,
    animDt: number, wrist: boolean, st: RigState, input: RigInput,
    source: RigSource, shear: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(scrap && this.shaftRest && this.palmRest && scrap.t>.26){
      const slide=this.bones.get("StickSlide"),knob=this.bones.get("StickKnob");
      if(slide?.parent && knob){
        const t=scrap.t-.26,s=2*scrap.index-1;
        const k=ramp(t/.49),slideOut=ramp(t/.98);
        const a=scrap.angle+s*.46;
        const r=s*(1.53+slideOut*.58);
        const point=new THREE.Vector3(scrap.dropX+Math.cos(a)*r,.039+.027*Math.abs(Math.sin(t*21))*(1-slideOut),
          scrap.dropZ+Math.sin(a)*r);
        const goal=this.visual!.worldToLocal(point.clone().add(new THREE.Vector3(-s*Math.sin(a),0,s*Math.cos(a))));
        goal.sub(this.visual!.worldToLocal(point.clone())).normalize();
        const shaft=this.shaftRest.clone().normalize(),rot=new THREE.Quaternion().setFromUnitVectors(shaft,goal);
        if(this.toeRest){
          const toe=this.toeRest.clone().applyQuaternion(rot);
          const across=goal.clone().cross(new THREE.Vector3(0,1,0));
          rot.premultiply(new THREE.Quaternion().setFromAxisAngle(goal,Math.atan2(toe.y,toe.dot(across))));
        }
        const local=this.modelRotation(slide.parent).invert().multiply(rot).multiply(this.palmRest);
        slide.quaternion.slerp(local,k);
        slide.position.lerp(slide.parent.worldToLocal(point),k);
        knob.position.copy(slide.position);knob.quaternion.copy(slide.quaternion);
      }
    }
    if(this.role==="skater"){
      this.rigidEquipment();
      if(!scrap && !beat?.flip)this.seatHeldStick();
      else {this.bladeApproach.reset();this.lastEnd=undefined;}
    }
    if(scrap && scrap.t>=.46 && this.gearSkin){
      this.looseGloves??=releaseGloves(this.gearSkin,this.wristLining,this.cheekColor);
      this.looseGloves?.move(scrap);
    }else if(this.looseGloves)this.recoverEquipment();
    // Measure the displayed hinge after IK and twist distribution so the pad
    // keeps its volume on a save, a pass or a left-handed shot alike.
    for(const pad of this.paddedJoints){
      const direction=this.padAxis.copy(pad.lower).applyQuaternion(pad.joint.quaternion);
      pad.mesh.morphTargetInfluences![pad.index]=THREE.MathUtils.smoothstep(1-direction.dot(pad.upper),.16,1.52);
    }
    if(this.compressible.length){
      const hit=impactPressure;
      for(let side=0;side<2;side++){
        const sign=side===0?1:-1;
        const pressure=Math.max(this.hipSide*sign*(.39*this.press+.58*this.shove+.67*this.recoil+.44*this.padCrush),.65*this.sideLoad*sign,.88*sign*pads.roll,this.impactSide===sign?hit:0,free && this.tieSide*sign>.12 ? .62*this.tieWeight : 0);
        this.shoulderCompression[side]=THREE.MathUtils.damp(this.shoulderCompression[side],Math.min(1,pressure),pressure>.15?20:8,animDt);
      }
      for(const cap of this.compressible)cap.mesh.morphTargetInfluences![cap.index]=this.shoulderCompression[cap.side];
    }
    if(this.gathered.length){
      const twist=.49*this.hipSide*(this.shove-this.recoil)+.78*this.shieldLean+.7*this.tieSide*this.tieWeight+.53*this.edgeLean+
        this.brace*this.leadShoulder*.42+(wrist?Math.sin(7*this.wristAge)*.74:0)+this.goaliePush*.58;
      const bend=.09+.26*this.challengeWeight+.37*this.butterflyWeight+.23*this.readyLoad+.3*this.brace;
      for(let i=0;i<2;i++){
        const load=THREE.MathUtils.clamp(bend+(i?-1:1)*twist+this.shoulderCompression[i]*.7,0,1);
        this.clothLoad[i]=THREE.MathUtils.damp(this.clothLoad[i],load,load>this.clothLoad[i]?15:6,animDt);
      }
      for(const panel of this.gathered)panel.mesh.morphTargetInfluences![panel.index]=this.clothLoad[panel.side];
    }
    const resting=st==="seated"||st==="box"||st.startsWith("bench-");
    if(this.clothMeshes.length && !(resting && this.iceShadows==="low")){
      const cloth=this.clothMeshes[0];
      this.sweater.fitHem(cloth,this.bones,this.visual);
      const liftOf=(side:0|1)=>Math.max(ease(this.sweater.armRise(cloth,side),-.235,.136),.92*this.shoulderRise[side]);
      this.sweater.airflow(animDt,input.vx,input.vz,source.yaw,source.hs,
        this.impactAcross*this.spill+.64*this.hipSide*(this.recoil-this.shove));
      this.sweater.fit(animDt,liftOf(0),liftOf(1),this.shoulderCompression[0],this.shoulderCompression[1]);
      const torsion=this.hemTurn+.74*shear+.48*this.edgeLean+.58*this.hipSide*(this.shove-this.recoil)
        +this.impactAcross*this.spill+(wrist?.68*Math.sin(7*this.wristAge):0)
        +.56*this.releaseStep+.47*this.goaliePush+.46*this.reboundSide*(1-this.reboundAge);
      this.sweater.step(animDt,this.clothLoad[0]+this.shoulderCompression[0]*.43,
        this.clothLoad[1]+this.shoulderCompression[1]*.43,torsion,this.hemDrag,
        this.role==="goalie",this.butterflyWeight,this.shaftLoad);
    }
  }

  private applySkatingStride(
    st: RigState, drawing: boolean, wrist: boolean, pose: PoseOffset,
    lift: number, source: RigSource,
    input: RigInput, animDt: number, pass: RigInput["passDelivery"],
    shotBase: number, shotFinish: number, glideOut: number, retreat: number,
    handling: boolean, load: number, skateDepth: number, edgeWeight: number,
    skateWidth: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    if (this.role === "skater" && st === "play" && !drawing && (this.busy <= 0 || wrist)) {
      const pushLoad=Math.max(0,this.plantedLoad);
      const skid=this.edges.skid;
      const brakeLoad=Math.max(0,-this.plantedLoad,Math.abs(skid));
      // The rib cage lags the pelvis as the blades bite, including when a
      // stride flows straight into a puck-handling action.
      const lag=this.plantedLoad-this.shoulderLoad;
      pose("Pelvis",.075*this.plantedLoad,0,0);
      pose("Spine",.11*this.shoulderLoad-.065*lag,0,0);
      pose("Neck",-.105*this.shoulderLoad,0,0);
      const side=THREE.MathUtils.clamp(skid*1.65+this.edges.bank*.57,-1,1);
      this.edgeBalance.move(animDt,brakeLoad*ease(source.speed,.45,3.8)*(1-lift),side,pose);
      const bracing=Math.max(input.insideFight?.lean??0,this.engagement,this.brace);
      this.edgeSet=THREE.MathUtils.damp(this.edgeSet,bracing,bracing>this.edgeSet?18:8,animDt);
      const lateral=(input.vx*Math.cos(source.yaw)-input.vz*Math.sin(source.yaw))*source.hs;
      const slip=lateral/Math.max(1.6,source.speed);
      const pressure=Math.max(this.edgeSet,this.press,input.padContact?.load??0);
      const open=1-ease(pressure,.25,.94);
      const foot=this.releaseSteps;
      const response=this.recovery;
      const nearPass=this.offerBlade>.005;
      const puckSide=nearPass?source.hs*((input.puckX-input.x)*Math.cos(source.yaw)-
        (input.puckZ-input.z)*Math.sin(source.yaw))/Math.max(.7,Math.hypot(input.puckX-input.x,input.puckZ-input.z)):0;
      const clearance=open*(1-shotBase)*(1-lift)*(this.impact>0||input.scrap||this.blockTime>0?0:1);
      response.advance(animDt,source.speed,skid,this.edges.bank,slip,this.plantedLoad,clearance,
        puckSide,this.offerBlade,this.catchTime>0);
      if(clearance>.001){
        // Keep the blade and hands on the IK targets. Only the stance opens
        // before the catch. During a direction change the trunk unwinds in
        // two stages, from the pelvis up through the shoulder pads.
        const gain=clearance*(handling?.56:1);
        const sink=response.compress*gain,drive=response.release*gain;
        const edge=response.plant*gain,turn=response.twist*gain,reach=response.open*clearance;
        const pocket=Math.abs(reach);
        skateDepth+=.025*drive-.042*sink-.025*pocket;
        pose("Pelvis",.046*sink-.04*drive,.107*edge+.069*turn-.052*reach,.058*edge);
        pose("Spine",.076*sink+.04*drive,-.064*edge+.083*turn+.078*reach,-.055*turn-.049*edge);
        pose("Chest",-.055*sink+.071*drive-.037*pocket,-.126*edge+.139*turn+.145*reach,-.092*turn-.058*reach);
        pose("Neck",-.045*sink-.065*drive,.054*edge-.112*turn-.062*reach,.084*turn+.043*reach);
        pose("Head",-.034*sink-.026*drive,-.067*turn-.041*reach,.044*turn);
      }
      const lane=pass?(pass.x*Math.cos(source.yaw)-pass.z*Math.sin(source.yaw))*source.hs:0;
      foot.advance(animDt,this.offerBlade,this.catchTime,this.catchForce,this.catchSide*source.hs,
        pass,1-2*ease(-lane,.31,.78),input.strike);
      const blend=(1-shotBase)*open*(1-lift);
      const skatingBase=shotBase+foot.set*blend;
      const release=this.stroke.release;
      const pad=(input.nearBoards||input.insideFight?.zone==="boards")?input.padContact:undefined;
      release.advance(animDt,pad?.load??0,pad?pad.x-input.x:0,pad?pad.z-input.z:0,
        !!pad?.checking,source.yaw,source.hs,source.speed,this.plantedLoad,clearance*(1-foot.set)*(1-retreat));
      if(release.drive+Math.abs(release.shoulder)>.0001){
        const {hip,shoulder,drive}=release;
        skateDepth-=.045*drive;
        pose("Pelvis",.055*drive,.147*hip,-.073*hip);
        pose("Spine",.057*drive,-.123*hip+.064*shoulder,-.096*shoulder);
        pose("Chest",-.023*drive,.194*shoulder-.083*hip,.049*shoulder);
        pose("Neck",-.063*drive,.074*hip-.156*shoulder,.072*hip);
        pose("Head",-.021*drive,-.061*shoulder,.033*shoulder);
      }
      this.stroke.advance(source.speed,this.plantedLoad,slip,this.glide,this.edges,
        open,skatingBase,(wrist?load:0)+foot.load*blend,shotFinish+foot.finish*blend,animDt,glideOut,this.posture.tempo*this.moves.tempo,this.posture.cruise,
        this.posture.gather,this.posture.shift);
      if(foot.set>.001 && blend>0){
        const compression=foot.sink*blend;
        const through=foot.finish*blend, coil=foot.load*blend;
        skateDepth-=compression;
        pose("Pelvis",.84*compression,.11*(coil-through),.051*coil-.062*through);
        pose("Spine",.37*compression,.04*coil,-.048*coil+.032*through);
        pose("Neck",-.62*compression,.062*(through-coil),.025*through);
        pose("Head",-.34*compression,0,-.021*coil);
      }
      edgeWeight=this.stroke.weight;
      this.supportSide=this.stroke.support;
      this.driveWeight=this.stroke.drive*edgeWeight;
      this.upperFollow=THREE.MathUtils.damp(this.upperFollow,this.supportSide,14,animDt);
      const stroke=this.driveWeight;
      this.edgeLean=this.edges.bank*(1-.58*retreat);
      if(lift<.001){
        // The pelvis leads the shoulders by a fraction of a stride. Moving
        // down once at edge exchange avoids the double bob of stacked clips.
        const ready=(input.padContact?.22:1)*(1-ease(source.speed,.6,3.8))*(.60+.40*Math.max(this.offerBlade,input.hasPuck?1:0));
        const lean=1-.48*Math.abs(this.edgeLean);
        // The skates widen to carry momentum through a deke. Let the
        // inside knee load first, the sternum follow and the eyes stay up.
        const side=this.posture.shift*open*(1-skatingBase);
        const follow=this.posture.shoulder*open*(1-skatingBase);
        const gather=this.posture.gather*open*(1-skatingBase);
        skateDepth+=.025*gather-.031*Math.abs(side);
        pose("Pelvis",-.046*gather,.095*side,-.036*side);
        pose("Spine",-.054*gather,-.064*side,-.083*side);
        pose("Chest",.028*Math.abs(follow),.132*follow,.045*follow);
        pose("Neck",.057*gather,-.092*follow,.044*side);
        pose("Head",.016*gather,-.056*side,.025*side);
        const hips=stroke*this.supportSide*lean;
        const shoulders=stroke*this.upperFollow*lean;
        const sink=stroke*this.stroke.bend;
        const sprint=edgeWeight*ease(source.speed,3.4,8.3)*(1-.66*retreat);
        const riding=1-.78*skatingBase;
        // Hold the bent knee on the glide and carry the torso over it.
        // Shoulder rotation lags the working edge, particularly with
        // both hands on the shaft. Stabilise the eyes independently.
        const glideLoad=sprint*riding*open*(1-.83*retreat)*(1-.69*this.posture.cruise);
        // Load the supporting inside edge, with the stick-side shoulder
        // down and forward. Reverse both sides together on a right shot.
        const readyEdge=riding*(1-retreat)*(1-this.posture.rise)*ease(source.speed,.8,4.1);
        const guardSide=readyEdge*(.42+.58*this.carryBlend)*(1-.74*pressure);
        const settle=guardSide*(.76+.24*this.stroke.bend);
        skateDepth-=.038*settle;
        pose("Pelvis",.034*settle,-.06*guardSide,.041*guardSide*this.supportSide);
        pose("Spine",.076*settle,-.052*guardSide,-.057*guardSide);
        pose("Chest",.021*settle,-.063*guardSide,-.079*guardSide);
        pose("Neck",-.066*settle,.11*guardSide,.089*guardSide);
        pose("Head",-.047*settle,.061*guardSide,.058*guardSide);
        const loadShift=glideLoad*(.4+.6*this.stroke.drive);
        const hipLead=loadShift*this.supportSide;
        const leadLag=loadShift*(this.supportSide-this.upperFollow);
        skateDepth-=.045*loadShift+.018*Math.abs(leadLag);
        pose("Pelvis",.056*loadShift,-.087*hipLead,.043*hipLead);
        pose("Spine",.123*loadShift-.026*Math.abs(leadLag),.102*leadLag,-.083*hipLead);
        pose("Chest",.055*loadShift,.113*hipLead-.17*leadLag,-.068*hipLead);
        pose("Neck",-.139*loadShift,-.041*hipLead,.074*hipLead);
        pose("Head",-.071*loadShift,.043*leadLag,.037*hipLead);
        // Hold the shoulder pivot quiet over a low, lateral toe drag.
        // On the rush the same player can commit the full upper body.
        const extension=input.hasPuck?ease(source.speed,2.7,5.6):1;
        // During the kick the outside shoulder comes through after
        // the hips. Let the chest open for the recovery and keep the
        // eyes level. The puck and the shot take priority over pumping.
        const strideSet=ease(source.speed,2.7,5)*(1-.81*skatingBase)*(1-.74*pressure)*(handling?.22:1);
        const swing=stroke*strideSet*(1-.65*retreat);
        const reach=swing*(.7*this.upperFollow+.3*this.supportSide);
        const extensionLoad=this.stroke.bend*swing;
        skateDepth-=.031*extensionLoad+.018*sprint*strideSet;
        pose("Pelvis",.023*extensionLoad,-.052*reach,.042*reach);
        pose("Spine",.032*sprint*strideSet-.018*extensionLoad,.056*reach,-.065*reach);
        pose("Chest",-.046*extensionLoad,.104*reach,-.067*reach);
        pose("Neck",-.043*sprint*strideSet,-.071*reach,.044*reach);
        pose("Head",.023*extensionLoad,-.044*reach,.035*reach);
        // Shoulders settle a fraction after the hip. Unfold from the
        // sprint as the loaded skate coasts, without tilting the gaze.
        const floatEdge=this.stroke.floatEdge*riding*edgeWeight*(handling?.32:.65);
        const recoil=(this.supportSide-this.upperFollow)*swing;
        skateDepth-=.013*floatEdge;
        pose("Pelvis",-.062*floatEdge,-.028*recoil,.013*recoil);
        pose("Spine",-.077*floatEdge,.044*recoil,-.047*recoil);
        pose("Chest",-.052*floatEdge,.067*recoil,-.024*recoil);
        pose("Neck",.093*floatEdge,-.054*recoil,.041*recoil);
        pose("Head",.075*floatEdge,-.031*recoil,.016*recoil);
        const steer=this.stroke.hipYaw;
        pose("Pelvis",0,steer,0);
        pose("Spine",0,-steer*.64,0);
        pose("Chest",0,-steer*.30,0);
        skateDepth+=riding*(.029*this.glide-.035*stroke-.054*Math.abs(this.edgeLean)-.047*this.edges.plant
          -.044*brakeLoad-.026*pushLoad-.073*ready-.047*sprint-.019*sink-extension*(.006*ready+.024*sprint+.008*sink));
        skateWidth=(ready+.45*Math.abs(skid))*(1-edgeWeight)+.48*settle*(1-.6*stroke);
        pose("Pelvis",(.055*stroke+.076*ready+.172*sprint+extension*(.011*stroke+.009*ready+.022*sprint))*riding,-(.119+.011*extension)*hips,(.028+.011*extension)*hips);
        pose("Spine",.027*stroke+.056*pushLoad-.034*brakeLoad+.018*sink+.036*sprint*riding,.071*shoulders,-.156*this.edgeLean-.036*hips);
        // On a hard push the ribcage trails the hip. The lead shoulder
        // stays quiet when the blade is carrying a pass or loading a shot.
        const counter=(shoulders-hips)*riding*(handling?.45:1)*extension;
        pose("Chest",-.026*stroke-.026*pushLoad,(.136+.023*extension)*shoulders+.114*counter,-(.014+.030*extension)*shoulders-.062*counter);
        pose("Neck",-.026*sink,-.051*shoulders,-.012*hips);
        pose("Head",-.034*stroke-.068*sprint,-.04*shoulders,.065*this.edgeLean+.013*shoulders);
      }
      skateWidth+=clearance*(.095*response.compress+.072*Math.abs(response.open));
      // Raise the pelvis against the grounded blades, then unfold
      // the lower back and open the ribcage. The eyes keep scanning.
      const rise=Math.max(this.posture.rise,.97*this.gatherHandle,.57*this.posture.tuck,(input.railTap?.weight??0)*.95,input.scrap ? .63 : 0);
      if(rise>0){
        const tall=rise*(1-(.7-.41*this.gatherHandle)*skatingBase);
        const ride=this.posture.cruise*tall;
        skateDepth+=tall*(.105-.86*skateDepth);
        // Hips rise before the next extension. The player scans the lane
        // over the supporting skate without locking either knee straight.
        pose("Spine",-.054*ride,.07*ride*this.gazeTurn,0);
        pose("Chest",-.038*ride,0,.03*ride*this.supportSide);
        pose("Head",.072*ride,0,0);
        skateWidth*=1-.76*tall;
        pose("Pelvis",-.105*tall,0,0);
        pose("Spine",-.147*tall,0,0);
        pose("Chest",-.071*tall,.055*tall*this.gazeTurn,0);
        pose("Neck",.144*tall,0,0);
        pose("Head",.137*tall,0,0);
      }
      const cross=this.edgeLean*2.35;
      const edge=this.supportSide*stroke;
      const tilt=this.edgeLean;
      const transfer=stroke*Math.abs(tilt);
      pose("Chest",-.06*transfer,.16*tilt,-.19*tilt);
      pose("Pelvis",.045*retreat,.035*edge*retreat,.049*edge*retreat);
      pose("Head",-.055*retreat,0,0);
      const balance=edge*(handling?.18:.55);
      pose("Spine",0,-.045*balance,-.025*balance);
      pose("Chest",0,-cross*.055-.075*balance,-.045*edge);
      pose("Neck",-.015*stroke,.035*balance,.035*edge);
      pose("Head",-.045*this.glide, cross*.08,0);
      pose("Spine", -.086*this.glide, 0, -.076*tilt);
      pose("Neck",.025*Math.abs(tilt),.065*tilt,.135*tilt);
      skateDepth=this.edgeBalance.height(skateDepth,animDt,Math.min(1,Math.max(bracing,skatingBase,lift)));
    }else if(this.role==="skater"){
      this.recovery.reset();
      this.stroke.reset(this.offset); this.edgeBalance.reset();
      this.releaseSteps.reset();
      this.driveWeight=this.upperFollow=0;
    }
    return {skateDepth,edgeWeight,skateWidth};
  }

  private applyPuckBattle(
    st: RigState, wrist: boolean, input: RigInput, source: RigSource,
    animDt: number, pose: PoseOffset, handling: boolean, drawing: boolean
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="skater"){
      const fight=st==="play" && !wrist && !this.shotTime && !this.passTime && this.impact<=0 ? input.insideFight:undefined;
      // The short recoil starts at impact. Resolve it in the stick
      // hand's basis, independent of the rate of the skating cycle.
      const touch=st==="play"&&!wrist&&!input.passDelivery?input.stickImpulse:undefined;
      const weight=touch&&touch.age>=0?Math.min(1,Math.hypot(touch.vx,touch.vz)/2.9)*Math.exp(-touch.age*12):0;
      const cross=touch?(touch.vx*Math.cos(source.yaw)-touch.vz*Math.sin(source.yaw))*source.hs:0;
      this.wristLoad=THREE.MathUtils.damp(this.wristLoad,weight,weight>0?32:15,animDt);
      this.wristCross=THREE.MathUtils.damp(this.wristCross,weight*Math.tanh(cross),weight>0?31:14,animDt);
      if(this.wristLoad>.004){
        pose("Chest",-.026*this.wristLoad,-.044*this.wristCross,.024*this.wristCross);
        pose("Spine",.018*this.wristLoad,.017*this.wristCross,0);
      }
      const probe=st==="play"&&!fight&&!wrist&&!this.shotTime&&!this.passTime&&this.impact<=0?input.dig:undefined;
      const dampProbe=THREE.MathUtils.damp;
      this.digSet=dampProbe(this.digSet,probe?.load??0,14,animDt);
      this.denyExit=dampProbe(this.denyExit,probe?.defending?1:0,14,animDt);
      this.digSwipe=dampProbe(this.digSwipe,probe?.sweep??0,23,animDt);
      this.digTurn=dampProbe(this.digTurn,probe?probe.lane*source.hs*probe.load*(probe.defending?-.7:1):0,11,animDt);
      this.recoverSweep=dampProbe(this.recoverSweep,this.digSwipe,7.8,animDt);
      if(this.digSet>.008){
        const w=this.digSet,t=this.digTurn,p=this.digSwipe;
        const front=this.denyExit;
        const deny=this.thirdTuck*w*(1-p);
        const low=w*(1-.82*this.thirdTuck);
        // Keep the outside pad high when taking away an exit. The player
        // working the puck reaches down under the pin, then pulls back.
        const lean=.105*low*(1-front)-.103*deny*front;
        pose("Spine",lean,-.17*t*deny,.096*t*deny);
        pose("Chest",.52*lean,.27*t*deny,-.114*t*low);
        pose("Neck",-.62*lean,-.18*t*deny,.057*t*low);
        this.adjustHipHeight(-.091*w-.032*p+(.028*deny*front-.029*low*(1-front)),0,0,.24*t,.21*t,.073*w,.57*w);
        pose("Pelvis",.014*w,-.16*t,.056*t);
        pose("Spine",.103*w+.047*p,.076*t,-.067*t);
        pose("Chest",.058*p,t*(.21-.28*p),-.089*t);
        pose("Neck",-.045*w,.128*t,.046*t);
        pose("Head",.075*w,-.057*t,.026*t);
        const driveThrough=t*(p-this.recoverSweep);
        pose("Pelvis",0,-.17*driveThrough,0);
        pose("Chest",.067*(p-this.recoverSweep),.44*driveThrough,-.22*driveThrough);
        pose("Neck",0,-.24*driveThrough,.14*driveThrough);
      }
      // Transfer the secondary load down to the inside edge. The pelvis
      // catches the shove first. The shoulder turns to recover the stick
      // and the head counter-rotates to keep sight of the loose puck.
      const read=st==="play"&&!handling&&this.impact<=0?input.scrum:undefined;
      const sidePressure=read?Math.sin(read.bearing-source.yaw)*source.hs:0;
      const load3=read?read.weight*(read.support?1:.86):0;
      this.thirdLoad=dampProbe(this.thirdLoad,load3,load3>this.thirdLoad?19:8,animDt);
      this.thirdDrive=dampProbe(this.thirdDrive,read?.drive??0,22,animDt);
      this.thirdSide=dampProbe(this.thirdSide,sidePressure*load3,14,animDt);
      this.thirdTurn=dampProbe(this.thirdTurn,(read?.turn??0)*source.hs,11,animDt);
      this.thirdTuck=dampProbe(this.thirdTuck,read?Math.max(read.tuck,.89*read.block):0,16,animDt);
      if(!handling && (this.thirdLoad>.006||this.thirdTuck>.006||Math.abs(this.thirdTurn)>.006)){
        const w=this.thirdLoad,k=this.thirdSide,d=this.thirdDrive,t=this.thirdTurn;
        const plant=Math.max(.56*w,d);
        const swivel=t*(.61+.39*this.digSwipe);
        // A supporting skater posts sideways and takes the return
        // pressure through a staggered base. Leave the main pair's
        // planted boot solver in charge of their own legs.
        if(read?.support && !fight && !input.padContact){
          const press=Math.min(1,.52*w+.54*d+.28*this.thirdTuck);
          const side=Math.tanh(3*k+t);
          const lever=side*press;
          const base:ContactBase={side,set:press,widen:.081*press,
            step:.041*this.digSwipe,slide:-.085*d,stagger:.161*press,
            bank:.51*lever,catch:d};
          this.adjustHipHeight(-.042*press,0,0,.54*lever,.21*press,0,0,undefined,undefined,base);
          pose("Pelvis",-.064*press,-.19*lever,.062*lever);
          pose("Spine",.124*press,.13*lever,-.174*lever);
          pose("Chest",.065*d,.247*lever,-.122*lever);
          pose("Neck",-.115*press,-.148*lever,.151*lever);
          pose("Head",-.037*d,-.068*lever,.09*lever);
        }
        this.adjustHipHeight(-.045*plant-.029*d,0,0,-.18*k,.11*t,.051*plant,.36*w);
        pose("Pelvis",-.046*w,-.19*swivel,.083*k);
        pose("Spine",.086*w-.072*d,.129*swivel,-.105*k);
        pose("Chest",.067*w-.141*d,.295*swivel-.115*k,-.134*k);
        pose("Neck",-.061*w+.077*d,-.132*swivel,.074*k);
        pose("Head",.065*w,-.099*swivel,.042*k);
        pose("Thigh.L",.081*plant+.052*k,0,.043*plant);
        pose("Thigh.R",.081*plant-.052*k,0,-.043*plant);
      }
      const bearing=(fight&&input.padContact?
        Math.atan2(input.padContact.x-input.x,input.padContact.z-input.z):fight?.angle??source.yaw)-source.yaw;
      const localSide=Math.sin(bearing)*source.hs;
      const targetSide=Math.abs(localSide)<.21 ? (fight?.elbow??0)*source.hs*.26 : localSide;
      const damp=THREE.MathUtils.damp;
      this.press=damp(this.press,fight?.lean??0,13,animDt);
      // Absorb the approach, lower the pad, then free the far hip.
      // The defender winds up before the screener rolls away from him.
      const receive=fight?Math.max(fight.compression??0,.63*fight.counter,
        Math.max(0,1-(fight.phase??1)/.18)*.44*fight.lean):0;
      this.padCrush=damp(this.padCrush,receive,receive>this.padCrush?24:10,animDt);
      const rollPad=fight?targetSide*(fight.box?-.58*fight.drive:
        .56*fight.lean+.4*fight.counter-.72*fight.drive):0;
      this.shoulderRoll=damp(this.shoulderRoll,rollPad,13,animDt);
      // Plant first, turn the shoulder and allow the gloves to follow.
      this.legDrive=damp(this.legDrive,fight?.drive??0,24,animDt);
      this.shove=damp(this.shove,this.legDrive,15,animDt);
      this.armFollow=damp(this.armFollow,this.shove,11,animDt);
      // Sliding skates cannot hold as deep a pin as a planted pair.
      // Let the inside shoulder unload when the outside skate turns out.
      const slide=Math.abs(input.vx*Math.cos(bearing+source.yaw)-input.vz*Math.sin(bearing+source.yaw));
      const pin=fight?.zone==="boards"?fight.lean*(1-.45*ease(slide,.4,3.8))*
        (1-.42*(fight.exitLoad??0)):0;
      this.boardWeight=damp(this.boardWeight,pin,12,animDt);
      const boards=boardEdge(input.x,input.z);
      const intoWall=boards.nx*input.vx+boards.nz*input.vz;
      const nearWall=1-ease(boards.distance,.51,1.22);
      const shield=nearWall*Math.max(pin,fight?.zone==="boards"?.62*receive:0)*
        (fight?.box?.36:1)*(.73+.27*ease(intoWall,-.55,1.72));
      const outside=(boards.nx*Math.cos(source.yaw)-boards.nz*Math.sin(source.yaw))*source.hs;
      this.wallBrace=damp(this.wallBrace,shield,shield>this.wallBrace?23:9,animDt);
      this.wallTurn=damp(this.wallTurn,THREE.MathUtils.clamp(2*outside,-1,1)*shield,15,animDt);
      // The near shoulder meets the glass first. Roll the rib cage away
      // while the pelvis is still sealing the puck and keep the jaw inboard.
      if(this.wallBrace>.002 && !wrist && !drawing && st==="play"){
        const lean=this.wallTurn,unwind=lean-outside*shield;
        pose("Pelvis",-.065*this.wallBrace,.144*lean,.072*lean);
        pose("Spine",-.077*this.wallBrace,-.084*lean,-.114*lean);
        pose("Chest",-.092*this.wallBrace,-.215*lean-.09*unwind,.118*lean);
        pose("Neck",.075*this.wallBrace,.096*lean,-.151*lean);
        pose("Head",-.034*this.wallBrace,.107*lean,-.056*lean);
      }
      this.boxWeight=damp(this.boxWeight,fight?.box?fight.lean:0,12,animDt);
      const roll=fight?(fight.exitLoad??0)*fight.elbow*source.hs*(fight.box?-.38:1):0;
      this.edgeCross=damp(this.edgeCross,roll,14,animDt);
      const release=fight&&!fight.box?Math.max(0,this.armFollow-this.legDrive)*fight.elbow*source.hs:0;
      this.releaseStep=damp(this.releaseStep,release,16,animDt);
      this.recoil=damp(this.recoil,fight?.counter??0,14,animDt);
      this.hipSide=damp(this.hipSide,fight?targetSide:0,13,animDt);
      this.frontLoad=damp(this.frontLoad,fight?Math.cos(bearing):0,11,animDt);
      // Close on the actual opposing pad. Catch the first compression
      // on the near shoulder, lever with the far hip, unwind on separation.
      const gap=fight&&input.padContact?Math.hypot(input.padContact.x-input.x,input.padContact.z-input.z):undefined;
      const closing=gap!==undefined&&this.closeGap!==undefined&&animDt>.0001?
        THREE.MathUtils.clamp((this.closeGap-gap)/animDt,-3,3):0;
      this.closeGap=gap;
      const push=gap===undefined?0:(1-ease(gap,.59,1.19))*this.press;
      const braceLoad=push*(.47+.16*closing+.28*this.padCrush+.16*this.recoil);
      this.braceRoll=damp(this.braceRoll,braceLoad,braceLoad>this.braceRoll?21:8,animDt);
      const lever=targetSide*push*(fight?.box?-.53-.27*this.legDrive:.65+.25*this.recoil-.22*this.shove);
      this.padAngle=damp(this.padAngle,lever,13,animDt);
      if(this.press>.01 && st==="play" && !wrist && !this.shotTime){
        const w=this.press,drive=this.shove,back=this.recoil;
        const across=this.hipSide,fore=this.frontLoad;
        const shove=drive-.85*back;
        const split=this.releaseStep+.73*this.edgeCross;
        const wind=this.shoulderRoll;
        const cushion=this.padCrush;
        const wall=this.boardWeight,box=this.boxWeight;
        const screen=fight?.zone==="screen";
        const step=split*(screen?1.11:.93);
        // Hips initiate the shove. The shoulder comes through as the leg
        // extends. Receiving the return push loads the far skate first.
        const set=Math.max(0,this.legDrive-drive),leave=Math.max(0,this.armFollow-drive);
        const load=.46*w+.23*wall+.18*box+.49*shove;
        const balance=across*load+.59*step;
        const footwork=battleBase(across,w,this.legDrive,back,step,box,wall);
        const sink=.071*w+.035*box+.042*wall+.052*back+.034*cushion
          +.024*Math.abs(step)+.056*set-.029*drive;
        // Close the wall with the shoulder rather than the face. Keep
        // the hips between the defender and puck during the escape.
        const seat=wall*(1-box);
        const rotate=across*(.188*seat-.126*box)+.18*step;
        pose("Pelvis",.039*seat,-.58*rotate,0);
        pose("Spine",.047*box,.94*rotate,-.093*across*wall);
        pose("Chest",-.082*seat,.87*rotate,-.106*across*wall);
        pose("Neck",.049*seat,-.74*rotate,.095*across*wall);
        pose("Head",0,-.36*rotate,.041*across*wall);
        if(this.impact>0){
          // A check may finish an existing tie. Retire that crouch
          // over the first beat instead of resetting hips and wrists
          // to the skating pose. The hit already owns the boot plant.
          const blend=1-ease(this.contactDuration-this.impact,0,.108);
          if(blend>0)this.adjustHipHeight(-sink*blend,0,0,balance*blend);
        }else{
          this.bodyContact=footwork;
          this.adjustHipHeight(-sink,0,0,balance,.39*shove*fore+.26*step,
            .026*w+.054*wall,0,undefined,undefined,footwork,input.padContact);
        }
        // Keep the stick side available when walking around a screen.
        // On the boards protect the puck with the back and the near hip.
        const shield=across*(wall*(1-box)+.52*(w-box));
        const post=across*box;
        // Give the puck carrier a shoulder-width escape. His outside
        // edge opens first; the checker posts on the near pad instead.
        const pinTurn=wall*(.31*shield-.125*post)-.173*step;
        // The escape is led by the skate, followed by the hips and the
        // far shoulder. Keep the helmet in the passing lane on the roll.
        const peel=step*(1-box);
        // Roll the puck-side shoulder out from under the defender, then
        // close the lane with the near hip. A defender keeps a wider
        // base and leans on the pad, without mirroring the escape turn.
        const pry=wall*(1-box)*(.5*wind+.15*step-.17*across*back);
        const loadPad=across*(.16*cushion+.123*back-.15*drive);
        const cork=wall*across*(.169*(w-box)-.111*box)+.41*pry;
        pose("Pelvis",.026*cushion+.018*set,cork,-.032*across*set);
        pose("Spine",.048*wall+.051*back-.037*leave,-.52*cork-.33*pry,.52*loadPad);
        pose("Chest",.052*set-.041*drive,-.92*cork+.49*pry,.47*loadPad-.081*wind);
        pose("Neck",-.061*wall-.031*back,.45*cork-.26*pry,-.63*loadPad);
        pose("Head",.025*leave,.078*wind,.05*wind-.22*loadPad);
        const torque=this.padAngle,catchPad=this.braceRoll*across;
        pose("Pelvis",-.046*this.braceRoll,-.157*torque,.053*catchPad);
        pose("Spine",.089*this.braceRoll,.129*torque,-.12*catchPad);
        pose("Chest",-.055*this.braceRoll,.213*torque,.132*torque-.12*catchPad);
        pose("Neck",.014*this.braceRoll,-.152*torque,-.071*torque+.113*catchPad);
        pose("Head",-.011*this.braceRoll,-.045*torque,.043*catchPad);
        pose("Spine",.038*wall-.052*Math.abs(peel),.178*peel,.105*peel);
        pose("Chest",.044*cushion+.04*box,.132*peel,-.119*across*back);
        pose("Neck",-.041*wall,-.25*peel,-.09*peel);
        // Pin with the outside pad. The far shoulder uncoils to play
        // the puck, while the checker pushes off the trailing skate.
        const seal=wall*(1-box), wedge=wall*box;
        const rollOut=across*(.223*seal-.122*wedge);
        pose("Spine",.058*wedge-.051*seal,.56*rollOut,-.09*across*seal);
        pose("Chest",.093*wedge-.072*seal,rollOut,.14*across*seal);
        pose("Head",.057*seal,-.92*rollOut,-.089*across*seal);
        const hipTurn=.392*step+.138*shield-.152*post+.115*wind+pinTurn;
        const padTurn=across*(.31*drive-.15*back-.091*leave)+.20*wind;
        const roll=across*(.12*w+.166*drive-.128*back)+.071*step;
        const effort=.08*set+.075*fore*shove+.079*wall+.054*cushion;
        pose("Pelvis",.014*w-.037*back,hipTurn,-.037*balance);
        pose("Spine",effort,-.43*hipTurn-.34*padTurn,-.49*roll);
        pose("Chest",.058*fore*shove+.027*box-.052*back,-.89*padTurn-.24*step-.14*shield+.34*pinTurn,
          -.66*roll+.062*across*cushion+.059*post);
        // Gaze stays on play, even during a shoulder roll or a step out.
        pose("Neck",-.077*wall-.06*cushion,.53*padTurn+.095*step-.39*pinTurn,.59*roll);
        pose("Head",-.051*drive+.018*back,.16*padTurn-.087*hipTurn,.22*roll);
      }
    }
  }

  private applyGoalieStance(
    st: RigState, animDt: number, input: RigInput, source: RigSource,
    pose: PoseOffset
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="goalie" && st==="play"){
      this.outletAge=Math.min(1,this.outletAge+animDt);
      const post=Math.sign(input.x)*input.puckX>25 && Math.abs(input.puckZ)<7 && Math.abs(input.x)>22;
      this.postSeal=THREE.MathUtils.damp(this.postSeal,post ? 1 : 0,8,animDt);
      const clearView=input.keeperLook ?? (input.screened?Math.sign((input.puckZ-input.z)*input.x):0);
      const peeking=this.busy<=0 && this.reboundAge>=1 && this.outletAge>=1 && !post;
      this.maskLean=THREE.MathUtils.damp(this.maskLean,peeking?clearView:0,peeking?8:16,animDt);
      // Load both edges as the forward closes. Leave the actual drop and
      // paddle contact to saveMotion once a shot or rebound is detected.
      const close=peeking && !this.flightRead ? input.closingRush??0 : 0;
      this.rushSet=THREE.MathUtils.damp(this.rushSet,close,close>this.rushSet?12:7,animDt);
      const side=Math.sign((input.puckZ-input.z)*Math.sign(input.x)||1);
      // A lateral shuffle starts on the opposite pad. Ease back to square
      // when the goalie sets, and yield to the dedicated rebound animation.
      const lateral=input.vx*Math.cos(source.yaw)-input.vz*Math.sin(source.yaw);
      const pushTarget=this.reboundAge>=1 && this.outletAge>=1 && this.busy<=0 ?
        THREE.MathUtils.clamp(lateral/2.8,-1,1)*(1-this.postSeal) : 0;
      this.goaliePush=THREE.MathUtils.damp(this.goaliePush,pushTarget,13,animDt);
      const push=this.goaliePush;
      // Short T-push across the slot. Separate a fast transfer from
      // a small shuffle or the slow retreat towards the goal line.
      const laneDepth=Math.hypot(input.puckX-input.x,input.puckZ-input.z);
      const across=peeking && Math.abs(input.x)>22 ? Math.sign(lateral)*
        ease(Math.abs(lateral),1.25,3.8)*(1-ease(laneDepth,8,15)) : 0;
      this.seamDrive=THREE.MathUtils.damp(this.seamDrive,across,Math.abs(across)>.1?17:9,animDt);
      const transfer=this.seamDrive, power=Math.abs(transfer);
      // Stopping the slide flexes both knees before the next change of edge.
      // A shuffle is driven by distance travelled rather than a fixed loop.
      this.shufflePhase=(this.shufflePhase+Math.abs(lateral)*animDt*7.7)%(Math.PI*2);
      const setLoad=Math.max(0,Math.abs(push)-Math.abs(pushTarget),power-Math.abs(across));
      this.creaseSet=THREE.MathUtils.damp(this.creaseSet,setLoad*1.6,setLoad>this.creaseSet?22:7,animDt);
      const gather=Math.max(0,Math.sin(this.shufflePhase))*Math.abs(push);
      // The outside skate loads first. Hands follow the shot line as
      // the mask turns and tracks a lateral pass before the chest arrives.
      const track=Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw;
      const aim=THREE.MathUtils.clamp(Math.atan2(Math.sin(track),Math.cos(track)),-.85,.85);
      this.maskTrack=THREE.MathUtils.damp(this.maskTrack,aim,23,animDt);
      if(this.busy<=0 && this.reboundAge>=1 && this.outletAge>=1){
        const look=this.maskTrack*(1-this.postSeal*.6);
        pose("Neck",-.038*Math.abs(push),.32*look,.043*push);
        pose("Chest",.028*Math.abs(push),.135*look,-.083*push);
        // The mask spots the new angle, followed by the shoulders.
        // Leave the far skate behind to finish the push before collecting it.
        pose("Head",-.046*power,.18*look+.09*transfer,.092*transfer);
        pose("Spine",.058*power,.105*transfer,-.084*transfer);
        pose("Pelvis",.028*power,-.087*transfer,-.056*transfer);
        pose("UpperArm.L",-.062-.063*gather,.12*look,.082+.057*push);
        pose("UpperArm.R",-.052-.056*gather,.12*look,-.082+.057*push);
        for(const [side,sign] of [["L",1],["R",-1]] as const){
          const lead=Math.max(0,push*sign),trail=Math.max(0,-push*sign);
          const reach=Math.max(0,transfer*sign),drive=Math.max(0,-transfer*sign);
          const load=.16*this.creaseSet+.095*gather*(1-power);
          pose("Thigh."+side,-load+.073*trail-.047*reach+.063*drive,
            (.065*lead+.143*reach)*sign,(.125*lead-.071*gather*trail+.107*drive)*sign);
        }
      }
      // Don't unload the far edge while the puck is in flight between a
      // shooter's last touch and the goalie's first read.
      const sightline=Math.max(input.shotThreat??0,this.flightRead ? 1 : this.setWeight);
      const threat=this.busy<=0 && this.reboundAge>=1 && this.outletAge>=1 ? sightline*(1-this.postSeal) : 0;
      this.readyLoad=THREE.MathUtils.damp(this.readyLoad,threat,threat>this.readyLoad?10:4,animDt);
      if(this.readyLoad>.01){
        const w=this.readyLoad*(1-.55*Math.abs(push));
        pose("Spine",.213*w,0,0);
        pose("Chest",.043*w,.068*this.maskLean*w,-.042*push);
        pose("Neck",-.169*w,0,0);
        for(const [suffix,side] of [["L",1],["R",-1]] as const){
          pose("Thigh."+suffix,-.19*w,0,.085*side*w);
          pose("UpperArm."+suffix,-.16*w,0,.157*side*w);
          pose("Forearm."+suffix,-.10*w,0,0);
        }
      }
      pose("Pelvis",.055*Math.abs(push),0,-.11*push);
      pose("Chest",0,0,.07*push);
      pose("Thigh.L",-.16*Math.max(0,push),0,.10*push);
      pose("Thigh.R",-.16*Math.max(0,-push),0,.10*push);
      // Shift the rib cage out past the screen and counter-roll the
      // mask. A sideways look keeps the eyes level on the shot lane.
      pose("Spine",-.054*Math.abs(this.maskLean),0,-.162*this.maskLean);
      pose("Chest",.10*this.postSeal,.055*this.maskLean,-.142*this.maskLean-.142*this.nearPost);
      pose("Neck",.045*Math.abs(this.maskLean),-.08*this.maskLean,.123*this.maskLean);
      pose("Head",-.07*this.postSeal,-.048*this.maskLean,.142*this.maskLean);
      if(this.postSeal>.01){
        const w=this.postSeal;
        pose("Thigh."+(side>0?"L":"R"),-.27*w,0,.22*side*w);
        pose("UpperArm."+(side>0?"L":"R"),.14*w,0,-.12*side*w);
      }
      if(this.reboundAge<1){
        const drive=.45*Math.sin(Math.PI*this.reboundAge)*(1-this.reboundAge)+.41*(this.savePose?.push??0);
        const track=ease(this.reboundAge,0,.20)*(1-ease(this.reboundAge,.38,.96));
        pose("Pelvis",.09*drive,0,-.2*this.reboundSide*drive);
        pose("Thigh."+(this.reboundSide>0?"R":"L"),-.4*drive,0,0);
        pose("Spine",.035*drive,.085*this.reboundSide*track,.07*this.reboundSide*drive);
        pose("Chest",.058*drive,.11*this.reboundSide*drive,-.07*this.reboundSide*drive);
        pose("Neck",-.045*drive,.12*this.reboundSide*track,.065*this.reboundSide*drive);
      }
      if(this.outletAge<1){
        const sweep=Math.sin(2*Math.PI*this.outletAge)*(1-this.outletAge);
        pose("Chest",.12*Math.abs(sweep),.35*sweep,0);
        pose("UpperArm.R",-.27*sweep,0,0);pose("Hand.R",0,.22*sweep,0);
      }
    }
  }

  private applyOfficialSignal(
    input: RigInput, animDt: number, st: RigState, source: RigSource
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="official"){
      this.signal=THREE.MathUtils.damp(this.signal,input.whistle?1:0,input.whistle?19:10,animDt);
      // Keep the hands on the outside of the trousers. Let the opposite
      // skate drive each swing. When yielding a lane the near arm comes
      // back, leaving room for the puck carrier to go by.
      if(st==="play" && !input.holdingPuck){
        const left=this.bones.get("Foot.L"),right=this.bones.get("Foot.R");
        const local=(b:THREE.Object3D)=>this.visual!.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
        const stride=left && right ? THREE.MathUtils.clamp((local(left).z-local(right).z)*1.48,-1,1):0;
        const motion=ease(source.speed,.30,4.2);
        for(const side of ["L","R"] as const){
          const palm=this.bones.get("Hand."+side),arm=this.bones.get("UpperArm."+side);
          if(!palm || !arm)continue;
          const sign=side==="L"?1:-1;
          const tuck= Math.max(0,sign*(input.evade??0));
          const swing=-sign*stride*motion;
          const centre=local(arm);
          const target=new THREE.Vector3(sign*(.304+.054*motion-.033*tuck),
            centre.y-.488+.079*motion+.081*Math.abs(swing)+.047*tuck,
            centre.z+.089+.21*swing-.182*tuck);
          const blend=1-ease(this.officialRelease,.08,.42);
          this.reachArm(side,local(palm).lerp(target,blend),
            new THREE.Vector3(.364*sign,centre.y-.29,centre.z-.19-.102*tuck));
          const rest=this.armRest.get(palm);
          if(rest){
            this.saveRotation(palm);
            palm.quaternion.slerp(rest,blend*.92);
          }
        }
      }
      if(this.signal>.006 && (st==="play" || st==="official-arm")){
        const wrist=this.bones.get("Hand.L"),head=this.bones.get("Head");
        if(wrist && head){
          const mouth=this.visual!.worldToLocal(head.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(.076,.01,.163));
          const from=this.visual!.worldToLocal(wrist.getWorldPosition(new THREE.Vector3()));
          from.lerp(mouth,this.signal);from.z+=.52*this.signal*(1-this.signal);
          this.reachArm("L",from,new THREE.Vector3(.42,1.26,.31));
        }
      }
    }
  }

  private applySituationalPose(
    announcing: boolean, st: RigState, pose: PoseOffset, input: RigInput,
    drawing: boolean, source: RigSource,
    celebrating: boolean, animDt: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(announcing){
      const holding=st==="official-holding";
      const move=(side:"L"|"R",goal:THREE.Vector3,pole:THREE.Vector3,start:number)=>{
        const palm=this.bones.get("Hand."+side);
        if(!palm || !this.visual)return;
        const t=THREE.MathUtils.smoothstep(this.announceTime,start,start+.25);
        const point=this.visual!.worldToLocal(palm.getWorldPosition(new THREE.Vector3()));
        point.lerp(goal,t);point.z+=.088*4*t*(1-t);
        this.reachArm(side,point,pole);
      };
      // Settle the right hand over the left wrist from above. Starting
      // with the opposite arm leaves the two sets of fingers clear.
      move("R",new THREE.Vector3(holding?-.018:-.22,holding?1.306:1.51,.477),new THREE.Vector3(-.46,1.18,.345),.048);
      if(holding)move("L",new THREE.Vector3(-.02,1.234,.43),new THREE.Vector3(.43,1.189,.343),0);
      else move("L",new THREE.Vector3(.246,.93,.295),new THREE.Vector3(.41,1.05,.125),.02);
      pose("Head",.028*Math.sin(this.motionTime*4),.072*Math.sin(this.motionTime*2),0);
    } else if(st==="official-drop" || input.holdingPuck || st==="faceoff-stance" || drawing){
      if(st==="official-drop" || input.holdingPuck){
        const set=1-ease(input.drawIn??2,.44,1.14);
        // Check the wingers before committing to the drop. Keep the
        // free arm out of the centres' reach as the knees take the load.
        const check=(1-set)*Math.sin(4.2*this.motionTime);
        pose("Spine",(st==="official-drop"?.117:.036)+.21*set,.082*check,-.042-.043*set);
        pose("Head",.055+.136*set,.41*check,.047*check);
        for(const leg of ["L","R"]){
          const lead=leg==="L"?1:.61;
          pose("Thigh."+leg,-.21*set*lead,0,0);
          pose("Shin."+leg,.32*set*lead,0,0);
          pose("Foot."+leg,-.11*set*lead,0,0);
        }
        this.reachArm("L",new THREE.Vector3(.334+.047*set,.89-.069*set,.117+.093*set),new THREE.Vector3(.365,1.06,-.12));
        pose("Hand.L",.24,.17,-.22);
        const release=this.officialRelease>0 ? 1-this.officialRelease/.55 : 0;
        const down=Math.sin(Math.PI*release);
        this.reachArm("R",new THREE.Vector3(-.16+.105*set-.18*down,1.05-.068*set-.14*down,.425+.19*set-.07*down),new THREE.Vector3(-.35,1.16,.30));
        const wrist=this.bones.get("Hand.R");
        if(wrist?.parent && this.palmBasis){
          this.saveRotation(wrist);
          const fingerLine=wrist.getWorldPosition(new THREE.Vector3()).sub(wrist.parent.getWorldPosition(new THREE.Vector3()));
          const handYaw=Math.atan2(fingerLine.x,fingerLine.z);
          const level=new THREE.Quaternion().setFromEuler(new THREE.Euler(.42*down,handYaw,-.48*down,"YXZ"));
          const fore=wrist.parent;
          const local=fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(level).multiply(this.palmBasis);
          const axis=wrist.position.clone().normalize();
          const delta=local.clone().multiply(wrist.quaternion.clone().invert());
          if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
          const twist=2*Math.atan2(delta.x*axis.x+delta.y*axis.y+delta.z*axis.z,delta.w);
          this.saveRotation(fore);
          fore.rotateOnAxis(axis,THREE.MathUtils.clamp(twist*.58,-1.1,1.1));
          wrist.quaternion.copy(fore.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(level).multiply(this.palmBasis);
        }
      } else {
        if(!drawing) this.drawDot.set(input.puckX,.038,input.puckZ);
        const d=drawStance(drawing?.44-this.drawTime:-(input.drawIn??.3),this.offset,this.drawWinner);
        const turn=.32*d.torque-.16*d.coil;
        this.adjustHipHeight(-d.depth,0,0,.16*turn,.17*d.coil-.27*d.torque,
          .16*d.planted+.30*d.dip,.24*d.planted);
        pose("Pelvis",0,.39*turn,0);
        pose("Spine",.066*d.planted+d.dip,0,.11*d.torque-.056*d.coil);
        pose("Chest",-.065*d.planted,-.16*d.planted+turn,0);
        pose("Neck",-.16*d.dip,-.16*turn,0);
        pose("Head",.14*d.planted-.153*d.watch-.20*d.dip,.075*d.planted-.66*turn,0);
        pose("UpperArm.R",-.12*d.torque,0,-.09*d.torque);

      }
    } else if(st==="faceoff-ready" && this.role==="skater"){
      const near=1-THREE.MathUtils.smoothstep(Math.hypot(input.puckX-input.x,input.puckZ-input.z),3,10);
      const set=1-ease(input.drawIn??2,.085,.74);
      this.adjustHipHeight(-.069*near*set);
      pose("Spine",near*(.12+.128*set),0,0);
      pose("Chest",0,(.09+.071*set)*source.hs*near,0);
      pose("Head",-.08*near,0,0);
    } else if(this.role==="skater" && input.railTap && st==="bench-reach"){
      pose("Chest",.11*input.railTap.weight,0,0);
      pose("Head",.09,0,0);
    } else if(this.role==="skater" && celebrating){
      // Arms are solved after the skate and shoulder constraints below.
    } else if(this.role==="skater" && st==="bench-ready"){
      const track=THREE.MathUtils.clamp(Math.atan2(input.puckX-input.x,Math.max(2,input.puckZ-input.z)),-1,1);
      // Check the lane before stepping over. The upper body leads the
      // hips, then settles as both skates arrive at the boards.
      const turn=Math.tanh(input.vx*.48);
      const forward=THREE.MathUtils.clamp(input.vz*.33,0,1);
      const step=Math.sin(this.motionTime*7.7+this.offset*6)*Math.abs(turn);
      pose("Spine",.08+.063*forward,.095*turn,.044*step);
      pose("Chest",.028*forward,.13*turn+.06*track,-.034*step);
      pose("Head",-.10-.067*forward,.32*track-.12*turn,.037*turn);
      pose("UpperArm.L",-.16-.095*forward,0,.10+.056*step);
    } else if(this.role==="skater" && st==="seated"){
      const track=Math.atan2(input.puckX-input.x,Math.max(2,input.puckZ-input.z));
      const breath=Math.sin(this.motionTime*1.4+this.offset*9);
      const lean=.08*Math.sin(52*this.offset)+this.perch*.16+.025*breath;
      const aside=Math.sin(this.offset*91);
      const glance=ease(Math.sin(this.motionTime*.91+this.offset*23),.82,.995)*(1-this.perch);
      pose("Spine",lean-.076,.068*aside,.065*aside);
      pose("Chest",.067+.018*breath,.18*track,0);
      pose("Head",-.11-.76*lean+.062*glance,.51*track+.42*glance*aside,.034*breath);
      pose("UpperArm.L",-.08-.04*this.offset,0,.04);
      pose("Forearm.R",.10+.035*breath,0,0);
    } else if(this.role==="coach" && st!=="coach-review"){
      const scan=Math.atan2((input.lookX??input.puckX)-input.x,Math.max(1,(input.lookZ??input.puckZ)-input.z));
      const staff=this.identity?.name;
      const assistant=staff==="Forwards coach"||staff==="Defence coach";
      const head=staff==="Head coach", speaking=input.lookX!==undefined;
      const t=this.motionTime+this.offset*19;
      const calm=st==="coach-idle" && !speaking;
      const consult=assistant && calm ? ease(Math.sin(t*.8),.54,.94) : 0;
      const notes=this.readTablet=THREE.MathUtils.damp(this.readTablet,consult,5,animDt);
      const signal=this.gesture=THREE.MathUtils.damp(this.gesture,st==="coach-point"?1:0,9,animDt);
      const clap=this.applaud=THREE.MathUtils.damp(this.applaud,st==="coach-clap"?1:0,11,animDt);
      const nod=st==="coach-despair"?.38:speaking?.083*Math.sin(t*7):.028*Math.cos(t*2.7);
      pose("Head",.027+nod+.335*notes,.48*scan*(1-notes)-.105*notes,.031*Math.sin(t*1.5));
      const apart=.057+.132*(.5+.5*Math.cos(t*14.1));
      for(const hand of ["L","R"] as const){
        const sign=hand==="L"?1:-1, free=hand==="L";
        const rest=assistant&&!free?
          new THREE.Vector3(-.193+.053*notes,1.023+.183*notes,.265+.043*notes):
          new THREE.Vector3(sign*(.252+.046*Math.cos(t*1.4)),.862+.022*Math.sin(t*2.43),.16+.048*Math.cos(t*1.2));
        if(head)rest.lerp(new THREE.Vector3(.13*sign,1.013,.27),.56+.43*Math.sin(t*.86));
        if(free){
          rest.lerp(new THREE.Vector3(.129,1.317+.011*Math.cos(t*9),.33),notes);
          rest.lerp(new THREE.Vector3(.215+.22*Math.sin(scan),1.36+.07*Math.sin(t*5.7),.539),signal);
        }
        rest.lerp(new THREE.Vector3(sign*apart,1.286+.029*Math.cos(t*7),.355),clap);
        this.reachArm(hand,rest,new THREE.Vector3(sign*.425,1.08,.016));
        // Keep the screen turned toward its reader independently of the
        // elbow pole. The free fingertips approach it from above.
        const palm=this.bones.get("Hand."+hand);
        if(assistant && palm?.parent && (!free||notes>.001)){
          const facing=free?new THREE.Euler(.71,-1.23,.32,"YXZ"):
            new THREE.Euler(-.21-.37*notes,.19-.12*notes,-.064,"YXZ");
          const target=this.modelRotation(palm.parent).invert()
            .multiply(new THREE.Quaternion().setFromEuler(facing));
          this.saveRotation(palm);
          palm.quaternion.slerp(target,free?notes*(1-signal):1);
        }
      }
    } else if(this.role==="goalie" && this.busy<=0){
      const depth=Math.hypot(input.puckX-input.x,input.puckZ-input.z);
      const set=1-THREE.MathUtils.smoothstep(depth,6,21);
      const slide=THREE.MathUtils.clamp((input.vx*Math.cos(source.yaw)-input.vz*Math.sin(source.yaw))/3,-1,1);
      const weight=Math.abs(slide)*set;
      const square=Math.sin(Math.atan2(input.puckX-input.x,input.puckZ-input.z)-source.yaw);
      pose("Head",-.06*set,.32*square,0);
      pose("Forearm.L",-.09*set,.045*square,.075*set);
      pose("Pelvis",.04*set,0,-.065*slide*set);
      pose("Thigh."+(slide>0 ? "R" : "L"),-.12*weight,0,.065*slide*set);
      pose("Spine",.025*set,0,-.067*slide);
      pose("UpperArm.L",-.07*set,0,.09*set);
      pose("UpperArm.R",-.05*set,0,-.07*set);
    } else if(this.role==="goalie" && this.savePose){
      // Push off the far edge. The lead shoulder reaches first, the
      // chest absorbs contact and the eyes leave for the rebound.
      const s=this.savePose;
      const lunge=s.side*s.edge*s.load;
      const turn=this.reboundSide*s.turn;
      const follow=this.padSlide.load*s.drop;
      const brake=this.padSlide.brake*s.drop;
      pose("Pelvis",.048*Math.abs(brake),-.082*follow,.045*follow);
      pose("Chest",.074*Math.abs(brake),.11*follow,-.116*follow-.14*brake);
      pose("Neck",-.052*Math.abs(brake),-.046*follow,.093*follow+.105*brake);
      pose("Spine",.038*s.load-.096*s.absorb+.10*s.low*s.settle,.074*lunge,-.126*lunge);
      pose("Chest",.068*s.low*s.reach+.132*s.low*s.settle,.085*lunge+.135*turn,-.089*lunge-.076*turn);
      pose("Neck",-.047*s.load+.145*s.low*s.settle,.19*turn,.051*lunge);
      pose("Head",.048*s.absorb,.077*s.side*s.reach+.14*turn,.067*lunge);
    }
  }

  private applyGoalReaction(
    celebrating: boolean, st: RigState, input: RigInput, animDt: number,
    gesture: ReturnType<typeof goalGesture> | undefined, beat: ReturnType<typeof glideBeat> | undefined,
    reaction: number, sweep: number, punch: number, crestTap: number,
    listen: number, salute: number, style: string
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="skater" && (celebrating || st==="dejected")){
      // Hold the knob in the top glove. The free glove moves independently
      // only after it has left the shaft. Mirroring is applied by the parent.
      const glove=this.bones.get("Hand.L"),top=this.bones.get("Hand.R");
      const target=new THREE.Vector3(input.x,0,input.z);
      this.playingGrip(target,false,false,0,input,animDt);
      if(celebrating && top?.parent && glove && this.palmRest && this.shaftRest){
        // The elbow rotates in the IK solve. Interpolate the stick in body
        // space, or that elbow rotation will also whip the blade upward.
        const initialPalm=this.modelRotation(top);
        const lift=gesture && !beat ? ease(reaction,.08,.56):ease(reaction,.19,.64);
        const meet=st==="hug"?ease(this.reactionAge,.05,.48):0;
        const open=st==="hug" ? ease(this.reactionAge,0,.32) : lift;
        const tuck=sweep;
        const center=this.visual!.worldToLocal(glove.getWorldPosition(new THREE.Vector3()));
        const arc=Math.sin(Math.PI*lift);
        // The elbow opens to the outside first. The fist then travels
        // above it and decelerates before the arm folds back to the ribs.
        const raised=new THREE.Vector3(.36+.067*punch-.103*tuck+.14*arc,1.29+.457*punch-.346*tuck,.464-.037*punch+.085*tuck);
        const knock=Math.pow(Math.cos((reaction-.65)*Math.PI/.39),4);
        raised.lerp(new THREE.Vector3(.095,1.34,.51-.105*knock),crestTap);
        raised.lerp(new THREE.Vector3(.31,1.63,.304),listen);
        raised.lerp(new THREE.Vector3(.389,1.791,.396),salute);
        if(gesture){
          const {wide,dip,shout,pull,salute,wave,fist,tuck}=gesture;
          if(style==="nod")raised.set(.265,1.01+.095*gesture.nod,.42);
          if(style==="wings")raised.lerp(new THREE.Vector3(.886,1.60,.135),wide);
          if(style==="roar")raised.set(.31+.155*shout-.086*pull,
            1.24-.245*dip+.47*shout-.346*pull,.493-.154*pull);
          if(style==="salute")raised.set(.25+.154*wave,1.28+.115*salute+.523*wave,.447-.14*wave);
          if(style==="pump")raised.set(.40+.074*fist-.094*tuck,1.29+.664*fist-.246*tuck,.46-.248*fist-.148*tuck);
        }
        if(beat){
          raised.y-=.50*beat.wind;
          raised.lerp(new THREE.Vector3(.55,1.37+.53*beat.fist,.19+.28*beat.wind),beat.set);
        }
        // A brief pat on a teammate's shoulder or helmet, then relax the
        // elbow. Offset each touch to avoid a simultaneous team-wide wave.
        const arrival=this.reactionAge-.18*this.offset;
        const pat=ease(arrival,0,.23)*(1-ease(arrival,.38,.76));
        const high=this.offset>.58;
        const handHeight=(high?1.54:1.28)+pat*(high?.14:.13);
        raised.lerp(new THREE.Vector3(.26-.16*pat,handHeight,.49+.22*pat),meet);
        this.reachArm("L",center.lerp(raised,open),new THREE.Vector3(.59+.065*arc,1.197+.141*punch+.094*salute-.131*tuck,.204+.078*meet));
        // Keep the glove aligned with the forearm after it releases the shaft.
        const neutral=this.armRest.get(glove);
        if(neutral){
          this.saveRotation(glove);
          glove.quaternion.slerp(neutral,.84*open);
        }
        const start=this.visual!.worldToLocal(top.getWorldPosition(new THREE.Vector3()));
        const wristTarget=new THREE.Vector3(-.47-.045*punch,1.01+.04*punch-.045*meet+.03*salute,.36-.13*meet-.04*sweep);
        if(gesture){
          const {wide,dip,shout,pull,salute}=gesture;
          if(style==="wings")wristTarget.lerp(new THREE.Vector3(-.84,1.56,.14),wide);
          if(style==="roar")wristTarget.set(-.44-.085*shout,1.14-.245*dip+.347*shout-.266*pull,.396-.119*pull);
          if(style==="salute")wristTarget.lerp(new THREE.Vector3(-.62,1.535,.274),salute);
          if(style==="nod")wristTarget.set(-.36,1.04,.46);
        }
        if(beat?.flip){
          wristTarget.y-=.17*beat.wind+.14*beat.catchLoad;
          wristTarget.lerp(new THREE.Vector3(-.61,1.79,.30),beat.lift);
          wristTarget.y-=.13*(flight(reaction)?.open??0);
        }
        this.reachArm("R",start.lerp(wristTarget,open),
          new THREE.Vector3(-.54-.105*(beat?.set??0),1.06+.29*(beat?.lift??0)+
            (gesture?.wide??0)*.35+(gesture?.salute??0)*.17,.02));
        const axis=this.shaftRest.clone().normalize();
        // Roll the blade out away from the embrace. Pointing the shaft
        // straight forward drove the stick through the next player's knees.
        const desired=new THREE.Vector3(-.75-.10*salute,-.58+.10*salute,.52-.65*meet-.12*salute).normalize();
        // The stick hand rolls out during the lift. The shaft remains
        // attached and is swept away from the scorer's face and teammates.
        if(gesture){
          const {wide,salute,shout,dip,pull}=gesture;
          if(wide || salute){
            // Interpolate elevation, not opposite directions: the latter
            // rotate fastest exactly as the blade passes shoulder height.
            const up=wide?ease(reaction,.35,.99)*(1-ease(reaction,1.42,2.18)):
              ease(reaction,.29,.98)*(1-ease(reaction,1.21,2.15));
            const pitch=-.565+(wide?1.41:1.9)*up;
            const yaw=-.95-.4*up;
            desired.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
          }
          if(style==="roar")desired.set(-.78,-.46+.2*dip+.90*shout-.36*pull,.38).normalize();
          if(style==="nod")desired.set(-.52,-.65,.55).normalize();
        }
        if(input.goalGroup){
          const palm=top.getWorldPosition(new THREE.Vector3());
          const edge=boardEdge(palm.x,palm.z),m=this.visual!.matrixWorld.elements;
          this.visual!.worldToLocal(palm);
          const legs:LaneBody[]=[];
          for(const mate of input.goalGroup){
            const body=this.visual!.worldToLocal(new THREE.Vector3(mate.x,.55,mate.z));
            legs.push({x:body.x-palm.x,z:body.z-palm.z,r:.48});
          }
          const wall=edge.distance<1.88?{x:m[0]*edge.nx+m[2]*edge.nz,z:m[8]*edge.nx+m[10]*edge.nz,
            r:edge.distance-.18}:undefined;
          const radius=Math.hypot(desired.x,desired.z);
          const yaw=celebrationLane(Math.atan2(desired.x,desired.z),this.outsideStickYaw,
            this.shaftRest.length()*radius+.12,legs,wall,animDt);
          this.outsideStickYaw=yaw;
          desired.set(radius*Math.sin(yaw),desired.y,radius*Math.cos(yaw));
        }
        if(beat?.flip){
          this.bones.get("StickSlide")?.position.multiplyScalar(1-beat.set);
          desired.lerp(new THREE.Vector3(-.085,.15,1).normalize(),beat.set).normalize();
        }
        const turn=new THREE.Quaternion().setFromUnitVectors(axis,desired);
        const toLocal=this.modelRotation(top.parent).invert();
        this.saveRotation(top);
        top.quaternion.copy(toLocal.multiply(initialPalm.slerp(turn.multiply(this.palmRest),open)));
      }
    }
  }

  private trackGoalieGaze(
    st: RigState, input: RigInput, source: RigSource,
    animDt: number
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.role==="goalie" && (st==="play" || st==="goalie-hold" || st==="goalie-beaten" || st==="faceoff-ready")){
      // Aim from the actual mask after the torso solve. Filter the gaze,
      // not the additive angle: changing clip or entering a stoppage must
      // never snap the eyes from the puck back to the middle of the rink.
      const head=this.bones.get("Head"),neck=this.bones.get("Neck");
      if(head?.parent && neck?.parent && this.gazeBind){
        const forward=this.gazeBind.clone().applyQuaternion(this.modelRotation(head));
        const right=new THREE.Vector3(forward.z,0,-forward.x).normalize();
        const dx=input.puckX-input.x,dz=input.puckZ-input.z;
        const distance=Math.hypot(dx,dz);
        const save=this.savePose;
        const clamp=THREE.MathUtils.clamp;
        const direction=Math.atan2(dx,dz)-source.yaw;
        const lane=Math.atan2(Math.sin(direction),Math.cos(direction));
        let gaze=clamp(lane,-1.03,1.03);
        let goal=-.074-.282*(1-ease(distance,.65,6.1))-
          (save ? (.10+.14*save.low)*save.reach+.21*save.low*save.settle:0);
        if(st==="goalie-beaten"){
          const age=input.goalAge??this.beatenAge;
          const back=ease(age,.04,.48)*(1-ease(age,1.41,2.38));
          gaze=this.beatenSide*(.34+1.05*back);
          goal=-.25-.17*ease(age,.69,1.39);
        }else if(save){
          const catchAt=save.side*(.73-.22*save.low);
          gaze=THREE.MathUtils.lerp(gaze,catchAt,Math.max(save.read,save.reach));
          gaze=THREE.MathUtils.lerp(gaze,.26*(1-save.low),save.settle);
          gaze=THREE.MathUtils.lerp(gaze,this.reboundSide*.82,save.turn*.69);
        }
        const track=THREE.MathUtils.damp(this.maskYaw,gaze,16,animDt)-this.maskYaw;
        this.maskYaw+=clamp(track,-7.2*animDt,7.2*animDt);
        this.maskPitch=THREE.MathUtils.damp(this.maskPitch,goal,18,animDt);
        const pitch=Math.asin(THREE.MathUtils.clamp(forward.y,-1,1));
        const tilt=clamp(pitch-this.maskPitch,-.47,.73);
        const turn=clamp(this.maskYaw-Math.atan2(forward.x,forward.z),-1.08,1.08);
        for(const joint of [neck,head]){
          this.saveRotation(joint);
          const basis=this.modelRotation(joint.parent!).invert();
          const local=right.clone().applyQuaternion(basis);
          const share=joint===neck?.35:.65;
          joint.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local,tilt*share));
          joint.quaternion.premultiply(new THREE.Quaternion()
            .setFromAxisAngle(local.set(0,1,0).applyQuaternion(basis),turn*share));
        }
      }
    }
  }

  private setPaddleHeight(
    st: RigState
  ){
    const ease=THREE.MathUtils.smoothstep;
    if(this.paddle && this.savePose && (st==="play" || st==="goalie-hold" || st==="faceoff-ready" || st==="goalie-beaten")){
      const {hand,sole}=this.paddle,rest=this.goaliePalmBasis.get("R");
      if(rest && hand.parent){
        const parent=this.modelRotation(hand.parent).invert();
        const s=this.savePose;
        // Sweep with the blade through the middle instead of reaching
        // across the body with the blocker. Use the actual blade midpoint
        // and wrist height so the same shot works at different builds.
        if(!this.paddle.mid){
          const box=new THREE.Box3();
          for(const pt of sole)box.expandByPoint(pt.clone().applyQuaternion(rest));
          this.paddle.mid=box.getCenter(new THREE.Vector3()).setY(box.min.y);
        }
        const sweep=s.low*s.reach*(1-ease(Math.abs(this.saveAcross),.32,.56));
        const blocker=s.reach*(1-s.low)*(1-ease(this.saveHeight,.5,.75))*(1-ease(this.saveAcross,-.32,-.06));
        let yaw=-.17*this.goaliePush+.31*this.reboundSide*s.turn+.095*this.nearPost+.29*blocker+
          .12*this.rushSet*this.maskTrack*(1-s.load);
        if(sweep>.001){
          const mid=this.paddle.mid;
          const grip=this.visual!.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
          const height=grip.y+(this.visual!.position.y-.004)/this.visual!.scale.y;
          const radius=Math.sqrt(Math.max(.01,mid.lengthSq()-height*height));
          const hit=this.saveAcross/this.visual!.scale.x-grip.x;
          const target=Math.asin(THREE.MathUtils.clamp(hit/radius,-1,1))-
            Math.asin(THREE.MathUtils.clamp(mid.x/radius,-1,1));
          yaw=THREE.MathUtils.lerp(yaw,target,sweep);
        }
        if(this.outletAge<1)yaw+=.42*Math.sin(2*Math.PI*this.outletAge)*(1-this.outletAge);
        yaw=THREE.MathUtils.clamp(yaw,-.45,.45);
        const base=parent.multiply(new THREE.Quaternion().setFromAxisAngle(this.padAxis.set(0,1,0),yaw));
        const orient=(pitch:number)=>{
          hand.quaternion.setFromAxisAngle(this.padAxis.set(1,0,0),-pitch).multiply(rest).premultiply(base);
          hand.updateWorldMatrix(false,false);
          return lowestContact(sole,hand.matrixWorld);
        };
        hand.parent.updateWorldMatrix(true,false);
        this.saveRotation(hand);
        let lo=0,hi=1.49;
        if(orient(lo)<.004){
          for(let j=0;j<10;j++){
            const mid=(lo+hi)*.5;
            if(orient(mid)<.004)lo=mid;else hi=mid;
          }
          orient(hi);
        }
      }
    }
  }

  private settleCuffs(
    st: RigState, input: RigInput, lift: number, celebrating: boolean,
    reaction: number, animDt: number, beat: ReturnType<typeof glideBeat> | undefined
  ){
    const ease=THREE.MathUtils.smoothstep;
    const scrap=input.scrap;
    for(const link of this.wristLinks){
      const d=this.wristDelta.copy(link.hand.quaternion).multiply(link.inverse);
      const projection=d.x*link.axis.x+d.y*link.axis.y+d.z*link.axis.z;
      const angle=2*Math.atan2(projection,d.w);
      const tool=this.role==="skater"?this.bones.get("StickSlide"):undefined;
      const mounted=tool?.parent===link.hand;
      const grasp=(st==="play" || st==="faceoff-ready" || st==="faceoff-stance")&&!scrap&&!input.railTap&&!lift&&(input.brokenAge??0)<=.2;
      const free=mounted ? 0 : celebrating ? ease(reaction,.18,.55) :
        this.handExchange.recovery(this.freeArm).align;
      const gripping=grasp && (mounted || free<1) ? link.handle : undefined;
      const braced=grasp && this.stickRank<3 ? Math.max(this.contactTuck,this.guard.weight*.72) : 0;
      if(grasp)link.motion.begin(animDt,braced,!!input.strike || !!input.wristContact || !!input.passDelivery || !!input.shooting);
      else link.motion.reset();
      let twist=THREE.MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle))*.65,-1.05,1.05);
      if(gripping){
        const roll=this.wristFit.gripRoll(link.hand,link.axis,link.inverse,gripping,mounted?tool:undefined);
        const delta=roll-link.roll;
        const nearest=link.roll+Math.atan2(Math.sin(delta),Math.cos(delta));
        // Roll the forearm into the grip before the fingers close. A
        // small residual turn is left to the wrist. The palm doesn't
        // suddenly change reference when the guide touches the stick.
        twist=THREE.MathUtils.lerp(THREE.MathUtils.clamp(.84*nearest,-1.35,1.35),twist,free);
      }
      const nextRoll=THREE.MathUtils.damp(link.roll,twist,gripping?24-9*braced:14,animDt);
      const turnLimit=(this.stickRank===3?13:8-3.4*braced)*animDt;
      link.roll=grasp?THREE.MathUtils.clamp(nextRoll,link.roll-turnLimit,link.roll+turnLimit):nextRoll;
      this.forearmTwist.setFromAxisAngle(link.axis,link.roll);
      this.saveRotation(link.fore);this.saveRotation(link.hand);
      link.fore.quaternion.multiply(this.forearmTwist);
      link.hand.quaternion.premultiply(this.forearmTwist.invert());
      if(this.role==="skater"){
        const slider=tool;
        const top=mounted;
        if(top && slider)this.saveRotation(slider);
        if(grasp)this.transportForearm(link);
        this.wristFit.apply(link.hand,link.axis,link.inverse,top?slider:undefined,
          free, grasp ? link.handle : undefined, grasp ? link.motion : undefined);
        if(top && slider && gripping && this.buttSocket && this.tapeCentre && this.shaftRest && this.palmRest){
          const shaft=this.shaftRest.clone().normalize().applyQuaternion(this.palmRest.clone().invert()).applyQuaternion(slider.quaternion);
          const delta=this.buttSocket.clone().sub(this.tapeCentre.clone().applyQuaternion(slider.quaternion).multiplyScalar(slider.scale.x));
          delta.addScaledVector(shaft,-delta.dot(shaft));
          // Pivot about the heel so seating the fingers cannot move a contact.
          const span=this.shaftRest.length()*slider.scale.x+slider.position.dot(shaft);
          const tip=shaft.clone().multiplyScalar(span).sub(delta).normalize();
          slider.position.add(delta);
          slider.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(shaft,tip));
        }
        if(top && slider){
          // A single orientation for the tape, the shaft and the heel.
          // Mixing wrist rotation into a sliding handle produces a kink.
          const knob=this.bones.get("StickKnob");
          if(knob){
            this.saveRotation(knob);
            knob.quaternion.copy(slider.quaternion);
            const arc=beat?.flip?flight(reaction):undefined;
            if(arc && this.shaftRest && this.palmRest){
              // A rigid flip, never rotate the glove through a full turn.
              // Use the two identical bind frames for the airborne stick so
              // the grip tape and blade cannot drift apart on either hand.
              const palm=this.modelRotation(link.hand);
              const axis=this.shaftRest.clone().applyQuaternion(this.palmRest.clone().invert());
              const pivot=axis.applyQuaternion(slider.quaternion).applyQuaternion(palm).multiplyScalar(.39);
              const spin=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),arc.angle);
              const shift=pivot.clone().sub(pivot.clone().applyQuaternion(spin));
              shift.y+=arc.rise/this.visual!.scale.y+.13*arc.open;
              shift.x-=arc.out;
              const inverse=palm.clone().invert();
              slider.position.copy(shift.applyQuaternion(inverse));
              slider.quaternion.premultiply(inverse.multiply(spin).multiply(palm));
              knob.position.copy(slider.position);
              knob.quaternion.copy(slider.quaternion);
            }
          }
        }
      }
    }
  }

  update(dt: number, animDt: number, input: RigInput) {
    this.officialRelease=Math.max(0,this.officialRelease-animDt);
    if(this.currentState==="play")this.benchSeat=undefined;
    if(this.flightRead && animDt>0){
      const read=this.flightRead;
      if(read.seconds<=read.window+animDt*.5){
        this.trigger("save",{x:read.x-input.x,z:read.z-input.z},read.height);
        if(read.goal){
          // This coordinate lies behind the goalie. Reach along the
          // lane in front of the pads without attaching the puck.
          this.saveAcross*=.79;
          this.saveForward=.285;
          this.saveHeight=Math.max(0,read.height-.108);
          this.arrival=Math.max(.094,read.seconds)+.082;
        }else{
          this.shotPlane=read;
          this.arrival=Math.max(.094,read.seconds);
        }
      }else read.seconds-=animDt;
    }
    this.setTimer=Math.max(0,this.setTimer-animDt);
    this.setWeight=THREE.MathUtils.damp(this.setWeight,this.setTimer>0 ? 1 : 0,10,animDt);
    this.drawTime=Math.max(0,this.drawTime-animDt);
    const drawing=this.drawTime>0;
    // Once the skates bite, turn the mask and shoulders, not the entire
    // goalie. Looking through the travelling puck used to spin both pads
    // towards the net while the glove was still closing.
    if(this.role==="goalie"){
      const freeze=this.catchClosed && this.currentState==="goalie-hold";
      if(this.freezePose && !freeze)this.coverAge=Math.min(.279,this.coverAge);
      this.freezePose=freeze;
      const edge=Math.abs(input.puckZ);
      const onPost=this.currentState==="play" && Math.abs(input.x)>24.8 &&
        Math.sign(input.x)*input.puckX>25 && edge>.34 && edge<5.3 && !input.hasPuck;
      const near=onPost?Math.sign(input.puckZ*input.x)*
        THREE.MathUtils.smoothstep(edge,.34,1.14)*(1-THREE.MathUtils.smoothstep(edge,3.8,5.3)):0;
      this.nearPost=THREE.MathUtils.damp(this.nearPost,near,near?10:12,animDt);
      if(freeze || this.beatenAge<1.88 || this.saveReachAge<this.arrival+.1 && this.reboundAge>.75)
        input={...input,face:this.squareYaw};
    }
    if(this.impact>0 && this.currentState==="play" && this.role==="skater"){
      const elapsed=this.contactDuration-this.impact;
      const unweight=THREE.MathUtils.smoothstep(elapsed,.084,this.absorbingHit?.41:.26);
      input={...input,impactPlant:(1-unweight)*Math.min(1,this.contactWeight)};
    }
    // A hit, turnover or shot veto can interrupt the load. Only a
    // recorded contact may start the follow-through on a tracked wrist.
    if(this.trackedWrist && input.shooting?.kind!=="wrist" && this.wristAge<WRIST_RELEASE){
      this.wristAge=WRIST_END;
      this.busy=0;this.bladeRoll=0;
    }
    this.trackedWrist=input.shooting?.kind==="wrist";
    if(this.trackedWrist)this.wristAim=input.shooting!.aim;
    this.driver.update(dt, animDt, drawing ? {...input,face:this.drawYaw} :
      this.wristAge<WRIST_END && !input.bladeAim && !input.shooting ? {...input,shotFacing:this.wristAim} : input);
    if (!this.visual || !this.mixer || !this.root.visible) return;
    const source = this.driver.skeletonSource();
    const speedChange = (source.speed-this.previousSpeed) / Math.max(dt, 1/360);
    const angularSpeed = Math.sin(source.yaw-this.previousYaw) / Math.max(dt,.016);
    const turnRate = Math.abs(angularSpeed);
    this.previousSpeed = source.speed;
    this.saveReachAge=Math.min(1,this.saveReachAge+animDt);
    this.coverAge=Math.min(1,this.coverAge+animDt);
    if(this.role==="goalie"){
      this.reboundAge=Math.min(1,this.reboundAge+animDt);
      this.beatenAge=Math.min(2,this.beatenAge+animDt);
      this.savePose=saveMotion(this.saveReachAge,this.arrival,this.saveAcross,this.saveHeight,
        this.reboundAge,this.coverAge,this.catchClosed && this.currentState==="goalie-hold",this.initialSeal,this.beatenAge);
      const lateral=input.vx*Math.cos(source.yaw)-input.vz*Math.sin(source.yaw);
      this.padSlide.step(animDt,lateral,this.savePose.drop,this.nearPost);
    }
    this.previousYaw = source.yaw;
    const longitudinal=input.vx*Math.sin(source.yaw)+input.vz*Math.cos(source.yaw);
    if(this.clothMeshes.length){
      const active=this.currentState==="play";
      const lateral=input.vx*Math.cos(source.yaw)-input.vz*Math.sin(source.yaw);
      const drag=active ? THREE.MathUtils.clamp(longitudinal*.085+speedChange*.058,-.84,1) : 0;
      const turn=active ? THREE.MathUtils.clamp((-lateral*.14+angularSpeed*source.speed*.055)*source.hs,-1,1) : 0;
      this.hemDrag=THREE.MathUtils.damp(this.hemDrag,drag,6,animDt);
      this.hemTurn=THREE.MathUtils.damp(this.hemTurn,turn,7,animDt);
      for(const cloth of this.clothMeshes){
        cloth.morphTargetInfluences![0]=this.hemDrag;
        cloth.morphTargetInfluences![1]=this.hemTurn;
      }
    }
    const onEdge=this.role==="skater" && this.currentState==="play";
    if(onEdge)this.edges.advance(input.vx,input.vz,source.yaw,source.hs,source.stopping,
      Math.min(1,Math.max(this.edgeSet,this.press,input.padContact?.load??0)),animDt,
      this.root.rotation.y,input.tracked?input:undefined);
    else this.edges.reset();
    const retreat=onEdge?this.edges.reverse:0;
    // Filter the load on the edges, independently from the playback phase.
    // Negative load is a braking stride, positive load drives the next push.
    // A check can increase ground speed with both feet planted. Use the
    // simulated effort for propulsion and retain deceleration for the stop.
    const loadTarget = onEdge
      ? input.push !== undefined && (input.push>0 || speedChange>=0)
        ? input.push : THREE.MathUtils.clamp(speedChange / 5,-1,1)
      : 0;
    this.plantedLoad=THREE.MathUtils.damp(this.plantedLoad,loadTarget,loadTarget>0 && source.speed<3?15:8,animDt);
    this.shoulderLoad=THREE.MathUtils.damp(this.shoulderLoad,this.plantedLoad,4.2,animDt);
    const settled = 1-THREE.MathUtils.smoothstep(speedChange, .3, 3.3);
    const straight = 1-THREE.MathUtils.smoothstep(turnRate, .35, 2.15);
    const clearIce = THREE.MathUtils.smoothstep(input.pressure ?? 8, 1.2, 3.4);
    // Stand into a short pickup instead of reaching above the shoulder.
    // The leg solve below keeps each runner planted as the pelvis rises.
    const shortTouch=this.role==="skater" && input.hasPuck && !input.strike &&
      this.currentState==="play" && !input.shooting && input.bladeAim;
    // Recover height on a tight touch even on a breakaway. A loaded
    // shaft is the signal to open the hips, independent of defenders.
    const gather=shortTouch ? Math.max(
      (1-.32*clearIce)*(1-THREE.MathUtils.smoothstep(
        Math.hypot(shortTouch.x-input.x,shortTouch.z-input.z),.59,1.04)),
      THREE.MathUtils.smoothstep(this.carryInset,.075,.27)):0;
    this.gatherHandle=THREE.MathUtils.damp(this.gatherHandle,gather,gather>this.gatherHandle?14:9,animDt);
    this.blockTime=input.hasPuck||input.receiving ? 0:Math.max(0,this.blockTime-animDt);
    // On slow frames the clip clock can advance faster than the feed.
    // Drive the load from the same subframe as the puck until it is released.
    const wasShooting=this.wristAge<WRIST_END;
    this.wristAge=input.windupAge ?? Math.min(WRIST_END,this.wristAge+animDt);
    const wrist=this.wristAge<WRIST_END;
    // A feed jump across release must not leave the old action blocking
    // the two-hand solve for one frame when the recovery clock expires.
    if(wasShooting && !wrist)this.busy=0;
    const pass=input.passDelivery;
    if(pass && !wrist && this.currentState==="play"){
      this.trackedPass=true;
      this.passDirection.set(pass.x,0,pass.z);
      this.passTime=.2-pass.age;
    }else{
      this.passTime=this.trackedPass?0:Math.max(0,this.passTime-animDt);
      this.trackedPass=false;
    }
    this.refitStrike=undefined;
    this.shotTape=undefined;
    this.handlingDrag=this.currentState==="play" && !!input.hasPuck && !!input.bladeAim &&
      !input.passDelivery && !input.strike && !input.wristContact && !input.shooting && !input.dig;
    if(!this.handlingDrag)this.dragActive=false;
    this.pickupSeat=undefined;
    this.stickRank=4;
    this.yieldingHand.lerp(this.guardPressure,1-Math.exp(-animDt*(this.guardPressure.lengthSq()>.000001?39:16)));
    this.guardPressure.setScalar(0);
    this.shaftLoad=THREE.MathUtils.damp(this.shaftLoad,this.shaftPulse,this.shaftPulse>this.shaftLoad?25:10,animDt);
    this.shaftPulse=0;
    const handling=!!input.brace || !!input.strike || wrist || this.passTime>0 || this.catchTime>0 || this.blockTime>0 || this.shotTime>0;
    if(onEdge)this.posture.update(input,source.speed,this.plantedLoad,turnRate,this.edges.bank,
      retreat,this.edges.coast,handling || this.busy>0 || source.stopping || this.pokeTime>0 ||
      this.impact>0 || this.drawTime>0 || this.press>.08 || this.edgeSet>.15,this.offset,animDt,input.bladeAim ?
      ((input.bladeAim.x-input.x)*Math.cos(source.yaw)-(input.bladeAim.z-input.z)*Math.sin(source.yaw))*source.hs : 0);
    else this.posture.reset();
    const upright = this.role === "skater" && this.currentState === "play" && !source.stopping && !handling && this.busy<=0
      ? THREE.MathUtils.smoothstep(source.speed,.65,2)* (1-THREE.MathUtils.smoothstep(source.speed,4.2,6.2))*settled * straight * clearIce * (1-.68*retreat) * (input.hasPuck ? .58 : 1)
      : 0;
    const carryCoast=onEdge && !handling && this.busy<=0 && !source.stopping ?
      this.edges.coast*clearIce*(input.hasPuck?.52:.79) : 0;
    this.glide += (Math.max(upright,carryCoast)-this.glide) * (1-Math.exp(-animDt*7));
    this.visual.scale.copy(source.build.scale);
    if (this.role === "skater") this.visual.scale.x *= source.hs;
    else if(this.role==="goalie")this.visual.scale.multiplyScalar(KEEPER_SCALE);
    this.visual.rotation.copy(source.build.rotation);
    this.busy -= animDt;
    this.blendClips(wrist, source, drawing, retreat, animDt);
    this.motionTime+=animDt;
    const effort=wrist || this.shove>.26 || this.recoil>.24 || (this.impact>0 && this.contactWeight>.25) || (this.role==="goalie" && this.busy>0)
      ? 1 : this.currentState==="play" ? Math.max(this.challengeWeight*.66,
          this.edgeSet*.72,.45*Math.max(0,this.plantedLoad)+.31*THREE.MathUtils.smoothstep(source.speed,3,9)) : 0;
    const gazeX=(input.lookX??input.puckX)-input.x,gazeZ=(input.lookZ??input.puckZ)-input.z;
    const gazeBearing=input.shooting?input.shooting.aim:wrist ? this.wristAim : Math.atan2(gazeX,gazeZ);
    const attending=this.currentState==="play" || this.currentState==="faceoff-stance" ||
      this.currentState==="bench-ready" || this.currentState==="seated" || this.currentState==="official-drop";
    let eyeBearing=gazeBearing;
    // The immediate exhale and the call back to the bench are separate.
    // Decay to a grin as the line catches up with the scorer.
    const goalTime=input.goalAge??this.reactionAge;
    const call=(t:number)=>Math.exp(-t*t);
    const joy=this.currentState==="celebrate"?
      input.goalReaction==="nod"?.14+.11*call((goalTime-.85)/.32):
      input.goalReaction==="roar"?.22+.78*call((goalTime-1.14)/.43):
      .35+.6*call((goalTime-.84)/.46)+.45*call((goalTime-1.91)/.31):
      this.currentState==="hug"?.45:this.currentState==="bench-cheer"?.65:0;
    const braceFace=Math.max(this.shove*.65,this.recoil,this.impact>0?this.contactWeight:0,
      (input.loadCheck?.weight??0)*(input.loadCheck?.receiving?.64:.42));
    const pose=(name:string,x:number,y:number,z:number)=>{
      const bone=this.bones.get(name);
      if(!bone || (x===0 && y===0 && z===0))return;
      this.saveRotation(bone);
      this.poseAngles.set(x,y,z,"XYZ");
      bone.quaternion.multiply(this.poseRotation.setFromEuler(this.poseAngles));
    };
    const ease=THREE.MathUtils.smoothstep;
    const gap=Math.hypot(input.puckX-input.x,input.puckZ-input.z);
    this.applyMotionBank(input, goalTime, onEdge, wrist, source, retreat, pose, animDt);
    let {skateWidth,skateDepth,shotBase,load,shotFinish,glideOut,edgeWeight,age}=this.loadAndRelease(input, wrist, gap, animDt, pose, pass, source, onEdge);
    const {impactPressure,shear}=this.applyImpact(input, animDt, source, wrist, pose);
    const {lift,vault}=this.railAndPass(input, drawing, dt, pose, animDt, source, pass);
    const {st,celebrating,beat,punch,sweep,salute,listen,gesture,reaction,crestTap,style}=this.reactionPose(animDt, input, pose);
    const brace=st==="play" && !input.hasPuck && !drawing && this.impact<=0 ? input.brace:undefined;
    if(brace){
      const lock=brace.weight,seal=brace.depth*lock,side=brace.side;
      skateWidth=Math.max(skateWidth,.45*lock);
      pose("Pelvis",.032*lock,-.18*lock*side,-.053*side*seal);
      pose("Spine",.155*lock,.113*lock*side,.107*side*seal);
      pose("Chest",.038*lock,.16*lock*side,.044*side*seal);
      pose("Neck",-.12*lock,-.035*lock*side,0);
      pose("Head",-.08*lock,-.06*side*lock,-.07*side*seal);
    }
    if(this.blockTime>0 && st==="play" && !input.hasPuck){
      // A late deflection checks the shoulders instead of restarting
      // the entire knee drop after the puck is already on its way out.
      const age=.98-this.blockTime;
      const absorb=ease(age,0,.065)*(1-ease(age,.082,.34));
      skateDepth-=.045*absorb;
      pose("Spine",-.105*absorb,0,-.045*absorb);
      pose("Chest",.068*absorb,.137*absorb,0);
      pose("Head",.053*absorb,0,.044*absorb);
    }
    ({skateDepth,edgeWeight,skateWidth}=this.applySkatingStride(st, drawing, wrist, pose, lift, source, input, animDt, pass, shotBase, shotFinish,
      glideOut, retreat, handling, load, skateDepth, edgeWeight, skateWidth));
    // Read the carrier's projected lane. Load the inside edge before contact,
    // then extend the stick while the opposite shoulder counterbalances.
    const {assignment,slot,lanePose,free,skateDepth:depth,skateWidth:width}=this.openIcePose(st, handling, lift, input, source, animDt, skateDepth, skateWidth, pose, drawing,
      wrist);
    skateDepth=depth;skateWidth=width;
    this.applyPuckBattle(st, wrist, input, source, animDt, pose, handling, drawing);
    // The edge takes the load first. Let the far shoulder keep moving
    // and the helmet settle last. Apply this before the two-hand solve.
    const {announcing,pads,bodySpring}=this.balanceAndTrack(animDt, source, st, drawing, lift, input, wrist, pose);
    this.applyGoalieStance(st, animDt, input, source, pose);
    this.applyOfficialSignal(input, animDt, st, source);
    this.applySituationalPose(announcing, st, pose, input, drawing, source, celebrating, animDt);
    this.blendSupport(st, pose, animDt, celebrating, drawing, input, lift, handling, wrist, source, skateDepth,
      pads, edgeWeight, brace, skateWidth, beat);
    this.groundRunners(st, celebrating, punch, sweep, salute, listen, gesture, beat, wrist, age, pads, animDt,
      lift, drawing, assignment, source, handling, input, vault, dt);
    // Secondary clips animate the trunk and legs only. Their authored
    // hand sockets do not match the live tool, even during recovery.
    this.drawAndChange(st, drawing, lift, vault, input, source, wrist, age, animDt, dt);
    this.applyGoalReaction(celebrating, st, input, animDt, gesture, beat, reaction, sweep, punch, crestTap,
      listen, salute, style);
    this.plantPads(st, animDt, lift);
    this.trackGoalieGaze(st, input, source, animDt);
    this.facePlay(st, drawing, wrist, gazeBearing, input, source, eyeBearing, slot, animDt, pose, attending,
      gazeX, gazeZ, braceFace, effort, joy, bodySpring, assignment, lanePose);
    // Secondary clips (a poke, a check or an embrace) can move the wrists
    // after the normal grip solve. Rotate about the top glove rather than
    // translating the blade and stretching the shaft.
    if(this.role==="skater" && this.profile && (this.busy>0 || celebrating || this.impact>0)){
      const anchor=this.bladeAnchors[0]?.[0].bone,hand=this.bones.get("Hand.R");
      if(anchor && hand?.parent){
        anchor.updateWorldMatrix(true,false);
        const low=lowestContact(this.profile.sole,anchor.matrixWorld);
        if(low<-.001){
          const grip=hand.getWorldPosition(new THREE.Vector3());
          let point=new THREE.Vector3(0,Infinity,0);
          for(const local of this.profile.sole){
            const pt=this.bladeSample.copy(local).applyMatrix4(anchor.matrixWorld);
            if(pt.y<point.y)point.copy(pt);
          }
          const base=hand.parent;
          const from=base.worldToLocal(point.clone()).sub(hand.position).normalize();
          const radius=point.distanceTo(grip);
          const along=point.sub(grip);along.y=0;
          const height=.004-grip.y;
          const to=along.setLength(Math.sqrt(Math.max(.001,radius*radius-height*height)));
          to.y=height;
          base.worldToLocal(to.add(grip)).sub(hand.position).normalize();
          this.saveRotation(hand);
          hand.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from,to));
          if(st==="play" && !lift && !input.railTap)this.closeHandle(0,false,false);
        }
      }
    }
    // Solve the paddle after *both* save and free-hand IK. Blending back
    // to the clip here on blocker saves put the blade under the ice.
    this.setPaddleHeight(st);
    const {scrap}=this.benchAndFight(st, input, animDt, pose);
    const broken=input.brokenAge;
    if(broken!==undefined && !scrap && this.role==="skater" && this.visual){
      // Release the loose end, look down, then drive both arms on the
      // return to the bench. Preserve the actual shot up to contact.
      const drop=ramp((broken-.114)/.24);
      const glance=drop*(1-ramp((broken-.44)/.41));
      pose("Neck",.154*glance,0,0);
      pose("Head",.137*glance,.115*glance,0);
      if(drop>0)for(const hand of ["L","R"] as const){
        const bone=this.bones.get("Hand."+hand);
        if(!bone)continue;
        const sign=hand==="L"?1:-1;
        const swing=sign*this.stroke.support*this.stroke.drive;
        const wrist=this.visual.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
        const away=hand==="R"?glance:0;
        const aim=new THREE.Vector3(sign*(.37+.15*away),1.01+.12*swing+.105*away,.197+.32*swing+.21*away);
        this.reachArm(hand,wrist.lerp(aim,drop),new THREE.Vector3(sign*.43,1.18,-.21));
        const neutral=this.armRest.get(bone);
        if(neutral){this.saveRotation(bone);bone.quaternion.slerp(neutral,.95*drop)}
      }
    }
    // Pronation turns the forearm about the elbow-to-wrist axis. The inverse
    // on the hand keeps the solved palm, its glove and the stick in place.
    this.seatGloves=(broken===undefined||broken<.2) && (st==="play"||st==="faceoff-ready"||st==="faceoff-stance")&&!input.scrap&&!input.railTap&&!lift;
    this.settleCuffs(st, input, lift, celebrating, reaction, animDt, beat);

    // StickSlide and StickKnob share the palm bind frame. Release the
    // entire stick into rink coordinates, independent of the punching arm.
    this.finishFabric(scrap, beat, impactPressure, pads, free, animDt, wrist, st, input, source, shear);
  }
  dispose() {
    this.released = true;
    this.recoverEquipment();
    this.cuff?.geometry.dispose();this.cuff?.material.dispose();
    this.releaseMount?.();this.releaseMount=undefined;
    this.flow?.dispose();this.flow=undefined;
    this.head?.dispose();
    this.faceMaterial?.dispose();
    this.personalMaterials.forEach(m=>m.dispose());
    this.lettering?.dispose();
    if (this.visual) {
      this.mixer?.stopAllAction();
      this.mixer?.uncacheRoot(this.visual);
      this.skeletons.forEach(skeleton => skeleton.dispose());
      this.visual.removeFromParent();
    }

    this.driver.dispose();
  }
}
