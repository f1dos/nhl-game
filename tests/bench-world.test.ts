import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState,selectFranchiseStrategy} from "../src/engine/management";
import {benchResult,coachStyle,opponentPlan,prepareBench,balanceTriples} from "../src/engine/benchWorld";
import {generateInboxEvents} from "../src/engine/inbox";
import {openCalls,callAvailable,answerCall,reviewCalls,playerView} from "../src/engine/tradeCalls";
import {validateSave} from "../src/engine/saves";
import {applyClubMatch} from "../src/engine/careerMatch";
import {LOCALES} from "../src/i18n/locales";
import {frontWords} from "../src/ui/frontWords";
import type {Game,Result} from "../src/engine/types";

function career(club="TOR"){
  const g=ensureManagementState(newGame(club,5150,"en"));
  selectFranchiseStrategy(g,"wild-card-hunt");
  return g;
}
const reload=(g:Game)=>validateSave(JSON.parse(JSON.stringify(g)));
function proposal(){
  const g=career();
  g.calendar!.date="2026-11-22";g.calendar!.day=72;
  for(const t of g.teams)if(t.id!==g.user)t.aiProfile!.strategy="stanley-cup";
  generateInboxEvents(g);
  assert.equal(openCalls(g).length,1);
  return g;
}

test("a real offer survives a save and transfers the exact contracts and picks only once",()=>{
  const g=reload(proposal());
  const {bid:b,id}=openCalls(g)[0];
  const my=g.teams.find(t=>t.id===g.user)!,buyer=g.teams.find(t=>t.id===b.team)!;
  assert.ok(callAvailable(g,b));
  const before=g.transactions?.length??0;
  assert.ok(answerCall(g,id,true));
  assert.equal(b.status,"accepted");
  assert.ok(my.players.some(p=>p.id===b.take&&p.currentClub===my.id));
  assert.ok(buyer.players.some(p=>p.id===b.give&&p.currentClub===buyer.id));
  assert.ok(b.picks.every(k=>g.draftAssets!.find(p=>p.id===k)?.currentTeam===g.user));
  assert.ok(!answerCall(g,id,true));
  assert.equal(g.transactions!.length,before+1);
  assert.equal(openCalls(reload(g)).length,0);
});
test("a player veto, transferred pick, deadline or refusal prevents a stale bid from executing",()=>{
  const initial=proposal();
  for(const why of ["protection","pick","decline","timeout","injury"]){
    const g=structuredClone(initial),{bid:b,id}=openCalls(g)[0];
    const my=g.teams.find(t=>t.id===g.user)!,p=my.players.find(x=>x.id===b.give)!;
    const before=g.transactions?.length;
    if(why==="protection")p.tradeProtection={kind:"NTC",teams:[],starts:g.year};
    if(why==="pick")g.draftAssets!.find(p=>p.id===b.picks[0])!.currentTeam=g.user;
    if(why==="injury")p.injury=10;
    if(why==="timeout")g.calendar!.date="2026-12-01";
    if(why==="decline")assert.ok(answerCall(g,id,false));
    assert.equal(answerCall(g,id,true),false,why);
    assert.equal(b.status,why==="decline"?"declined":why==="timeout"?"expired":"withdrawn");
    assert.equal(before,g.transactions?.length);
    assert.ok(my.players.includes(p));
  }
  const b=openCalls(initial)[0].bid;
  initial.teams.find(t=>t.id===initial.user)!.players.find(p=>p.id===b.give)!.tradeRequest={year:initial.year,reason:"salary"};
  assert.equal(playerView(initial,b),"move");
  reviewCalls(initial,"2026-11-30");
  assert.equal(b.status,"expired");
});
test("previews, fatigue, opponent coverage and rematches use a match-only tactics sheet",()=>{
  for(const club of ["TOR","KOM"]){
    const g=career(club),me=g.teams.find(t=>t.id===g.user)!,ai=g.teams.find(t=>t.id!==g.user)!;
    assert.equal(new Set(g.teams.map(coachStyle)).size,4);
    const f={home:me.id,away:ai.id,date:"2026-11-21",kind:"regular"};
    const saved=structuredClone(ai.tactics);
    const bad={home:me.id,away:ai.id,goals:[6,1],shots:[42,15],xg:[4.5,1.2]} as Result;
    for(let d=11;d<=14;d++)benchResult(g,ai,{...bad,home:d===14?me.id:"X"},"2026-11-"+d);
    assert.equal(opponentPlan(g,ai,me,f).reason,"protect");
    assert.equal(opponentPlan(g,ai,me,{...f,date:"2026-11-15"}).reason,"rest");
    assert.equal(opponentPlan(g,ai,me,{...f,kind:"playoffs"}).reason,"rematch");
    assert.equal(prepareBench(g,me,f),me);
    assert.equal(prepareBench(g,ai,{...f,kind:"preseason"}),ai);
    const sheet=prepareBench(g,ai,f);
    assert.equal(sheet.tactics.forecheck,"1-3-1");
    assert.deepEqual(ai.tactics,saved);
    applyClubMatch(g,{teams:[sheet],rng:{seed:g.seed},result:bad} as Parameters<typeof applyClubMatch>[1],false);
    assert.deepEqual(g.teams.find(t=>t.id===ai.id)!.tactics,saved);
  }
});
test("sustained underperformance earns a warning before a coach changes; staff are not cloned",()=>{
  const g=career(),t=g.teams.find(t=>t.id!==g.user)!;
  const old=t.staff!["head-coach"]!;
  t.aiProfile!.strategy="stanley-cup";
  const bad={home:t.id,away:g.user,goals:[0,5],shots:[15,43],xg:[1.4,4]} as Result;
  let warned=false;
  for(let i=1;i<=53;i++){
    t.record.gp=i;
    const date=new Date(Date.UTC(2026,9,1+i*2)).toISOString().slice(0,10);
    const change=benchResult(g,t,bad,date);
    if(change)assert.ok(warned);
    warned||=!!t.bench?.warningAt;
    benchResult(g,t,bad,date);
  }
  assert.equal(g.benchNews?.length,1);
  const n=g.benchNews![0];
  assert.equal(n.out,old.name);
  assert.equal(n.hire,t.staff!["head-coach"]!.name);
  assert.equal(n.afterGames,53-t.bench!.changedAt!);
  assert.ok(g.staffMarket!.some(m=>m.id===old.id));
  assert.ok(!g.staffMarket!.some(m=>m.id===t.staff!["head-coach"]!.id));
  assert.equal(t.bench!.recent.length,10);
  assert.equal(reload(g).benchNews![0].hire,n.hire);
  t.bench!.pressure=NaN;
  assert.throws(()=>reload(g));
});
test("line balancing protects centers, and the 15 localizations cover the coach and offer screens",()=>{
  const t=career().teams.find(t=>t.players.filter(p=>p.pos==="C"&&!p.injury).length>=4)!;
  balanceTriples(t);
  assert.ok(t.lines.every(l=>t.players.find(p=>p.id===l[1])?.pos==="C"));
  assert.equal(new Set(t.lines.flat()).size,12);
  for(const lang of LOCALES)assert.ok(Object.values(frontWords(lang)).every(x=>x?.trim()));
});

test("the old room's promises and unresolved requests do not follow a trade",()=>{
  const g=proposal(),{id,bid:b}=openCalls(g)[0];
  const p=g.teams.find(t=>t.id===g.user)!.players.find(p=>p.id===b.give)!;
  p.tradeRequest={reason:"salary",year:g.year};
  p.morale=45;p.relationship=21;
  p.roleCommitment={role:"star",club:g.user,games:4,met:2};
  assert.ok(answerCall(g,id,true));
  assert.equal(p.tradeRequest,undefined);
  assert.equal(p.roleCommitment,undefined);
  assert.equal(p.relationship,50);
  assert.ok(p.morale>45);
});
test("a counteroffer does not inherit the initiated deal's price concession",async()=>{
  const {evaluateTrade}=await import("../src/engine/trades");
  const g=proposal(),{id,bid:b}=openCalls(g)[0];
  const price=()=>evaluateTrade(g,b.team,[b.give],[b.take],{takePicks:b.picks});
  const agreed=price();
  assert.ok(agreed.accepted);
  assert.ok(evaluateTrade(g,b.team,[b.give],[b.take],{}).threshold>agreed.threshold);
  assert.ok(answerCall(g,id,false));
  assert.ok(price().threshold>agreed.threshold);
});
