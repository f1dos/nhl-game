// Run with node --import tsx scripts/replay-payroll.ts [seed ...]
// Full careers are opt-in so routine UI tests don't have to replay nine seasons.
import assert from "node:assert/strict";
import { salaryTotal } from "../src/engine/contracts";
import { newGame } from "../src/engine/database";
import { ensureManagementState } from "../src/engine/management";
import { readyForCall, unitOf } from "../src/engine/payrollPlan";
import { reserveMove } from "../src/engine/roster";
import { validateSave } from "../src/engine/saves";
import { advance, nextSeason } from "../src/engine/season";

const targets = [["F",12],["D",6],["G",2]] as const;
const seeds=process.argv.length>2 ? process.argv.slice(2).map(Number) : [44211,51777,190071];
const rows=[];
for(const seed of seeds){
  assert.ok(Number.isSafeInteger(seed));
  let g=ensureManagementState(newGame("TOR",seed,"en"));
  for(let season=0;season<3;season++){
    const report={seed,year:g.year,clubRounds:0,short:0,returning:0,noReserve:0,blockedByCap:0,other:0,overCap:0};
    for(let i=0;g.phase==="regular"&&i<110;i++){
      advance(g);
      for(const t of g.teams){
        if(t.id===g.user)continue;
        report.clubRounds++;
        if(salaryTotal(t)>g.rules.cap+1e-6)report.overCap++;
        let short=false;
        for(const [unit,min] of targets){
          const players=t.players.filter(p=>unitOf(p)===unit);
          if(players.filter(p=>!p.injury).length>=min)continue;
          short=true;
          // Count a roster once per round, but diagnose each missing unit.
          if(players.filter(p=>p.injury<=1).length>=min){
            report.returning++;
            continue;
          }
          const eligible=t.farm?.filter(p=>unitOf(p)===unit&&readyForCall(g,p))??[];
          if(!eligible.length){
            report.noReserve++;
            if(process.env.HM27_EXPLAIN_DEPTH)console.log("reserve",seed,g.year,g.round,t.id,unit,
              "injuries",players.filter(p=>p.injury).map(p=>p.injury).join(","),
              "farm",t.farm?.filter(p=>unitOf(p)===unit).map(p=>[p.contractType,p.years,p.ovr,p.age,p.injury,p.loan?"loan":""].join("/")).join(","),
              "open",Math.round((g.rules.cap-salaryTotal(t))*100)/100);
          }
          else if(eligible.every(p=>reserveMove(g,t,undefined,p).available < -1e-8)){
            report.blockedByCap++;
            if(process.env.HM27_EXPLAIN_DEPTH)console.log("budget",seed,g.year,g.round,t.id,unit,
              "injuries",players.filter(p=>p.injury).map(p=>p.injury).join(","),
              "eligible",eligible.map(p=>[p.pos,p.ovr,p.salary].join("/")).join(","),
              "calls",t.players.filter(p=>g.coverLog?.some(e=>e.player===p.id&&!e.returned)).map(p=>[p.pos,p.ovr,p.salary,p.injury].join("/")).join(","),
              "open",Math.round((g.rules.cap-salaryTotal(t))*100)/100);
          }
          else report.other++;
        }
        if(short)report.short++;
      }
    }
    assert.ok(report.clubRounds>0 && g.phase!=="regular","Regular season did not complete");
    rows.push(report);
    console.log(JSON.stringify(report));
    for(let i=0;g.phase==="playoffs"&&i<80;i++)advance(g);
    assert.equal(g.phase,"offseason");
    g=validateSave(JSON.parse(JSON.stringify(g)));
    if(season<2){
      nextSeason(g);
      ensureManagementState(g);
    }
  }
}
assert.ok(rows.every(r=>!r.overCap),"AI exceeded the active cap");
assert.ok(rows.every(r=>!r.blockedByCap),"Insufficient recall budget");
