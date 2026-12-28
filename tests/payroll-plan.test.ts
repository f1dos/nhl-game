import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {arrangeCover} from "../src/engine/reserveCover";
import {salaryTotal} from "../src/engine/contracts";
import {validateSave} from "../src/engine/saves";
import {canBudgetDeal, payrollYear, readyForCall, recallFund, reservePressure, unitOf} from "../src/engine/payrollPlan";

function fixture(){
  const g=ensureManagementState(newGame("TOR",44211,"en"));
  const t=g.teams.find(x=>x.id==="BOS")!;
  g.realTradeSnapshot=false;
  t.retainedSalary=t.buyoutCharge=t.returningCharge=t.loanCharge=0;
  for(const p of [...t.players,...t.farm??[]]){
    p.years=4;
    p.salary=1;
    p.injury=0;
    p.contractSource="generated";
    delete p.extension;
    delete p.firstPaidSeason;
  }
  return {g,t};
}

test("a deferred raise leaves room for a rental but rules out the same multi-season offer",()=>{
  const {g,t}=fixture();
  const incumbent=t.players[0];
  const before=payrollYear(g,t,1);
  incumbent.years=1;
  incumbent.extension={start:g.year+1,years:2,salary:5};
  g.rules.cap=payrollYear(g,t,0).committed+before.fill+7;
  assert.equal(payrollYear(g,t,1).committed,before.committed+4);
  const target={...t.players[2],id:"trial"};
  assert.ok(canBudgetDeal(g,t,target,3,1));
  assert.equal(canBudgetDeal(g,t,target,3,3),false);
  assert.ok(canBudgetDeal(g,g.teams.find(x=>x.id===g.user)!,target,20,7));
  const mild=reservePressure(g,t,[...t.players,{...target,salary:payrollYear(g,t,0).room+.10,years:1}]);
  assert.ok(mild>0 && mild<.1);
  assert.equal(reservePressure(g,t,[...t.players,{...target,salary:12}]),1);
});

test("one fund covers two cheap healthy call-ups, excludes AHL-only and injured players",()=>{
  const {g,t}=fixture();
  const eligible=t.farm!.find(p=>readyForCall(g,p))!;
  for(const p of t.farm!)p.salary=1.2;
  assert.ok(recallFund(g,t)>=2.4);
  eligible.injury=1;
  assert.ok(!readyForCall(g,eligible));
  eligible.injury=0;
  eligible.contractType="AHL";
  assert.ok(!readyForCall(g,eligible));
});

test("at the cap an eligible scratch funds the replacement and returns on recovery across saves",()=>{
  const {g,t}=fixture();
  const d=t.players.filter(p=>p.pos==="D");
  for(const p of d.slice(5))p.injury=8;
  const before=t.players.map(p=>p.id).sort();
  const starter=t.players.filter(p=>unitOf(p)==="F").sort((a,b)=>a.ovr-b.ovr)[0];
  starter.salary=1.5;
  const defender=t.farm!.find(p=>p.pos==="D"&&readyForCall(g,p))!;
  for(const p of t.farm!)if(p!==defender)p.contractType="AHL";
  g.rules.cap=salaryTotal(t);
  arrangeCover(g,"2026-10-12");
  const entry=g.coverLog?.find(e=>e.team===t.id);
  assert.ok(entry?.sentDown);
  assert.equal(entry.player,defender.id);
  assert.ok(t.farm!.some(p=>p.id===entry.sentDown));
  assert.ok(salaryTotal(t)<=g.rules.cap);
  assert.ok(!t.players.some(p=>p.id===entry.sentDown));
  for(const p of t.players)p.injury=0;
  g.rules.cap=104;
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  arrangeCover(loaded,"2026-10-18");
  const restored=loaded.teams.find(x=>x.id===t.id)!;
  assert.deepEqual(restored.players.map(p=>p.id).sort(),before);
  assert.ok(restored.farm?.some(p=>p.id===defender.id));
  assert.equal(loaded.coverLog?.find(e=>e.team===t.id)?.returned,"2026-10-18");
});

test("a second injury can trigger a cheaper recall without dropping a position or rewriting AHL deals",()=>{
  const {g,t}=fixture();
  const defence=t.players.filter(p=>p.pos==="D");
  const forwards=t.players.filter(p=>unitOf(p)==="F");
  for(const p of t.farm!)p.contractType="AHL";
  const [expensive,cheap]=t.farm!.filter(p=>p.pos==="D"&&p.age>=21);
  const forward=t.farm!.find(p=>unitOf(p)==="F"&&p.age>=21)!;
  for(const p of [expensive,cheap,forward])p.contractType="NHL";
  expensive.salary=2;
  expensive.ovr=75;
  cheap.ovr=62;
  for(const p of defence.slice(5))p.injury=10;
  g.rules.cap=salaryTotal(t)+2;
  arrangeCover(g,"2026-10-12");
  assert.ok(t.players.includes(expensive));
  for(const p of forwards.slice(11))p.injury=6;
  arrangeCover(g,"2026-10-13");
  assert.ok(!t.players.includes(expensive)&&t.farm!.includes(expensive));
  assert.ok(t.players.includes(cheap)&&t.players.includes(forward));
  assert.equal(salaryTotal(t),g.rules.cap);
  assert.equal(g.coverLog?.find(e=>e.player===expensive.id)?.returned,"2026-10-13");
  assert.equal(g.coverLog?.filter(e=>e.team===t.id&&!e.returned).length,2);
  assert.equal(new Set([...t.farm!,...t.players]).size,t.players.length+t.farm!.length);
  for(const p of t.players)p.injury=0;
  arrangeCover(g,"2026-10-23");
  assert.ok(t.farm!.includes(cheap)&&t.farm!.includes(forward));
  assert.ok(!g.coverLog?.some(e=>e.team===t.id&&!e.returned));
});
