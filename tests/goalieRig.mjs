// Run with node --import tsx tests/goalieRig.mjs from the Key Plays root.
// Load the game's actual rig and clips under Node without canvas textures.
// Browser-only registries live in this isolated test process.
import {strict as assert} from "node:assert";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {readFileSync as file} from "node:fs";
import {MatchNightFactory} from "../src/ui/matchNightRig.ts";
import {GOAL_HALF_WIDTH,GOAL_HEIGHT,POST_RADIUS,PUCK_RADIUS} from "../src/engine/goalGeometry.ts";
import {fitEquipment} from "../src/ui/equipmentFit.ts";
const ctx=new Proxy({}, {get:(target,key)=>target[key]||(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const factory=new MatchNightFactory(), bytes=file("src/assets/match-night/goalie.glb");
const glb=await new GLTFLoader().register(()=>({name:"skip",loadTexture:()=>Promise.resolve(new T.Texture())})).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
// Production reshapes the equipment before loading per-instance morphs.
glb.scene.traverse(mesh=>{
  if(mesh.isSkinnedMesh && mesh.material.name==="goalie Equipment")fitEquipment(mesh,true,true);
});
factory.models.set("goalie",Promise.resolve(glb));
factory.heads=Promise.resolve(undefined);factory.faces=new T.Texture();
const kit={jersey:"#dd2211",trim:"#ffffff",pants:"#121212",socks:"#ffffff",helmet:"#080808"};
const a=factory.goalie(kit);
await factory.whenLoaded();await new Promise(r=>setTimeout(r,5));
const point=(p,n)=>p.bones.get(n).getWorldPosition(new T.Vector3());

const low=({bone,points},axis=1,sign=1)=>{
  bone.updateWorldMatrix(true,false);const e=bone.matrixWorld.elements;
  let m=Infinity;
  for(const p of points)m=Math.min(m,sign*(e[axis]*p.x+e[4+axis]*p.y+e[8+axis]*p.z+e[12+axis]));
  return m;
}

// Support in the crease camera's lateral axis, measured on the actual
// skinned kit, including the holder. A boot visible from behind is normal.
// A toe sticking out beyond the outside of its pad from the front is not.
const boots=a.runners.map(boot=>{
  const pad=a.legPads.find(p=>p.bone.parent===boot.bone.parent);
  assert(pad,"missing pad on "+boot.side);
  return {boot,pad,axis:boot.side==="L"?-1:1};
});
assert.equal(boots.length,2);
const step=(dt,x=0,z=0)=>a.update(dt,dt,{x,z,tracked:true,vx:0,vz:0,puckX:0,puckZ:4,face:0,hasPuck:false});
const bench={frames:0,tests:0,sunk:0,minBlade:Infinity,iceDrift:0,padSeparation:Infinity,
  lowSeal:Infinity,wristSpeed:0,kneeSpeed:0,headSpeed:0,reset:0,missHigh:0};
const warm=dt=>{a.place(0,0,0);a.setState('play');for(let i=0;i<.7/dt;i++)step(dt)};
// Exercise the actual stitched glove, at full closure and during the fold.
// The old per-index displacement ripped adjacent seams up to 31x apart.
{
  warm(1/60); // Apply the on-ice equipment scale before measuring the pocket.
  const {mesh,index,curve}=a.catcher;
  const g=mesh.geometry,tri=g.index;
  assert.notEqual(curve,undefined);
  const p=g.attributes.position,skin=g.attributes._relief;
  const fold=g.morphAttributes.position[index],bow=g.morphAttributes.position[curve];
  const base=new T.Vector3(),end=new T.Vector3(),bend=new T.Vector3();
  // Check in the same hand space the renderer uses to carry a caught puck.
  const handIndex=mesh.skeleton.bones.indexOf(a.bones.get('Hand.L'));
  const seat=a.catcherSocket.clone().applyMatrix4(mesh.skeleton.boneInverses[handIndex].clone().invert());
  const scale=mesh.getWorldScale(new T.Vector3()).x;
  const nearest=new T.Vector3(),tips=[];
  for(const t of [0,.25,.5,.75,1]){
    const now=[],rest=[],bounds=new T.Box3();
    const A=new T.Triangle(),B=new T.Triangle();
    for(let i=0;i<p.count;i++){
      if(skin.getW(i)!==8)continue;
      rest[i]=base.fromBufferAttribute(p,i).clone();
      now[i]=base.clone().addScaledVector(end.fromBufferAttribute(fold,i),t)
        .addScaledVector(bend.fromBufferAttribute(bow,i),4*t*(1-t));
      if(base.y>1.3)bounds.expandByPoint(now[i]);
      if(base.y<1.17)assert(now[i].distanceTo(base)<1e-6,"cuff flexed at the wrist");
    }
    tips.push(bounds.max.x-bounds.min.x);
    let faces=0,netGap=Infinity,shellGap=Infinity;
    const pocket=new T.Box3();
    for(let i=0;i<tri.count;i+=3){
      const ids=[tri.getX(i),tri.getX(i+1),tri.getX(i+2)];
      if(!ids.every(j=>now[j]))continue;
      faces++;
      A.setFromPointsAndIndices(rest,...ids);B.setFromPointsAndIndices(now,...ids);
      const gap=B.closestPointToPoint(seat,nearest).distanceTo(seat);
      if(Math.abs(g.attributes.color.getX(ids[0])-.823)<.001){
        netGap=Math.min(netGap,gap);
        for(const j of ids)pocket.expandByPoint(now[j]);
      }else shellGap=Math.min(shellGap,gap);
      if(A.getArea()>1e-8){
        const scale=B.getArea()/A.getArea();
        assert(scale>.23 && scale<2.1,"glove triangle crumpled or tore");
      }
      for(let j=0;j<3;j++){
        const s=ids[j],e=ids[(j+1)%3];
        const d=rest[s].distanceTo(rest[e]);
        if(d>1e-4)assert(now[s].distanceTo(now[e])<2*d,"glove seam separated");
      }
    }
    // Allow the string to give a little. Hard padding must stay clear.
    assert(Math.abs(netGap*scale-PUCK_RADIUS)<.002,"puck not seated against the lacing");
    assert(shellGap*scale>=PUCK_RADIUS,"puck intersected the thumb, stay or finger pad");
    assert(pocket.containsPoint(seat) && (pocket.max.z-pocket.min.z)*scale>.11,"flat catch web");
    assert(faces>1700,"missing catch panels");
  }
  assert(tips[4]<tips[0]*.65 && tips.every((width,i)=>!i||width<tips[i-1]));
  const w=mesh.morphTargetInfluences;
  for(const hz of [30,60,120]){
    warm(1/hz);
    a.finishSave(undefined,.78,{x:.51,z:.36});a.setState("goalie-hold");
    for(let i=0;i<hz;i++){
      const before=w[index];step(1/hz);
      assert(w[index]>=before && w[index]<=1);
      assert(Math.abs(w[curve]-4*w[index]*(1-w[index]))<1e-6);
    }
    assert(w[index]>.99);
    a.place(0,0,0);
    assert.equal(w[index],0,"old catch bled through a camera cut");
    warm(1/hz);
    a.finishSave({x:.4,z:.8},.77,{x:.51,z:.38});
    for(let i=0;i<hz/3;i++){step(1/hz);assert.equal(w[index],0,"caught a rebound");}
  }
}
for(const hz of [30,60,120]){
 const dt=1/hz;
 for(const [x,h,freeze] of [[-.43,.09,false],[-.81,.065,false],[.52,.083,true],[-.09,.18,true],[.58,.63,true],[.72,.84,false],[-.71,.66,false],[-.74,.94,false]]){
  warm(dt);
  const event={x,z:.24};
  a.prepareForShot();for(let i=0;i<.2*hz;i++)step(dt);
  for(const {boot,pad} of boots){
    assert(low(boot)<.008,"skate hanging in the ready stance");
    assert(low(pad)>.012,"boot roll dragging on the ice");
  }
  a.trigger('save',event,h);
  bench.tests++;
  const previous=new Map();
  for(let i=0;i<hz*1.52;i++){
    const t=i/hz;
    if(i===Math.round(hz*.164)){
      if(freeze)a.setState('goalie-hold',h>.35?1:0);
      a.finishSave(freeze?undefined:{x:Math.sign(x)*.68,z:.71},h,event);
    }
    if(freeze&&i===Math.round(hz*.94))a.setState('play');
    step(dt);
    const blade=low({bone:a.paddle.hand,points:a.paddle.sole});if(blade<0)bench.sunk++;
    bench.minBlade=Math.min(bench.minBlade,blade);
    const contact=Math.min(...a.legPads.map(p=>low(p)),...a.runners.map(p=>low(p)));
    bench.iceDrift=Math.max(bench.iceDrift,Math.abs(contact-.002));
    for(const {pad,boot,axis} of boots){
      const cover=low(boot,0,axis)-low(pad,0,axis);
      assert(cover>=0,`exposed ${boot.side} skate at ${hz} Hz, frame ${i} (${cover} m)`);
    }
    if(a.butterflyWeight>.985){
      const sep=low(a.legPads[0],0,1)+low(a.legPads[1],0,-1);
      bench.padSeparation=Math.min(bench.padSeparation,sep);
    }
    if(t>=.17&&t<.22 && h<.35)bench.lowSeal=Math.min(bench.lowSeal,a.butterflyWeight);
    for(const name of ['Hand.L','Hand.R','Shin.L','Shin.R','Head']){
      const p=point(a,name),last=previous.get(name);previous.set(name,p);
      if(!last)continue;
      const gap=p.distanceTo(last)*hz;
      const key=name.startsWith('Hand')?'wristSpeed':name.startsWith('Shin')?'kneeSpeed':'headSpeed';
      if(gap>bench[key]){bench[key]=gap;bench[key+'At']=[hz,x,h,freeze,i,name]}
    }
    bench.frames++;
  }
  if(a.butterflyWeight>.01)bench.reset++;
 }
}
for(const [x,h] of [[.62,.68],[.61,.80],[.47,.66]]){
  warm(1/60);
  const path={x,z:.30,y:h*GOAL_HEIGHT,ticks:2,goal:false};
  a.prepareForShot(path,false);
  for(let j=0;j<12;j++)step(1/60);
  const web=a.bones.get('Hand.L').localToWorld(a.catcherSocket.clone());
  bench.missHigh=Math.max(bench.missHigh,web.distanceTo(new T.Vector3(x,path.y,path.z)));
}
assert.equal(bench.sunk,0,"goalie blade below the ice");
assert(bench.minBlade>.003 && bench.minBlade<.007);
assert(bench.iceDrift<.001,"no skate or pad grounded");
assert(bench.padSeparation>.003 && bench.padSeparation<.075,"wide five-hole or interlocked pads");
assert(bench.lowSeal>.98);
assert(bench.wristSpeed<10 && bench.kneeSpeed<10 && bench.headSpeed<8,"one-frame pose jump");
assert(bench.missHigh<.035,"puck missed the pocket");
assert.equal(bench.reset,0,"still down after recovery");

// Verify the actual blade geometry, including the centre and each side
// of the five-hole. Wider shots belong to pad saves rather than a sweep.
for(const x of [-.25,-.11,0,.11,.25]){
  warm(1/60);
  a.prepareForShot({x,z:.29,y:.10,ticks:2,goal:false},false);
  for(let i=0;i<12;i++)step(1/60);
  const {hand,sole}=a.paddle;
  const bounds=new T.Box3().setFromPoints(sole.map(p=>p.clone().applyMatrix4(hand.matrixWorld)));
  assert(Math.abs(bounds.getCenter(new T.Vector3()).x-x)<.025,"blade missed the low shot line");
  assert(bounds.min.y>=0 && bounds.min.y<.01);
}

// Centreline from the cuff to the taped butt of the goalie GLB, in
// bind-pose metres from Hand.R. Check the outside half of the padded
// forearm throughout a low blocker save, including its recovery.
const rest=a.goaliePalmBasis.get("R").clone().invert();
const shaft=[new T.Vector3(-.05,.092,.063), new T.Vector3(-.205,.371,.06)].map(v=>v.applyQuaternion(rest));
for(const hz of [30,60,120])for(const [x,height] of [[-.25,.38],[-.25,.45],[-.30,.53],[-.52,.62]]){
  const dt=1/hz;
  warm(dt);
  a.prepareForShot({x,y:height*GOAL_HEIGHT,z:.29,ticks:2,goal:false});
  for(let i=0;i<.88*hz;i++){
    if(i===hz/5)a.finishSave(undefined,height,{x,z:.29});
    step(dt);
    const hand=a.paddle.hand;
    const line=new T.Line3(...shaft.map(v=>hand.localToWorld(v.clone())));
    const elbow=point(a,'Forearm.R'),wrist=point(a,'Hand.R');
    for(let t=.51;t<=1;t+=.04){
      const p=wrist.clone().lerp(elbow,t);
      assert(line.closestPointToPoint(p,true,new T.Vector3()).distanceTo(p)>.09,"shaft inside elbow pad");
    }
  }
}

// 3-tick wrist shot, deflection to a one-tick follow-up in the opposite
// direction and an immediate whistle. Body stays square through the catch.
for(const sign of [-1,1]){
  const dt=1/60;
  warm(dt);
  const x=.49*sign;
  a.prepareForShot({x,y:.16,z:.29,ticks:3,goal:false},false);
  for(let i=0;i<18;i++)step(dt);
  a.finishSave({x:-.86*sign,z:.57},.13,{x,z:.29});
  for(let i=0;i<8;i++)step(dt);
  a.prepareForShot({x:-x,y:.21,z:.27,ticks:1,goal:false},true);
  for(let i=0;i<6;i++){
    step(dt);
    assert(a.butterflyWeight>.95,"lost the low seal during a second shot");
  }
  assert(Math.sign(a.saveAcross)===-sign);
  a.finishSave(undefined,.17,{x:-x,z:.27});
  a.setState("goalie-hold");
  for(let i=0;i<15;i++){
    step(dt);
    const pocket=new T.Vector3();
    assert(a.heldPuckPoint(pocket) && pocket.y<.03,"covered puck floating towards the hand");
  }
}

// A goal crosses behind the pads. Even a screened attempt starts before
// the line. Do not start a second save, snap the arms, or carry the puck.
for(const side of [-1,1]){
  const dt=1/60,x=side*.57;
  warm(dt);
  a.prepareForShot({x,y:.915,z:-.85,ticks:4,goal:true},side>0);
  for(let i=0;i<24;i++)step(dt);
  const age=a.saveReachAge;
  const wrist=point(a,'Hand.'+(side>0?'L':'R'));
  assert(age>0 && age<a.arrival,"no trailing effort at the goal line");
  assert(!a.shotPlane,"goal-line crossing used as a glove target");
  a.setState("goalie-beaten");
  a.trigger("beaten",{x,z:-.85},.75);
  assert.equal(a.saveReachAge,age,"goal restarted a save");
  const mask=()=>a.gazeBind.clone().applyQuaternion(a.modelRotation(a.bones.get("Head")));
  const before=mask();
  step(dt);
  assert(wrist.distanceTo(point(a,'Hand.'+(side>0?'L':'R')))<.14,"arm snapped at the goal line");
  assert(before.angleTo(mask())<.18,"mask snapped at the goal line");
  assert(!a.heldPuckPoint(new T.Vector3()));
  for(let i=0;i<36;i++)step(dt);
  assert(a.butterflyWeight>.95,"goalie sprung back upright after conceding");
  assert(side*mask().x>.8 && mask().y<0,"mask missed the puck in the net");
  for(let i=0;i<60;i++)step(dt);
  assert(a.butterflyWeight<.01);
}

// A low goal at the far post. Inspect the dressed rig, not only the
// envelope. Keep the stick and a pad grounded while the catcher drops,
// then plant one skate before raising the hips. Test both sides of the
// net because only one arm carries the blocker.
const glove=a.catcher.mesh,hand=a.bones.get('Hand.L');
const handIndex=glove.skeleton.bones.indexOf(hand);
const glovePoints=[];
const bind=glove.skeleton.boneInverses[handIndex].clone().multiply(glove.bindMatrix);
const {skinIndex,skinWeight,position}=glove.geometry.attributes;
for(let j=0;j<position.count;j++){
  if(skinIndex.getX(j)===handIndex && skinWeight.getX(j)>.98)
    glovePoints.push(new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(bind));
}
assert(glovePoints.length>30);
for(const hz of [30,60,120])for(const side of [-1,1]){
  const dt=1/hz,x=1.04*side;
  warm(dt);
  a.prepareForShot({x,y:.136,z:-.85,ticks:4,goal:true},side>0);
  for(let i=0;i<.4*hz;i++)step(dt);
  a.setState('goalie-beaten');
  a.trigger('beaten',{x,z:-.85},.112);
  let minGlove=Infinity,split=0;
  let head=point(a,'Head'),catcher=point(a,'Hand.L');
  for(let i=1;i<=2*hz;i++){
    const t=i/hz;
    a.update(dt,dt,{x:0,z:0,tracked:true,vx:0,vz:0,puckX:x,puckZ:-.85,goalAge:t,face:0,hasPuck:false});
    const mask=point(a,'Head'),wrist=point(a,'Hand.L');
    assert(mask.distanceTo(head)*hz<8 && wrist.distanceTo(catcher)*hz<10,"jump after low goal");
    head=mask;catcher=wrist;
    minGlove=Math.min(minGlove,low({bone:hand,points:glovePoints}));
    assert(low({bone:a.paddle.hand,points:a.paddle.sole})>.002,"paddle pierced ice after goal");
    const support=Math.min(...a.legPads.map(p=>low(p)),...a.runners.map(p=>low(p)));
    assert(Math.abs(support-.002)<.001,"lost the supporting skate or knee");
    if(t>.50 && t<.84){
      assert(mask.y>.54 && mask.y<.92,"mask outside low sprawl");
      assert(a.butterflyWeight>.95);
    }
    if(t>1 && t<1.46)split=Math.max(split,Math.abs(point(a,'Shin.L').y-point(a,'Shin.R').y));
  }
  assert(minGlove>.001 && minGlove<.15,"glove support outside the ice surface zone");
  assert(split>.06 && a.butterflyWeight<.01,"both knees lifted at once");
}

// On a wraparound the near pad seals the ice and the opposite blade
// remains planted. The blade and post cannot occupy the same space.
for(const side of [-1,1]){
  a.place(-25.43,side*.77,Math.PI*.5);a.setState("play");
  for(let i=0;i<60;i++)a.update(1/60,1/60,{x:-25.43,z:side*.77,tracked:true,
    vx:0,vz:0,puckX:-27,puckZ:side*2,hasPuck:false});
  const near=side<0?"L":"R";
  assert(low(a.runners.find(p=>p.side!==near))<.01,"far skate off its edge");
  assert(low(a.legPads.find(p=>p.bone.name.endsWith(near)))<.017,"gap below near pad");
  for(const p of [...a.legPads,...a.runners])for(const q of p.points){
    const v=q.clone().applyMatrix4(p.bone.matrixWorld);
    assert(Math.hypot(v.x+26,v.z-side*GOAL_HALF_WIDTH)>POST_RADIUS,"boot or pad crossed post");
  }
}
// Measure the kit after IK and floor planting, not a projected image or
// the bind pose. The neutral reference is a 73-inch, 198 lb keeper.
{
  warm(1/60);
  a.root.updateMatrixWorld(true);
  let crown=0;
  const world=new T.Vector3();
  a.visual.traverse(mesh=>{
    if(!mesh.isSkinnedMesh || mesh.material.name!=="goalie Equipment")return;
    const ids=mesh.geometry.attributes.skinIndex;
    for(let i=0;i<ids.count;i++){
      if(mesh.skeleton.bones[ids.getX(i)].name!=="Head")continue;
      crown=Math.max(crown,mesh.getVertexPosition(i,world).applyMatrix4(mesh.matrixWorld).y);
    }
  });
  assert(crown>1.65 && crown<1.735,"height in the upright set "+crown);
  const checkPaddle=()=>{
    a.root.updateMatrixWorld(true);
    const {hand,sole}=a.paddle;
    const blade=new T.Box3().setFromPoints(sole.map(p=>p.clone().applyMatrix4(hand.matrixWorld)));
    assert(blade.min.y>=0 && blade.min.y<.01,"floating stick "+blade.min.y);
    const grip=point(a,'Hand.R'),end=blade.getCenter(new T.Vector3());
    const pad=a.legPads.find(p=>p.bone.name.endsWith('R'));
    for(const local of pad.points){
      const p=local.clone().applyMatrix4(pad.bone.matrixWorld);
      if(p.y<end.y || p.y>=grip.y-.09)continue;
      const at=grip.clone().lerp(end,(grip.y-p.y)/(grip.y-end.y));
      if(Math.abs(p.x-at.x)<.17)assert(at.z>p.z+.012,"paddle embedded in the knee roll");
    }
  };
  checkPaddle();
  a.prepareForShot();
  for(let i=0;i<12;i++)step(1/60);
  checkPaddle();
}
console.log("Loaded goalie GLB, "+bench.tests+" saves, "+bench.frames+" samples, quick rebounds, holds, goals and both posts passed.");
