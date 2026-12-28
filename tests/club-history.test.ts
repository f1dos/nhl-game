import {playerDiscussion, concludeConversation} from "../src/engine/conversations";
import {interviewSlot, buildPressConference, completeInterview, answerPressQuestion} from "../src/engine/press";
import {validateSave} from "../src/engine/saves";
import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {clubArchive} from "../src/engine/clubArchive";
import {clubSeasons} from "../src/engine/honours";
import {lastRun} from "../src/engine/lastRun";
import {worldMarks} from "../src/engine/worldMarks";
import {personalRoute,reporterRoute,roundTable,validDiscussion} from "../src/engine/interviews/branching";
import {lastSeason} from "../src/engine/interviews/lastSeason";
import {loadLocalizer} from "../src/i18n/catalog";
import {LOCALES} from "../src/i18n/locales";
import {archiveLabels} from "../src/ui/bannerWords";
import type {Game, Team} from "../src/engine/types";
import catalog from "../src/data/world-2026-27.json";
import crests from "../src/assets/scoreboard-crests.json";

test("Every club has a current entry, a mark and either verified results or an explicit gap",async()=>{
  const missing:string[]=[];
  const teams=[...catalog.map(c=>[c.id,c.league]),...Object.keys(crests).map(id=>[id,"NHL"])];
  assert.equal(new Set(teams.map(([code])=>code)).size,337);
  for(const [code,league] of teams){
    const euro=league!=="NHL";
    assert.ok(euro?worldMarks[code]:crests[code as keyof typeof crests]);
    const t={id:code,record:{gp:0,w:0,l:0,otl:0,pts:0}} as Team;
    const g={teams:[t],year:2026,history:[],competition:euro?league:undefined} as unknown as Game;
    const rows=clubSeasons(g,t,await clubArchive(code,euro));
    if(rows.length===1)missing.push(code);
    assert.equal(rows[0].source,"current");
    assert.ok(rows.every((r,i)=>i===0||rows[i-1].year>r.year),code);
    if(code==="TOR")assert.equal(rows.filter(r=>r.won).length,13);
    if(!euro)continue;
    for(const r of rows.slice(1)){
      assert.ok(r.record!.gp>0&&r.record!.rank>0,code);
      for(const s of r.run){
        assert.notEqual(s.opponent,code);
        assert.notEqual(s.wins,s.losses);
        const reverse=(await clubArchive(s.opponent,true)).find(a=>a.y===r.year&&a.league===r.division);
        if(reverse) assert.ok(reverse.series?.some(a=>a[0]===s.round&&a[4]===code&&a[2]===s.losses&&a[3]===s.wins),code+"/"+s.opponent+"/"+r.year);
      }
    }
  }
  assert.deepEqual(missing.sort(),["KHA","KLG","MHC","TT2"]);
});

test("Dynamo has an actual vector, a complete post-1950 run and no reserve titles",async()=>{
  const logo=decodeURIComponent(worldMarks.PAR);
  assert.match(logo,/<path\b/);assert.doesNotMatch(logo,/<image|data:image\/png/);
  const g=ensureManagementState(newGame("PAR",2004,"en"));
  const t=g.teams.find(t=>t.id==="PAR")!;
  const rows=clubSeasons(g,t,await clubArchive(t.id,true));
  assert.equal(rows.length,77);
  assert.deepEqual(rows.filter(e=>e.won).map(e=>e.year),[2025,2011,2009,2004,1988,1986,1972]);
  assert.deepEqual(rows[1].series,{opponent:"TRI",score:[4,2]});
  assert.deepEqual(rows[2].series,{opponent:"KOM",score:[3,4]});
  assert.equal(rows[2].won,false);
  assert.equal((await clubArchive("MHK",true)).some(x=>x.y===2004),false);
  assert.equal((await clubArchive("CEB",true)).find(x=>x.y===2004)?.league,"MAXA");
});

test("Defending teams face questions about the last final until the career takes over",()=>{
  const g=ensureManagementState(newGame("PAR",2004,"en"));
  const p=g.teams.find(t=>t.id==="PAR")!.players.find(p=>p.pos!=="G"&&!p.injury&&!p.tradeRequest)!;
  assert.equal(lastRun(g,"TRI"),"finalist");
  const press=reporterRoute(g,"pre-match","2026-10-07","r");
  const path=personalRoute(g,p,"role");
  assert.equal(path.context,"champion");
  assert.ok("context" in press&&press.context==="champion");
  assert.equal(roundTable("press",press,[1]).lines[2],lastSeason.press.champion[0]);
  assert.equal(roundTable("locker",path,[2]).lines[2],lastSeason.locker.champion[0]);
  assert.equal(validDiscussion({...path,choices:[2,1,1]}),true);
  g.year++;
  assert.equal(lastRun(g,"PAR"),undefined);
  g.history=[{year:2026,champion:"TRI",points:66,league:"ELH",final:[4,"TRI",4,1,"PAR"]}];
  assert.equal(lastRun(g,"PAR"),"finalist");
  assert.equal(lastRun(g,"TRI"),"champion");
  assert.equal(personalRoute(g,p,"role").context,"finalist");
  assert.equal(roundTable("locker",path,[2]).lines[2],lastSeason.locker.champion[0]);
});

test("Every new media and player line resolves in all career languages",async()=>{
  for(const locale of LOCALES){
    assert.ok(archiveLabels[locale].every(s=>s.trim()));
    const translate=await loadLocalizer(locale);
    for(const room of Object.values(lastSeason))for(const group of Object.values(room)){
      assert.equal(group.length,4);
      const lines=group.map(s=>locale==="ru"?s.ru:translate(s.en));
      assert.equal(new Set(lines).size,4);
      if(locale!=="en")assert.ok(lines.every((l,i)=>l&&l!==group[i].en),locale);
    }
  }
});

test("After a save and reload the final is remembered without repeating the same prompt",()=>{
  for(const id of ["PAR","TRI","CAR","VGK"]){
    const g=ensureManagementState(newGame(id,49175,"en"));
    const p=g.teams.find(t=>t.id===id)!.players.find(t=>t.pos!=="G"&&!t.injury&&!t.tradeRequest)!;
    const context=lastRun(g,id)!;
    const talk=playerDiscussion(g,p.id,"role",[0,0,1]);
    assert.equal(talk.turns[2].text.en,lastSeason.locker[context][0].en);
    concludeConversation(g,talk);
    const date=g.calendar!.date;
    let c=buildPressConference(g,"pre-match",date);
    for(const _ of c.questions){
      c=buildPressConference(g,c.type,date);
      const q=c.questions.find(q=>!g.pressHistory?.some(h=>h.questionId===q.id));
      if(q)answerPressQuestion(g,c,q.id,q.answers[0].id);
    }
    c=buildPressConference(g,c.type,date);
    const path=interviewSlot(g,c)!.path;
    assert.equal(roundTable("press",path,[2]).lines[2].en,lastSeason.press[context][0].en);
    assert.ok(completeInterview(g,c,[2,0,2]));
    const saved=validateSave(JSON.parse(JSON.stringify(g)));
    const who=saved.teams.find(t=>t.id===id)!.players.find(t=>t.id===p.id)!;
    assert.equal(who.conversationHistory?.[0].discussion?.context,context);
    assert.equal(saved.pressHistory?.[0].discussion?.context,context);
    assert.ok(!personalRoute(saved,who,"future").context);
    assert.ok(!("context" in reporterRoute(saved,"pre-match",date,"r")));
  }
});
