import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {openingProtection} from "../src/data/nhl-protection";
import {annualContracts} from "../src/data/annual-contracts";
import {evaluateTrade,executeTrade} from "../src/engine/trades";
import {submitInternationalOffer,resolveInternationalOffers} from "../src/engine/international";
import {foreignClubList} from "../src/engine/worldDatabase";
import {tradeDeadlineDate} from "../src/engine/trades";
import {advanceDeadline,ensureManagementState} from "../src/engine/management";
import {expireContracts,negotiationAsk,signContract} from "../src/engine/contracts";
import {sendToFarm} from "../src/engine/roster";
import {agentProtection,agreeProtection,blockedTrade,minorVeto,protectionFor,protectionYear,validateTradeProtection} from "../src/engine/tradeProtection";
import {validateSave} from "../src/engine/saves";
import type {Game} from "../src/engine/types";

const team=(g:Game,id:string)=>g.teams.find(t=>t.id===id)!;
const player=(g:Game,id:string,name:string)=>team(g,id).players.find(p=>p.name===name)!;

test("the annual file fits the opening contracts and no active NMC starts on the farm",()=>{
  assert.equal(new Set(Object.keys(openingProtection).map(k=>k.split("|")[0])).size,32);
  for(const [key,codes] of Object.entries(openingProtection)){
    assert.equal(codes.length,annualContracts[key][1].length,key);
    for(const c of codes)assert.match(c,/^(-|M|T|\*|M?\+?([1-9]|[12]\d|30))$/);
  }
  const g=newGame("TOR",260027,"en");
  const all=g.teams.flatMap(t=>t.players.concat(t.farm??[]));
  assert.equal(all.filter(p=>protectionFor(g,p)).length,308);
  for(const t of g.teams)for(const p of t.farm??[])assert.equal(minorVeto(p,g.year),false,p.name);
});

test("veto applies in both directions before price or ownership changes; NMC bars assignment",()=>{
  const g=ensureManagementState(newGame("TOR",260027,"en"));
  const a=player(g,"TOR","Auston Matthews"),b=player(g,"EDM","Connor McDavid");
  const unprotected=(club:string)=>team(g,club).players.find(p=>!protectionFor(g,p))!;
  for(const [give,take,star] of [[a,unprotected("EDM"),a],[unprotected("TOR"),b,b]]){
    const reason=evaluateTrade(g,"EDM",[give.id],[take.id]).reason;
    assert.ok(reason.includes(star.name)&&reason.includes("NMC"),reason);
    assert.throws(()=>executeTrade(g,"EDM",[give.id],[take.id]),/NMC/);
    assert.ok(team(g,"TOR").players.includes(give)&&team(g,"EDM").players.includes(take));
  }
  assert.throws(()=>sendToFarm(g,a.id),/NMC/);
  assert.equal(minorVeto(player(g,"MTL","Dylan Larkin"),g.year),false);
  assert.equal(protectionFor(g,{...a,years:0}),undefined);
  assert.equal(protectionFor(g,{...a,contractSource:"generated"}),undefined);
});

test("changing annual and in-season clauses, list polarity and save stability",()=>{
  const g=ensureManagementState(newGame("TOR",260027,"en"));
  const l=player(g,"MTL","Dylan Larkin"),m=player(g,"COL","Cale Makar");
  const p=player(g,"UTA","Vincent Trocheck"),e=player(g,"PIT","Evgeni Malkin");
  assert.equal(protectionFor(g,e,"2027-01-14")?.kind,"NMC");
  assert.equal(protectionFor(g,e,"2027-01-15")?.teams.length,3);
  assert.equal(protectionFor(g,m),undefined);
  assert.equal(protectionFor(g,l)?.kind,"NTC");
  const v=protectionFor(g,p)!;
  assert.equal(v.teams.length,10);
  assert.equal(v.allowed,false);
  assert.equal(v.simulated,true);
  assert.equal(g.teams.filter(t=>blockedTrade(g,p,t.id)).length,10);
  const manson=player(g,"COL","Josh Manson");
  assert.equal(protectionFor(g,manson,"2027-05-31")?.teams.length,12);
  const june=protectionFor(g,manson,"2027-06-01");
  assert.equal(june?.teams.length,10);
  assert.deepEqual(june,protectionFor({...g,year:2027},manson,"2027-09-01"));
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(protectionFor(loaded,player(loaded,"UTA",p.name)),v);
  g.year++;
  assert.equal(protectionFor(g,p)?.teams.length,6);
  assert.equal(protectionFor(g,m)?.kind,"NMC");
  g.year++;
  const allowed=protectionFor(g,l)!;
  assert.ok(allowed.allowed);
  assert.equal(allowed.teams.length,10);
  assert.equal(g.teams.filter(t=>t.id!=="MTL"&&!blockedTrade(g,l,t.id)).length,10);
});

test("partial request requires the actual clubs and only takes effect when the extension begins",()=>{
  const g=ensureManagementState(newGame("PIT",260027,"en"));
  const t=team(g,g.user),p=player(g,t.id,"Evgeni Malkin");
  const before=protectionFor(g,p),w=agentProtection(g,p,t.id,3,g.year+1)!;
  assert.equal(w.kind,"M-NTC");
  const price=negotiationAsk(g,t,p);
  const sign=(v?:typeof w)=>signContract(g,t.id,p.id,3,price,false,undefined,undefined,v);
  assert.throws(()=>sign(),/list/);
  assert.throws(()=>sign({...w,teams:w.teams.slice(1)}),/list/);
  assert.throws(()=>sign({...w,teams:[...w.teams,t.id]}),/dates/);
  assert.equal(p.extension,undefined);
  sign(w);
  assert.deepEqual(protectionFor(g,p),before);
  const loaded=validateSave(JSON.parse(JSON.stringify(g)));
  loaded.year++;
  expireContracts(loaded);
  const signed=player(loaded,t.id,p.name);
  assert.deepEqual(signed.tradeProtection,w);
  assert.ok(blockedTrade(loaded,signed,w.teams[0]));
  assert.equal(blockedTrade(loaded,signed,loaded.teams.find(c=>c.id!==t.id&&!w.teams.includes(c.id))!.id),"");
  signed.tradeProtection!.teams.push("XYZ");
  assert.throws(()=>validateTradeProtection(loaded),/Invalid/);
});

test("high-rated veterans require full protection from GM and AI, juniors cannot start early",()=>{
  const g=ensureManagementState(newGame("TOR",260027,"en"));
  const star=player(g,"EDM","Connor McDavid");
  const terms=agentProtection(g,star,g.user,4,2026)!;
  assert.equal(terms.kind,"NTC");
  assert.throws(()=>agreeProtection(g,star,g.user,4,2026,{...terms,kind:"M-NTC",teams:["MTL"]}),/full/);
  assert.deepEqual(agreeProtection(g,star,"EDM",4,2026),terms);
  const junior={...star,age:19,birthDate:"2007-02-01",externalId:undefined,history:[]};
  assert.equal(protectionYear(g,junior,2026),2033);
  assert.equal(agentProtection(g,junior,g.user,3,2026),undefined);
  assert.throws(()=>agreeProtection(g,junior,g.user,3,2026,terms),/dates/);
});

test("deadline AI respects both vetoes in offers and all completed packages",()=>{
  let moves=0,bids=0;
  for(const seed of [76,108,236]){
    const g=ensureManagementState(newGame("CAR",seed,"en"));
    g.calendar!.date=tradeDeadlineDate(g.year);
    const original=new Map(g.teams.flatMap(c=>[...c.players,...c.farm??[]].map(p=>[p.id,{p,owner:c.id}] as const)));
    advanceDeadline(g,true);
    for(const c of g.teams)for(const p of [...c.players,...c.farm??[]]){
      const old=original.get(p.id);
      if(!old||old.owner===c.id)continue;
      moves++;
      assert.equal(blockedTrade(g,old.p,c.id),"",p.name);
    }
    for(const bid of g.deadlineMarket!.offers){
      bids++;
      assert.equal(blockedTrade(g,original.get(bid.give)!.p,bid.team),"");
      if(bid.take)assert.equal(blockedTrade(g,original.get(bid.take)!.p,g.user),"");
    }
  }
  assert.ok(moves>0&&bids>0);
});

test("an NHL club hiring a veteran abroad is held to his protection at registration",()=>{
  const g=ensureManagementState(newGame("TOR",260027,"en"));
  g.rules.cap=135;
  const c=foreignClubList(g,"LAU").find(x=>x.player.age>=28)!;
  c.player.ovr=93;c.player.formAdjustment=0;
  c.desiredSalary=12;c.desiredYears=2;c.transferStatus="free";
  c.contactedBy=g.user;c.scouted=100;c.agentLeverage=5;c.competingOffers=0;c.adaptationRisk=0;
  g.internationalMarket=[c];
  const terms={salary:g.rules.cap*.2,years:2,role:"top-six" as const,developmentPlan:true,transferFee:0,signingBonus:.1};
  assert.throws(()=>submitInternationalOffer(g,c.player.id,terms),/full no-trade/);
  const tradeProtection=agentProtection(g,c.player,g.user,2,g.year)!;
  const offer=submitInternationalOffer(g,c.player.id,{...terms,tradeProtection});
  g.round=offer.decisionRound;
  resolveInternationalOffers(g);
  assert.equal(offer.status,"accepted",offer.message);
  assert.equal(c.player.tradeProtection?.kind,"NTC");
  assert.ok(blockedTrade(g,c.player,"BOS"));
});
