import {payrollLimit} from "../src/engine/europePay";
import {internationalFee,resolveInternationalOffers,submitInternationalOffer} from "../src/engine/international";
import {foreignClubList} from "../src/engine/worldDatabase";
import {raceSnapshot} from "../src/engine/domesticRace";
import {standings} from "../src/engine/season";
import {leagueFirstRound,leagues} from "../src/engine/worldRules";
import { test } from "node:test";
import assert from "node:assert/strict";
import {newGame,teamOverall} from "../src/engine/database";
import {leagueTeams,worldClubs} from "../src/engine/worldDatabase";
import {leagueIds} from "../src/engine/worldRules";
import {domesticLevel,seasonShare} from "../src/engine/domesticBalance";
import {seasonReviews} from "../src/engine/seasonReview";
import {desiredFreeAgentRole} from "../src/engine/freeAgency";
import {exchangeReserve,reserveMove} from "../src/engine/roster";
import {askingSalary,salaryTotal} from "../src/engine/contracts";

test("European teams start with systems driven by their own healthy roster",()=>{
  const counts=new Map<string,number>();
  for(const id of leagueIds){
    for(const t of leagueTeams(id)){
      const style=t.tactics;
      counts.set(style.forecheck,(counts.get(style.forecheck)??0)+1);
      for(const knob of [style.pace,style.physical,style.shooting,style.width,style.passingRisk])
        assert.ok(knob!>=32 && knob!<=73,t.id+" "+knob);
      assert.ok(style.transition?.entry);
      assert.equal(t.strengthRating,teamOverall(t));
    }
  }
  assert.equal(counts.size,3);
  assert.equal(Array.from(counts.values()).reduce((s,n)=>s+n,0),worldClubs.length);
});

test("a full ten-game domestic season can produce an elite skater and a starter",()=>{
  const id=worldClubs.find(c=>c.league==="NED2"&&c.division==="Zuid")!.id;
  const g=newGame(id,4321,"en"),club=g.teams.find(t=>t.id===id)!;
  assert.equal(seasonShare(club),10/82);
  club.record.gp=10;
  const f=club.players.find(p=>p.pos==="C")!, goalie=club.players.find(p=>p.pos==="G")!;
  Object.assign(f.stats,{gp:10,g:5,a:6,toi:153});
  Object.assign(goalie.stats,{gp:7,sa:160,ga:11,toi:415});
  const evaluate=seasonReviews(g,g.year);
  for(const p of [f,goalie]){
    const review=evaluate(p,club,true);
    assert.ok(review.regular && review.elite && !review.limited,p.name);
  }
  const localStar={...f,ovr:domesticLevel(club)+7};
  assert.equal(desiredFreeAgentRole(localStar,club),"star");
  assert.equal(desiredFreeAgentRole(localStar),"depth");
  assert.ok(askingSalary(localStar,g)>askingSalary({...localStar,ovr:domesticLevel(club)},g));
  assert.ok(g.freeAgents!.every(p=>p.ovr<=domesticLevel(club)+3));
});

test("Brno can preview a recall and swap without reshuffling the remaining lineup",()=>{
  const g=newGame("KOM",4321,"en"),team=g.teams.find(t=>t.id===g.user)!;
  const reserve=team.farm!.find(p=>p.pos==="D")!;
  const out=team.players.find(p=>team.defense.flat().includes(p.id)&&team.captainId!==p.id&&!team.alternateCaptainIds?.includes(p.id))!;
  const previous=JSON.stringify(team),payroll=salaryTotal(team),cap=g.rules.cap;
  const pairs=team.defense.map(line=>line.map(id=>id===out.id?reserve.id:id));
  g.rules.cap=payroll-12;
  assert.throws(()=>exchangeReserve(g,out.id,reserve.id));
  assert.equal(JSON.stringify(team),previous);
  g.rules.cap=cap;
  assert.throws(()=>exchangeReserve(g,out.id,"unknown"));
  assert.throws(()=>exchangeReserve(g,team.goalie,reserve.id));
  assert.equal(JSON.stringify(team),previous);
  const quote=reserveMove(g,team,out,reserve);
  assert.equal(quote.issue,"");
  exchangeReserve(g,out.id,reserve.id);
  assert.ok(team.players.includes(reserve)&&team.farm!.includes(out));
  assert.deepEqual(team.defense,pairs);
  assert.equal(team.strengthRating,quote.overall);
  assert.ok(Math.abs((payrollLimit(g,team)-salaryTotal(team))-quote.available)<1e-6);
});

test("race projection follows Dutch crossovers, KHL conferences and Swiss play-ins; byes have no projected opponent",()=>{
  for(const id of ["KHL","ELH","NL","NED2"] as const){
    const g=newGame(worldClubs.find(c=>c.league===id)!.id,42,"en");
    for(const [index,t] of g.teams.entries()){
      t.record.pts=index;
      t.record.gp=10;
    }
    const pairs=leagueFirstRound(id,standings(g.teams));
    for(const t of g.teams){
      const race=raceSnapshot(g,t);
      const series=pairs.find(s=>s.a===t.id||s.b===t.id);
      assert.equal(race.opponent,series && (t.id===series.a?series.b:series.a));
      assert.ok(race.markers.every(m=>m.peer!==t && m.peer?.conference===t.conference));
      assert.equal(race.ceiling,t.record.pts+race.remaining*leagues[id].points);
      if(id==="NED2"&&race.opponent)
        assert.notEqual(g.teams.find(c=>c.id===race.opponent)!.division,t.division);
    }
  }
});

test("a local star negotiates against the destination league and the selling club charges for a prominent role",()=>{
  const g=newGame("KOM",4321,"en");
  const club=g.teams.find(t=>t.id===g.user)!;
  const c=foreignClubList(g,"EBB").find(c=>c.transferStatus==="release-required")!;
  c.contactedBy=g.user;c.scouted=100;
  const fee=internationalFee(c);
  assert.ok(fee>0 && fee<=c.player.salary*1.3+1e-6);
  assert.equal(internationalFee({...c,transferStatus:"free"}),0);
  c.player.ovr=domesticLevel(club)+7;
  c.desiredSalary=askingSalary(c.player,g);
  g.internationalMarket=[c];
  const offer=submitInternationalOffer(g,c.player.id,{salary:.02,years:c.desiredYears,signingBonus:.01,role:"top-six",developmentPlan:true,transferFee:internationalFee(c)});
  offer.score=90;
  g.round=offer.decisionRound;
  resolveInternationalOffers(g);
  assert.equal(offer.status,"countered");
  assert.ok(!club.players.some(p=>p.id===c.player.id));
});
