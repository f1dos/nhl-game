import {expanded,developmentAge} from "../src/engine/expandedRules";
import {playoffPool,clubGames} from "../src/engine/worldRules";
import previous from "../src/data/europe-ovr-v3.json";
import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame, teamOverall } from "../src/engine/database";
import {evaluateField,relativeStrength} from "../src/engine/europeanStrength";
import { calibrateLeague, europeanClubCeiling, overall, setPlayerOverall } from "../src/engine/ratings";
import { worldClubs, playingLeague, openingClubOverall } from "../src/engine/worldDatabase";
import {placements} from "../src/data/club-deals";
import { isSecondDivision, secondDivisionIds, leagueIds, leagues, leagueFirstRound, leagueNextRound, registerSeriesResult, seriesFormat, qualification } from "../src/engine/worldRules";
import { ensureManagementState, selectFranchiseStrategy } from "../src/engine/management";
import { askingSalary, salaryTotal } from "../src/engine/contracts";
import { firstHome } from "../src/engine/worldRules";
import { validateSave } from "../src/engine/saves";
import { advance, standings, nextSeason } from "../src/engine/season";
import { homeRink } from "../src/ui/homeRinks";
import { localMarks, worldMarks } from "../src/engine/worldMarks";
import { portraitUrl } from "../src/ui/portrait";
import type { Result } from "../src/engine/types";


import { foreignClubList, approachForeignClub } from "../src/engine/worldDatabase";
import { contactInternationalPlayer, evaluateInternationalOffer, internationalPoints, scoutInternationalPlayer, submitInternationalOffer, resolveInternationalOffers } from "../src/engine/international";
import { refreshInternationalMarket } from "../src/engine/database";
import { RNG } from "../src/engine/random";

test("the 835 international clubs are disjoint from the NHL and every roster has a complete starting side",()=>{
  const nhl=newGame("TOR",123,"en");
  assert.equal(nhl.teams.length,32);
  assert.equal(nhl.competition,undefined);
  assert.equal(worldClubs.length,835);
  assert.equal(new Set([...nhl.teams,...worldClubs].map(t=>t.id )).size,867);
  for(const c of worldClubs){
    assert.ok(c.capacity>0 && c.arena && (c.logo.startsWith("https://") || ((isSecondDivision(c.league)||expanded(c.league)) && worldMarks[c.id]===localMarks[c.id])) && c.source,c.id);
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
  assert.equal(g.schedule.length,id==="NED2"?72:id==="OBER"?628:id==="HTV"?1120:id==="HET"?722:l.games*l.clubs/2);
  if(isSecondDivision(id)){
    assert.equal(g.europe,undefined);
    assert.ok(g.rivalries?.some(r=>g.schedule.some(f=>f.home===r.teamA&&f.away===r.teamB)),id);
    assert.ok(g.teams.every(c=>g.fans![c.id].supporters>0&&g.fans![c.id].supporters<500_000),id);
    const parent=leagues[id].parent;
    assert.ok(l.level<leagues[parent].level,id);
    if(!developmentAge(id))assert.ok(g.internationalMarket!.some(c=>c.league===playingLeague(parent)),id);
  }
  assert.equal(g.draftAssets!.length,0);
  assert.equal(g.draft,undefined);
  assert.ok(g.internationalMarket!.every(x=>x.league!==playingLeague(id)));
  for(const team of g.teams){
    const games=g.schedule.filter(f=>f.home===team.id||f.away===team.id);
    const count=clubGames(id,team);
    assert.equal(new Set(games.map(f=>f.round)).size,count);
    assert.equal(games.length,count);
    if(id==="POL2")assert.equal(games.filter(f=>f.home===team.id).length,
      ({NAP:14,OPO:14,GAS:12,SIK:10,STG:10} as Record<string,number>)[team.id]);
    else assert.ok(Math.abs(games.filter(f=>f.home===team.id).length*2-count)<=1,team.id);
    assert.ok(games.every(f=>f.home!==f.away));
    assert.equal(new Set(games.map(f=>f.home===team.id?f.away:f.home)).size,id==="OBER"||id==="HTV"&&team.division!=="Östra"?count/4:id==="HTV"||id==="NED2"||id==="HET"||id==='HUN2'||id==='NCAA'?count/2:l.clubs-1);
    assert.ok(salaryTotal(team)<=g.rules.cap+1e-8);
    assert.equal(team.strengthRating,teamOverall(team));
    const players=[...team.players,...team.farm!];
    const loanedOut=placements.filter(([pid])=>pid.startsWith("world-"+id+"-"+team.id+"-"));
    assert.equal(players.length+loanedOut.length,clubs.find(t=>t.id===team.id)!.players.length);
    assert.ok(loanedOut.every(([pid])=>!players.some(p=>p.id===pid)));
    assert.equal(new Set(players.map(p=>p.number)).size,players.length);
    for(const p of players){
      // Verified birth years in this amateur division include players over 60.
      const senior=id==="NED2"&&p.birthYear!==undefined&&p.age===2026-p.birthYear&&p.age<=65;
      assert.ok(p.age>=15&&(p.age<55||senior||p.name==="Robert Nordberg"&&p.age===56),p.name);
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
  const entrants=ranked.filter(t=>qualification(t,playoffPool(t,ranked).indexOf(t)+1)!=="out");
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
  assert.equal(g.bracket.length,["HET","OBER","AHL","NL"].includes(id)?5:["NED2","MESTIS","NOR2","POL2"].includes(id)?2:l.seeds<=8?3:4);
  assert.equal(g.bracket.at(-1)!.length,1);
});
test("Dutch regional pools finish independently and cross over before the title game",()=>{
  const g=newGame("TT2",8431,"en");
  ensureManagementState(g);
  assert.equal(g.competition,"NED2");
  const pool=(id:string)=>g.teams.find(t=>t.id===id)!.division;
  assert.ok(g.schedule.every(f=>pool(f.home)===pool(f.away)));
  const broken=structuredClone(g);
  broken.teams[0].division="other";
  assert.throws(()=>validateSave(broken));
  selectFranchiseStrategy(g,"wild-card-hunt");
  for(let n=0;n<20&&g.phase==="regular";n++)advance(g);
  const [north,south]=["Noord","Zuid"].map(k=>standings(g.teams.filter(t=>t.division===k)));
  assert.deepEqual(g.bracket[0].map(s=>[s.a,s.b]),[[north[0].id,south[1].id],[south[0].id,north[1].id]]);
  const resumed=validateSave(JSON.parse(JSON.stringify(g)));
  advance(resumed);
  advance(resumed);
  assert.equal(resumed.phase,"offseason");
  assert.ok(resumed.history.at(-1)?.champion);
  nextSeason(resumed);
  ensureManagementState(resumed);
  const year2=validateSave(structuredClone(resumed));
  assert.equal(year2.competition,"NED2");
  assert.equal(year2.year,2027);
  assert.equal(year2.user,"TT2");
  assert.equal(year2.europe,undefined);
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
  const entry=g.internationalMarket!.find(c=>c.transferStatus==="free")!;
  const pid=entry.player.id;
  scoutInternationalPlayer(g,pid);
  contactInternationalPlayer(g,pid);
  submitInternationalOffer(g,pid,{salary:.4,years:1,signingBonus:.1,role:"top-six",developmentPlan:true,transferFee:0});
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
  const bottom=Math.min(...nhl.teams.map(teamOverall));
  assert.equal(europeanClubCeiling(),bottom-1);
  // Two of the 14 SHL sides were already 76 and did not receive +1.
  const targets={KHL:71,SHL:74-4/14,LIIGA:72,ELH:1011/14,NL:73,DEL:70,ICE:67,SVK:67,EIHL:65,METAL:64,NED:58,VHL:67,HA:68,MESTIS:62,MAXA:65,SL:63,DEL2:64,ALPS:60,SHL2:59,NIHL:57,DIV1:55,NED2:52};
  const all:number[]=[];
  for(const id of Object.keys(targets) as (keyof typeof targets)[]){
    const first=worldClubs.find(c=>c.league===id)!;
    const g=newGame(first.id,234,"en");
    ensureManagementState(g);
    const current=g.teams.flatMap(t=>t.players);
    const ratings=g.teams.map(teamOverall);
    all.push(...ratings);
    assert.ok(ratings.every(value=>value<bottom),id);
    // In Sweden the parent club must dress replacements for outgoing loans.
    const target=id==="ELH"?899/14:targets[id]-8;
    if(id==="SHL")assert.ok(Math.abs(mean(current.map(p=>p.ovr))-target)<.02);
    else assert.equal(mean(current.map(p=>p.ovr)),target,id);
    assert.equal(mean(ratings),targets[id],id);
    assert.ok(new Set(ratings).size>=4,id);
    const generated=nhl.internationalMarket!.filter(x=>x.league===playingLeague(id));
    if(generated.length)assert.equal(mean(generated.map(x=>x.player.ovr)),leagues[id].level,id);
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
  assert.equal(all.length,305);
  assert.equal(Math.max(...all),bottom-1);
});

test("strong European clubs reach the ceiling and recalibrated players retain their real attribute OVR",()=>{
  for(const id of ["FBK","SAI","EVZ","ZSC"])assert.equal(openingClubOverall(id),76,id);
  for(const id of ["BIF","FHC"])assert.equal(openingClubOverall(id),75,id);
  for(const id of ["CSK","LOK"])assert.equal(openingClubOverall(id),74,id);
  assert.equal(openingClubOverall("MMG"),73);
  assert.ok(openingClubOverall("VSE")<openingClubOverall("VIT"));
  assert.ok(openingClubOverall("BIF")>openingClubOverall("MIF"));
  // Reference rows include the Czech skater regraded with club match data.
  for(const [club,player,expected] of [
    ["BAR","world-KHL-BAR-1",64],["BAR","world-KHL-BAR-8",61],
    ["RBK","world-SHL-RBK-22",66],["FIS","world-DEL-FIS-27",62],["CEB","world-ELH-CEB-13",63],
    ["FBK","world-SHL-FBK-6",69],["SAI","world-SHL-SAI-0",65],
  ] as const){
    const t=newGame(club,234).teams.find(t=>t.id===club)!;
    const p=[...t.players,...t.farm!].find(p=>p.id===player)!;
    assert.equal(p.ovr,expected,p.name);
    assert.equal(overall(p.pos,p.attributes,p.archetype),expected,p.name);
  }
});

for(const revision of [2,3])test("v"+revision+" careers regrade actual players and foreign listings once without creating season gains",()=>{
  const grades:Record<string,number[]>=previous;
  for(const club of revision===2?["BAR","RBK","TOR"]:["BAR","CEB","KHI","VSE","TOR"]){
    const g=newGame(club,234,"en");
    ensureManagementState(g);
    if(revision===2) {
      delete g.worldRatingsRevision;
      g.internationalMarket=g.internationalMarket!.filter(entry=>!secondDivisionIds.some(id=>playingLeague(id)===entry.league));
    }else g.worldRatingsRevision=3;
    if(g.competition)g.dataSource!.ratingModel="World 2026/27 v"+revision;
    const teams=[...g.teams,...(g.pyramid?.other??[])];
    const expected=new Map<string,number>();
    const prime=(p:typeof teams[number]["players"][number], league:string)=>{
      expected.set(p.id,p.ovr);
      if(expanded(league))return; // No previous grades exist for newly introduced leagues.
      const [,,key,index]=p.id.split("-");
      const legacy=revision===3?0:league==="KHL"?-2:2;
      const v3=grades[key]?.[Number(index)]??(p.ovr+(league==="DEL"?0:league==="KHL"?1:-1));
      setPlayerOverall(p,v3-legacy);
      p.trainingStartOverall=p.seasonOpeningOverall=p.ovr;
      p.potential=Math.max(p.ovr,p.potential);
    };
    for(const t of teams)for(const p of [...t.players,...t.farm!]){
      if(t.competition)prime(p,t.competition);
      else expected.set(p.id,p.ovr);
    }
    const player=g.teams.find(t=>t.id===club)!.players[0];
    setPlayerOverall(player,player.ovr+1);
    player.potential=Math.max(player.ovr,player.potential);
    expected.set(player.id,expected.get(player.id)!+1);
    for(const e of g.internationalMarket!)prime(e.player,e.league);
    const load=(game:typeof g)=>validateSave(JSON.parse(JSON.stringify(game)));
    const once=load(g);
    for(const save of [once,load(once)]){
      for(const t of [...save.teams,...(save.pyramid?.other??[])]){
        for(const p of [...t.players,...t.farm!])assert.equal(p.ovr,expected.get(p.id),p.name);
      }
      const current=save.teams.find(t=>t.id===club)!.players.find(p=>p.id===player.id)!;
      assert.equal(current.ovr-current.seasonOpeningOverall!,1);
      assert.equal(current.salary,player.salary);
      for(const e of save.internationalMarket!)assert.equal(e.player.ovr,expected.get(e.player.id),e.player.name);
    }
  }
});

test("v4 upgrades use the saved roster, respect the 76 exception and include the second tier once",()=>{
  for(const key of ["CSK","FBK","CEB","KHI"]){
    const game=newGame(key,234,"en");
    ensureManagementState(game);
    game.worldRatingsRevision=4;
    game.dataSource!.ratingModel="World 2026/27 v4";
    const teams=[...game.teams,...(game.pyramid?.other??[])];
    const expected=new Map<string,number>();
    for(const t of teams){
      // A KHL club is reduced even from 76. FHC is a newly developed
      // 76-rated team, so a migration cannot hardcode just FBK and SAI.
      if(t.id==="CSK")for(const p of t.players){
        setPlayerOverall(p,p.ovr+2);
        p.potential=Math.max(p.potential,p.ovr);
      }
      const step=(t.competition==="KHL"?-2:teamOverall(t)===76?0:1)-Number(["BIF","FHC"].includes(t.id));
      for(const p of [...t.players,...t.farm!,...(t.school?.players??[])])expected.set(p.id,p.ovr+step);
    }
    const load=(g:typeof game)=>validateSave(JSON.parse(JSON.stringify(g)));
    const once=load(game);
    for(const saved of [once,load(once)]){
      assert.equal(saved.worldRatingsRevision,6);
      for(const t of [...saved.teams,...(saved.pyramid?.other??[])]){
        for(const p of [...t.players,...t.farm!,...(t.school?.players??[])])assert.equal(p.ovr,expected.get(p.id),p.id);
        assert.equal(t.strengthRating,teamOverall(t));
      }
    }
  }
});

test("domestic salaries reflect relative strength in the destination league and keep the NHL scale",()=>{
  const game=newGame("ESB",234,"en");
  const players=game.teams.flatMap(t=>t.players);
  const star=players.slice().sort((a,b)=>b.ovr-a.ovr)[0];
  assert.ok(players.every(p=>p.salary>0&&p.salary<.3));
  assert.ok(askingSalary(star,game) >= .02 && askingSalary(star,game) <= .118);
  assert.ok(askingSalary(star,game)>askingSalary({...star,ovr:54},game));
  assert.equal(askingSalary({...star,ovr:60},newGame("TOR",234,"en")),.85);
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

test("Extraliga clubs reach their opening targets through their player attributes",()=>{
  const game=newGame("CEB",234,"en");
  const targets:Record<string,number>={"PAR":75,"TRI":75,"KVA":72,"KLA":73,"LIT":71,"VIT":69,"PLZ":74,"LIB":72,"MLB":70,"MHK":72,"KOM":72,"SPA":73,"CEB":73,"OLO":70};
  assert.equal(game.teams.length,Object.keys(targets).length);
  for(const t of game.teams){
    assert.equal(teamOverall(t),targets[t.id],t.id);
    assert.equal(openingClubOverall(t.id),targets[t.id],t.id);
    assert.equal(t.leagueRatingOffset??0,0,t.id);
    for(const p of [...t.players,...(t.farm??[])]){
      assert.equal(overall(p.pos,p.attributes,p.archetype),p.ovr,p.name);
      assert.equal(p.seasonOpeningOverall,p.ovr,p.name);
      assert.ok(p.potential>=p.ovr,p.name);
    }
  }
});

test("the European field distinguishes scoring pace, position and short samples",()=>{
  const row=(name:string,gp:number,pts:number)=>[name,"F",0,26,"","","","",0,0,gp,pts];
  const club={id:"X",sample:[30,120,90],players:[row("A",30,24),row("B",5,4),row("C",30,7)]};
  const field=evaluateField([club,{...club,id:"Y",sample:[30,90,120]}]);
  const grade=(index:number,pos:"D"|"LW")=>field.player(club,{index,pos,years:26},0);
  assert.ok(grade(0,"LW")>grade(1,"LW"));
  assert.ok(grade(1,"LW")>grade(2,"LW"));
  assert.ok(grade(0,"D")>grade(0,"LW"));
  const incomplete={...club,players:[row("Missing",30,0).slice(0,11),row("Zero",30,0),row("Scorer",30,22)]};
  const record=evaluateField([incomplete]);
  const rating=(index:number)=>record.player(incomplete,{index,pos:"LW",years:26},0);
  assert.ok(rating(0)>rating(1) && rating(0)<rating(2));
  const bench=[{ovr:0}];
  assert.ok(field.team(club,bench)>field.team({...club,sample:[5,20,15]},bench));
  const centred=relativeStrength([-2,0,9],3);
  assert.ok(Math.abs(centred.reduce((s,n)=>s+n,0))<1e-8);
  assert.ok(centred[0]<centred[1] && centred[1]<centred[2] && centred[2]<=3);
});
test("the roster attributes, season baselines and potential agree across every tier",()=>{
  for (const id of leagueIds) {
    const teams=newGame(worldClubs.find(c=>c.league===id)!.id,234,"en").teams;
    for(const t of teams){
      assert.equal(t.leagueRatingOffset??0,0,t.id);
      for(const player of [...t.players,...(t.farm??[])]){
        assert.equal(overall(player.pos,player.attributes,player.archetype),player.ovr,player.name);
        assert.equal(player.seasonOpeningOverall,player.ovr,player.name);
        assert.ok(player.potential>=player.ovr,player.name);
      }
    }
  }
});
