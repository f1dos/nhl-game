import test from "node:test";
import assert from "node:assert/strict";
import {CentreGuard} from "../src/engine/centreGuard";

test("turnover cover expires, respects ice zones and stays live on a fast carry",()=>{
  const read=new CentreGuard();
  assert.equal(read.active(0,0,1,1),false);
  read.reset(8);
  assert.equal(read.active(9,-9,2,1),true);
  assert.equal(read.active(13,0,2,1),false);
  assert.equal(read.active(13,10,6,12),true);
  assert.equal(read.active(13,19,6,20),false);
  read.reset();
  assert.equal(read.active(9,-9,2,1),false);
});
test("pressure, inside track and cover belong to distinct skaters on either end",()=>{
  for(const d of [1,-1]){
    const read=new CentreGuard();
    const skater=(id:string,x:number,z:number)=>({id,x:d*x,z,vx:d*6,vz:0});
    const p=skater("p",1,7),anchor=skater("D",6,4),high=skater("c",2,4),chase=skater("w",0,6);
    const defenders=[chase,anchor,high,skater("f",-8,-6)];
    const mark=(b:typeof p)=>b.id==="D";
    const line=read.assign(defenders,mark,p,d,false)!;
    assert.equal(line.anchor,anchor);assert.equal(line.checker,chase);assert.equal(line.high,high);
    assert.ok(line.depth.x*d>line.inside.x*d && line.inside.x*d>p.x*d);
    assert.ok(line.inside.z<3 && line.depth.z<p.z);
    assert.ok(read.assign(defenders,mark,p,d,true)!.depth.x*d<line.depth.x*d);
    anchor.x=-4*d;
    assert.equal(read.assign(defenders,mark,p,d,false),undefined);
    anchor.x=p.x;anchor.z=p.z+.75;
    assert.equal(read.assign(defenders,mark,p,d,false),undefined);
  }
});
