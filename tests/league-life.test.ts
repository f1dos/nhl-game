import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { leagueOutlook, buyerWeight, sellerWeight } from "../src/engine/leagueOutlook";
import { arrangeCover } from "../src/engine/reserveCover";
import { ensureManagementState, reviewContracts } from "../src/engine/management";
import { validateSave } from "../src/engine/saves";
import { advance, dateForRound } from "../src/engine/season";
import { salaryTotal } from "../src/engine/contracts";
import { LOCALES } from "../src/i18n/locales";
import { leagueWords } from "../src/ui/leagueWords";
import { marketBrief } from "../src/engine/careerDesk";
import { calculateTeamNeeds } from "../src/engine/franchiseWorld";
import type {Team} from "../src/engine/types";

const start = (id="TOR")=>ensureManagementState(newGame(id,44211,"en"));
const copy = <T>(x:T):T => JSON.parse(JSON.stringify(x));
function hurt(t:Team) {
  const d=t.players.filter(p=>p.pos==="D").sort((a,b)=>b.ovr-a.ovr);
  for (const p of d.slice(0,d.length-5)) p.injury=7;
}
function problem(){
  const g=start();
  const t=g.teams.find(t=>t.id!==g.user && t.farm?.some(p=>p.pos==="D" && p.contractType!=="AHL" && p.years>0 && p.age>=21)&&salaryTotal(t)<g.rules.cap-3)!;
  assert.ok(t);
  hurt(t);
  return {g,t};
}

test("the medical centre can delegate injury cover without authorising waivers",()=>{
  const {g,t}=problem();
  g.user=t.id;
  const size=t.players.length;
  arrangeCover(g,"2026-10-12");
  assert.equal(t.players.length,size);
  g.injuryCoverClub=t.id;
  arrangeCover(g,"2026-10-13");
  const entry=g.coverLog?.find(e=>e.team===t.id)!;
  assert.ok(entry);
  assert.equal(t.players.length,size+1);
  const q=t.players.find(x=>x.id===entry.player)!;
  for(const p of t.players)p.injury=0;
  delete g.injuryCoverClub;
  arrangeCover(g,"2026-10-15");
  assert.ok(entry.returned);
  assert.ok(t.farm?.includes(q));
  assert.ok(!g.waivers?.some(w=>w.owner===t.id));
});

test("a replacement covers only an AI shortage, survives reload and returns without losing stats",()=>{
  const {g,t}=problem(), user=g.teams.find(t=>t.id===g.user)!;
  hurt(user);
  const own=user.players.map(p=>p.id);
  const size=t.players.length;
  arrangeCover(g,"2026-10-12");
  const entry=g.coverLog?.find(e=>e.team===t.id);
  assert.ok(entry);
  assert.deepEqual(user.players.map(p=>p.id),own);
  assert.equal(t.players.length,size+1);
  assert.ok(t.defense.flat().includes(entry.player));
  assert.ok(salaryTotal(t)<=g.rules.cap);
  assert.ok(!t.farm?.some(p=>p.id===entry.player));
  arrangeCover(g,"2026-10-13");
  assert.equal(t.players.length,size+1);
  const bad=copy(g);
  bad.coverLog![0].pos="?" as never;
  assert.throws(()=>validateSave(bad));
  const loaded=validateSave(copy(g));
  const club=loaded.teams.find(x=>x.id===t.id)!;
  club.players.find(p=>p.id===entry.player)!.stats.gp=3;
  for(const p of club.players)p.injury=0;
  arrangeCover(loaded,"2026-10-16");
  assert.equal(club.players.length,size);
  assert.ok(!club.defense.flat().includes(entry.player));
  assert.equal(club.farm?.find(p=>p.id===entry.player)?.stats.gp,3);
  assert.equal(loaded.coverLog?.find(e=>e.player===entry.player)?.returned,"2026-10-16");
  validateSave(copy(loaded));
});

test("no emergency waiver of cap or AHL-only contract restrictions",()=>{
  const {g,t}=problem();
  const n=t.players.length;
  const cap=g.rules.cap;
  // No room, even after a potential swap. Healthy scratches cannot be
  // sent down to cover the gap for a higher-priced replacement.
  for(const p of t.farm??[]) if(p.pos==="D")p.salary=Math.max(...t.players.map(x=>x.salary))+1;
  g.rules.cap=salaryTotal(t);
  arrangeCover(g,"2026-10-08");
  assert.ok(!g.coverLog?.some(e=>e.team===t.id));
  assert.equal(t.players.length,n);
  g.rules.cap=cap;
  for(const p of t.farm??[]){p.contractType="AHL";p.salary=.9;}
  arrangeCover(g,"2026-10-09");
  assert.equal(t.players.length,n);
  assert.ok(calculateTeamNeeds(g,t).some(x=>x.position==="D"&&x.priority==="critical"));
});

test("playoff status, games in hand and relegation pressure drive distinct priorities",()=>{
  const g=start("KOM");
  const sorted=g.teams;
  for (const [i,t] of sorted.entries()) {
    t.record.gp=40;
    t.record.pts=100-i*6;
    t.record.form=["L","L","L","L","L"];
  }
  const last=sorted.at(-1)!;
  const top=sorted[0];
  const plan=leagueOutlook(g);
  assert.equal(plan.get(last.id)?.direction,"survival");
  assert.equal(plan.get(sorted[10].id)?.inside,true);
  assert.equal(plan.get(sorted[10].id)?.direction,"hold");
  assert.equal(plan.get(top.id)?.direction,"buy");
  assert.equal(marketBrief(g,last).outlook.direction,"survival");
  const regular=top.players.slice().sort((a,b)=>b.ovr-a.ovr)[0];
  assert.ok(buyerWeight(plan.get(last.id)!,last,regular)>0);
  assert.ok(sellerWeight(plan.get(top.id)!,top,regular)<0);
  const nhl=start();
  for(const [i,t] of nhl.teams.entries()){t.record.gp=60;t.record.pts=115-i*3;}
  const plans=leagueOutlook(nhl);
  assert.equal([...plans.values()].filter(p=>p.inside).length,16);
  const seller=nhl.teams.at(-1)!;
  assert.equal(plans.get(seller.id)?.direction,"sell");
  const rival=nhl.teams.find(t=>t.id===plans.get(seller.id)?.rival)!;
  seller.record.gp-=2;
  assert.equal(leagueOutlook(nhl).get(seller.id)?.gamesInHand,2);
  assert.equal(plans.get(seller.id)?.gap,seller.record.pts-rival.record.pts);
});

test("fast rounds extend real contracts on the date of the game, only once and never for the manager",()=>{
  const g=start();
  const date=dateForRound(g).toISOString().slice(0,10);
  advance(g);
  const signed=()=>g.contractHistory?.filter(h=>h.action==="extend" && h.date===date)??[];
  assert.equal(signed().length,1);
  assert.notEqual(signed()[0].team,g.user);
  const deal=signed()[0];
  const player=g.teams.find(t=>t.id===deal.team)!.players.find(p=>p.id===deal.playerId)!;
  assert.equal(player.extension?.salary,deal.salary);
  assert.equal(player.years,1);
  reviewContracts(g,date,true);
  assert.equal(signed().length,1);
  validateSave(copy(g));
});

test("all supported languages cover league news controls",()=>{
  for(const l of LOCALES)assert.ok(Object.values(leagueWords(l)).every(Boolean),l);
});
