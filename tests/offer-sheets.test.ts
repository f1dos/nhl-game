import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {validateSave} from "../src/engine/saves";
import {autoCompleteDraft} from "../src/engine/draft";
import {nextSeason} from "../src/engine/season";
import {canRenew} from "../src/engine/contracts";
import {blockedTrade} from "../src/engine/tradeProtection";
import {pledgedDraftPick} from "../src/engine/pledgedDraftPick";
import {answerSheet,compensation,groupTwo,liveBid,nextMarketDay,qualifyingOffer,sheetQuote,submitSheet} from "../src/engine/offerSheets";

function setup(){
  const g=ensureManagementState(newGame("SJS",58,"en"));
  g.phase="offseason";g.rules.cap=160;
  const t=g.teams.find(t=>t.id===g.user)!;
  const p=t.players.find(p=>p.age<=23&&!p.injury)!;
  Object.assign(p,{contractSource:"generated",contractType:"NHL",salary:1.6,years:1,contractStatus:"RFA",contractExpiryYear:2027,
    age:23,birthDate:"2003-04-04",firstProYear:2024,externalId:undefined,history:[],ovr:68});
  p.stats.gp=70;
  for(const year of [2024,2025])p.history.push({year,ovr:66,stats:{...p.stats}});
  p.firstProYear=2025;
  assert.equal(groupTwo(g,p),false);
  p.externalId=undefined;p.age=25;p.birthDate="2001-04-04";p.firstProYear=2025;
  p.history=[];p.contractSource="generated";
  // A 24-year-old at first signing needs one qualifying season.
  assert.ok(groupTwo(g,p));
  autoCompleteDraft(g);
  assert.ok(g.summerMarket?.qualified.includes(p.id));
  const buyer=g.teams.find(team=>team!==t&&!sheetQuote(g,t,p,13,4,team.id).issue)!;
  assert.ok(buyer);
  return {g,t,p,buyer};
}
test("compensation includes the exact boundaries and six years divide by five",()=>{
  assert.deepEqual(compensation(1.575969,1).rounds,[]);
  assert.deepEqual(compensation(1.575970,2).rounds,[3]);
  assert.deepEqual(compensation(4.775666,1).rounds,[2]);
  assert.deepEqual(compensation(9.551333,1).rounds,[1,1,2,3]);
  assert.deepEqual(compensation(10,6),{rounds:[1,1,1,1],value:12});
});
test("an offer sheet locks original picks until matched and survives serialization",()=>{
  const {g,t,p,buyer}=setup();
  assert.equal(qualifyingOffer(g,p),1.68);
  assert.throws(()=>submitSheet(g,p.id,13,4,buyer.id,9));
  const s=submitSheet(g,p.id,13,4,buyer.id,2.4);
  assert.equal(s.picks.length,4);assert.ok(s.picks.every(id=>pledgedDraftPick(g,id)));
  assert.equal(canRenew(p,g),false);
  const h=validateSave(JSON.parse(JSON.stringify(g)));
  assert.equal(liveBid(h,p.id)?.picks.length,4);
  assert.equal(liveBid(h,p.id)?.bonus,2.4);
  answerSheet(g,p.id,true);
  assert.equal(s.result,"matched");
  assert.equal(p.extension!.salary,13);
  assert.equal(p.extension!.contractExtras?.bonus,2.4);
  assert.equal(p.matchedThrough,"2028-06-30");
  assert.ok(blockedTrade(g,p,buyer.id,"2027-10-25"));
  assert.equal(blockedTrade(g,p,buyer.id,"2028-07-02"),"");
  assert.ok(t.players.includes(p));
  assert.ok(s.picks.every(id=>g.draftAssets!.find(x=>x.id===id)!.currentTeam===buyer.id));
});
test("no response by day seven transfers the rights and compensation once, including future firsts",()=>{
  const {g,t,p,buyer}=setup();
  const s=submitSheet(g,p.id,13,4,buyer.id);
  for(let i=0;i<6;i++)nextMarketDay(g);
  assert.ok(t.players.includes(p));
  nextMarketDay(g);nextMarketDay(g);
  assert.equal(s.result,"released");
  assert.ok(!t.players.includes(p)&&buyer.players.includes(p));
  assert.throws(()=>answerSheet(g,p.id,true));
  assert.ok(s.picks.every(id=>g.draftAssets!.find(x=>x.id===id)!.currentTeam===t.id));
  nextSeason(g);
  assert.equal(g.summerMarket,undefined);
  assert.ok(g.teams.find(q=>q.id===buyer.id)?.players.some(q=>q.id===p.id&&q.years===4&&q.salary===13));
  assert.equal(g.draftAssets!.filter(a=>s.picks.includes(a.id)&&a.currentTeam===t.id).length,4);
});
test("a purchased first-rounder cannot substitute for the bidder's own pick",()=>{
  const {g,t,p,buyer}=setup();
  for(const pick of g.draftAssets!)if(pick.round===1&&pick.year>=g.year+2)
    pick.currentTeam=pick.originalTeam===buyer.id?t.id:buyer.id;
  assert.match(sheetQuote(g,t,p,6,2,buyer.id).issue,/original picks/);
});
