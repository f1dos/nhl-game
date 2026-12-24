import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {raceFor} from "../src/ui/PlayoffRace";
import {scoringTime} from "../src/ui/ScoringSummary";
import {recentForm} from "../src/ui/PlayerCard";
import {archiveMatch} from "../src/engine/season";
import {simulateMatch} from "../src/engine/match";
import {RNG} from "../src/engine/random";
import type {Event} from "../src/engine/types";

test("the dashboard race uses the wild card cutoff even if a division qualifier has fewer points",()=>{
  const g=newGame("TOR",32);
  const east=g.teams.filter(c=>c.conference==="East");
  const a=east.filter(c=>c.division==="Atlantic");
  const m=east.filter(c=>c.division==="Metropolitan");
  a.forEach((c,i)=>c.record.pts=115-i);
  m.forEach((c,i)=>c.record.pts=96-i);
  const picture=raceFor(a[5],g.teams);
  assert.equal(picture.chase[1].id,a[4].id);
  assert.equal(picture.opponent,undefined);
  assert.equal(raceFor(a[4],g.teams).opponent,a[0].id);
  assert.equal(raceFor(m[2],g.teams).opponent,m[1].id);
  assert.ok(raceFor(m[2],g.teams).direct);
});

test("period clocks restart in each playoff overtime and keep buzzer goals in the right period",()=>{
  const time=(seconds:number)=>scoringTime({type:"goal",time:seconds} as Event,false);
  assert.equal(time(1200),"1 · 20:00");
  assert.equal(time(1201),"2 · 0:01");
  assert.equal(time(3601),"OT · 0:01");
  assert.equal(time(4814),"2OT · 0:14");
  assert.equal(scoringTime({type:"shootout",time:3900} as Event,true),"БУЛ");
});

test("the last game keeps the original opponent and result after a trade",()=>{
  const game=newGame("TOR",32);
  const home=game.teams.find(c=>c.id==="TOR")!;
  const away=game.teams.find(c=>c.id==="MTL")!;
  const result=simulateMatch(home,away,new RNG(43));
  assert.ok(result.ratedHomeIds?.length);
  assert.equal(archiveMatch(result,false).ratedHomeIds,undefined);
  const fixture=game.schedule.find(f=>f.home===home.id && f.away===away.id)!;
  fixture.result=archiveMatch(result,true);
  const player=home.players.find(p=>result.ratedHomeIds!.includes(p.id))!;
  home.players=home.players.filter(p=>p.id!==player.id);
  away.players.push(player);
  fixture.result.date="2026-11-07";
  assert.equal(recentForm(game,player)[0].pim,undefined);
  game.clubMatchHistory=[{date:fixture.result.date,home:home.id,away:away.id,
    goals:result.goals,ot:result.ot,so:result.so,penaltyLog:[
      {team:home.id,time:180,player:player.name,playerId:player.id,infraction:"roughing"},
      {team:home.id,time:380,player:player.name,playerId:"other",infraction:"holding"},
      {team:home.id,time:580,player:player.name,playerId:player.id,infraction:"fighting"}
    ]}];
  const [last]=recentForm(game,player);
  assert.equal(last.pim,7);
  assert.ok(last.home);
  assert.equal(last.opponent?.id,away.id);
  assert.equal(last.won,result.goals[0]>result.goals[1]);
});
