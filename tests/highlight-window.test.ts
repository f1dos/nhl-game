import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/engine/database";
import { createClubMatch } from "../src/engine/careerMatch";
import { KeyPlays, type Sample } from "../src/engine/keyPlays";

const game=newGame("TOR",260027);
const team=(id:string)=>game.teams.find(t=>t.id===id)!;

// Script the event timing only. Use the real stoppage choreography, lookahead,
// clip selection and replay storage without depending on a random scorer.
function play(kind:"goal"|"tip"|"rebound"){
  const match=createClubMatch(team("TOR"),team("MTL"),260027,false,false);
  const f=match.frame, source=new KeyPlays(match);
  source.setFrequency(kind==="goal"?1:2);
  const scorer=f.bodies.find(b=>b.side===0&&!b.goalie)!;
  const keeper=f.bodies.find(b=>b.side===1&&b.goalie)!;
  f.stoppage=undefined;
  f.cues=[];
  let tick=0;
  match.step=()=>{
    f.tick=++tick;
    if(f.stoppage){
      match["stepStoppage"](.1);
      return;
    }
    if(tick===80){
      if(kind==="goal"){
        match["cue"]("goal",scorer.id);
        match["stopPlay"]("goal",0,scorer.id,{x:0,z:0});
      }else match["cue"]("tip",scorer.id);
    }
    if(kind==="rebound"){
      if(tick===117)match["cue"]("shot",scorer.id);
      if(tick===121){
        match["cue"]("save",keeper.id);
        match["stopPlay"]("save",1,keeper.id,{x:21,z:6});
      }
    }
  };
  const shown:Sample[]=[];
  for(let i=0;i<225;i++){
    const s=source.next();
    if(s.show)shown.push(s);
  }
  const cue=shown.find(s=>s.frame.tick===80)!;
  const clip=source.clips.get(cue.seq)!;
  assert.ok(clip);
  assert.deepEqual(clip.map(s=>s.seq),shown.map(s=>s.seq));
  assert.ok(!clip.some(s=>s.frame.stoppage?.phase==="lineup"));
  return clip;
}

test("a goal includes the buildup and full celebration, stopping before the next lineup",()=>{
  const clip=play("goal");
  assert.equal(clip[0].frame.tick,25);
  const end=clip.at(-1)!.frame.stoppage!;
  assert.equal(end.phase,"celebrate");
  assert.equal(end.t,12.3);
  assert.ok(clip.some(s=>s.frame.bodies.some(b=>b.id===end.actor && b.z<-12 && Math.abs(b.x+8.5)<2)));
});

test("an isolated tip includes the pass and the ensuing play",()=>{
  const clip=play("tip");
  assert.equal(clip[0].frame.tick,35);
  assert.equal(clip.at(-1)!.frame.tick,118);
});

test("a late follow-up shot stays in the same clip through the keeper's recovery",()=>{
  const clip=play("rebound");
  assert.deepEqual(clip.filter(s=>s.event).map(s=>s.event),["tip","save"]);
  assert.ok(clip.every((s,i)=>s.seq===clip[0].seq+i));
  const end=clip.at(-1)!.frame.stoppage!;
  assert.equal(end.kind,"save");
  assert.equal(end.t,2.6);
});
