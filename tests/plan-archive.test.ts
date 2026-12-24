import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame } from "../src/engine/database";
import { ensureManagementState, fixtureDate, advanceDay } from "../src/engine/management";
import { nextClubFixture } from "../src/engine/careerMatch";
import { validateSave } from "../src/engine/saves";
import { peakStretch } from "../src/engine/gameFlow";
import { clubArchive } from "../src/engine/clubForm";

test("the selected matchup and best stretch survive advancing a day and reloading the career",()=>{
  const game=newGame("MTL",260027+7919*48);
  ensureManagementState(game);
  game.calendar!.date=fixtureDate(game,0);
  const event=nextClubFixture(game)!;
  game.matchPreparation={date:event.date,opponent:event.home===game.user?event.away:event.home,
    points:"exchange",counter:{ours:0,theirs:0}};
  const loaded=validateSave(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(loaded.matchPreparation,game.matchPreparation);
  advanceDay(loaded);
  const match=loaded.last!;
  assert.ok(match?.events.length>0);
  const saved=validateSave(JSON.parse(JSON.stringify(loaded)));
  const entry=clubArchive(saved)[0];
  assert.ok(entry.stretch);
  assert.deepEqual(entry.stretch,peakStretch(match));
  assert.equal(entry.plan?.points,"exchange");
  if(event.home===game.user){
    assert.deepEqual(entry.plan?.counter,{ours:0,theirs:0});
    assert.ok(entry.assignment && entry.assignment.seconds>0);
  }else assert.equal(entry.assignment,undefined);
  assert.ok(entry.events?.every(e=>e.type==="goal" || e.type==="shootout"));
  const broken=JSON.parse(JSON.stringify(saved));
  broken.clubMatchHistory[0].plan.catches=-1;
  assert.throws(()=>validateSave(broken),/coaching report/);
  const old=JSON.parse(JSON.stringify(saved));
  const stats=old.clubMatchHistory[0].plan;
  stats.returnPasses=stats.wallControls+1;
  assert.throws(()=>validateSave(old),/coaching report/);
  delete stats.returnPasses;
  assert.throws(()=>validateSave(old),/coaching report/);
  delete stats.wallControls;
  assert.ok(validateSave(old));
  delete old.clubMatchHistory[0].stretch;
  delete old.clubMatchHistory[0].assignment;
  delete old.clubMatchHistory[0].plan;
  delete old.last.planReview;
  assert.ok(validateSave(old));
});
