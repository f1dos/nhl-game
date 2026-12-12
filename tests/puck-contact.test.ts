import assert from "node:assert/strict";
import {test} from "node:test";
import {GOAL_HEIGHT,crossbarContact,GOAL_HALF_WIDTH, netContact, closestOnPath, clearSkaterNet, skaterNetRoute} from "../src/engine/goalGeometry";
import {RINK} from "../src/engine/rink";
import { padRebound, kickPlateRelease, receptionContact, sweptTouch, bladeContact, bounceAtBoards, PUCK_ICE_Y, stepPuck } from "../src/engine/puckPhysics";

for(const side of [-1,1]){
  const x=RINK.goalLine*side;
  test("post, mouth and rear mesh share one outline, end "+side,()=>{
    const post=netContact({x:x-side*3,z:GOAL_HALF_WIDTH},{x:x+side*.4,z:GOAL_HALF_WIDTH});
    assert(post && post.nx*side<-.9);
    assert.equal(netContact({x:x-side*3,z:0},{x:x+side*.1,z:0}),undefined);
    const back=netContact({x:x+side*2,z:.1},{x:x+side*.1,z:.1});
    assert(back && back.nx*side>.8);
    const sideWall=netContact({x:x+side*.5,z:2},{x:x+side*.5,z:0});
    assert(sideWall && sideWall.nz>.8);
  });
}
test("a fast puck crosses the receiving blade between ticks",()=>{
  const c=closestOnPath({x:0,z:.2},{x:2.2,z:.2},{x:1.1,z:.25});
  assert.equal(c.t,.5);assert(c.gap<.06);
});

test("high shots strike the crossbar, while a shot above the frame clears it",()=>{
  const start={x:25,y:GOAL_HEIGHT,z:.2},end={x:27,y:GOAL_HEIGHT,z:.2};
  assert(crossbarContact(start,end,1));
  assert.equal(crossbarContact({...start,y:1.5},{...end,y:1.5},1),undefined);
});

test("a rising puck falls and loses energy on a skip across the ice", () => {
  const puck = { x: 0, y: PUCK_ICE_Y, z: 0 };
  const velocity = { vx: 12, vz: 1, vy: 3 };
  for (let i = 0; i < 20; i++) stepPuck(puck, velocity, .01);
  assert(puck.y > .35 && velocity.vy > 0);
  for (let i = 0; i < 55; i++) stepPuck(puck, velocity, .01);
  assert(puck.y >= PUCK_ICE_Y && puck.y < .09);
  assert(velocity.vx > 11 && velocity.vx < 12 * .96);
  assert(Math.abs(velocity.vy) < 1);
});

test("rounded corners redirect the puck along the boards", () => {
  const puck = { x: RINK.boardsX - 1, z: RINK.boardsZ - 1 };
  const velocity = { vx: 10, vz: 2 };
  assert(bounceAtBoards(puck, velocity));
  assert(velocity.vz < 0);
  assert(Math.hypot(velocity.vx, velocity.vz) < Math.hypot(10, 2));
  assert.equal(bounceAtBoards(puck, velocity), false);
});

test("reception sweeps both the puck and the moving blade", () => {
  const contact = bladeContact({ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 1, z: -1 }, { x: 1, z: 1 });
  assert.equal(contact.t, .5);
  assert.equal(contact.gap, 0);
});

test("skaters go around both nets while a puck can cross the goal mouth", () => {
  for (const side of [-1, 1]) {
    const front = { x: side*(RINK.goalLine-2), z: 0 };
    const behind = { x: side*(RINK.goalLine+3), z: 0 };
    assert(Math.abs(clearSkaterNet(front, behind).x) < RINK.goalLine);
    assert(Math.abs(clearSkaterNet(behind, front).x) > RINK.goalLine+1);
    assert(Math.abs(skaterNetRoute(front, behind).z) > GOAL_HALF_WIDTH+.5);
    assert.equal(netContact(front, { x: side*(RINK.goalLine+.12), z: 0 }), undefined);
  }
});

test("free ice travel slows every second and stops without a last-tick jump", () => {
  const puck = {x:0, z:0, y:PUCK_ICE_Y};
  const velocity = {vx:8, vz:0};
  const distances: number[] = [];
  for (let second=0; second<8; second++) {
    const from=puck.x;
    for (let tick=0; tick<10; tick++) stepPuck(puck,velocity,.1);
    distances.push(puck.x-from);
  }
  assert(distances[0]<8 && distances[0]>6);
  assert(distances[1]<distances[0]-1);
  assert(distances.every((d,i)=>!i || d<=distances[i-1]));
  assert.equal(distances.at(-1),0);
});

test("a straight board absorbs both normal and glancing impacts", () => {
  for (const [vx,vz] of [[8,0],[1,8]]) {
    const puck={x:RINK.boardsX,z:0}, velocity={vx,vz};
    assert(bounceAtBoards(puck,velocity));
    assert(velocity.vx<0);
    assert(Math.hypot(velocity.vx,velocity.vz)<Math.hypot(vx,vz));
    if(vz)assert(velocity.vz>.88*vz);
  }
});

test("the kick plate couples rim slip to spin without adding mechanical energy",()=>{
  const exits=[];
  for(const spin of [-110,0,110]){
    const v={vx:8,vz:3,spin};
    const energy=()=>v.vx*v.vx+v.vz*v.vz+.5*(.0381*v.spin)**2;
    const before=energy();
    assert(bounceAtBoards({x:RINK.boardsX,z:0},v));
    assert(energy()<=before);
    exits.push(v.vz);
  }
  assert(exits[0]<exits[1] && exits[1]<exits[2]);
});

test("a shoulder-high blocker rebound leaves from the point of contact",()=>{
  const hit=padRebound({x:25,z:0,vx:0,vz:0},{x:26,z:.4,y:.97},{vx:26,vz:0,vy:1},75);
  assert(hit.point.x<25 && hit.point.y>.85 && hit.vx<0);
});

test("a glancing rebound continues away from the rail during the remainder of the tick",()=>{
  const start={x:RINK.boardsX-.25,z:0}, puck={x:start.x+.8,z:.3}, v={vx:8,vz:3};
  assert(bounceAtBoards(puck,v,start,.1));
  assert(v.vx<0 && v.vz>0);
  assert(puck.x<RINK.boardsX-.12 && puck.z>.19 && puck.z<.31);
});
test("a skater rounds both corners to get from behind the goal to the far bench",()=>{
  const target={x:-8.5,z:-11.4};
  for(const sign of [-1,1]){
    let at={x:sign*28.4,z:.15};
    for(let tick=0;tick<400;tick++){
      const route=skaterNetRoute(at,target), dx=route.x-at.x,dz=route.z-at.z;
      const step=Math.min(1,.35/Math.max(.001,Math.hypot(dx,dz)));
      at=clearSkaterNet(at,{x:at.x+dx*step,z:at.z+dz*step});
    }
    assert(Math.hypot(at.x-target.x,at.z-target.z)<.1);
  }
});

test("a pass through moving skates contacts the player before passing the blade",()=>{
  const start={x:-1,y:.018,z:0}, end={x:1,y:.018,z:0};
  const contact=receptionContact(start,end,{x:0,z:-.15},{x:.12,z:.15},{x:.43,z:-.85},{x:.55,z:-.55},true);
  assert(contact?.bodyHit && contact.t>0 && contact.t<.5);
});

test("a descending puck enters reach during a tick, while a high or wide puck clears",()=>{
  const origin={x:0,z:0};
  assert.equal(sweptTouch({...origin,y:.4},{...origin,y:.1},origin,origin,.3,.25)?.t,.5);
  assert.equal(sweptTouch({x:-1,y:.83,z:0},{x:1,y:.82,z:0},origin,origin,.38,.77),undefined);
  assert.equal(sweptTouch({x:-1,y:.018,z:.52},{x:1,y:.018,z:.52},origin,origin,.38,.77),undefined);
});

test("pad impact inherits the incoming lane and lateral motion of the keeper",()=>{
  for(const end of [-1,1]){
    const goalie={x:end*25,z:-.1,vx:0,vz:.6},v={vx:end*25,vz:0,vy:.3};
    const centre=padRebound(goalie,{x:end*26,z:-.1,y:.14},v,78);
    const edge=padRebound(goalie,{x:end*26,z:.64,y:.14},v,78);
    assert(edge.vx*end<0 && edge.vz>centre.vz);
    assert(Math.hypot(edge.vx,edge.vz)>Math.hypot(centre.vx,centre.vz));
    assert(edge.point.x*end<25 && Math.abs(edge.point.z-.64)<.01);
  }
});
test("a puck freed in a corner follows the curved kick plate",()=>{
  const release=kickPlateRelease({x:28,z:11},{vx:5,vz:-4},{vx:1,vz:-1});
  const x=28-(RINK.boardsX-RINK.cornerRadius), z=11-(RINK.boardsZ-RINK.cornerRadius);
  assert(Math.abs((release.vx*x+release.vz*z)/Math.hypot(x,z)+.48)<1e-6);
  assert(release.vx>0 && release.vz<0);
});

test("flight, bounce and coast give the same result across different tick sizes", () => {
  function simulate(step: number, count: number) {
    const puck = {x: 0, y: .21, z: 0};
    const velocity = {vx: 18, vy: -2, vz: 4};
    for (let i = 0; i < count; i++) stepPuck(puck, velocity, step);
    return [puck.x, puck.y, puck.z, velocity.vx, velocity.vy, velocity.vz];
  }
  for (const duration of [.1, .2, 1, 25]) {
    const coarse = simulate(duration, 1);
    const fine = simulate(.001, Math.round(duration * 1000));
    coarse.forEach((value, i) => assert(Math.abs(value - fine[i]) < 1e-8));
  }
});
