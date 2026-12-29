import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {worldClubs} from "../src/engine/worldDatabase";
import {coachIndex} from "../src/engine/staff";
import {advance,nextSeason,standings} from "../src/engine/season";
import {advancePromotion,preparePromotion,del2WinsNeeded,validDivisions} from "../src/engine/promotion";
import {dateForRound} from "../src/engine/seasonCalendar";
import {ensureManagementState,selectFranchiseStrategy} from "../src/engine/management";
import {clubGames,firstHome,leagueFirstRound,seriesFormat} from "../src/engine/worldRules";
import {validateSave} from "../src/engine/saves";
import {limits,isImport,eligibleLineup} from "../src/engine/registration";
import {gateQuote} from "../src/engine/clubOperations";
import {homeSample,localPay,wageBreakdown} from "../src/engine/europePay";
import type {Game} from "../src/engine/types";
function open(id:string){
  const g=ensureManagementState(newGame(id,731,"en"));
  selectFranchiseStrategy(g,"wild-card-hunt");
  return g;
}
const reload=(g:Game)=>validateSave(JSON.parse(JSON.stringify(g)));
test("all active opening benches have traceable appointments and match-sheet coaches are labelled",()=>{
  for(const t of worldClubs) {
    const row=coachIndex[t.id];
    assert.ok(row?.name,t.id);
    assert.ok(row.source,t.id);
    if(row.playerCoach)assert.ok(t.players.some(p=>p[0]===row.name));
  }
  for(const id of ["OPO","BAJ","AT2","FRA","KAH"]){
    const t=open(id).teams.find(t=>t.id===id)!;
    assert.equal(t.staff?.["head-coach"]?.name,coachIndex[id].name);
    assert.equal(t.staff?.["head-coach"]?.real,true);
  }
});
test("PZHL published calendar, licence exclusion and changes to registration are independent",()=>{
  const g=open("OPO");
  assert.equal(g.teams.length,5);
  assert.equal(g.schedule.length,60);
  assert.equal(g.calendar!.seasonStart,"2026-09-19");
  assert.equal(dateForRound(g,35).toISOString().slice(0,10),"2027-02-07");
  assert.ok(g.preseasonFixtures!.every(f=>f.date<g.calendar!.seasonStart));
  const team=g.teams.find(t=>t.id===g.user)!;
  team.record.pts=80;
  const round=leagueFirstRound("POL2",standings(g.teams));
  assert.ok(round.every(s=>s.a!=="OPO"&&s.b!=="OPO"));
  assert.deepEqual([[0,0],[1,0],[2,0],[2,1],[2,2]].map(([a,b])=>firstHome(g,{...round[0],wins:[a,b]})),[true,true,false,false,true]);
  assert.deepEqual([2026,2027,2028,2029,2030].map(y=>limits(team,y).domesticSkaters),[55,60,65,70,80]);
  const dressed=eligibleLineup(team,g.year).players;
  const field=dressed.filter(p=>p.pos!=="G");
  assert.ok(field.filter(p=>!isImport(team,p)).length>=Math.round(field.length*.55));
  assert.ok(dressed.filter(p=>p.pos==="G"&&isImport(team,p)).length<=1);
  assert.equal(reload(g).teams.find(t=>t.id==="OPO")!.postseasonBarred,true);
});
test("Andersen pools restart from earned bonus points with stable dates through save and load",()=>{
  let g=open("VAS");
  const original=Array.from({length:14},(_,r)=>dateForRound(g,r).toISOString());
  for(let i=0;i<14;i++)advance(g);
  assert.equal(g.schedule.length,127);
  assert.deepEqual(Array.from({length:14},(_,r)=>dateForRound(g,r).toISOString()),original);
  for(const side of ["East","West"]){
    const ordered=g.teams.filter(t=>t.conference===side).sort((a,b)=>a.split!.seed-b.split!.seed);
    assert.deepEqual(ordered.map(t=>t.split!.points),[3,2,1,3,2,1,0]);
  }
  const bad=structuredClone(g);
  bad.teams[0].split!.seed=bad.teams[1].split!.seed;
  assert.throws(()=>validateSave(bad));
  g=reload(g);
  for(const t of g.teams){
    const list=g.schedule.filter(f=>f.home===t.id||f.away===t.id);
    assert.equal(list.length,clubGames("HUN2",t));
    assert.ok(Math.abs(list.filter(f=>f.home===t.id).length*2-list.length)<=1);
    const stageTwo=list.filter(f=>f.round>=14);
    assert.equal(new Set(stageTwo.map(f=>f.home===t.id?f.away:f.home)).size,stageTwo.length);
  }
  while(g.phase==="regular")advance(g);
  g=reload(g);
  const qualifiers=new Set(g.bracket[0].flatMap(s=>[s.a,s.b]));
  assert.equal(g.teams.filter(t=>qualifiers.has(t.id)&&t.split!.seed<=6).length,6);
  assert.equal(qualifiers.size,8);
  assert.deepEqual([0,1,2].map(r=>seriesFormat("HUN2",r)),[2,2,3]);
  while(g.phase==="playoffs")advance(g);
  nextSeason(g);
  assert.equal(reload(g).schedule.length,84);
  assert.ok(!g.teams.some(t=>t.split));
});
test("DEL2 playdowns use unequal win targets, alternating venues, persisted decisions",()=>{
  assert.deepEqual([0,10,11,20,21,30].map(del2WinsNeeded),[4,4,3,3,2,2]);
  const g=open("DRE");
  g.teams.forEach((t,i)=>{t.record.pts=i*3});
  g.phase="offseason";
  preparePromotion(g);
  advancePromotion(g,"all");
  assert.ok(validDivisions(g));
  const d=g.pyramid!.current!;
  assert.equal(d.playOut!.length,1);
  assert.ok(d.games.filter(f=>f.stage==="playout").length>=10);
  const broken=structuredClone(g);
  broken.pyramid!.current!.playOut=[];
  assert.ok(!validDivisions(broken));
});
test("reported attendance sets the gate and EuroCap estimates stay separate from simulated contracts",()=>{
  assert.equal(worldClubs.filter(t=>homeSample({id:t.id,competition:t.league})).length,164);
  const g=open("MAC"),t=g.teams.find(t=>t.id===g.user)!;
  assert.equal(homeSample(t)?.average,33);
  assert.ok(gateQuote(g,undefined).attendance<60);
  assert.ok(gateQuote(g,undefined,false,"family").attendance>gateQuote(g,undefined,false,"premium").attendance);
  const a=open("AIK"),s=wageBreakdown(a.teams.find(t=>t.id===a.user)!);
  assert.equal(s.count,s.documented+s.estimates+s.simulation);
  assert.ok(s.estimates>0&&s.reserves>=0);
  assert.equal(localPay("HA",0,27),.022);
  assert.equal(localPay("DEL2",0,27),.0485);
});
