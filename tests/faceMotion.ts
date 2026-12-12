import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {PlayerHead} from '../src/ui/playerHead';

// Run directly against the vertices in the game. The GPU and the WebP
// decoder are not needed to check the animated geometry.
const bytes=readFileSync('src/assets/match-night/player-heads.bin');
const n=bytes.readUInt16LE(0),tri=bytes.readUInt16LE(2);
const triangles=new Uint16Array(bytes.buffer,bytes.byteOffset+4,tri);
const vertices=bytes.subarray(4+tri*2);
const atlas=new T.Texture();
const headBone=new T.Bone();
const base=new T.SkinnedMesh();
base.add(headBone);base.bind(new T.Skeleton([headBone]));
const original=Object.getOwnPropertyDescriptor(globalThis,'Image');
if(!original)Object.defineProperty(globalThis,'Image',{configurable:true,value:class {
  async decode(){}
}});
const head=new PlayerHead({count:n,triangles,vertices},atlas,base,0);
const {position,restSkin,openingId}=head.mesh.geometry.attributes;
const glances:number[]=[];
try{
  const count=vertices.length/(5*n);
  assert(Number.isInteger(count));
  for(let i=0;i<count;i++){
    head.assign(i,undefined,(i&1)===1);
    assert.equal(openingId.getX(468),1);
    assert.equal(openingId.getX(469),1);
    assert.equal(openingId.getX(470),-1);
    assert.equal(openingId.getX(13),0);
    for(const [a,b] of [[159,145],[386,374]])
      assert(position.getY(a)>position.getY(b),`closed resting eyelid on tile ${i}`);
    head.update(0);head.update(.066,1,.75,-.3,0,.95);
    assert(position.array.every(Number.isFinite));
    assert(Math.abs(restSkin.getY(468)-position.getY(468))<.012);
  }
  for(const mirror of [false,true])for(const hz of [30,60,120]){
    head.assign(17,undefined,mirror);
    const rest=restSkin.array.slice();
    // The eye centre follows the seam between the lids during a blink.
    // A lateral glance must rotate the iris independently of that motion.
    const reference=new PlayerHead({count:n,triangles,vertices},atlas,base,0);
    reference.assign(17,undefined,mirror);
    const other=reference.mesh.geometry.attributes.position;
    let blink=10,lip=0;
    for(let i=0;i<hz*6;i++){
      const time=i/hz;
      head.update(time,.75,Math.sin(time*4),-.32,time>4?1:0,time>1.5&&time<2?1:0);
      reference.update(time,.75,0,-.32,time>4?1:0,time>1.5&&time<2?1:0);
      for(const i of [468,469])assert.equal(position.getX(i),other.getX(i),'eye fan slides across texture');
      const aperture=position.getY(159)-position.getY(145);
      blink=Math.min(blink,aperture);
      lip=Math.max(lip,position.getY(13)-position.getY(14));
      assert(aperture>=-.00001,'lids pass through one another');
      assert(position.getY(13)>=position.getY(14),'jaw inversion');
    }
    const params={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <roughnessmap_fragment>',uniforms:{}};
    head.mesh.material.onBeforeCompile(params as unknown as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
    glances.push((params.uniforms as {gazeShift:{value:T.Vector2}}).gazeShift.value.x);
    assert(Math.abs(glances.at(-1)!)<.01);
    assert(blink<.001,'missing blink');assert(lip>.007 && lip<.02,'jaw range');
    assert.deepEqual(restSkin.array,rest,'surface slides with expression');
    reference.dispose();
  }
  for(let i=0;i<3;i++)assert.equal(glances[i],glances[i+3]);
  console.log(count,'heads, mirrored and regular close-ups at 30, 60 and 120 Hz');
}finally{
  head.dispose();atlas.dispose();base.geometry.dispose();
  for(const material of [base.material].flat())material.dispose();
  if(!original)Reflect.deleteProperty(globalThis,'Image');
}
