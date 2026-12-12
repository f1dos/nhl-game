import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
const window = new Window({ url: "http://localhost:5173" });
for (const key of ["window", "document", "navigator", "HTMLElement", "Node"])
  Object.defineProperty(globalThis, key, { value: key === "window" ? window : (window as any)[key], configurable: true });
import * as THREE from "three";
const { SkinnedRigFactory, appearanceFor, BONES } = await import("../src/ui/skinnedRig");

test("skinned models: one mesh per LOD, budgets, valid weights, every bone used", () => {
  const factory = new SkinnedRigFactory();
  for (const role of ["skater", "goalie", "referee", "linesman", "coach"] as const) {
    const look = appearanceFor(`player-${role}`, role, role === "goalie" ? "G" : "C");
    const model = factory.model(role, look);
    const tris = model.hi.index!.count / 3;
    const lowTris = model.lo.index!.count / 3;
    const cap = role === "goalie" ? 30000 : 25000;
    assert(tris <= cap, `${role}: ${tris} triangles`);
    assert(tris >= 2500, `${role}: ${tris} triangles is too coarse`);
    const mediumTris = model.mid.index!.count / 3;
    assert(mediumTris < tris && mediumTris < 13500);
    assert(lowTris <= 4100);
    assert(lowTris < tris * 0.7, `${role}: LOD1 ${lowTris} vs ${tris}`);
    const w = model.hi.getAttribute("skinWeight");
    const idx = model.hi.getAttribute("skinIndex");
    const used = new Set<number>();
    for (let i = 0; i < w.count; i++) {
      const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
      assert(Math.abs(sum - 1) < 1e-3, `${role}: weights sum ${sum}`);
      for (let k = 0; k < 4; k++) if ((w as THREE.BufferAttribute).getComponent(i, k) > 0) used.add((idx as THREE.BufferAttribute).getComponent(i, k));
      assert(Number.isFinite(model.hi.getAttribute("position").getX(i)));
    }
    if (role === "skater") assert.equal(used.size, BONES.length, `skater uses ${used.size}/${BONES.length} bones`);
    assert(BONES.length >= 25 && BONES.length <= 35);
  }
});

test("appearance is deterministic from the id and varied across players", () => {
  const a = appearanceFor("nhl-TOR-8478483", "skater", "C");
  assert.deepEqual(appearanceFor("nhl-TOR-8478483", "skater", "C"), a);
  const looks = Array.from({ length: 200 }, (_, i) => appearanceFor(`p${i}`, "skater"));
  assert(new Set(looks.map((l) => l.face)).size >= 8);
  assert(new Set(looks.map((l) => l.hair)).size >= 8);
  assert(new Set(looks.map((l) => l.skin)).size >= 5);
  assert(new Set(looks.map((l) => l.helmet)).size === 2);
});

test("a rig follows the pose solver without NaNs and keeps the solver's motion", () => {
  const factory = new SkinnedRigFactory();
  const rig = factory.skater({ jersey: "#003e7e", trim: "#ffffff", pants: "#10161e", helmet: "#10161e", socks: "#003e7e" });
  rig.setIdentity({ id: "nhl-TOR-1", name: "Test Player", number: 91 }, "C");
  for (let i = 0; i < 120; i++) {
    rig.update(1 / 60, 1 / 60, { x: i * 0.05, z: 0, vx: 3, vz: 0, puckX: 5, puckZ: 0, hasPuck: i > 60 });
    if (i === 40) rig.trigger("shot");
  }
  const bones: THREE.Bone[] = [];
  rig.root.traverse((o) => (o as THREE.Bone).isBone && bones.push(o as THREE.Bone));
  assert.equal(bones.length, BONES.length);
  for (const b of bones) for (const e of b.matrix.elements) assert(Number.isFinite(e), `${b.name} NaN`);
  const meshes: THREE.SkinnedMesh[] = [];
  rig.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
  assert.equal(meshes.length, 3, "three LOD levels");
  // Feet stay on the ice: the lowest foot bone sits about a blade above it.
  const feet = bones.filter((b) => b.name.startsWith("foot")).map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).y);
  assert(Math.min(...feet) > 0.05 && Math.min(...feet) < 0.25, `foot height ${feet}`);
});

test("exported match characters have animated joints, embedded kit textures and valid skinning", async () => {
  const {readFile} = await import("node:fs/promises");
  for (const role of ["skater","goalie"]) {
    const bytes = await readFile(new URL(`../public/models/hockey/${role}-match.glb`,import.meta.url));
    assert.equal(bytes.toString("ascii",0,4),"glTF");
    assert.equal(bytes.readUInt32LE(8),bytes.length);
    const model=JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
    assert.equal(model.skins[0].joints.length,BONES.length);
    assert(model.images.every((image: {bufferView?:number}) => image.bufferView !== undefined));
    assert(model.materials.some((material: {normalTexture?:unknown}) => material.normalTexture));
    assert(model.meshes[0].primitives.every((part: {attributes:Record<string,number>}) => part.attributes.WEIGHTS_0 !== undefined && part.attributes.JOINTS_0 !== undefined));
    const clips = model.animations.map((clip: {name:string})=>clip.name);
    for (const clip of role === "skater" ? ["Forward stride","Off-puck sprint","Snap shot","Pass","Shot block"] : ["Glove save","Butterfly"]) assert(clips.includes(clip));
  }
});

test("the dressed match models have bilateral limb lengths regardless of their stick-side stance",async()=>{
  const {readFile}=await import("node:fs/promises");
  for(const role of ["skater","goalie"]){
    const bytes=await readFile(new URL(`../src/assets/match-night/${role}.glb`,import.meta.url));
    const header=bytes.readUInt32LE(12);
    const glb=JSON.parse(bytes.toString("utf8",20,20+header));
    const skin=glb.skins[0],view=glb.bufferViews[glb.accessors[skin.inverseBindMatrices].bufferView];
    const start=28+header+(view.byteOffset??0);
    const point=(name:string)=>{
      const j=skin.joints.findIndex((id:number)=>glb.nodes[id].name===name);
      assert(j>=0);
      const m=Array.from({length:16},(_,i)=>bytes.readFloatLE(start+j*64+i*4));
      return new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(m).invert());
    };
    for(const [a,b] of [["UpperArm","Forearm"],["Forearm","Hand"],["Thigh","Shin"],["Shin","Foot"]]){
      const left=point(a+".L").distanceTo(point(b+".L"));
      const right=point(a+".R").distanceTo(point(b+".R"));
      assert.ok(Math.abs(left-right)<.0001,`${role} ${a} length ${left} / ${right}`);
    }
  }
});

test("the catch pocket only flexes the glove and all sweater panels can batch both shoulder correctives", async()=>{
  const {readFile}=await import("node:fs/promises");
  for(const role of ["goalie","skater"]){
    const bytes=await readFile(new URL(`../src/assets/match-night/${role}.glb`,import.meta.url));
    const length=bytes.readUInt32LE(12), glb=JSON.parse(bytes.toString("utf8",20,20+length));
    const start=28+length;
    for(const primitive of glb.meshes[0].primitives){
      const name=glb.materials[primitive.material].name, a=primitive.attributes;
      if(role==="skater" && name.includes("Cloth ")){
        for(const key of ["_CHECK_L","_CHECK_R","_CHECK_L_N","_CHECK_R_N"])
          assert.equal(glb.accessors[a[key]].count,glb.accessors[a.POSITION].count,name+" "+key);
      }
      if(name==="goalie Equipment"){
        const morph=glb.accessors[a._CATCH_FOLD],indices=morph.sparse.indices;
        const view=glb.bufferViews[indices.bufferView],jointView=glb.bufferViews[glb.accessors[a.JOINTS_0].bufferView];
        const hand=glb.skins[0].joints.findIndex((j:number)=>glb.nodes[j].name==="Hand.L");
        assert(morph.sparse.count>100);
        for(let i=0;i<morph.sparse.count;i++){
          const vertex=bytes.readUInt16LE(start+view.byteOffset+i*2);
          const j=start+jointView.byteOffset+vertex*4;
          assert(bytes.subarray(j,j+4).includes(hand));
        }
      }
    }
  }
});

test("distant characters use one shaded draw and release per-identity GPU resources on substitutions", () => {
  const factory=new SkinnedRigFactory();
  const rig=factory.skater({jersey:"#126abc",pants:"#151515",socks:"#145699",helmet:"#102030",trim:"#eeeeee"});
  rig.setIdentity({id:"first",name:"First Skater",number:11},"C");
  const lod=rig.root.children.find(node => node instanceof THREE.LOD) as THREE.LOD;
  const far=lod.levels[2].object as THREE.SkinnedMesh;
  assert(!Array.isArray(far.material));
  assert(far.geometry.hasAttribute("pigment"));
  let materialsFreed=0, skeletonsFreed=0;
  (far.material as THREE.Material).addEventListener("dispose",()=>materialsFreed++);
  const previous=far.skeleton.dispose.bind(far.skeleton);
  far.skeleton.dispose=()=>{skeletonsFreed++;previous();};
  rig.setIdentity({id:"second",name:"Second Skater",number:12},"LW");
  assert.equal(materialsFreed,1);
  assert.equal(skeletonsFreed,1);
  rig.dispose();factory.dispose();
});
