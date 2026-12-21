import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { trainTeam } from "../src/engine/training";
import { advanceDay, ensureManagementState } from "../src/engine/management";

test("the affiliate heals on the same training tick, without NHL development or a second treatment after recall", () => {
  const team=newGame("NYI",91).teams[0];
  const minor=team.farm![0],pro=team.players[0];
  team.staff=undefined;
  team.trainingTicks=5;
  Object.assign(minor,{injury:3,injuryStatus:"OUT",injuryReason:"strain",injuryTimeline:"Week to Week",
    injurySource:"simulation",injuryReturnDate:"2026-10-19",injuryReport:"old",injuryBurden:7});
  pro.injury=3;
  const attributes={...minor.attributes};
  trainTeam(team);
  assert.equal(minor.injury,2);
  assert.equal(minor.injury,pro.injury);
  assert.deepEqual(minor.attributes,attributes);
  team.players.push(team.farm!.shift()!);
  trainTeam(team);
  assert.equal(minor.injury,1);
  team.farm!.push(team.players.pop()!);
  trainTeam(team);
  assert.equal(minor.injury,0);
  assert.equal(minor.injuryBurden,7);
  for(const key of ["injuryStatus","injuryReason","injuryTimeline","injurySource","injuryReturnDate","injuryReport"] as const)
    assert.equal(minor[key],undefined);
  trainTeam(team);
  assert.equal(minor.injury,0);
});

test("calendar advancement heals an injured AHL player on each day",()=>{
  const game=newGame("NYI",91);
  ensureManagementState(game);
  const team=game.teams.find(t=>t.id===game.user)!;
  const player=team.farm!.find(p=>p.contractType==="AHL")!;
  player.injury=5;
  for(let i=0;i<5;i++){
    const before=player.injury;
    advanceDay(game);
    assert.ok(player.injury<=Math.max(0,before-1));
  }
  assert.equal(player.injury,0);
});