import test from "node:test";
import assert from "node:assert/strict";
import {newGame,refreshInternationalMarket} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {canRenew,negotiationAsk,signContract,expireContracts,askingSalary} from "../src/engine/contracts";
import {marketRoster} from "../src/engine/marketDirectory";
import {foreignClubList,leagueTeams} from "../src/engine/worldDatabase";
import {aiReleaseClause,applicableClause,clauseWage,reportedExit,validateClause,type ReleaseClause} from "../src/engine/releaseClauses";
import {completeTransfer,domesticQuote,transferTerms} from "../src/engine/domesticTransfers";
import {transferAccount} from "../src/engine/leagueMarket";
import {foreignExit} from "../src/engine/releaseMarket";
import {validateSave} from "../src/engine/saves";
import {internationalExit,scoutReport} from "../src/engine/scouting";
import {internationalFee,submitInternationalOffer,resolveInternationalOffers} from "../src/engine/international";
import {meetFreeAgent,proposeFreeAgentContract,processFreeAgentOffers} from "../src/engine/freeAgency";
import {RNG} from "../src/engine/random";
import {wageFloor} from "../src/engine/dealRules";
const start=()=>ensureManagementState(newGame("KOM",444,"en"));
const fixed:ReleaseClause={scope:"club",target:"KOM",fee:.017321};

test("a named buyer can release a captain, other clubs cannot force a sale",()=>{
  const g=start(),buyer=g.teams.find(t=>t.id===g.user)!,s=g.teams.find(t=>t.id==="CEB")!;
  const p=s.players.find(x=>!domesticQuote(g,s,buyer,x).issue)!;
  s.captainId=p.id;
  assert.ok(domesticQuote(g,s,buyer,p).issue);
  p.releaseClause={...fixed};
  const q=domesticQuote(g,s,buyer,p);
  assert.equal(q.issue,"");
  assert.equal(q.triggered,true);
  assert.equal(q.fee,fixed.fee);
  assert.ok(domesticQuote(g,s,g.teams.find(t=>t.id==="SPA")!,p).issue);
  assert.ok(transferTerms(g,s,buyer,p,q.fee-.000001,q.years,q.salary).issue);
  const old=transferAccount(g,buyer).available;
  const next:ReleaseClause={scope:"league",target:"SHL",fee:.121};
  completeTransfer(g,s,buyer,p,q.fee,undefined,{years:q.years,salary:q.salary,releaseClause:next});
  assert.equal(Math.round((old-transferAccount(g,buyer).available)*1e6),17321);
  assert.equal(transferAccount(g,s).income, fixed.fee);
  assert.ok(g.transferBook?.at(-1)?.releaseTriggered);
  assert.deepEqual(p.releaseClause,next);
  assert.ok(!s.players.includes(p));
  assert.notEqual(s.captainId,p.id);
  assert.throws(()=>completeTransfer(g,s,buyer,p,q.fee));
  assert.equal(transferAccount(g,s).income,fixed.fee);
  assert.equal(validateSave(structuredClone(g)).user,g.user);
});

test("renewal does not overwrite the current clause until the new season",()=>{
  const g=start(),t=g.teams.find(t=>t.id===g.user)!;
  const p=t.players.find(x=>canRenew(x,g)&&x.years===1)!;
  const old:ReleaseClause={scope:"league",target:"KHL",fee:.25};
  p.releaseClause=old;
  const next:ReleaseClause={scope:"any",fee:.09};
  const ask=negotiationAsk(g,t,p);
  const wage=clauseWage(g,p,3,ask,wageFloor(g),next);
  assert.ok(wage<ask);
  assert.throws(()=>signContract(g,t.id,p.id,3,wage));
  signContract(g,t.id,p.id,3,wage,false,undefined,next);
  assert.deepEqual(p.releaseClause,old);
  assert.deepEqual(p.extension?.releaseClause,next);
  assert.deepEqual(g.contractHistory?.at(-1)?.releaseClause,next);
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  loaded.year++;
  expireContracts(loaded);
  const active=loaded.teams.find(x=>x.id===t.id)!.players.find(x=>x.id===p.id)!;
  assert.deepEqual(active.releaseClause,next);
  assert.equal(active.extension,undefined);
  assert.equal(active.years,3);
  assert.equal(active.salary,wage);
});

test("AI grants several kinds of negotiated exits, never to its own club or in NHL contracts",()=>{
  const g=start(),kinds=new Set();
  for(const t of g.teams)for(const p of t.players){
    const c=aiReleaseClause(g,t,p,3,p.salary);
    if(!c)continue;
    assert.notEqual(t.id,g.user);
    assert.deepEqual(aiReleaseClause(g,t,p,3,p.salary),c);
    assert.doesNotThrow(()=>validateClause(g,t.id,c));
    if(p.years!==1)continue;
    const wage=negotiationAsk(g,t,p);
    if(!aiReleaseClause(g,t,p,3,wage))continue;
    signContract(g,t.id,p.id,3,wage);
    kinds.add(p.extension!.releaseClause!.scope);
    break;
  }
  assert.deepEqual(kinds,new Set(["any","league","club"]));
  assert.throws(()=>validateClause(g,g.user,fixed));
  for(const c of [{scope:"any",fee:0},{scope:"club",target:"nonexistent",fee:.2},{scope:"league",target:"???",fee:.2},{scope:"any",fee:NaN}]){
    assert.throws(()=>validateClause(g,g.user,c as ReleaseClause));
  }
  const nhl=newGame("TOR",123,"en");
  assert.throws(()=>validateClause(nhl,nhl.user,fixed));
  assert.equal(aiReleaseClause(nhl,nhl.teams[0],nhl.teams[0].players[0],3,1),undefined);
});

test("a foreign destination pays the selling club and the departing player remains in the market",()=>{
  const g=start(),t=g.teams.find(x=>x.id===g.user)!,p=t.players.find(x=>x.age<29&&!x.injury&&x.years&&!x.loan)!;
  p.releaseClause={scope:"club",target:"LAU",fee:.03};
  assert.equal(foreignExit(g,t,p,"GSH",g.calendar!.date),undefined);
  assert.ok(t.players.includes(p));
  assert.ok(foreignExit(g,t,p,"LAU",g.calendar!.date));
  assert.equal(p.years,2);
  assert.equal(transferAccount(g,t).income,.03);
  assert.equal(foreignExit(g,t,p,"LAU",g.calendar!.date),undefined);
  const save=validateSave(structuredClone(g));
  assert.equal(marketRoster(save,"NL","LAU").filter(x=>x.player.id===p.id).length,1);
  assert.equal(marketRoster(save,"NL","GSH").some(x=>x.player.id===p.id),false);
  save.year++;
  refreshInternationalMarket(save,new RNG(31));
  assert.equal(marketRoster(save,"NL","LAU").find(x=>x.player.id===p.id)?.player.years,1);
});

test("an international fee only applies for the right destination, never after expiry, and converts once",()=>{
  const g=start(),c=foreignClubList(g,"LAU")[0];
  c.player.releaseClause={scope:"league",target:"ELH",fee:.045};
  assert.equal(internationalFee(c,g),.045);
  assert.equal(applicableClause(c.player,"SHL","FBK"),undefined);
  c.player.releaseClause={scope:"club",target:"NHL-TOR",fee:.045};
  assert.ok(!applicableClause(c.player,"NHL","BOS"));
  c.releaseRate=1.1;
  assert.equal(internationalFee(c,newGame("TOR",444,"en")),.0495);
  c.player.years=0;
  assert.equal(applicableClause(c.player,"NHL","TOR"),undefined);
  c.transferStatus="free";
  assert.equal(internationalFee(c,g),0);
});

test("public NHL options have no invented price and never survive a new agreement",()=>{
  const teams=leagueTeams("NL"),nhl=newGame("TOR",12,"en"),europe=start();
  for(const name of ["Philipp Kurashev","Jesse Puljujärvi"]){
    const p=teams.flatMap(t=>[...t.players,...t.farm??[]]).find(p=>p.name===name)!;
    assert.ok(reportedExit(p,2026)?.source.startsWith("https://"));
    const club=teams.find(t=>t.players.includes(p)||t.farm?.includes(p))!;
    const c=foreignClubList(nhl,club.id).find(x=>x.player.id===p.id)!;
    assert.equal(c.contractUntil,reportedExit(p,2026)!.until);
    assert.equal(internationalExit(nhl,c),"option");
    assert.equal(internationalFee(c,nhl),0);
    assert.equal(internationalExit(europe,c),undefined);
    assert.ok(internationalFee(c,europe)>0);
    assert.equal(p.releaseClause,undefined);
    assert.equal(reportedExit(p,2030),undefined);
    assert.equal(reportedExit({...p,contractSource:"generated"},2026),undefined);
  }
});

test("international negotiations replace the old fee, preserving the new clause after agent review",()=>{
  const g=start(),t=g.teams.find(x=>x.id===g.user)!;
  const c=foreignClubList(g,"LAU").find(x=>x.player.nation==="CZE")??foreignClubList(g,"KVA")[0]??foreignClubList(g,"LAU").at(-1)!;
  c.player.nation="CZE";c.player.trainedIn="CZE";
  c.player.releaseClause={...fixed};c.desiredSalary=.08;c.desiredYears=2;
  c.contactedBy=t.id;c.scouted=100;c.agentLeverage=5;c.competingOffers=0;c.adaptationRisk=0;
  g.internationalMarket=[c];
  const next:ReleaseClause={scope:"league",target:"SHL",fee:.233};
  const offer=submitInternationalOffer(g,c.player.id,{years:2,salary:.12,role:"top-six",developmentPlan:true,
    transferFee:.02,signingBonus:.02,releaseClause:next});
  g.round=offer.decisionRound;
  resolveInternationalOffers(g);
  assert.equal(offer.status,"accepted",offer.message);
  assert.equal(offer.transferFee,fixed.fee);
  assert.equal(transferAccount(g,t).fees,fixed.fee);
  assert.deepEqual(c.player.releaseClause,next);
});

test("free agent terms are copied into the offer and the registered contract",()=>{
  const g=start(),t=g.teams.find(x=>x.id===g.user)!,p=g.freeAgents!.find(x=>x.nation==="CZE")!;
  const clause:ReleaseClause={scope:"any",fee:.125};
  meetFreeAgent(g,p.id);
  const offer=proposeFreeAgentContract(g,p.id,3,askingSalary(p,g,t.id)*1.5,"star",clause);
  clause.fee=.5;
  assert.equal(offer.releaseClause?.fee,.125);
  g.calendar!.date=offer.decisionDate;
  processFreeAgentOffers(g);
  assert.equal(offer.status,"accepted");
  assert.equal(t.players.find(x=>x.id===p.id)?.releaseClause?.fee,.125);
});

test("a transfer out of a linked league settles with the actual team and clears its roster",()=>{
  const g=start(),buyer=g.teams.find(t=>t.id===g.user)!;
  g.pyramid={upper:"ELH",lower:"MAXA",other:leagueTeams("MAXA"),history:[],outside:[]};
  const seller=g.pyramid.other.find(t=>t.id==="CHM")!;
  const p=seller.players.find(x=>x.nation==="CZE"&&x.pos!=="G"&&x.years>0)!;
  p.releaseClause={...fixed};
  g.internationalMarket=[];
  const c=foreignClubList(g,seller.id).find(x=>x.player.id===p.id)!;
  g.internationalMarket=[c];
  assert.equal(scoutReport(g,c.player,c).fee,undefined);
  c.desiredSalary=.08;c.desiredYears=2;c.contactedBy=buyer.id;c.scouted=100;
  c.agentLeverage=5;c.competingOffers=0;c.adaptationRisk=0;
  const offer=submitInternationalOffer(g,p.id,{years:2,salary:.12,role:"top-six",developmentPlan:true,
    transferFee:.03,signingBonus:.02});
  g.round=offer.decisionRound;
  resolveInternationalOffers(g);
  assert.equal(offer.status,"accepted",offer.message);
  assert.equal(transferAccount(g,seller).income,fixed.fee);
  assert.equal(transferAccount(g,buyer).fees,fixed.fee);
  assert.equal(seller.players.some(x=>x.id===p.id),false);
  assert.equal(buyer.players.find(x=>x.id===p.id)?.releaseClause,undefined);
  assert.ok([...buyer.players,...buyer.farm??[]].some(x=>x.id===p.id));
  validateSave(structuredClone(g));
});
