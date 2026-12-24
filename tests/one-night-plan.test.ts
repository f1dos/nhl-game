import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { clubMatchTeams, createClubMatch, applyClubMatch } from "../src/engine/careerMatch";
import { suggestMatchup, eligibleUnit, openingReview, lastMeetingPlan } from "../src/engine/gamePlan";
import { BladeApproach } from "../src/ui/handLeverage";
import { Vector3 } from "three";

const gameNight = { date:"2026-10-12", home:"TOR", away:"MTL", kind:"regular" as const, eliminationRules:false };
const start=(home=true)=>{
  const game=newGame(home?"TOR":"MTL",71);
  const [ours,theirs]=clubMatchTeams(game,gameNight);
  const suggestion=suggestMatchup(ours,theirs)!;
  const counter={ours:suggestion.ours.index,theirs:suggestion.theirs.index};
  game.matchPreparation={date:gameNight.date, opponent:home?"MTL":"TOR",points:"exchange", counter};
  return {game,counter};
};

test("rematches follow the six skaters, not line numbers, and only repeat eligible roles",()=>{
  const {game,counter}=start();
  const [ours,theirs]=clubMatchTeams(game,gameNight);
  const old={...gameNight,club:game.user,goals:[3,2],ot:false,so:false,plan:openingReview(ours,theirs,true)};
  const lookup=(home=true,date="2026-11-02")=>lastMeetingPlan([old],ours,theirs,home,date);
  assert.deepEqual(lookup()?.orders,{points:"exchange",counter});
  assert.deepEqual(lookup(false)?.orders,{points:"exchange"});
  assert.equal(lookup(true,old.date),undefined);
  assert.equal(lookup(true,"2027-10-12"),undefined);
  const i=counter.ours,j=(i+1)%3;
  [ours.lines[i],ours.lines[j]]=[ours.lines[j],ours.lines[i]];
  theirs.lines[counter.theirs].reverse();
  assert.deepEqual(lookup()?.orders.counter,{ours:j,theirs:counter.theirs});
  [ours.lines[i][0],ours.lines[j][0]]=[ours.lines[j][0],ours.lines[i][0]];
  assert.deepEqual(lookup()?.orders,{points:"exchange"});
  assert.equal(lastMeetingPlan([{...old,club:theirs.id}],ours,theirs,true,"2026-10-21"),undefined);
  assert.equal(lastMeetingPlan([{...old,kind:"preseason"}],ours,theirs,true,"2026-10-21"),undefined);
});

test("a one-night blue line order and last change survive the save, never leak into the next game",()=>{
  const {game,counter}=start();
  const copy=JSON.parse(JSON.stringify(game));
  const [home,away]=clubMatchTeams(copy,gameNight);
  const m=createClubMatch(home,away,copy.seed,false,false);
  assert.equal(m.benchOrders[0].points,"exchange");
  assert.equal(m.counterLines.get(counter.theirs),counter.ours);
  assert.equal(m.benchOrders[1].points,"auto");
  assert.equal(game.teams.find(t=>t.id===game.user)!.tactics.benchOpening,undefined);
  assert.equal(clubMatchTeams(copy,{...gameNight,date:"2026-10-13"})[0].tactics.benchOpening,undefined);
  assert.equal(clubMatchTeams(copy,{...gameNight,away:"DAL"})[0].tactics.benchOpening,undefined);
  while(!m.done){if(m.intermission)m.resume();m.step()}
  const report=applyClubMatch(copy,m,false);
  assert.deepEqual(report.planReview?.[0].counter,counter);
  assert.equal(copy.teams.find((t:typeof home)=>t.id===copy.user).tactics.benchOpening,undefined);
});

test("road teams keep their point plan without taking home last change",()=>{
  const {game}=start(false);
  const [home,away]=clubMatchTeams(game,gameNight);
  const m=createClubMatch(home,away,game.seed,false,false);
  assert.equal(m.benchOrders[1].points,"exchange");
  assert.equal(m.counterLines.size,0);
  assert.equal(m.result.planReview?.[1].counter,undefined);
});

test("recommendations and actual assignments exclude injured, tired and missing skaters",()=>{
  const {game,counter}=start();
  const [home,away]=clubMatchTeams(game,gameNight);
  const p=home.players.find(p=>p.id===home.lines[counter.ours][0])!;
  p.fatigue=90;
  assert.equal(eligibleUnit(home,counter.ours),false);
  assert.notEqual(suggestMatchup(home,away)?.ours.index,counter.ours);
  assert.equal(createClubMatch(home,away,game.seed,false,false).counterLines.size,0);
  p.fatigue=0;p.injury=3;
  assert.equal(eligibleUnit(home,counter.ours),false);
  assert.equal(eligibleUnit(home,90),false);
});

test("a crease pickup moves from the previous blade rather than jumping to the next tick",()=>{
  for(const sign of [-1,1]) for(const hz of [30,40,60,120]){
    const approach=new BladeApproach(),origin=new Vector3(),edge=new Vector3(0,.04,1);
    const dt=1/hz;
    approach.follow(edge,origin,dt,false);
    for(let i=0;i<Math.round(hz/10);i++){
      const before=edge.clone();
      edge.x=sign*.86;
      approach.cushion(edge,origin,dt,{x:sign*.39,z:1,impact:0,catchPhase:i*dt*10});
      assert.ok(edge.distanceTo(before)<=9*dt+.0001);
      assert.ok(edge.y>=.035);
      approach.follow(edge,origin,dt,true);
    }
    assert.ok(Math.abs(edge.x-sign*.39)<.05);
    approach.reset();
    edge.x=-4;
    approach.follow(edge,origin,dt,false);
    assert.equal(edge.x,-4);
  }
});
