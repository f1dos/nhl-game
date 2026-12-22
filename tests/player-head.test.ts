import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import * as THREE from "three";
import {PlayerHead} from "../src/ui/playerHead";
import {openingRoster} from "../src/engine/database";
import {addedTradePlayers} from "../src/data/season-trades";
import pages from "../src/assets/match-night/face-pages.json";
import {NHL_ROSTERS} from "../src/data/nhl-2026-27";
import {PORTRAIT_COUNT} from "../src/engine/regenPortraitIndex";
import atlas from "../src/assets/match-night/player-faces.json";

test("each NHL identity and regen portrait has a distinct, complete facial surface", () => {
  const mesh=readFileSync(new URL("../src/assets/match-night/player-heads.bin",import.meta.url));
  const profiles:Record<string,number[]>=atlas.profiles;
  const count=mesh.readUInt16LE(0), indices=mesh.readUInt16LE(2);
  assert.ok(count>0 && indices>0 && indices%3===0);
  for(let i=0;i<indices;i++) assert.ok(mesh.readUInt16LE(4+i*2)<count);
  for(const player of Object.values(NHL_ROSTERS).flat()) assert.ok(profiles[player.id],String(player.id));
  // Include opening-day acquisitions missing from the original roster export.
  for(const club of Object.keys(NHL_ROSTERS))
    for(const p of openingRoster(club))assert.ok(profiles[p.id],p.lastName);
  for(const {unit,identity} of addedTradePlayers)
    if(unit!=="prospects")assert.ok(profiles[identity.id],identity.lastName);
  assert.ok(openingRoster("MTL").some(p=>p.id===8477946));
  assert.equal(atlas.features.length,Object.keys(profiles).length);
  assert.equal(pages.length,Math.ceil(atlas.features.length/4));
  for(const fields of atlas.features)assert.ok(fields.length===4 && fields.every(v=>Number.isInteger(v)&&v>=0&&v<=255));
  for(let i=0;i<PORTRAIT_COUNT;i++) assert.ok(profiles["r"+i]);
  const start=4+indices*2, stride=count*5, total=Object.keys(profiles).length;
  assert.equal(mesh.length,start+total*stride);
  const shapes=new Set<string>();
  for(const [tile,...color] of Object.values(profiles)){
    assert.ok(Number.isInteger(tile) && tile>=0 && tile<total && tile<atlas.rows*atlas.columns);
    assert.ok(color.length===3 && color.every(c=>c>=0 && c<=1));
    const hash=createHash("sha256");
    for(let i=start+tile*stride;i<start+(tile+1)*stride;i+=5) hash.update(mesh.subarray(i,i+3));
    shapes.add(hash.digest("hex"));
  }
  assert.equal(shapes.size,total);
});

test("eyelids meet, reopen and reset when the rig receives another player", async t => {
  if (typeof Image === "undefined") {
    Object.defineProperty(globalThis, "Image", {configurable:true, value:class { async decode() {} }});
    t.after(() => { Reflect.deleteProperty(globalThis,"Image"); });
  }
  const raw=readFileSync(new URL("../src/assets/match-night/player-heads.bin",import.meta.url));
  const count=raw.readUInt16LE(0), indexCount=raw.readUInt16LE(2);
  const triangles=Uint16Array.from({length:indexCount},(_,i)=>raw.readUInt16LE(4+i*2));
  const equipment=new THREE.SkinnedMesh();
  equipment.bind(new THREE.Skeleton([new THREE.Bone()]));
  const texture=new THREE.Texture();
  const head=new PlayerHead({count,triangles,vertices:Uint8Array.from(raw.subarray(4+indexCount*2))},texture,equipment,0);
  head.assign(0,undefined,false);
  const pos=head.mesh.geometry.getAttribute("position");
  // No open outline behind the cheeks, duplicated edges or reversed
  // triangles at the old face-to-jaw boundary, including the midpoints.
  const closed=head.mesh.geometry.index!;
  // Both topologies share one index buffer and many landmarks. Validate
  // each independently, including the complete low-density jaw.
  let checked=0;
  for(const density of [150,30]){
    head.project(density);
    const {start,count}=head.mesh.geometry.drawRange;
    assert.equal(start,checked);
    assert.ok(count>0 && count%3===0);
    const edges=new Set<number>();
    for(let i=start;i<start+count;i++){
      const a=closed.getX(i),b=closed.getX(i%3===2?i-2:i+1);
      const key=a*pos.count+b;
      assert.ok(a!==b && a<pos.count && !edges.has(key));
      edges.add(key);
    }
    for(const key of edges)assert.ok(edges.has(key%pos.count*pos.count+Math.floor(key/pos.count)));
    checked+=count;
  }
  assert.equal(checked,closed.count);
  head.project(150);
  const point=(i:number)=>new THREE.Vector3().fromBufferAttribute(pos,i);
  const open=point(159),nose=point(1);
  assert.ok(point(13).distanceTo(point(14))<.0002);
  const jawRest=point(107);
  head.update(0);
  head.update(.05,1);
  assert.ok(point(107).distanceTo(jawRest)>.0001);
  assert.ok(open.distanceTo(point(145))>.001);

  // Tile zero starts its first blink after half a second.
  let narrowest=Infinity;
  for(let n=4;n<=60;n++){
    head.update(n/60);
    narrowest=Math.min(narrowest,point(159).y-point(145).y);
  }
  assert(narrowest>=-.00001 && narrowest<.001);
  assert(point(159).y-point(145).y>.001);
  assert(point(1).distanceTo(nose)<.0001);
  head.assign(0,undefined,true);
  assert.deepEqual(point(159),open);
  assert.deepEqual(point(107),jawRest);
  await import("./faceMotion");
  head.dispose();
  texture.dispose();
});
