import { test } from "node:test";
import { strict as assert } from "node:assert";
import { autoLines, newGame } from "../src/engine/database";
import { leagueIds } from "../src/engine/worldRules";
import { leagueTeams, openingPlayerOverall, refreshRosterIdentity } from "../src/engine/worldDatabase";
import { simulateMatch } from "../src/engine/match";
import { createClubMatch } from "../src/engine/careerMatch";
import { RNG } from "../src/engine/random";
import type { Player, Team } from "../src/engine/types";

const signed = (team: Team) => [...team.players, ...(team.farm ?? [])];

test("Opening clubs use registered players, without duplicate senior registrations in a league", () => {
  for (const league of leagueIds) {
    const people = new Set<string>();
    const ids = new Set<string>();
    for (const team of leagueTeams(league)) {
      assert.ok(team.players.filter(p=>p.pos==="G").length >= 2,team.id);
      assert.ok(team.players.filter(p=>p.pos==="D").length >= 6,team.id);
      assert.ok(team.players.filter(p=>p.pos!=="G"&&p.pos!=="D").length >= 12,team.id);
      for (const p of signed(team)) {
        assert.notEqual(p.identitySource, "generated", p.id);
        assert.ok(!ids.has(p.id), p.id);
        ids.add(p.id);
        if (!p.birthDate) continue;
        const key = p.name.normalize("NFD").toLowerCase().replace(/[^\p{Letter}]/gu, "") + p.birthDate;
        assert.ok(!people.has(key), league + " " + key);
        people.add(key);
      }
    }
  }
});

test("NHL opening free agents have real identities and no active assignment", () => {
  const g = newGame("SJS", 103);
  const known = new Set(g.teams.flatMap(signed).map(p=>p.externalId));
  for (const t of g.teams) for (const p of signed(t)) {
    assert.notEqual(p.identitySource,"generated");
    assert.ok(p.birthDate,p.id);
  }
  assert.ok(g.freeAgents?.length);
  for (const p of g.freeAgents) {
    assert.ok(p.externalId && p.birthDate, p.name);
    assert.ok(!known.has(p.externalId), p.name);
    known.add(p.externalId);
  }
});

test("Year-only reports, namesakes, incorrect dates and holes in saved IDs", () => {
  const get = (league: Parameters<typeof leagueTeams>[0], id: string) =>
    leagueTeams(league).flatMap(signed).find(p=>p.id === "world-"+league+"-"+id)!;
  const sasim = get("NED2","AT2-0");
  assert.equal(sasim.birthYear,1987);
  assert.equal(sasim.birthDate,undefined);
  assert.equal(sasim.estimatedAge,true);
  const player = get("ALPS","ASI-9");
  assert.equal(player.name,"Filippo Rigoni");
  assert.equal(player.number,19);
  assert.equal(player.birthDate,"2003-06-27");
  assert.equal(get("POL2","OPO-10").birthDate,"2005-05-14");
  assert.equal(openingPlayerOverall("world-OBER-EHF-25"),undefined);
  assert.equal(get("OBER","EHF-26").name,"Jan-Luka Meißner");
  const detva = leagueTeams("SHL2").find(t=>t.id==="DTV")!;
  const kylnar = signed(detva).filter(p=>/Kylnar|Klynar/.test(p.name));
  assert.deepEqual(kylnar.map(p=>[p.id,p.birthDate]),[["world-SHL2-DTV-22","2001-10-18"]]);
  const old = {...get("SHL2","TOP-21"), name:"Dean Mrt", birthDate:undefined, estimatedAge:true};
  refreshRosterIdentity(old,2026);
  assert.deepEqual([old.name,old.birthDate,old.age],["Dean Mirt","2006-07-18",20]);
  for (const alt of [{name:"Someone else"},{identitySource:"generated" as const},{}]) {
    const p:Player = {...player, birthDate:undefined, age:24, estimatedAge:true, ...alt};
    refreshRosterIdentity(p,2029);
    assert.equal(p.birthDate,Object.keys(alt).length?undefined:player.birthDate);
    assert.equal(p.age,Object.keys(alt).length?24:26);
  }
});

test("federation dates, provisional years and corrected name variants survive a transfer",()=>{
  const roster = (league: Parameters<typeof leagueTeams>[0]) =>
    new Map(leagueTeams(league).flatMap(signed).map(p=>[p.id,p]));
  const dutch=roster("NED"), german=roster("OBER"), danish=roster("DIV1");
  const verified=Array.from(dutch.values()).find(p=>p.name==="Jaimy Missler")!;
  assert.equal(verified.birthDate,"2000-11-10");
  assert.equal(verified.age,25);
  assert.ok(!verified.estimatedAge);
  const old={...verified,age:26,birthDate:undefined,birthYear:2000,estimatedAge:true};
  refreshRosterIdentity(old,2026);
  assert.equal(old.age,25);
  assert.equal(old.birthDate,"2000-11-10");
  assert.equal(old.estimatedAge,undefined);
  assert.ok(!german.has("world-OBER-REC-17"));
  assert.equal(german.get("world-OBER-REC-18")?.birthDate,"1994-11-19");
  const templ=german.get("world-OBER-ECP-14")!;
  const traded={...templ,name:"John Mackinnon",age:19,estimatedAge:true,birthDate:undefined,headshot:"my-image"};
  refreshRosterIdentity(traded,2028);
  assert.deepEqual([traded.name,traded.age,traded.birthDate,traded.headshot],
    ["Carson MacKinnon",29,"1999-08-02","my-image"]);
  for(const [index,date] of [[19,"2009-03-27"],[20,"2009-07-13"]] as const){
    const player=danish.get("world-DIV1-HL2-"+index)!;
    assert.equal(player.birthDate,date);
    assert.ok(!player.estimatedAge);
  }
  const disputed=danish.get("world-DIV1-VOJ-16")!;
  assert.equal(disputed.birthYear,2010);
  assert.ok(disputed.estimatedAge);
  assert.equal(disputed.birthDate,undefined);
});

test("A short registered squad can play without dressing injured players", () => {
  for (const [league, id] of [["HET","HUH"],["SHL2","TEB"]] as const) {
    const teams=leagueTeams(league);
    const team=teams.find(t=>t.id===id)!;
    const out=[team.players.find(p=>p.pos==="G")!,team.players.find(p=>p.pos==="D")!,
      team.players.find(p=>p.pos!=="G"&&p.pos!=="D")!];
    for(const p of out) p.injury=10;
    autoLines(team);
    const away=teams.find(t=>t.id!==id)!;
    const match=createClubMatch(team,away,84,false,false);
    let ticks=0;
    while(!match.done){
      match.resume();
      match.step();
      assert.ok(++ticks<350000,"3D match stalled");
    }
    const fast=simulateMatch(team,away,new RNG(84));
    for(const result of [fast,match.result]){
      assert.ok(result.shots[0]>0 && result.iceMinutes);
      assert.ok(Object.values(result.iceMinutes).some(n=>n>0));
      for(const p of out) assert.equal(result.iceMinutes[p.id]??0,0,p.name);
    }
  }
});