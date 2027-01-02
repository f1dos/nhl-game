import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {leagueTeams,worldClubs} from "../src/engine/worldDatabase";
import {leagueIds} from "../src/engine/worldRules";
import {salaryTotal,askingSalary,signContract,negotiationAsk,committedNextSeason} from "../src/engine/contracts";
import {capCharge} from "../src/engine/cap";
import {funds,originalPay,importedPay,clubCost,wageMin,roundMoney,divisionWages,payrollLimit,foreignDemand} from "../src/engine/europePay";
import {validateSave} from "../src/engine/saves";
import {reportPrice} from "../src/engine/scouting";
import {staffPayroll,staffBudget} from "../src/engine/staff";
import {validClubYear,archiveFinal} from "../src/engine/honours";
import type {Series} from "../src/engine/types";
import {amountProps,payWords} from "../src/ui/PaySource";
import {LOCALES} from "../src/i18n/locales";

test("EuroPay opening payroll protects player identities, gross and net, across both tiers",()=>{
  let mapped=0,reported=0,clubs=0,covered=0,active=0;
  for(const league of leagueIds){
    const game=newGame(worldClubs.find(c=>c.league===league)!.id,49175,"en");
    for(const t of game.teams){
      clubs++;
      let hasSource=false;
      assert.ok(salaryTotal(t)<=payrollLimit(game,t)+1e-8,t.id+" budget");
      for(const p of [...t.players,...(t.farm??[])]){
        assert.ok(Number.isFinite(p.salary)&&p.salary>0&&p.salary<game.rules.cap*.2,p.id);
        assert.equal(roundMoney(p.salary*p.years),p.contractRemainingValue,p.name);
        assert.equal(capCharge(p),clubCost(p));
        const source=originalPay(p);
        if(!source)continue;
        assert.equal(source.league,league);
        if(source.salary!==p.salary){
          assert.equal(source.league,"KHL");
          assert.equal(source.basis,"Low");
          assert.ok(source.salary<p.salary);
          assert.equal(p.salary,.033334);
          assert.equal(importedPay(p),undefined);
        }else assert.equal(source.salary,p.salary);
        assert.ok(source.cost>=source.salary);
        assert.equal(originalPay({...p,name:"Replacement"}),undefined);
        assert.equal(importedPay({...p,salary:p.salary+.001}),undefined);
        mapped++;hasSource=true;
        if(t.players.includes(p))active++;
        if(source.basis==="Reported")reported++;
      }
      if(hasSource)covered++;
    }
  }
  // Seven priced parent registrations now sit out while the host dresses
  // the player. The source ledger retains those seven original salaries.
  assert.deepEqual([leagueIds.length,clubs,covered,mapped,active,reported],[50,835,189,4858,4143,295]);
  const parents=leagueTeams("SHL").flatMap(t=>[...t.players,...t.farm??[]]);
  const dressed=new Set(leagueTeams("SHL",2026).flatMap(t=>[...t.players,...t.farm??[]].map(p=>p.id)));
  assert.equal(mapped+parents.filter(p=>!dressed.has(p.id)&&originalPay(p)).length,4865);
});

test("EuroPay real roster and negotiations use separate units for Europe and NHL",()=>{
  const g=ensureManagementState(newGame("PAR",49175,"en")),t=g.teams.find(x=>x.id===g.user)!;
  const captain=t.players.find(p=>p.name==="Roman Červenka")!;
  const goalie=t.players.find(p=>p.name==="Malcolm Subban")!;
  assert.equal(funds(captain.salary,g),"€326,500");
  assert.equal(funds(goalie.salary,g),"€97,500");
  assert.equal(funds(capCharge(goalie),g),"€115,000");
  assert.equal(salaryTotal(t),4.447);
  assert.ok(staffPayroll(t)<staffBudget(g));
  assert.equal(amountProps(g,captain.salary,()=>{}).value,326500);
  const old=goalie.salary;
  goalie.years=1;
  const next=committedNextSeason(g,t);
  const ask=negotiationAsk(g,t,goalie);
  signContract(g,t.id,goalie.id,2,ask);
  assert.equal(goalie.salary,old);
  assert.equal(roundMoney(committedNextSeason(g,t)-next),ask);
  assert.equal(goalie.extension!.salary,ask);
  assert.equal(foreignDemand(g,captain,.04,.5,false),.325);
  assert.equal(foreignDemand(g,{...captain,age:26},.04,.5,false),.44);
  for(const language of LOCALES)assert.equal(payWords({...g,language}).length,9);
  const h=ensureManagementState(newGame("TOR",49175,"en"));
  assert.equal(funds(13.25,h),"$13.25M");
  assert.equal(amountProps(h,13.25,()=>{}).value,13.25);
  assert.equal(reportPrice(h,"expert"),.08);
  assert.equal(staffBudget(h),16);
  assert.equal(h.rules.cap,104);
});

test("EuroPay conversion is idempotent and preserves the career and negotiated terms",()=>{
  const g=ensureManagementState(newGame("PAR",49175,"en"));
  delete g.worldPayRevision;
  g.rules.cap=62;
  for(const t of g.teams)for(const p of [...t.players,...(t.farm??[])]){
    delete p.euroOpening;
    p.salary=1.5;
    p.contractRemainingValue=p.salary*p.years;
  }
  const club=g.teams.find(t=>t.id===g.user)!;
  const p=club.players[1];
  p.contractSource="generated";p.firstPaidSeason=g.year;p.years=2;
  const before=club.players.map(p=>[p.id,p.ovr,p.years,p.stats]);
  const first=validateSave(structuredClone(g));
  const second=validateSave(structuredClone(first));
  assert.equal(second.worldPayRevision,1);
  const roster=second.teams.find(t=>t.id===g.user)!.players;
  assert.deepEqual(roster.map(p=>[p.id,p.ovr,p.years,p.stats]),before);
  assert.deepEqual(first.teams.map(salaryTotal),second.teams.map(salaryTotal));
  assert.equal(roster.find(x=>x.name==="Roman Červenka")?.salary,.3265);
  assert.equal(importedPay(roster[1]),undefined);
  assert.ok(roster[1].salary<.2);
  assert.equal(g.rules.cap,62);
});

test("EuroPay local prices survive a relegation and do not collapse in small markets",()=>{
  const club=leagueTeams("SHL")[0];
  const before=salaryTotal(club);
  divisionWages(club,"HA");
  assert.ok(salaryTotal(club)<before*.35);
  const g=ensureManagementState(newGame(worldClubs.find(c=>c.league==="NED2")!.id,15,"en"));
  const p=g.freeAgents![0];
  const quote=askingSalary(p,g);
  assert.ok(quote>=wageMin("NED2")&&quote<.005);
  assert.equal(reportPrice(g,"local")>0,true);
  assert.notEqual(funds(quote,g),"€0");
});

test("EuroPay reload also handles split Swiss play-ins and aggregate UK ties",()=>{
  for(const league of ["EIHL","NL","NIHL"] as const){
    const g=newGame(worldClubs.find(c=>c.league===league)!.id,451,"en");
    const a=g.teams[0].id,b=g.teams[1].id;
    const series={a,b,wins:[1,1],winner:a,tiebreak:a,games:[
      {home:a,goals:[3,2]}, {home:b,goals:[2,1]}
    ]} as unknown as Series;
    g.bracket=[[series],[{a,b,wins:[1,0],winner:a,games:[]}]];
    g.playoffRound=1;
    const year=archiveFinal(g,g.bracket[1][0]);
    assert.ok(validClubYear(year));
    assert.deepEqual(year.series![0].slice(2,4),league==="NL"?[2,1]:[5,4]);
    assert.ok(validClubYear({...year,series:[[1,a,1,1,b]]}));
    assert.ok(!validClubYear({...year,league:"NHL",series:[[1,a,1,1,b]]}));
    assert.ok(!validClubYear({...year,final:[1,a,1,1,b]}));
  }
});
