import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { animateEdges, refineHead, surfaceLayout } from '../src/ui/headDetail';

const data=readFileSync(new URL('../src/assets/match-night/player-heads.bin',import.meta.url));
const n=data.readUInt16LE(0),count=data.readUInt16LE(2);
const tri=new Uint16Array(data.buffer,data.byteOffset+4,count);
const layout=surfaceLayout(tri,n),size=n+layout.pairs.length/2;
assert.equal(layout,surfaceLayout(tri,n));
assert.equal(layout.faces.length,4*count);
assert.ok(layout.faces.every(i=>i<size));
const mesh=new THREE.BufferGeometry();
const positions=new Float32Array(3*size);
const xyz=new THREE.BufferAttribute(positions,3);
mesh.setAttribute('position',xyz);
mesh.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(2*size),2));
mesh.setAttribute('faceGloss',new THREE.BufferAttribute(new Float32Array(size),1));
for(const base of [4+count*2,data.length-5*n]){
  for(let i=0;i<n;i++){
    const j=base+i*5;
    xyz.setXYZ(i,data[j]*.216/255,data[j+1]*.26/255,data[j+2]*.23/255);
  }
  mesh.setIndex(new THREE.BufferAttribute(tri,1));
  mesh.computeVertexNormals();
  const edges=refineHead(mesh,tri,n,new Set([159,468]));
  assert.ok(edges.length>0);
  const old=positions.slice();
  xyz.setY(159,xyz.getY(159)-.005);
  animateEdges(positions,edges);
  assert.ok(positions.every(Number.isFinite));
  for(let k=0;k<layout.pairs.length;k+=2){
    const j=3*(n+k/2)+1;
    const dy=(layout.pairs[k]===159 || layout.pairs[k+1]===159)?-.0025:0;
    assert.ok(Math.abs(positions[j]-old[j]-dy)<1e-6);
  }
}
console.log('Verified two head meshes and animated eyelid continuity',n,size,count/3,layout.faces.length/3);
