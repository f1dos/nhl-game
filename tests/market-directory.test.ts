import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { ensureManagementState } from "../src/engine/management";
import { marketRoster, marketClubs, northLeagues, addMarketTarget } from "../src/engine/marketDirectory";
import { internationalFee, internationalPoints, contactInternationalPlayer, resolveInternationalOffers, scoutInternationalPlayer, submitInternationalOffer } from "../src/engine/international";
import { validateSave } from "../src/engine/saves";
import { overall } from "../src/engine/ratings";

test("American directory can be browsed without duplicating live NHL rosters or bypassing the draft",()=>{
  const game=newGame("TOR",115,"en");
  ensureManagementState(game);
  const original=game.internationalMarket!.length;
  for(const league of northLeagues){
    const clubs=marketClubs(game,league);
    assert.ok(clubs.length>2,league);
    const entries=marketRoster(game,league);
    assert.ok(entries.length>40,league);
    assert.equal(new Set(entries.map(c=>c.player.id)).size,entries.length);
    assert.ok(entries.every(c=>c.league===league));
    if(league==="USHL"||league==="WHL"){
      for(const {player:p,transferStatus} of entries){
        if(p.age<20)assert.equal(transferStatus,"rights-restricted");
        assert.equal(overall(p.pos,p.attributes,p.archetype),p.ovr);
      }
    }else{
      const first=marketRoster(game,league,clubs[0].id)[0];
      assert.ok(first);
      assert.throws(()=>addMarketTarget(game,league,clubs[0].id,first.player.id));
    }
  }
  assert.equal(game.internationalMarket!.length,original);
  const leaf=game.teams.find(t=>t.id===game.user)!.players[0];
  leaf.ovr=78;
  assert.equal(marketRoster(game,"NHL","NHL-TOR").find(c=>c.player.id===leaf.id)!.player.ovr,78);
});

test("European career can sign an AHL player through scouting, agent, and a single pending offer",()=>{
  const game=newGame("SPM",219,"en");
  ensureManagementState(game);
  const market=marketRoster(game,"AHL");
  assert.ok(market.some(c=>c.transferStatus==="rights-restricted"));
  const c=market.find(c=>c.transferStatus==="release-required"&&c.competingOffers===0&&c.adaptationRisk<38)!;
  assert.ok(c);
  const id=c.player.id,club=marketClubs(game,"AHL").find(k=>k.name===c.club)!;
  for(let i=0;i<2;++i)addMarketTarget(game,"AHL",club.id,id);
  assert.equal(game.internationalMarket!.filter(x=>x.player.id===id).length,1);
  assert.throws(()=>contactInternationalPlayer(game,id));
  const points=internationalPoints(game);
  scoutInternationalPlayer(game,id);
  assert.equal(internationalPoints(game),points-4);
  const terms={role:"top-six" as const,developmentPlan:true,salary:c.desiredSalary*1.35,years:c.desiredYears,signingBonus:c.desiredSalary*.35,transferFee:internationalFee(c)};
  assert.throws(()=>submitInternationalOffer(game,id,terms));
  contactInternationalPlayer(game,id);
  assert.equal(submitInternationalOffer(game,id,terms).status,"pending");
  assert.throws(()=>submitInternationalOffer(game,id,terms));
  const g=validateSave(JSON.parse(JSON.stringify(game)));
  g.round+=3;
  resolveInternationalOffers(g);
  assert.equal(g.internationalOffers!.find(o=>o.playerId===id)?.status,"accepted");
  const own=g.teams.find(t=>t.id===g.user)!;
  assert.equal([...own.players,...own.farm!].find(p=>p.id===id)!.league,"KHL");
  assert.ok(!marketRoster(g,"AHL").some(x=>x.player.id===id));
  assert.throws(()=>addMarketTarget(g,"AHL",club.id,id));
  validateSave(structuredClone(g));
  assert.ok(marketRoster(newGame("SPM",220,"en"),"AHL",club.id).some(x=>x.player.id===id&&x.player.currentClub===c.club));
});
