import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { createClubMatch } from "../src/engine/careerMatch";
import { fallingNetContact } from "../src/engine/goalGeometry";
import { RINK } from "../src/engine/rink";
import { applyIceTimePreset } from "../src/engine/iceTime";
import { KeyPlays } from "../src/engine/keyPlays";
import { SpatialMatch } from "../src/engine/spatialMatch";

test("the coach gets a break between playoff overtimes and the clock resets after resuming",()=>{
  const game=newGame("TOR",220);
  const match=new SpatialMatch(game.teams[0],game.teams[1],5,true);
  const feed=new KeyPlays(match);
  const clock=feed as unknown as {period:number};
  clock.period=4;
  match.time=4799.9;
  const end=feed.next();
  assert.equal(end.time,4800);
  assert.equal(end.pause,true);
  assert.equal(end.overtimeEnd,4800);
  assert.equal(end.period,4);
  assert.equal(match.done,false);
  assert.ok(match.addressRoom(0,"trust").length);
  const next=feed.next();
  assert.equal(next.period,5);
  assert.equal(next.overtimeEnd,6000);
  assert.ok(!next.pause);
});

test("a descending lob hits the roof or sloping back mesh at either end", () => {
  for (const side of [-1, 1]) {
    const point = (depth:number, y:number, z = 0) => ({x:side*(RINK.goalLine+depth), y, z});
    const roof = fallingNetContact(point(.25,1.55),point(.25,.4));
    assert.ok(roof && roof.t > 0 && roof.t < 1);
    assert.equal(roof.ny,1);
    const slope = fallingNetContact(point(.9,.95,.29),point(.99,.09,.235));
    assert.ok(slope && slope.nx*side>0 && slope.ny>0);
    assert.ok(Math.abs(Math.hypot(slope.nx,slope.ny,slope.nz)-1)<1e-6);
    assert.equal(fallingNetContact(point(-.1,.6),point(.1,.5)),undefined);
    assert.equal(fallingNetContact(point(.25,1.55,1.3),point(.25,.4,1.3)),undefined);
  }
});

test("a depleted pair gets defensive cover, without using the benched line for relief", () => {
  const game=newGame("TOR",220);
  const club=(id:string)=>game.teams.find(t=>t.id===id)!;
  const match=createClubMatch(club("TOR"),club("MTL"),220,false,false);
  const team=match.teams[0];
  applyIceTimePreset(team,"short");
  const plan=match as unknown as {
    forwardUnit:number[], defenseUnit:number[], plannedUnit:(side:number)=>string[],
    deployment:Map<string,{start:number,last:number}>
  };
  plan.forwardUnit[0]=2;
  plan.defenseUnit[0]=2;
  const absent=team.defense[2][0];
  const pair=team.defense[2];
  const player=(id:string)=>team.players.find(p=>p.id===id)!;
  for (const p of team.players) p.injury=0;
  player(absent).injury=5;
  const unit=plan.plannedUnit(0);
  assert.equal(unit.length,6);
  assert.equal(new Set(unit).size,unit.length);
  assert.ok(!unit.includes(absent));
  assert.equal(unit.filter(id=>player(id).pos==="D").length,2);
  assert.ok(pair[1] && unit.includes(pair[1]));
  match.time=112;
  const tired=team.lines[2][0];
  plan.deployment.set(tired,{start:0,last:112});
  const fresh=plan.plannedUnit(0);
  assert.ok(!fresh.includes(tired));
  assert.ok(!fresh.some(id=>team.lines[3].includes(id)));
});
