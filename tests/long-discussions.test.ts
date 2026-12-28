import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newGame } from "../src/engine/database";
import { validateSave } from "../src/engine/saves";
import { ensureManagementState } from "../src/engine/management";
import { interviewSlot, buildPressConference, completeInterview, answerPressQuestion, skipMedia } from "../src/engine/press";
import { playerDiscussion, concludeConversation } from "../src/engine/conversations";
import { discussionTopics, personalRoute, reporterRoute, roundTable, type Room, type Decisions } from "../src/engine/interviews/branching";
import { playerReaction, pressReaction, ui } from "../src/engine/interviews/shared";
import { loadLocalizer } from "../src/i18n/catalog";
import { LOCALES } from "../src/i18n/locales";

const game=()=>ensureManagementState(newGame("TOR",44211,"ru"));
const copy=<T>(g:T):T=>JSON.parse(JSON.stringify(g));
const normalize=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();

for (const room of ["locker","press"] as Room[]) test(room+" has 110,592 distinct playable transcripts before names and reactions",async()=>{
  // Intern by rendered text (not by branch id). This catches duplicate lines
  // while keeping the memory footprint small enough for concurrent CI jobs.
  const table=new Map<string,number>(),words=new Set<string>(),all:string[][]=[];
  const id=(s:string)=>{
    const text=normalize(s);
    if(!text)throw Error("Empty line");
    if(!table.has(text))table.set(text,table.size);
    return table.get(text)!;
  };
  const ru=new Set<string>(),en=new Set<string>();
  for(let scene=0;scene<72;scene++)for(let probe=0;probe<8;probe++)for(let pivot=0;pivot<4;pivot++){
    const path={scene,probe,pivot};
    const walk=(chosen:number[])=>{
      const step=roundTable(room,path,chosen);
      if(step.options.length){
        assert.equal(step.options.length,[4,3,4][chosen.length]);
        for(let i=0;i<step.options.length;i++)walk([...chosen,i]);
      }else{
        assert.equal(step.lines.length,6);
        ru.add(step.lines.map(l=>id(l.ru)).join("/"));
        en.add(step.lines.map(l=>id(l.en)).join("/"));
        const originals=step.lines.map(l=>l.en);
        originals.forEach(l=>words.add(l)); all.push(originals);
      }
    };
    walk([]);
  }
  assert.equal(ru.size,110592);
  assert.equal(en.size,110592);
  for(const l of [...ui,...(room==="locker"?playerReaction:pressReaction)])words.add(l.en);
  for(const locale of LOCALES.filter(l=>l!=="en"&&l!=="ru")){
    const pack=JSON.parse(readFileSync(new URL("../src/i18n/packs/"+locale+".json",import.meta.url),"utf8"));
    const render=await loadLocalizer(locale);
    const values=new Map<string,number>();
    for(const word of words){
      assert.ok(pack[word]?.trim()&&pack[word]!==word,locale+" / "+word);
      const actual=render(word);
      assert.equal(actual,pack[word],locale+" / "+word);
      values.set(word,id(actual));
    }
    const distinct=new Set(all.map(thread=>thread.map(word=>values.get(word)).join("/")));
    assert.ok(distinct.size===110592,locale+" / "+distinct.size);
  }
});

test("live route selectors can reach every question and follow-up combination",()=>{
  const g=game(),team=g.teams.find(t=>t.id===g.user)!;
  const seen=[new Set<number>(),new Set<number>()];
  const add=(target:Set<number>,route:ReturnType<typeof personalRoute>)=>
    target.add(route.scene*32+route.probe*4+route.pivot);
  for(let seed=0;seed<180000&&seen.some(set=>set.size<2304);seed++){
    g.marketSeed=seed;
    g.round=seed%80;
    add(seen[0],personalRoute(g,team.players[seed%team.players.length],discussionTopics[seed%8]));
    add(seen[1],reporterRoute(g,"pre-match","2026-10-10","reporter"));
  }
  assert.deepEqual(seen.map(set=>set.size),[2304,2304]);
});

test("locker conversation reacts to choices, remembers the player and only pays once",()=>{
  const g=game(),p=g.teams.find(t=>t.id===g.user)!.players[0];
  const old=personalRoute(g,p,"role");
  const a=playerDiscussion(g,p.id,"role",[0,0,1]);
  const b=playerDiscussion(g,p.id,"role",[3,2,3]);
  assert.notEqual(a.turns[2].text.en,b.turns[2].text.en);
  assert.notEqual(a.turns[4].text.ru,b.turns[4].text.ru);
  assert.equal(p.conversationHistory?.length??0,0);
  concludeConversation(g,a);
  assert.throws(()=>concludeConversation(g,b));
  const loaded=validateSave(copy(g));
  const who=loaded.teams.find(t=>t.id===loaded.user)!.players.find(t=>t.id===p.id)!;
  const h=who.conversationHistory![0];
  assert.equal(h.managerLineI18n?.en,a.turns[1].text.en);
  assert.equal(h.transcript?.length,7);
  assert.equal(h.transcript?.[0].speaker,"player");
  loaded.round++;
  assert.notEqual(personalRoute(loaded,who,"role").scene,old.scene);
});

test("in-depth interview follows required questions, survives reloading and cannot pay twice",()=>{
  const g=game(),date=g.calendar!.date;
  let c=buildPressConference(g,"pre-match",date);
  assert.equal(interviewSlot(g,c),undefined);
  for(const q of c.questions){
    c=buildPressConference(g,c.type,date);
    const current=c.questions.find(q=>!g.pressHistory?.some(h=>h.questionId===q.id));
    if(current)answerPressQuestion(g,c,current.id,current.answers[0].id);
  }
  c=buildPressConference(g,c.type,date);
  const slot=interviewSlot(g,c);
  assert.ok(slot);
  const choices:Decisions=[3,1,2];
  const expected=roundTable("press",slot.path,choices);
  const signed=completeInterview(g,c,choices)!;
  assert.equal(signed.headlineI18n?.en,expected.lines[5].en);
  const saved=validateSave(copy(g));
  assert.equal(completeInterview(saved,c,choices),undefined);
  const record=saved.pressHistory![0].discussion!;
  assert.deepEqual(roundTable("press",record,record.choices),expected);
  record.choices[1]=7;
  assert.throws(()=>validateSave(saved));
  const other=game();
  skipMedia(other,date);
  assert.equal(interviewSlot(other,buildPressConference(other,c.type,date)),undefined);
});

test("hockey terms survive localisation and low-event postgame questions have complete labels",()=>{
  const terms={
    de:["Torwart","Draft","Tor"],fr:["gardien","repêchage","but"],sv:["målvakt","draft","mål"],
    no:["keeper","draft","mål"],fi:["maalivah","varaus","maal"],da:["målmand","draft","mål"],
    cs:["brankář","draft","gól"],sk:["brankár","draft","gól"],lv:["vārtsarg","draft","vārt"],
    es:["portero","draft","gol"],it:["portiere","draft","gol"],pt:["guarda-redes","draft","golo"],
    zh:["门将","选秀","球"],
  };
  for(const l of LOCALES){
    if(l==="en"||l==="ru")continue;
    const pack=JSON.parse(readFileSync(new URL("../src/i18n/packs/"+l+".json",import.meta.url),"utf8"));
    for(const [i,key] of ["How do you screen the goalie on a shot from the point?",
      "When would you part with a high draft pick?","Do you want me to play differently with a one-goal lead?"].entries())
      assert.ok(pack[key]?.toLowerCase().includes(terms[l][i].toLowerCase()),l+" / "+key);
    for(const key of ["Focus on details","Trust their read","Explain the call",
      "How will you limit second chances around your net?","How will you get more shots from close range next game?"])
      assert.ok(pack[key]?.trim()&&pack[key]!==key,l+" / "+key);
  }
});
