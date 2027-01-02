import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {initialStrategy} from "../src/engine/management";
import {recommendedPlan} from "../src/engine/franchiseWorld";
import {chooseSeasonStrategy, objectiveProgress, refreshObjectives, reviewSeasonStrategy} from "../src/engine/strategy";
import type {Game} from "../src/engine/types";

const fresh = newGame("VAN",270630,"en");

function season(g:Game,points:number,regulars:number) {
  g.strategySeason=undefined;
  chooseSeasonStrategy(g,"draft-lottery");
  const t=g.teams.find(t=>t.id===g.user)!;
  t.record.pts=points;
  t.record.gp=84;
  t.players.forEach((p,i)=>{
    p.age=i<regulars?22:28;
    p.history.push({year:g.year,ovr:p.ovr,stats:{...p.stats,gp:i<regulars?40:0}});
    p.stats.gp=0;
  });
  // Leave the development target as the only success in this fixture.
  for(const o of g.franchiseObjectives!) if(o.metric!=="young-regulars")o.target=999;
  g.phase="offseason";
  reviewSeasonStrategy(g);
  return g.managerEmployment!.status;
}

test("a growing rebuild earns one reprieve, not guaranteed employment",()=>{
  const g=structuredClone(fresh);
  assert.equal(season(g,69,3),"under-pressure");
  const stalled=structuredClone(g), noYouth=structuredClone(g);
  g.year++;stalled.year++;noYouth.year++;
  assert.equal(season(stalled,69,3),"fired");
  assert.equal(season(noYouth,77,2),"fired");
  assert.equal(season(g,73,3),"final-warning");
  reviewSeasonStrategy(g);
  assert.equal(g.managerEmployment!.seasonsReviewed,2);
  const loaded=JSON.parse(JSON.stringify(g)) as Game;
  loaded.year++;
  assert.equal(season(loaded,80,4),"fired");
});

test("rebuild goals count regular season usage and never reward losing",()=>{
  const g=structuredClone(fresh);
  const t=g.teams.find(t=>t.id===g.user)!;
  chooseSeasonStrategy(g,"draft-lottery");
  assert.ok(!g.franchiseObjectives!.some(o=>o.metric==="conference-finish"));
  t.players.forEach((p,i)=>{p.age=i<5?22:27;p.stats.gp=i<3?40:39});
  assert.equal(objectiveProgress(g,"young-regulars"),3);
  t.record.pts=75;
  refreshObjectives(g);
  assert.ok(g.franchiseObjectives!.find(o=>o.metric==="season-points")!.completed);
  t.record.pts=130;
  refreshObjectives(g);
  assert.ok(g.franchiseObjectives!.find(o=>o.metric==="season-points")!.completed);
  t.players[0].history.push({year:g.year,ovr:73,stats:{...t.players[0].stats,gp:39}});
  assert.equal(objectiveProgress(g,"young-regulars"),2);
});

test("strategy recommendations honour the three-year horizon and a GM's explicit plan",()=>{
  const g=structuredClone(fresh);
  const t=g.teams.find(t=>t.id===g.user)!;
  t.strengthRank=26;t.strengthRating=83;
  assert.equal(initialStrategy(t),"draft-lottery");
  season(g,66,3);
  t.strengthRank=6;
  assert.equal(recommendedPlan(g,t,true),"draft-lottery");
  g.year++;
  assert.equal(recommendedPlan(g,t),"draft-lottery");
  g.seasonSummit={year:g.year-1,stage:"done",plan:"wild-card-hunt"};
  assert.equal(recommendedPlan(g,t),"wild-card-hunt");
  g.seasonSummit=undefined;
  season(g,68,4);
  assert.equal(recommendedPlan(g,t,true),"draft-lottery");
  g.year++;
  g.managerEmployment!.rebuild!.year=g.year;
  assert.equal(recommendedPlan(g,t,true),"stanley-cup");
});

test("legacy tanking targets migrate only while the board review is open",()=>{
  const g=structuredClone(fresh);
  chooseSeasonStrategy(g,"draft-lottery");
  const obj=g.franchiseObjectives![0];
  obj.metric="conference-finish";obj.target=12;obj.evaluated=true;
  refreshObjectives(g);
  assert.equal(obj.metric,"conference-finish");
  obj.evaluated=false;
  refreshObjectives(g);
  assert.equal(obj.metric,"young-regulars");
});
