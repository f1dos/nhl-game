// Run with node --import tsx tests/skating-start.mjs from the project root.
// Load the game's actual rig and clips under Node without canvas textures.
// Browser-only registries live in this isolated test process.
import { strict as assert } from "node:assert";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { readFileSync as file } from "node:fs";
import { MatchNightFactory } from "../src/ui/matchNightRig.ts";
import { SpatialMatch } from "../src/engine/spatialMatch.ts";
import { newGame } from "../src/engine/database.ts";

const ctx = new Proxy({}, { get: (target, key) => target[key] || (() => ctx) });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const factory = new MatchNightFactory(),
  bytes = file("src/assets/match-night/skater.glb");
const glb = await new GLTFLoader()
  .register(() => ({
    name: "skip",
    loadTexture: () => Promise.resolve(new T.Texture()),
  }))
  .parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    "",
  );
factory.models.set("skater", Promise.resolve(glb));
factory.heads = Promise.resolve(undefined);
factory.faces = new T.Texture();
const kit = {
  jersey: "#dd2211",
  trim: "#ffffff",
  pants: "#121212",
  socks: "#ffffff",
  helmet: "#080808",
};
const a = factory.skater(kit),
  b = factory.skater(kit);
await factory.whenLoaded();
await new Promise((r) => setTimeout(r, 5));
const point = (p, n) => p.bones.get(n).getWorldPosition(new T.Vector3());
const clearance = (p) =>
  p.runners.map(({ bone, points }) => {
    bone.updateWorldMatrix(true, false);
    return Math.min(
      ...points.map((pt) => pt.clone().applyMatrix4(bone.matrixWorld).y),
    );
  });
const head = (p) => point(p, "Head");

// Drive the actual GLB from spatial ticks at normal playback. The other
// shoulder holds the post for half a second before the skater breaks free.
const g = newGame("TOR", 260027);
let poses = 0,
  maxIce = 0,
  headJump = 0;
for (const hz of [30, 60, 120])
  for (const hand of [1, -1]) {
    const m = new SpatialMatch(g.teams[0], g.teams[1], 99);
    const player = m.frame.bodies.find((p) => !p.goalie);
    Object.assign(player, { x: 0, z: -8, vx: 0, vz: 0 });
    m.boardContact = { hitter: "def", carrier: player.id, until: 0.51 };
    const p = hand > 0 ? a : b;
    p.place(0, -8, 0);
    p.setIdentity(
      {
        id: "test" + hand,
        name: "Test Player",
        number: 22,
        shoots: hand > 0 ? "L" : "R",
      },
      "C",
    );
    p.setState("play");
    let previous,
      firstLift = Infinity,
      changes = 0,
      release = 0,
      hipPeak = 0,
      shoulderPeak = 0,
      shoulder = 0,
      edge = 0;
    const dt = 1 / hz;
    for (let i = -6; i < 23; i++) {
      const start = player.z;
      if (i >= 0) {
        m.time = (i + 1) * 0.1;
        m.skate(player, 0, 10, 10, 0.1);
      }
      for (let j = 1; j <= hz / 10; j++) {
        const u = j / (hz / 10),
          z = start + u * (player.z - start),
          t = (i + u) * 0.1;
        p.update(dt, dt, {
          x: 0,
          z,
          tracked: true,
          vx: 0,
          vz: player.vz,
          push: player.push,
          face: 0,
          puckX: 0,
          puckZ: z + 2,
          nearBoards: t < 0.5,
          pressure: t < 0.5 ? 0.84 : 4,
          hasPuck: false,
          padContact:
            t < 0.5
              ? { x: hand * 0.84, z, checking: false, load: 1 }
              : undefined,
        });
        p.refitStrike?.();
        if (t < 0) continue;
        poses++;
        const feet = clearance(p);
        const h = head(p).sub(p.root.position);
        if (previous) headJump = Math.max(headJump, h.distanceTo(previous));
        previous = h;
        const ice = Math.abs(Math.min(...feet));
        maxIce = Math.max(maxIce, ice);
        assert(ice < 0.003, "no floating or submerged skater");
        const exit = p.stroke.release;
        if (t < 0.5) assert.equal(exit.drive, 0, "started a push against the pin");
        if (exit.hip > release) {
          release = exit.hip;
          hipPeak = t;
        }
        if (exit.shoulder > shoulder) {
          shoulder = exit.shoulder;
          shoulderPeak = t;
        }
        if (t <= 0.51) continue;
        const diff = feet[0] - feet[1];
        if (Math.abs(diff) > 0.022) {
          firstLift = Math.min(firstLift, t - 0.5);
          if (edge !== Math.sign(diff)) changes++;
          edge = Math.sign(diff);
        }
      }
    }
    console.log({ hz, hand, firstLift, changes, release, hipPeak, shoulderPeak });
    assert(release > 0.29 && hipPeak > 0.53 && hipPeak < 0.86);
    assert(shoulderPeak > hipPeak && shoulderPeak < 1.03);
    assert.equal(p.stroke.release.drive, 0, "release carried into the next stride");
    assert(firstLift < 0.56);
    assert(changes >= 3);
  }
assert(headJump < 0.1);
console.log({ poses, maxIce, headJump });
