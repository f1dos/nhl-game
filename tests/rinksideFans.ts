import {strict as assert} from "node:assert";
import {rinksideFan} from "../src/ui/rinksideFans";
for(let i=0;i<8;i++){
  const g=rinksideFan(i,"#534bf3","#ff0000"),n=g.attributes.position.count;
  assert(n<600);
  for(const key of ["position","color","normal","fanRig"]){
    assert.equal(g.attributes[key].count,n);
    assert(g.attributes[key].array.every(Number.isFinite));
  }
  assert(g.index!.array.every(v=>v<n));
  g.computeBoundingBox();
  assert(g.boundingBox!.min.y>=0&&g.boundingBox!.max.y<1.6);
  assert(g.boundingBox!.min.x>-.34&&g.boundingBox!.max.x<.34);
  g.dispose();
}
console.log("8 fan models, seat bounds, vertex attributes and indices passed");
