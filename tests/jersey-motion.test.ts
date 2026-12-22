import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fitEquipment } from "../src/ui/equipmentFit";
import { SweaterDynamics } from "../src/ui/sweaterDynamics";

// Load actual player meshes. Only bitmap decoding is stubbed.
async function loadRig(role: "skater" | "goalie") {
  const data = await readFile(new URL("../src/assets/match-night/" + role + ".glb", import.meta.url));
  const loader = new GLTFLoader().register(() => ({
    name: "no-texture",
    loadTexture: async () => new THREE.Texture(),
  }));
  return loader.parseAsync(Uint8Array.from(data).buffer, "");
}

async function player(role: "skater" | "goalie") {
  const gltf = await loadRig(role);
  const cloth: THREE.SkinnedMesh[] = [];
  let collar: THREE.SkinnedMesh | undefined;
  gltf.scene.traverse(obj => {
    if (!(obj instanceof THREE.SkinnedMesh)) return;
    if (obj.material.name.includes("Cloth ")) cloth.push(obj);
    if (obj.material.name.endsWith("Knit collar")) collar = obj;
  });
  assert(collar);
  const shirt = cloth[0].clone();
  shirt.geometry = mergeGeometries(cloth.map(mesh => mesh.geometry));
  fitEquipment(shirt, role === "goalie", true);
  fitEquipment(collar, role === "goalie");
  return { shirt, collar };
}

for (const role of ["skater", "goalie"] as const) {
  test(role + " jersey keeps a smooth armhole, square badge and flexible neck guard", async () => {
    const { shirt, collar } = await player(role);
    const { position, clothPrint, uv, crestArc, skinWeight, skinIndex } = shirt.geometry.attributes;
    const across = new THREE.Vector3(), up = new THREE.Vector3();
    const p = new THREE.Vector3(), mean = new THREE.Vector3();
    const isTorso = shirt.skeleton.bones.map(b => /^(Pelvis|Spine|Chest)$/.test(b.name));
    const torso = new Float32Array(position.count);
    let uu = 0, vv = 0, uvSum = 0, du = 0, dv = 0, n = 0;
    for (let i = 0; i < position.count; i++) {
      let total = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        assert(w >= 0 && w <= 1);
        assert(skinIndex.getComponent(i, k) < shirt.skeleton.bones.length);
        if (isTorso[skinIndex.getComponent(i, k)]) torso[i] += w;
        total += w;
      }
      assert(Math.abs(total - 1) < .00001);
      const u = crestArc.getX(i), v = crestArc.getY(i);
      assert(Number.isFinite(u) && Number.isFinite(v));
      const level = uv.getY(i) * .2;
      if (clothPrint.getY(i) < .025 + .68 * (level - 1.22) || Math.max(Math.abs(u), Math.abs(v)) > .42) continue;
      du += u; dv += v; n++;
      p.fromBufferAttribute(position, i);
      mean.add(p);
      across.addScaledVector(p, u);
      up.addScaledVector(p, v);
      uu += u * u; vv += v * v; uvSum += u * v;
    }
    assert(n > 80);
    // Remove the centroid before fitting the two directions of the badge.
    across.addScaledVector(mean, -du / n);
    up.addScaledVector(mean, -dv / n);
    uu -= du * du / n; vv -= dv * dv / n; uvSum -= du * dv / n;
    const det = uu * vv - uvSum * uvSum;
    const x = across.clone().multiplyScalar(vv).addScaledVector(up, -uvSum).divideScalar(det);
    const y = up.clone().multiplyScalar(uu).addScaledVector(across, -uvSum).divideScalar(det);
    assert(x.length() > .283 && x.length() < .319);
    assert(Math.abs(x.length() / y.length() - 1) < .028);
    assert(Math.abs(x.normalize().dot(y.normalize())) < .035);

    // A hard change at the seam used to open a 2 cm gap on an overhead
    // swing. Across 1 cm of the yoke allow at most 18% weight transfer.
    const index = shirt.geometry.index!.array;
    const q = new THREE.Vector3();
    let sewnEdges = 0;
    for (let k = 0; k < index.length; k++) {
      const i = index[k], j = index[k % 3 === 2 ? k - 2 : k + 1];
      if (Math.min(uv.getY(i), uv.getY(j)) < 6.15 || Math.max(uv.getY(i), uv.getY(j)) > 7.5) continue;
      const weightShift = Math.abs(torso[i] - torso[j]);
      if (weightShift < .01) continue;
      const gap = p.fromBufferAttribute(position, i).distanceTo(q.fromBufferAttribute(position, j));
      assert(weightShift < 18 * Math.max(.003, gap), "sharp weight change at armhole");
      sewnEdges++;
    }
    assert(sewnEdges > 1000);

    const g = collar.geometry.attributes;
    const head = collar.skeleton.bones.findIndex(b => b.name === "Head");
    let coupled = 0, anchored = 0, softRoll = 0;
    let front = 0, nape = 0;
    for (let i = 0; i < g.position.count; i++) {
      const weights = new THREE.Vector4().fromBufferAttribute(g.skinWeight as THREE.BufferAttribute, i);
      assert(Math.abs(weights.x + weights.y + weights.z + weights.w - 1) < .00001);
      const z = g.position.getZ(i);
      if (g.color.getX(i) < 0) {
        if (z < .21) nape = Math.max(nape, g.position.getY(i));
        if (z > .323) front = Math.max(front, g.position.getY(i));
      } else {
        // The lower piping must stay on the chest while the top roll
        // follows the neck a little. Full head weight exposes the V.
        assert(weights.x >= .75 && weights.z === 0);
        if (weights.x === 1) anchored++;
        if (weights.y > .18) softRoll++;
      }
      if (g.skinIndex.getZ(i) !== head || !weights.z) continue;
      assert(g.position.getY(i) > 1.54 && g.color.getX(i) < 0);
      assert(weights.z < .46);
      coupled++;
    }
    assert(coupled > 200 && anchored >= 90 && softRoll > 150);
    assert(nape > front + .027 && nape < front + .073, "nape must rise above the chin cutout");
  });
}

test("sleeves settle at the same rate on mirrored rigs and reset between users", () => {
  const samples: number[] = [];
  for (const hz of [30, 60, 120]) for (const sign of [-1, 1]) {
    const cloth = new SweaterDynamics();
    const mesh = new THREE.SkinnedMesh();
    const bones = new Map<string, THREE.Object3D>();
    const place = (name: string, x: number, y: number, z: number) => {
      const bone = bones.get(name) ?? new THREE.Bone();
      bone.position.set(x * sign, y, z);
      bones.set(name, bone);
    };
    for (const side of ["L", "R"]) {
      const x = side === "L" ? .2 : -.2;
      place("UpperArm." + side, x, 1.43, 0);
      place("Forearm." + side, x, 1.11, 0);
      place("Hand." + side, x, .84, 0);
      place("Thigh." + side, x / 2, .95, 0);
      place("Shin." + side, x / 2, .5, .15);
    }
    for (let i = 0; i <= hz; i++) {
      const sweep = Math.min(1, i / hz * 5);
      place("Forearm.L", .2 + .12 * sweep, 1.11, 0);
      place("Hand.L", .2 + .12 * sweep, .84, 0);
      cloth.fitHem(mesh, bones);
      cloth.step(1 / hz, 0, 0, 0, 0);
      const [left, right] = cloth.sleeveSlip.value;
      assert(left.length() < .01501 && right.length() < 1e-8);
      if (i === hz / 5) samples.push(-sign * left.x);
    }
    assert(cloth.sleeveSlip.value.every(p => p.length() < .00001));
    cloth.reset();
    for (const group of [cloth.legs, cloth.arms, cloth.wrists, cloth.sleeveSlip, cloth.yokes]) {
      assert(group.value.every(v => v.lengthSq() === 0));
    }
  }
  assert(Math.min(...samples) > .003);
  assert(Math.max(...samples) - Math.min(...samples) < .00045);
});

test("an impact travels down one side of the sweater and dies away in a held pose", () => {
  const traces: THREE.Vector4[][] = [];
  for (const hz of [30, 60, 120]) {
    const cloth = new SweaterDynamics();
    const samples: THREE.Vector4[] = [];
    let peak = 0, tailPeak = 0, early = 0, late = 0;
    for (let frame = 0; frame <= hz; frame++) {
      const t = frame / hz;
      // A contact ramps up over 1/10 second and then pins the shoulder.
      cloth.fit(1 / hz, 0, 0, Math.min(t * 10, 1), 0);
      cloth.step(1 / hz, 0, 0, 0, 0);
      const wave = cloth.ripple.value;
      if (-wave.x > peak) { peak = -wave.x; early = t; }
      if (-wave.z > tailPeak) { tailPeak = -wave.z; late = t; }
      assert.equal(wave.y, 0);
      assert.equal(wave.w, 0);
      if (frame % (hz / 10) === 0) samples.push(wave.clone());
    }
    assert(peak > .18 && tailPeak > .1 && late > early);
    assert(cloth.ripple.value.length() < .001);
    traces.push(samples);
    // A wrist release pulls opposite seams, including when skating slowly.
    cloth.reset();
    cloth.step(1 / hz, 0, 0, 0, 0);
    cloth.step(1 / hz, 0, 0, .66, 0);
    const shot = cloth.ripple.value.clone();
    assert(shot.x > .1 && Math.abs(shot.x + shot.y) < 1e-6);
    cloth.step(0, 0, 0, 0, 0);
    assert(cloth.ripple.value.equals(shot));
    cloth.step(.21, 0, 0, -.66, 0);
    assert.equal(cloth.ripple.value.lengthSq(), 0);
    cloth.step(1 / hz, 0, 0, 1, 0);
    cloth.reset();
    assert.equal(cloth.ripple.value.lengthSq(), 0);
  }
  for (let k = 1; k < traces.length; k++) {
    traces[k].forEach((value,i) => {
      assert(value.sub(traces[0][i]).length() < .052);
    });
  }
});

test("skater cuffs flex with the forearm while curled fingers stay locked to the hand at the same shaft station", async () => {
  const { scene } = await loadRig("skater");
  const parts: THREE.SkinnedMesh[] = [];
  scene.traverse(obj => {
    if (obj instanceof THREE.SkinnedMesh) parts.push(obj);
  });
  const shell = parts.find(p => (p.material as THREE.Material).name.endsWith(" Equipment"))!;
  const lining = parts.find(p => (p.material as THREE.Material).name.endsWith(" Wrist gusset"))!;
  const raw = shell.geometry.attributes.position.clone();
  const palette = shell.geometry.attributes.color.clone();
  fitEquipment(shell, false);
  fitEquipment(lining, false);
  const a = shell.geometry.attributes, b = lining.geometry.attributes;
  for (const side of ["L", "R"]) {
    const bone = (name: string) => shell.skeleton.bones.findIndex(b => b.name.replace(".", "") === name + side);
    const wrist = bone("Hand"), arm = bone("Forearm");
    const at = (i: number) => new THREE.Vector3().setFromMatrixPosition(shell.skeleton.boneInverses[i].clone().invert());
    const axis = at(wrist).sub(at(arm)).normalize();
    const origin = at(wrist);
    let fingers = 0, flare = 0, liningCount = 0, curled = 0;
    const shaft = new THREE.Vector3(.633, -.772, .043).normalize();
    const delta = new THREE.Vector3();
    const point = new THREE.Vector3();
    for (let i = 0; i < a.position.count; i++) {
      if (a.skinIndex.getX(i) !== wrist) continue;
      assert(Math.abs(a.skinWeight.getX(i) + a.skinWeight.getY(i) - 1) < .00001);
      if (a.skinIndex.getY(i) === arm && a.skinWeight.getY(i) > .65) flare++;
      if (Math.abs(palette.getZ(i) - .39) < .001) {
        // The leather is recut across the handle in bind space. It must
        // never slide up or down the stick or inherit elbow motion.
        delta.fromBufferAttribute(a.position, i).sub(point.fromBufferAttribute(raw, i));
        assert(Math.abs(delta.dot(shaft)) < 1e-6);
        if (delta.length() > .001) curled++;
        assert(delta.length() < .065);
        assert.equal(a.skinWeight.getY(i), 0);
        assert.equal(a.skinWeight.getX(i), 1);
        fingers++;
      }
    }
    for (let i = 0; i < b.position.count; i++) {
      if (b.skinIndex.getX(i) !== arm) continue;
      const end = point.fromBufferAttribute(b.position, i).sub(origin).dot(axis);
      assert(end < -.01, "gusset crosses the wrist pivot");
      assert(Math.abs(b.skinWeight.getX(i) + b.skinWeight.getY(i) - 1) < .00001);
      liningCount++;
    }
    assert(fingers > 500 && flare > 300 && liningCount >= 200);
    assert(curled > 50, `finger curl on ${side} moved ${curled} of ${fingers} segments`);
  }
});

test("goalie glove pads are closed with outward normals and a continuous web on the original stick", async () => {
  const { scene } = await loadRig("goalie");
  const parts: THREE.SkinnedMesh[] = [];
  scene.traverse(obj => {
    if (obj instanceof THREE.SkinnedMesh) parts.push(obj);
  });
  const blocker = parts.find(p => (p.material as THREE.Material).name.endsWith(" Equipment"))!;
  const cards = parts.find(p => (p.material as THREE.Material).name.endsWith(" Jersey"))!;
  const cardCount = cards.geometry.index!.count;
  const rawCount = blocker.geometry.index!.count;
  const rawPosition = blocker.geometry.attributes.position.clone();
  fitEquipment(blocker, true);
  fitEquipment(cards, true);
  const { index, attributes: a } = blocker.geometry;
  // Detached breezer decals and five broken strands have been cut away.
  assert(index && rawCount - index.count === 3 * (144 + 136 + 5));
  assert.equal(cardCount - cards.geometry.index!.count, 45 * 3);
  const hand = (side: string) => blocker.skeleton.bones.findIndex(b => b.name.replace(".", "") === "Hand" + side);
  const palm = hand("L"), wrist = hand("R");
  const edges = new Map<string, number>();
  const vertices = new Set<number>();
  const cords = new Set<number>();
  const normal = new THREE.Vector3();
  const face = new THREE.Triangle();
  const chart = a._relief;
  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(a.position, i);
  let blockerCount = 0, pocketCount = 0, web = 0;
  for (let i = 0; i < index.count; i += 3) {
    const ids: number[] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    // The bevel and the face share positions but carry different normals.
    const board = ids.every(id => chart.getW(id) === 9 &&
      (Math.abs(chart.getX(id) - .81) < .00001 || Math.abs(chart.getX(id) - .97) < .00001));
    if (board) blockerCount++;
    else if (ids.every(id => chart.getW(id) === 8)) {
      if (ids.every(id => Math.abs(a.color.getX(id) - .823) < .001)) {
        for (const id of ids) {
          assert.equal(a.skinIndex.getX(id), palm);
          assert.equal(a.skinWeight.getX(id), 1);
          assert(Number.isFinite(a._catch_fold.getZ(id)));
          assert(Number.isFinite(a._catch_curve.getX(id)));
          cords.add(id);
        }
        web++;
        continue;
      }
      pocketCount++;
    } else continue;
    const [p, q, r] = ids.map(point);
    face.set(p, q, r);
    assert(face.getArea() > .00001);
    face.getNormal(normal);
    const positions = [p, q, r].map(v => v.toArray().map(x => x.toFixed(5)).join(","));
    let facing = 0;
    ids.forEach((id, k) => {
      assert.equal(a.skinIndex.getX(id), board ? wrist : palm);
      assert.equal(a.skinWeight.getX(id), 1);
      const dot = normal.dot(new THREE.Vector3().fromBufferAttribute(a.normal, id));
      assert(dot > -.001);
      facing += dot;
      vertices.add(id);
      const key = [positions[k], positions[(k + 1) % 3]].sort().join("/");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    });
    assert(facing > .1);
  }
  assert.equal(blockerCount, 44);
  assert.equal(pocketCount, 960);
  // Six horizontal and five vertical cords, four vertices per loop.
  assert.equal(web, 6 * 9 * 8 + 5 * 10 * 8);
  assert.equal(cords.size, 6 * 10 * 4 + 5 * 11 * 4);
  assert.equal(edges.size, 1506);
  assert([...edges.values()].every(count => count === 2));
  // Check upper linen rings against the actual shaft in its own frame.
  // Axial position is immutable even on the rings that require recentering.
  const axis = new THREE.Vector3(.526, -1.303, .044).normalize();
  const u = new THREE.Vector3(-axis.y, axis.x, 0).normalize(), v = axis.clone().cross(u);
  const linen = new THREE.Color(0xeae6d3);
  const handle = new THREE.Box2(), rings = new THREE.Box2();
  let tapeCount = 0;
  for (let i = 0; i < a.position.count; i++) {
    const bone = a.skinIndex.getX(i);
    if ((bone !== wrist && bone !== palm) || vertices.has(i) || cords.has(i)) continue;
    const old = new THREE.Vector3().fromBufferAttribute(rawPosition, i);
    if (bone === wrist && old.y > 1.255) {
      const current = point(i);
      const cross = new THREE.Vector2(current.dot(u), current.dot(v));
      const dye = new THREE.Color().fromBufferAttribute(a.color as THREE.BufferAttribute, i);
      if (dye.getHex() === linen.getHex()) {
        assert(Math.abs(old.dot(axis) - current.dot(axis)) < 1e-6);
        rings.expandByPoint(cross);
        tapeCount++;
        continue;
      }
      if (dye.getHex() === 0x1d2b35) handle.expandByPoint(cross);
    }
    // Every other vertex of the stick, including both ends, stays fixed.
    for (let k = 0; k < 3; k++) assert.equal(rawPosition.getComponent(i, k), a.position.getComponent(i, k));
  }
  assert.equal(tapeCount, 1377);
  assert(!handle.isEmpty() && rings.containsBox(handle));
  assert(rings.getSize(new THREE.Vector2()).x < .048);
  assert(rings.getCenter(new THREE.Vector2()).distanceTo(handle.getCenter(new THREE.Vector2())) < .003);
});

test("skater handle tape surrounds the shaft and cannot move blade contacts", async () => {
  const {scene} = await loadRig("skater");
  const frames = new Map<string, THREE.Box2>();
  const axis = new THREE.Vector3(1.027, -1.258, .055).normalize();
  const u = new THREE.Vector3(-axis.y, axis.x, 0).normalize(), v = axis.clone().cross(u);
  scene.traverse(obj => {
    if (!(obj instanceof THREE.SkinnedMesh)) return;
    const name = obj.material.name;
    if (!/Blade tape|Composite shaft/.test(name)) return;
    const p = obj.geometry.attributes.position, raw = p.clone();
    const box = new THREE.Box2();
    frames.set(name, box);
    fitEquipment(obj, false, true);
    for(let i=0; i<p.count; i++){
      const pt = new THREE.Vector3().fromBufferAttribute(p, i);
      if (raw.getY(i) > 1.17) box.expandByPoint(new THREE.Vector2(pt.dot(u), pt.dot(v)));
      if (raw.getY(i) < 1.17 || name.endsWith("shaft")) {
        assert.equal(pt.distanceTo(new THREE.Vector3().fromBufferAttribute(raw, i)), 0);
      }
    }
    const once = p.clone();
    fitEquipment(obj, false, true);
    assert.deepEqual(p.array, once.array);
  });
  const shaft = frames.get("skater Composite shaft")!, tape = frames.get("skater Blade tape")!;
  assert(!shaft.isEmpty() && tape.containsBox(shaft));
  assert(tape.getCenter(new THREE.Vector2()).distanceTo(shaft.getCenter(new THREE.Vector2())) < .001);
});

test("seating the skater shaft rotates both wraps just once about the stationary heel", async () => {
  const {scene} = await loadRig("skater");
  const parts: THREE.SkinnedMesh[] = [];
  scene.traverse(obj => {
    if (obj instanceof THREE.SkinnedMesh && /Blade tape|Composite shaft/.test(obj.material.name)) parts.push(obj);
  });
  assert.equal(parts.length, 2);
  const bind = (mesh: THREE.SkinnedMesh, name: string) =>
    mesh.skeleton.boneInverses[mesh.skeleton.bones.findIndex(b => b.name === name)];
  const raw = bind(parts[0], "StickKnob").clone();
  const blade = bind(parts[0], "StickSlide").clone();
  const palm = new THREE.Vector3().setFromMatrixPosition(raw.clone().invert());
  const heel = palm.clone().addScaledVector(new THREE.Vector3(.635,-.771,.053).normalize(), 1.467);
  fitEquipment(parts[0], false, true);
  const once = bind(parts[0], "StickKnob").clone();
  for (const part of parts) {
    fitEquipment(part, false, true);
    assert.deepEqual(bind(part, "StickSlide").elements, blade.elements);
    assert.deepEqual(bind(part, "StickKnob").elements, once.elements);
  }
  const motion = raw.invert().multiply(once);
  const shift = palm.clone().applyMatrix4(motion).distanceTo(palm);
  assert(shift > .038 && shift < .044);
  assert(heel.clone().applyMatrix4(motion).distanceTo(heel) < .00001);
  assert(Math.abs(palm.clone().applyMatrix4(motion).distanceTo(heel) - 1.467) < .00001);
});
