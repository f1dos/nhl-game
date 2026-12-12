import {strict as assert} from 'node:assert';
import {BladeCarry,rimImpulse} from '../src/engine/bladeCarry';
import {PUCK_ICE_Y} from '../src/engine/puckPhysics';
import {RINK} from '../src/engine/rink';
import {PUCK_RADIUS} from '../src/engine/goalGeometry';

const v={vx:6,vz:1,spin:14};
assert.equal(rimImpulse(v,{vx:5,vz:25},1,0),false);
assert.deepEqual(v,{vx:6,vz:1,spin:14});
assert.ok(rimImpulse(v,{vx:8,vz:3},1,0));
assert.ok(v.vx>8 && v.spin>14 && v.vz>1);

const idle={x:0,z:0,vx:0,vz:0};
const p={x:.4,z:.6,y:PUCK_ICE_Y};
const miss=new BladeCarry();
miss.start(idle,p);
p.x+=2;
miss.vx=2;
const t=miss.advance(p,idle,idle,idle,.1,99,1,false,0);
assert.ok(!t.contact && miss.lost && p.x>2.5 && miss.vx>0);

for (const hand of [-1,1]) {
  const b={x:-10,z:0,vx:6,vz:0};
  const aim=()=>({x:b.x+.43,z:hand*.63});
  const disc={...aim(),y:PUCK_ICE_Y};
  const stick=new BladeCarry();
  stick.start(b,disc);
  let coasting=0, contacts=0;
  for(let i=0;i<30;i++){
    const from=aim(); b.x+=.6;
    const play=stick.advance(disc,b,from,aim(),.1,85,hand,false,0);
    if(play.contact) {
      contacts++;
      assert.ok(play.hitTime>=0 && play.hitTime<1);
    }else{
      coasting++;
      assert.equal(play.hitTime,-1);
    }
    assert.ok(!stick.lost && Math.hypot(play.dx,play.dz)<.5);
    assert.ok(Number.isFinite(stick.spin) && disc.y===PUCK_ICE_Y);
  }
  assert.ok(coasting>5 && contacts>10);
}

const rail=new BladeCarry();
const disc={x:0,z:RINK.boardsZ-PUCK_RADIUS-.01,y:PUCK_ICE_Y};
rail.start(idle,disc);
rail.vz=4;
const bounce=rail.advance(disc,idle,idle,idle,.1,65,1,false,1);
assert.ok(bounce.vz<0 && disc.z<RINK.boardsZ-PUCK_RADIUS && !bounce.contact);
console.log("Passed: separating rim, spin, missed reach, both grips and rail rebound");
