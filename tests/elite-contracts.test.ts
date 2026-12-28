import { agentProtection } from "../src/engine/tradeProtection";
import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { committedNextSeason, expireContracts, askingSalary, maxContractSalary, signContract } from "../src/engine/contracts";
import { meetFreeAgent, processFreeAgentOffers, proposeFreeAgentContract } from "../src/engine/freeAgency";
import { ensureManagementState, initialStrategy, selectFranchiseStrategy } from "../src/engine/management";
import { executeTrade } from "../src/engine/trades";

test("the top NHL salary band tracks the cap and base ability, not streaks or age discounts", () => {
  const game = newGame("MIN", 271228, "en");
  const star = game.teams.find(t => t.id === "MIN")!.players.find(p => p.name === "Quinn Hughes")!;
  const oldSalary = star.salary;
  assert.equal(askingSalary(star, game, game.user), 17);
  assert.equal(star.salary, oldSalary);
  const asks = [90, 91, 92, 93, 94, 95, 96, 97, 98, 99].map(ovr =>
    askingSalary({...star, ovr, age: 36, formAdjustment: 0}, game, "PHI"));
  assert.deepEqual(asks, [14, 15.5, 17, 18, 18.5, 19, 19.5, 20, 20.5, 20.8]);
  for (const formAdjustment of [-2, 0, 2]) {
    assert.equal(askingSalary({...star, ovr: 93 + formAdjustment, formAdjustment}, game, "PHI"), 18);
  }
  game.rules.cap = 114.4;
  assert.equal(askingSalary(star, game, "PHI"), 18.7);
});

test("after a trade seven years cannot buy a discount and the raise counts against the acquiring club's cap", () => {
  const g = ensureManagementState(newGame("PHI", 271228, "en"));
  const t = g.teams.find(t => t.id === g.user)!;
  selectFranchiseStrategy(g, initialStrategy(t));
  const outgoing = [...t.players, ...t.farm!]
    .filter(x => ["Travis Konecny", "Jett Luchanko"].includes(x.name)).map(x => x.id);
  const hughes = g.teams.find(t => t.id === "MIN")!.players.find(p => p.name === "Quinn Hughes")!;
  // Konecny must be movable in this cap test.
  t.players.find(x=>x.name==="Travis Konecny")!.contractSource="generated";
  executeTrade(g, "MIN", outgoing, [hughes.id], {givePicks: ["2027-1-TOR", "2027-1-PHI"]});
  const p = t.players.find(p => p.name === "Quinn Hughes")!;
  const protection=agentProtection(g,p,t.id,7,g.year+1);
  const before = JSON.stringify(p);
  for (const salary of [13.41, 16.99]) {
    assert.throws(() => signContract(g, t.id, p.id, 7, salary,false,undefined,undefined,protection), /Counteroffer: \$17\.00M/);
    assert.equal(JSON.stringify(p), before);
  }
  const beforeCommit = committedNextSeason(g,t);
  const oldSalary = p.salary;
  signContract(g, t.id, p.id, 7, 17,false,undefined,undefined,protection);
  assert.deepEqual(p.extension,{start:g.year+1,salary:17,years:7,tradeProtection:protection});
  assert.equal(p.salary,oldSalary);
  assert.ok(Math.abs(committedNextSeason(g,t)-beforeCommit-17)<1e-6);
  const michkov = t.players.find(x => x.name === "Matvei Michkov")!;
  const ask = askingSalary(michkov, g, t.id);
  const cap = g.rules.cap;
  g.rules.cap = +(committedNextSeason(g,t)+ask-.01).toFixed(2);
  assert.throws(() => signContract(g, t.id, michkov.id, 7, ask,false,undefined,undefined,agentProtection(g,michkov,t.id,7,g.year+1)), /Next season payroll exceeded/);
  g.rules.cap = cap;
  signContract(g, t.id, michkov.id, 7, ask,false,undefined,undefined,agentProtection(g,michkov,t.id,7,g.year+1));
  assert.equal(michkov.extension?.salary, ask);
  g.year++;
  expireContracts(g);
  assert.equal(p.salary, 17);
  assert.equal(p.years, 7);
  assert.equal(p.contractRemainingValue, 119);
  assert.equal(p.contractStatus, "UFA");
  assert.equal(michkov.salary, ask);
  assert.equal(michkov.contractStatus, "UFA");
});

test("a free agent never accepts a below-market offer and cannot counter above the cap limit", () => {
  const g = ensureManagementState(newGame("MIN", 271228, "en"));
  const t = g.teams.find(t => t.id === g.user)!;
  const p = t.players.find(p => p.name === "Quinn Hughes")!;
  t.players = t.players.filter(x => x !== p);
  for (const other of t.players) other.salary = 1;
  g.teams = [t];
  g.freeAgents = [p];
  p.years = 0;
  p.ovr = 99;
  p.formAdjustment = 0;
  p.age = 31;
  t.strengthRank = 1;
  meetFreeAgent(g, p.id);
  assert.throws(() => proposeFreeAgentContract(g, p.id, 7, 20.79, "star"), /Invalid/);
  const low = proposeFreeAgentContract(g, p.id, 6, 20.79, "star",undefined,agentProtection(g,p,g.user,6,g.year));
  g.calendar!.date = low.decisionDate;
  processFreeAgentOffers(g);
  assert.equal(low.status, "countered");
  assert.equal(low.counterSalary, maxContractSalary(g.rules.cap));
  assert.ok(g.freeAgents.includes(p));
  const full = proposeFreeAgentContract(g, p.id, 6, low.counterSalary!, "star",undefined,agentProtection(g,p,g.user,6,g.year));
  g.calendar!.date = full.decisionDate;
  processFreeAgentOffers(g);
  assert.equal(full.status, "accepted");
  assert.equal(p.salary, 20.8);
});
