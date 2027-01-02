import {test} from "node:test";
import assert from "node:assert/strict";
import {createPlayer, newGame} from "../src/engine/database";
import {naturalStyle, reviewPlayingStyle, styleIdentity, styleLabel, syncPlayingStyle} from "../src/engine/playingStyle";
import {allPlayers} from "../src/engine/potential";
import {overall, rolesFor} from "../src/engine/ratings";
import {RNG} from "../src/engine/random";
import {validateSave} from "../src/engine/saves";
import {emptyStats} from "../src/engine/types";
import {leagueTeams} from "../src/engine/worldDatabase";
import {leagueIds} from "../src/engine/worldRules";
import profiles from "../src/data/nhl-styles-2026-27.json";

test("NHL styles follow the same player across seeds, teams, free agency and assignment", () => {
  const expected = new Map([
    ["Connor McDavid", "Playmaker"], ["Quinn Hughes", "Offensive Defenseman"],
    ["Cale Makar", "Offensive Defenseman"], ["Jack Hughes", "Playmaker"],
    ["Alex Ovechkin", "Sniper"], ["Auston Matthews", "Sniper"],
    ["Aleksander Barkov", "Two-Way Forward"], ["Jaccob Slavin", "Defensive Defenseman"],
    ["Matthew Tkachuk", "Power Forward"], ["Sidney Crosby", "Playmaker"],
  ]);
  const seen = new Map<string,string>();
  for (const seed of [103, 260027, 918273]) {
    const game = newGame("EDM", seed);
    assert.equal(game.teams.length,32);
    for(const t of game.teams) for(const p of t.players) assert.equal(p.styleSource,"profile",p.name);
    const players = allPlayers(game);
    for (const [name, role] of expected) assert.equal(players.find(p => p.name===name)?.archetype, role, name);
    for (const p of players) {
      assert.ok(p.styleSource && p.archetype && rolesFor(p.pos).includes(p.archetype),p.name);
      if (p.styleSource === "generated") {
        assert.ok(!p.identitySource || p.identitySource === "generated",p.name);
        continue;
      }
      if (p.externalId && Object.hasOwn(profiles, p.externalId)) assert.equal(p.styleSource, "profile",p.name);
      if (seen.has(p.id)) assert.equal(p.archetype,seen.get(p.id),p.name);
      seen.set(p.id,p.archetype);
    }
    const connor = players.find(p => p.name==="Connor McDavid")!;
    const quinn = players.find(p => p.name==="Quinn Hughes")!;
    for (const key of ["passing","speed","puckControl","acceleration"]) assert.ok(connor.attributes[key]>=97,key);
    for (const key of ["firstPass","skating","puckControl","passing"]) assert.ok(quinn.attributes[key]>=94,key);
  }
});

test("old styles and skill bonuses migrate once without replaying the season",()=>{
  const game=newGame("EDM",103);
  const old=allPlayers(game).find(p=>p.name==="Connor McDavid")!;
  old.archetype="Defensive Forward";
  delete old.styleSource;
  old.stats.gp=31; old.stats.a=44;
  old.attributes.passing=86;
  old.attributes.penaltyKill=94;
  const snapshot=(p:typeof old)=>[p.ovr,p.potential,p.salary,p.years,p.stats,p.history,p.morale,p.seasonOpeningOverall];
  const saved=structuredClone(snapshot(old));
  const read=(g:typeof game)=>validateSave(JSON.parse(JSON.stringify(g)));
  const updated=read(game);
  const fixed=allPlayers(updated).find(p=>p.id===old.id)!;
  assert.equal(fixed.archetype,"Playmaker");
  assert.ok(fixed.attributes.passing>86 && fixed.attributes.penaltyKill<94);
  assert.equal(fixed.ovr,overall(fixed.pos,fixed.attributes,fixed.archetype));
  assert.deepEqual(snapshot(fixed),saved);
  const again=allPlayers(read(updated)).find(p=>p.id===fixed.id)!;
  assert.deepEqual(again.attributes,fixed.attributes);
  assert.equal(again.archetype,fixed.archetype);
});

test("every registered club uses position-valid, repeatable profiles",()=>{
  const identities=new Map<string,string>();
  const checkLink=(p: import("../src/engine/types").Player)=>{
    if(!p.birthDate || p.styleSource==="generated") return;
    const key=styleIdentity(p.name,p.birthDate);
    if(identities.has(key)) assert.equal(p.archetype,identities.get(key),p.name);
    identities.set(key,p.archetype!);
  };
  allPlayers(newGame("SJS",103)).forEach(checkLink);
  for (const league of leagueIds) for(const t of leagueTeams(league)){
    for(const p of [...t.players,...(t.farm??[]),...(t.prospects??[])]){
      assert.ok(p.styleSource && p.archetype && rolesFor(p.pos).includes(p.archetype),p.name);
      if(p.identitySource==="league-roster")assert.notEqual(p.styleSource,"generated",p.name);
      checkLink(p);
      const old = [p.ovr,p.potential,p.styleSource,p.archetype];
      syncPlayingStyle(p);
      assert.deepEqual([p.ovr,p.potential,p.styleSource,p.archetype],old,p.name);
      assert.equal(overall(p.pos,p.attributes,p.archetype),p.ovr,p.name);
    }
  }
});

test("no profile leakage to a namesake, and incomplete stats do not imply a defensive specialist",()=>{
  const p=createPlayer(new RNG(5),"world-TEST-TST-10","C");
  p.identitySource="league-roster";
  p.name="Unscouted prospect";
  syncPlayingStyle(p);
  assert.equal(p.styleSource,"projection");
  assert.match(styleLabel(p)!,/^≈/);
  const before=p.ovr;
  p.history.push({year:2026,ovr:before,stats:{...emptyStats(),gp:50,g:8,a:49}});
  reviewPlayingStyle(p);
  assert.equal(p.styleSource,"career");
  assert.equal(p.archetype,"Playmaker");
  assert.equal(p.ovr,before);
  const junior=createPlayer(new RNG(16),"junior-1","D");
  junior.name="Quinn Hughes";junior.identitySource="generated";
  syncPlayingStyle(junior);
  assert.equal(junior.styleSource,"generated");
  assert.equal(naturalStyle("D",{firstPass:90,skating:93,puckControl:95}),"Puck-Moving Defenseman");
  assert.equal(naturalStyle("C",{accuracy:92,shooting:91,offensivePosition:95}),"Sniper");
});