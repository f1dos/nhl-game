import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame, teamOverall } from "../src/engine/database";
import { calibrateLeague, overall, setPlayerOverall } from "../src/engine/ratings";
import { worldClubs, playingLeague, openingClubOverall } from "../src/engine/worldDatabase";
import { leagueIds, leagues, leagueFirstRound, leagueNextRound, registerSeriesResult, seriesFormat, qualification } from "../src/engine/worldRules";
import { ensureManagementState, selectFranchiseStrategy } from "../src/engine/management";
import { askingSalary, salaryTotal } from "../src/engine/contracts";
import { firstHome } from "../src/engine/worldRules";
import { validateSave } from "../src/engine/saves";
import { advance, standings } from "../src/engine/season";
import { homeRink } from "../src/ui/homeRinks";
import { localMarks } from "../src/engine/worldMarks";
import { portraitUrl } from "../src/ui/portrait";
import type { Result } from "../src/engine/types";


import { foreignClubList, approachForeignClub } from "../src/engine/worldDatabase";
import { contactInternationalPlayer, evaluateInternationalOffer, internationalPoints, scoutInternationalPlayer, submitInternationalOffer, resolveInternationalOffers } from "../src/engine/international";
import { refreshInternationalMarket } from "../src/engine/database";
import { RNG } from "../src/engine/random";

test("the 153 international clubs are disjoint from the NHL and every roster has a complete starting side",()=>{
  const nhl=newGame("TOR",123,"en");
  assert.equal(nhl.teams.length,32);
  assert.equal(nhl.competition,undefined);
  assert.equal(worldClubs.length,153);
  assert.equal(new Set([...nhl.teams,...worldClubs].map(t=>t.id)).size,185);
  for(const c of worldClubs){
    assert.ok(c.capacity>0 && c.arena && c.logo.startsWith("https://") && c.source,c.id);
    assert.ok(localMarks[c.id].startsWith("data:image/"));
    assert.equal(homeRink(c.id).name,c.arena);
    assert.ok(c.players.filter(p=>p[1]==="G").length>=2,c.id);
    assert.ok(c.players.filter(p=>p[1]==="D").length>=6,c.id);
    assert.ok(c.players.filter(p=>p[1]!=="D"&&p[1]!=="G").length>=12,c.id);
  }
});
for(const id of leagueIds) test(id+" opens, has a balanced calendar, valid saves and a unique playoff champion",()=>{
  const clubs=worldClubs.filter(c=>c.league===id);
  const g=newGame(clubs.at(-1)!.id,148012,"en");
  ensureManagementState(g);
  assert.equal(g.competition,id);
  const l=leagues[id];
  assert.equal(g.teams.length,l.clubs);
  assert.equal(g.schedule.length,l.games*l.clubs/2);
  assert.equal(g.draftAssets!.length,0);
  assert.equal(g.draft,undefined);
  assert.ok(g.internationalMarket!.every(x=>x.league!==playingLeague(id)));
  for(const team of g.teams){
    const games=g.schedule.filter(f=>f.home===team.id||f.away===team.id);
    assert.equal(new Set(games.map(f=>f.round)).size,l.games);
    assert.equal(games.length,l.games);
    assert.equal(games.filter(f=>f.home===team.id).length,l.games/2);
    assert.ok(games.every(f=>f.home!==f.away));
    assert.equal(new Set(games.map(f=>f.home===team.id?f.away:f.home)).size,l.clubs-1);
    assert.ok(salaryTotal(team)<=g.rules.cap+1e-8);
    assert.equal(team.strengthRating,teamOverall(team));
    const players=[...team.players,...team.farm!];
    assert.equal(players.length,clubs.find(t=>t.id===team.id)!.players.length);
    assert.equal(new Set(players.map(p=>p.number)).size,players.length);
    for(const p of players){
      assert.ok(p.age>=15&&p.age<55,p.name);
      assert.ok(portraitUrl(p));
      assert.equal(p.league,playingLeague(id));
    }
  }
  selectFranchiseStrategy(g,"draft-lottery");
  assert.ok(!g.franchiseObjectives?.some(o=>o.metric==="premium-draft-picks"));
  advance(g);
  assert.equal(g.teams.reduce((n,t)=>n+t.record.pts,0),
    g.schedule.filter(f=>!f.round).length*l.points + (l.points===2?g.teams.reduce((n,t)=>n+t.record.otl,0):0));
  const resumed=validateSave(JSON.parse(JSON.stringify(g)));
  assert.equal(resumed.competition,id);
  resumed.schedule[0].away=resumed.schedule[0].home;
  assert.throws(()=>validateSave(resumed));
  const ranked=standings(g.teams);
  const entrants=ranked.filter(t=>qualification(t,ranked.filter(x=>x.conference===t.conference).indexOf(t)+1)!=="out");
  assert.equal(entrants.length,l.seeds);
  let round=leagueFirstRound(id,ranked);
  while(round){
    assert.ok(g.bracket.length<5);
    assert.equal(new Set(round.flatMap(s=>[s.a,s.b])).size,round.length*2);
    g.bracket.push(round);
    for(const s of round){
      assert.ok([s.a,s.b].every(k=>entrants.some(t=>t.id===k)));
      s.winner=s.a;
    }
    const next=leagueNextRound(id,ranked,g.bracket);
    if(!next)break;
    round=next;
  }
  assert.equal(g.bracket.length,id==="NL"?5:id==="EIHL"||id==="METAL"||id==="NED"?3:4);
  assert.equal(g.bracket.at(-1)!.length,1);
});
test("Eredivisie plays home and away, then keeps the bracket after a quarterfinal upset",()=>{
  const g=newGame("AMS",7788,"en");
  assert.equal(g.competition,"NED");
  for(const a of g.teams)for(const b of g.teams)if(a!==b)
    assert.equal(g.schedule.filter(s=>s.home===a.id&&s.away===b.id).length,1);
  const ranked=standings(g.teams);
  const qf=leagueFirstRound("NED",ranked);
  qf.forEach((s,i)=>s.winner=i===0?s.b:s.a);
  const sf=leagueNextRound("NED",ranked,[qf])!;
  assert.deepEqual(sf.map(s=>[s.a,s.b]),[[ranked[3].id,ranked[7].id],[ranked[1].id,ranked[2].id]]);
  assert.deepEqual([0,1,2].map(n=>seriesFormat("NED",n)),[2,3,3]);
});
test("Metal Ligaen gives each pair three home and three away games, then reseeds best-of-seven series",()=>{
  const g=newGame("ESB",458,"ru");
  ensureManagementState(g);
  assert.equal(g.competition,"METAL");
  assert.equal(g.schedule.length,216);
  const own=g.teams.find(t=>t.id===g.user)!;
  assert.equal(own.players.length+(own.farm?.length??0),23);
  assert.equal(homeRink(own.id).name,"Granly Hockey Arena");
  assert.equal(g.teams.filter(t=>g.europe!.chl.field.includes(t.id)).length,1);
  assert.equal(g.teams.filter(t=>g.europe!.ihl.field.includes(t.id)).length,8);
  for(const a of g.teams)for(const b of g.teams)if(a!==b)
    assert.equal(g.schedule.filter(f=>f.home===a.id&&f.away===b.id).length,3);
  const ranked=standings(g.teams);
  const qf=leagueFirstRound("METAL",ranked);
  assert.deepEqual(qf.map(s=>[s.a,s.b]),[0,1,2,3].map(i=>[ranked[i].id,ranked[7-i].id]));
  qf.forEach((s,i)=>s.winner=i===0?s.b:s.a);
  const sf=leagueNextRound("METAL",ranked,[qf])!;
  assert.deepEqual(sf.map(s=>[s.a,s.b]),[[ranked[1].id,ranked[7].id],[ranked[2].id,ranked[3].id]]);
  for(let i=0;i<3;i++)assert.equal(seriesFormat("METAL",i),4);
});
test("EIHL quarterfinals use the two-leg aggregate and a separate decider only for tied goals",()=>{
  const g=newGame("BEL",113,"en");
  const series=leagueFirstRound("EIHL",standings(g.teams));
  g.bracket=[series];
  for(const [i,s] of series.entries()){
    assert.equal(firstHome(g,s),false);
    s.games.push({home:s.b,away:s.a,goals:[4,0]} as Result);
    s.wins[1]++;
    registerSeriesResult(g,s,s.b,()=>.1);
    assert.equal(s.winner,undefined);
    assert.equal(firstHome(g,s),true);
    s.games.push({home:s.a,away:s.b,goals:[i?4:2,0]} as Result);
    s.wins[0]++;
    registerSeriesResult(g,s,s.a,()=>.1);
    assert.equal(s.winner,i?s.a:s.b);
    assert.equal(s.tiebreak,i?s.a:undefined);
  }
  assert.equal(seriesFormat("EIHL",1),1);
});
test("European scouting does not need an NHL draft and a foreign signing cannot appear twice",()=>{
  const g=newGame("SPM",27,"en");
  ensureManagementState(g);
  assert.equal(g.draft,undefined);
  assert.deepEqual(foreignClubList(g,"AKB"),[]);
  const target=foreignClubList(g,"EBB").find(c=>c.transferStatus==="release-required"&&!g.internationalMarket!.some(x=>x.player.id===c.player.id))!;
  const pid=target.player.id;
  approachForeignClub(g,"EBB",pid);
  approachForeignClub(g,"EBB",pid);
  assert.equal(g.internationalMarket!.filter(x=>x.player.id===pid).length,1);
  assert.throws(()=>contactInternationalPlayer(g,pid));
  for(let i=0;i<3;i++)scoutInternationalPlayer(g,pid);
  assert.equal(internationalPoints(g),0);
  assert.throws(()=>scoutInternationalPlayer(g,pid));
  contactInternationalPlayer(g,pid);
  const own=g.teams.find(t=>t.id===g.user)!;
  const terms={salary:target.desiredSalary*1.35,years:target.desiredYears,signingBonus:.8,role:"top-six" as const,developmentPlan:true,transferFee:0};
  const fee=evaluateInternationalOffer(g,pid,terms).requiredFee;
  assert.throws(()=>submitInternationalOffer(g,pid,terms));
  const offer=submitInternationalOffer(g,pid,{...terms,transferFee:fee});
  assert.equal(offer.status,"pending");
  validateSave(structuredClone(g));
  g.round=2;
  resolveInternationalOffers(g);
  assert.equal(offer.status,"accepted",JSON.stringify(offer));
  assert.equal(own.players.find(p=>p.id===pid)?.league,"KHL");
  assert.ok(!foreignClubList(g,"EBB").some(p=>p.player.id===pid));
  assert.throws(()=>approachForeignClub(g,"EBB",pid));
  validateSave(structuredClone(g));
});

test("an overseas offer survives rollover and checks available funds again before acceptance",()=>{
  const g=newGame("ZSC",702,"en");
  ensureManagementState(g);
  const entry=g.internationalMarket![0];
  const pid=entry.player.id;
  scoutInternationalPlayer(g,pid);
  contactInternationalPlayer(g,pid);
  submitInternationalOffer(g,pid,{salary:2,years:1,signingBonus:.25,role:"top-six",developmentPlan:true,transferFee:0});
  g.year++;refreshInternationalMarket(g,new RNG(1000));
  assert.equal(g.internationalMarket!.filter(x=>x.player.id===pid).length,1);
  assert.equal(g.internationalOffers![0].status,"pending");
  g.round=2;
  g.rules.cap=1;
  resolveInternationalOffers(g);
  assert.equal(g.internationalOffers![0].status,"rejected");
  assert.equal(g.teams.flatMap(t=>t.players).some(p=>p.id===pid),false);
});
test("opening club and transfer ratings follow league strength with a 76 European club ceiling",()=>{
  const nhl=newGame("TOR",234,"en");
  ensureManagementState(nhl);
  const mean=(values:number[])=>values.reduce((s,n)=>s+n,0)/values.length;
  assert.ok(nhl.teams.some(t=>teamOverall(t)>76));
  const targets={KHL:70,SHL:73,NL:72,LIIGA:71,ELH:70,DEL:69,ICE:67,SVK:66,EIHL:65,METAL:64,NED:62};
  const all:number[]=[];
  for(const id of leagueIds){
    const first=worldClubs.find(c=>c.league===id)!;
    const g=newGame(first.id,234,"en");
    ensureManagementState(g);
    const current=g.teams.flatMap(t=>t.players);
    const ratings=g.teams.map(teamOverall);
    all.push(...ratings);
    assert.equal(mean(current.map(p=>p.ovr)),targets[id]-8,id);
    assert.equal(mean(ratings),targets[id],id);
    assert.ok(new Set(ratings).size>=4,id);
    const generated=nhl.internationalMarket!.filter(x=>x.league===playingLeague(id));
    if(generated.length)assert.equal(mean(generated.map(x=>x.player.ovr)),targets[id]-8,id);
    for(const t of g.teams){
      assert.equal(t.strengthRating,Math.round(mean(t.players.map(p=>p.ovr)))+8,t.id);
      assert.equal(openingClubOverall(t.id),teamOverall(t),t.id);
    }
    const roster=g.teams.find(t=>t.id===first.id)!;
    const abroad=foreignClubList(nhl,first.id);
    assert.ok(abroad.length>0,first.id);
    for(const {player} of abroad){
      const domestic=[...roster.players,...(roster.farm??[])].find(p=>p.id===player.id)!;
      assert.equal(player.ovr,domestic.ovr,player.name);
      assert.equal(player.potential,domestic.potential,player.name);
    }
  }
  assert.equal(all.length,153);
  assert.equal(Math.max(...all),76);
});

test("the league adjustment preserves individual rounding ties and the full two points at the top",()=>{
  for(const id of ["CSK","LOK"])assert.equal(openingClubOverall(id),73);
  for(const id of ["BIF","FBK","MIF"])assert.equal(openingClubOverall(id),76);
  // Tied fractional remainders used to make these players move by one or three.
  for(const [club,player,expected] of [
    ["BAR","world-KHL-BAR-1",67],["BAR","world-KHL-BAR-8",63],
    ["RBK","world-SHL-RBK-22",64],["FIS","world-DEL-FIS-27",66],["CEB","world-ELH-CEB-13",68],
  ] as const){
    const t=newGame(club,234).teams.find(t=>t.id===club)!;
    const p=[...t.players,...t.farm!].find(p=>p.id===player)!;
    assert.equal(p.ovr,expected,p.name);
    assert.equal(overall(p.pos,p.attributes,p.archetype),expected,p.name);
  }
});

test("v2 careers shift the roster, reserves and foreign listings once without creating season gains",()=>{
  for(const club of ["RBK","BAR","TOR"]){
    const g=newGame(club,234,"en");
    ensureManagementState(g);
    const delta=club==="TOR"?0:club==="BAR"?-2:2;
    delete g.worldRatingsRevision;
    if(g.competition)g.dataSource!.ratingModel="World 2026/27 v2";
    const team=g.teams.find(t=>t.id===club)!;
    const roster=[...team.players,...team.farm!];
    const player=roster[0];
    setPlayerOverall(player,player.ovr+1);
    player.potential=Math.max(player.ovr,player.potential);
    const growth=player.ovr-player.seasonOpeningOverall!;
    const expected=new Map(roster.map(p=>[p.id,p.ovr+delta]));
    const targets=g.internationalMarket!.map(entry=>entry.player.ovr+(entry.league==="KHL"?-2:2));
    const load=(game:typeof g)=>validateSave(JSON.parse(JSON.stringify(game)));
    const once=load(g);
    for(const save of [once,load(once)]){
      const updated=save.teams.find(t=>t.id===club)!;
      for(const p of [...updated.players,...updated.farm!])assert.equal(p.ovr,expected.get(p.id),p.name);
      const current=updated.players.find(p=>p.id===player.id)!;
      assert.equal(current.ovr-current.seasonOpeningOverall!,growth);
      assert.equal(current.salary,player.salary);
      assert.deepEqual(save.internationalMarket!.map(entry=>entry.player.ovr),targets);
    }
  }
});

test("domestic salaries reflect relative strength in the destination league and keep the NHL scale",()=>{
  const game=newGame("ESB",234,"en");
  const players=game.teams.flatMap(t=>t.players);
  const star=players.slice().sort((a,b)=>b.ovr-a.ovr)[0];
  assert.ok(players.filter(p=>p.salary>.8).length>players.length/4);
  assert.equal(star.salary,askingSalary(star,game));
  assert.ok(askingSalary(star,game)>askingSalary({...star,ovr:54},game));
  assert.equal(askingSalary({...star,ovr:60},newGame("TOR",234,"en")),.8);
});

test("old equal-strength careers and annual inflation use a single stable correction without erasing player gains",()=>{
  const game=newGame("ESB",301,"en");
  ensureManagementState(game);
  for(const team of game.teams){
    delete team.leagueRatingOffset;
    for(const p of team.players){p.ovr+=10;p.potential+=10;}
  }
  const load=()=>validateSave(JSON.parse(JSON.stringify(game)));
  const restored=load();
  const sum=(g:typeof game)=>g.teams.reduce((s,t)=>s+teamOverall(t),0);
  assert.equal(sum(restored),64*9);
  assert.equal(restored.teams[0].leagueRatingOffset,-10);
  assert.deepEqual(restored.teams.map(t=>t.players.map(p=>p.ovr)),game.teams.map(t=>t.players.map(p=>p.ovr)));
  const own=restored.teams.find(t=>t.id===restored.user)!;
  const before=teamOverall(own);
  for(const p of own.players){p.ovr+=5;p.potential+=5;}
  const resumed=validateSave(JSON.parse(JSON.stringify(restored)));
  assert.equal(teamOverall(resumed.teams.find(t=>t.id===own.id)!),before+5);
  assert.ok(resumed.teams.every(t=>t.leagueRatingOffset===-10));
  for(const t of game.teams)for(const p of t.players)p.ovr+=3;
  calibrateLeague(game.teams);
  assert.equal(sum(game),64*9);
  assert.ok(game.teams.every(t=>t.leagueRatingOffset===-13));
});

test("European team OVR stays capped with an elite roster and on reload, without clipping individual ratings",()=>{
  const g=newGame("ESB",234,"en");
  ensureManagementState(g);
  const own=g.teams.find(t=>t.id===g.user)!;
  for(const p of own.players)p.ovr=p.potential=83;
  own.strengthRating=91;
  assert.equal(teamOverall(own),76);
  const loaded=validateSave(JSON.parse(JSON.stringify(g))).teams.find(t=>t.id===g.user)!;
  assert.equal(loaded.strengthRating,76);
  assert.ok(loaded.players.every(p=>p.ovr===83));
  assert.equal(teamOverall({...loaded,competition:undefined}),91);
});
