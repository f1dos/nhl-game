import test from "node:test";
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {inflateSync} from "node:zlib";
import {CrowdGoal,crowdPoses} from "../src/ui/crowdGoal";
import {crowdColours,rinksideFan} from "../src/ui/rinksideFans";

test("A goal starts its reaction at the scored end, preserves pauses and resets on replay",()=>{
  const pulse=new CrowdGoal();
  const v=pulse.value;
  pulse.update(33,0,12);
  assert.deepEqual(v.toArray(),[0,0,0,0]);
  pulse.update(35,1,-26);
  assert.deepEqual(v.toArray(),[0,-1,1,1]);
  pulse.update(35.5,1,16);
  pulse.update(35.5,1,16);
  assert.deepEqual(v.toArray(),[.5,-1,1,1]);
  pulse.update(36,0,26);
  pulse.update(36.4,0,26);
  assert.ok(v.w>0 && v.w<1);
  pulse.update(37,0,0);
  assert.deepEqual(v.toArray(),[0,0,0,0]);
  pulse.update(52,-1,27);
  assert.deepEqual(v.toArray(),[0,1,-1,1]);
  pulse.update(18,0,27);
  assert.deepEqual(v.toArray(),[0,0,0,0]);
});

test("Distant supporters keep the same seats and outfits while lifting their arms",()=>{
  const archive=JSON.parse(readFileSync(new URL("../src/assets/match-night.json",import.meta.url),"utf8"));
  const fans=JSON.parse(inflateSync(Buffer.from(archive,"base64")).toString()).fans;
  const base=crowdColours(Uint8Array.from(Buffer.from(fans,"base64")),"#ffcc11","#885533");
  const poses=crowdPoses(base);
  assert.equal(poses.length,512*512*4);
  for(let i=0;i<8;i++){
    const at=(frame:number,x:number,y:number)=>4*(frame*128*512+y*512+i*64+x);
    // Stand, cheer, lower fists. No texture bleed between adjacent fans.
    for(const frame of [1,2,3]){
      const f=at(frame,0,21);
      assert.deepEqual(poses.slice(f,f+256),base.slice(at(0,0,21),at(0,0,21)+256));
      for(let y=0;y<128;y++)for(const x of [0,63]){
        assert.equal(poses[at(frame,x,y)+3],base[at(0,x,y)+3]);
      }
    }
    assert.ok(poses[at(2,51,121)+3]>0);
    assert.equal(poses[at(0,51,121)+3],0);
  }
});

test("Two levels of the front-row mesh share the same shoulder and face pivots",()=>{
  for(let i=0;i<8;i++){
    const models=[true,false].map(flag=>rinksideFan(i,"#336699","#993333",flag));
    const mounts=models.map(g=>{
      const pivots=new Set<string>();
      const {fanRig,fanJoint,position}=g.attributes;
      assert.ok(position.count<600);
      assert.ok(position.array.every(Number.isFinite));
      for(let j=0;j<position.count;j++){
        if(fanRig.getY(j)<2)continue;
        pivots.add([fanJoint.getX(j),fanJoint.getY(j),fanJoint.getZ(j)].join());
      }
      g.dispose();
      return pivots;
    });
    assert.deepEqual(mounts[0],mounts[1]);
  }
});
