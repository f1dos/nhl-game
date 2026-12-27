import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {openConversation,conversationContext,conversationFollowUps,continueConversation,concludeConversation} from "../src/engine/conversations";
import {buildPressConference,pressConferenceComplete,answerPressQuestion,pressAppearances} from "../src/engine/press";
import {extraQuestion} from "../src/engine/pressOvertime";
import {EdgeRecovery} from "../src/ui/edgeRecovery";
import {readSurface} from "../src/ui/iceSheet";

test("the top line gets an actual hockey read and a follow-up that survives in the transcript",()=>{
  const g=newGame("MIN",734,"en");ensureManagementState(g);
  const own=g.teams.find(t=>t.id===g.user)!;
  const p=own.players.find(p=>p.pos!=="G"&&p.pos!=="D"&&conversationContext(p,own,g).topUnit)!;
  const s=openConversation(g,p.id,"role","supportive");
  assert.ok(s.lockerScene==="topInside"||s.lockerScene==="topWing");
  const probe=conversationFollowUps(g,s).find(o=>o.label.en==="Ask a follow-up")!;
  assert.ok(probe&&!probe.closes);
  const detail=continueConversation(g,s,probe.kind);
  assert.match(detail.turns[2].text.en,/\?$/);
  const plan=conversationFollowUps(g,detail).find(o=>o.label.en==="Agree on a next step")!;
  assert.ok(plan);
  const finish=continueConversation(g,detail,plan.kind);
  assert.equal(finish.turns.length,6);
  assert.match(finish.turns[5].text.ru,/[А-Яа-я]/);
  assert.equal(p.conversationHistory?.length??0,0);
  concludeConversation(g,finish);
  assert.equal(p.conversationHistory![0].lockerScene,s.lockerScene);
  g.round++;
  const next=openConversation(g,p.id,"role","supportive");
  assert.notEqual(s.lockerScene,next.lockerScene);
});

test("one optional press exchange after obligations, never twice, including after reload",()=>{
  const g=newGame("CHI",733,"en");ensureManagementState(g);
  const d="2026-10-28",type="pre-match";
  const c=buildPressConference(g,type,d);
  const ask=()=>extraQuestion(g,c,pressAppearances(g,d,type));
  assert.equal(ask(),undefined);
  for(const q of c.questions)answerPressQuestion(g,c,q.id,q.answers[0].id);
  assert.ok(pressConferenceComplete(g,c));
  const q=ask()!;
  assert.ok(q&&q.answers.length===3);
  assert.ok(!q.text.en.includes("{"));
  assert.deepEqual(ask(),q);
  const extended={...c,questions:[...c.questions,q]};
  const entry=answerPressQuestion(g,extended,q.id,q.answers[1].id)!;
  assert.ok(entry.reaction?.en&&entry.reaction.ru);
  assert.equal(ask(),undefined);
  assert.equal(answerPressQuestion(g,extended,q.id,q.answers[2].id),undefined);
  const copy=JSON.parse(JSON.stringify(g));
  assert.equal(extraQuestion(copy,c,pressAppearances(copy,d,type)),undefined);
  assert.ok(pressConferenceComplete(copy,buildPressConference(copy,type,d)));
});

test("the outside leg holds on a stop, mirrored runners recover and settle at different frame rates",()=>{
  const sample=(fps:number,side:number)=>{
    const r=new EdgeRecovery(),h=1/fps;
    for(let i=0;i<fps*.5;i++)r.advance(h,7-4*i*h,.9*side,.6*side,.1*side,-.85,1,.95*side,1,false);
    assert.ok(r.compress>.7&&Math.abs(r.open)>.8);
    const plant=r.plant;
    for(let i=0;i<fps*.1;i++)r.advance(h,5+8*i*h,0,0,0,.9,1,0,0,true);
    assert.ok(r.release>.12);
    for(let i=0;i<fps*2;i++)r.advance(h,6,0,0,0,0,1,0,0,false);
    assert.ok(Math.abs(r.open)+r.compress+Math.abs(r.twist)+Math.abs(r.plant)<.001);
    return plant;
  };
  assert.ok(Math.abs(sample(30,1)+sample(120,-1))<.035);
});
test("no remote lookup in the compact game without an ice pack",async()=>{
  assert.equal(await readSurface("MIN",new AbortController().signal),undefined);
});

test("a tactical question reads the actual opponent's system and keeps answer ids",()=>{
  const g=newGame("CHI",319,"ru");ensureManagementState(g);
  const foe=g.teams.find(t=>t.id==="TOR")!;
  for(const system of ["1-3-1","1-2-2","2-1-2"] as const){
    foe.tactics.forecheck=system;
    let seen=false;
    for(let i=10;i<30;i++){
      const c=buildPressConference(g,"pre-match","2026-10-"+i,foe.id);
      const q=c.questions.find(q=>q.topic==="opponent");
      if(!q||!q.text.ru.includes(system.replaceAll("-","–")))continue;
      assert.ok(q.text.en.includes(system.replaceAll("-","–")));
      assert.ok(!q.text.en.includes("{opp}"));
      assert.deepEqual(q.answers.map(a=>a.id),["opponent:0","opponent:1","opponent:2"]);
      seen=true;
      break;
    }
    assert.ok(seen,system);
  }
});
test("an optional question cannot farm board confidence on consecutive days",()=>{
  const g=newGame("CHI",317,"en");ensureManagementState(g);
  for(const day of [21,22]){
    const c=buildPressConference(g,"pre-match","2026-10-"+day);
    for(const q of c.questions)answerPressQuestion(g,c,q.id,q.answers[0].id);
    const q=extraQuestion(g,c,pressAppearances(g,c.date,c.type))!;
    const balanced=q.answers[1];
    assert.equal(balanced.board,day===21?1:0);
    answerPressQuestion(g,{...c,questions:[...c.questions,q]},q.id,balanced.id);
  }
});
