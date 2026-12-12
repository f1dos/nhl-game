import {strict as assert} from 'node:assert';
import {PUCK_RADIUS} from '../src/engine/goalGeometry';
import {RINK} from '../src/engine/rink';
import {bounceAtBoards,deflectShot} from '../src/engine/puckPhysics';

function rim(vx:number,vz:number,spin:number,y:number) {
  const p={x:RINK.boardsX,z:0,y},v={vx,vz,spin};
  const energy=()=>v.vx**2+v.vz**2+.5*(v.spin*PUCK_RADIUS)**2;
  const before=energy();
  assert(bounceAtBoards(p,v));
  assert(p.x<RINK.boardsX-PUCK_RADIUS && v.vx<0);
  assert(energy()<=before+1e-8);
  return v.vz;
}
for(const vx of [.15,1,6,26,38])for(const vz of [-21,-7,0,7,21])
 for(const spin of [-160,0,160])for(const height of [.018,.15,.4])
  rim(vx,vz,spin,height);
assert(rim(2,18,0,.4)>rim(2,18,0,.018));
for(const stick of [true,false]){
  const v={vx:-.25,vz:21};
  deflectShot({x:1,y:.04,z:0},v,{x:0,z:0},{vx:0,vz:0},stick,.5);
  assert(v.vz>20.75 && v.vz<=21 && v.vx>0);
}
console.log('225 rail impacts and both grazing deflections passed');
