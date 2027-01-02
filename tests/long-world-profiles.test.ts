import {test} from "node:test";
import assert from "node:assert/strict";
import {decideConnSmythe} from "../src/engine/awards";
import {advance} from "../src/engine/season";
import {newGame} from "../src/engine/database";
import {createDraftState} from "../src/engine/draft";
import {RNG} from "../src/engine/random";
import {goalieRecord, evidenceLabel, sampleStyle, syncPlayingStyle} from "../src/engine/playingStyle";
import {workloadPrior} from "../src/engine/creaseRotation";
import {foreignClubList, leagueTeams} from "../src/engine/worldDatabase";
import {ageWorld} from "../src/engine/lifecycle";
import {emptyStats} from "../src/engine/types";
import {setPlayerOverall} from "../src/engine/ratings";
import {allPlayers} from "../src/engine/potential";
import usage from "../src/data/goalie-usage-2026-27.json";
import samples from "../src/data/style-samples-2026-27.json";

test("opening evidence uses the registered name and a valid regular season line",()=>{
  for (const [id,row] of Object.entries(samples) as [string,(number|string)[]][]) {
    const [,gp,g,a,...other] = row as [string,number,number,number,...number[]];
    assert.ok(gp>0 && Number.isInteger(gp) && g>=-1 && a>=0 && other.every(n=>n>=0),id);
  }
  for(const [id,row] of Object.entries(usage)){
    const [, ,year,gp,gaa,sv,minutes,saves] = row as [string,string,number,number,number,number,number,number];
    assert.ok(year>=2024 && year<=2026 && gp>=1 && gaa>=0 && sv>0 && sv<=1 && minutes<=75*gp && saves>0,id);
    assert.ok(Math.abs((saves/sv-saves)*60/minutes-gaa)<.36,id);
  }
});

test("incomplete evidence is conservative and total points are not treated as assists",()=>{
  assert.equal(sampleStyle("LW",["A",2,2,0]),"Two-Way Forward");
  assert.equal(sampleStyle("C",["A",28,-1,50]),"Two-Way Forward");
  assert.equal(sampleStyle("LW",["A",8,5,1]),"Sniper");
  assert.equal(sampleStyle("C",["A",8,0,6]),"Playmaker");
  assert.equal(sampleStyle("D",["A",8,0,4]),"Puck-Moving Defenseman");
});

test("actual goalie workload is distinct from technique and expires in this save",()=>{
  const roster=allPlayers(newGame("SJS",103));
  const g=roster.find(p=>p.name==="Josh Kotai")!;
  assert.equal(goalieRecord(g)?.[3],35);
  assert.match(evidenceLabel(g)!,/93.8% SV/);
  assert.ok(workloadPrior(g,2026)>0);
  assert.equal(workloadPrior(g,2027),0);
  assert.equal(goalieRecord({...g,name:"A namesake"}),undefined);
  assert.equal(goalieRecord({...g,identitySource:"generated"}),undefined);
  assert.equal(roster.find(p=>p.name==="Cole Beaudoin")?.archetype,"Power Forward");
  assert.equal(roster.find(p=>p.name==="Matvei Shuravin")?.archetype,"Defensive Defenseman");
});

test("partial role estimates survive reload, update on sustained production and keep OVR",()=>{
  const p=leagueTeams("HUN2").flatMap(t=>t.players).find(p=>p.styleSource==="sample"&&p.pos==="C")!;
  assert.ok(p);
  const old=structuredClone(p);
  syncPlayingStyle(p);
  assert.deepEqual(p,old);
  p.history=[{year:2026,ovr:p.ovr,stats:{...emptyStats(),gp:45,g:6,a:37}}];
  syncPlayingStyle(p);
  assert.equal(p.archetype,"Playmaker");
  assert.equal(p.styleSource,"career");
  assert.equal(p.ovr,old.ovr);
});

test("generated drafts provide goalie depth without displacing skaters",()=>{
  for(const year of [2042,2058,2079,2126]){
    const draft=createDraftState(year,new RNG(100));
    const n=draft.prospects.filter(q=>q.player.pos==="G").length;
    assert.equal(draft.prospects.length,224);
    assert.ok(n>=21 && n<=26,year+" "+n);
  }
});

test("foreign clubs continue to graduate identifiable local players beyond 2038",()=>{
  const g=newGame("KOM",39);
  g.year=2072;
  g.calendar={...g.calendar!,date:"2072-09-15"};
  const a=foreignClubList(g,"RBK");
  const b=foreignClubList(g,"RBK");
  assert.ok(a.length>10);
  assert.deepEqual(a.map(c=>c.player.id),b.map(c=>c.player.id));
  assert.ok(a.every(c=>c.player.age>=18&&c.player.age<=38&&c.player.identitySource==="generated"));
  const recruited = a[0].player;
  g.teams[0].players.push(recruited);
  assert.ok(!foreignClubList(g,"RBK").some(c=>c.player.id===recruited.id));
});

test("dominating a weaker league cannot renew a reached ceiling every spring",()=>{
  const g=newGame("KOM",42);
  const p=g.teams[0].players.find(q=>q.pos==="C")!;
  p.age=22;
  setPlayerOverall(p,82);
  p.potential=p.seasonOpeningOverall=p.trainingStartOverall=82;
  p.stats={...emptyStats(),gp:50,g:40,a:55,toi:1000};
  g.year++;
  ageWorld(g,new RNG(33));
  assert.equal(p.ovr,82);
  assert.equal(p.potential,82);
});

test("the Dutch single-elimination playoffs award a finalist with fewer than four games", () => {
  const g = newGame("AT2", 45105, "en");
  assert.equal(g.competition, "NED2");
  for (let i=0; i<100 && g.phase!=="offseason"; i++) advance(g);
  assert.equal(g.phase, "offseason");
  const mvps = g.awards?.filter(a => a.year===g.year && a.key==="conn-smythe") ?? [];
  assert.equal(mvps.length, 1);
  assert.match(mvps[0].line, /\b[1-3] GP\b/);
});

test("playoff MVP keeps the four-game cutoff in normal playoffs and requires appearances", () => {
  const g = newGame("SJS", 45105, "en");
  const t = g.teams.find(t=>t.id===g.user)!;
  assert.equal(decideConnSmythe(g,t.id), undefined);
  const [regular, callup] = t.players.filter(p=>p.pos!=="G");
  regular.stats.gp = 4;
  callup.stats.gp = 1;
  callup.stats.g = 7;
  assert.equal(decideConnSmythe(g,t.id)?.playerId,regular.id);
});
