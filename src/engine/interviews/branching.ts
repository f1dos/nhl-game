import type { Game, Player } from "../types";
import type { ConversationTopic } from "../conversations";
import { hashText, type L } from "../dialogueText";
import {lastRun, type LastRun} from "../lastRun";
import {lastSeason} from "./lastSeason";
import { followUps } from "./followUps";
import { players } from "./playerTopics";
import { reporters } from "./pressTopics";
import { playerTurns } from "./playerTurns";
import { pressTurns } from "./pressTurns";

export type Room = "locker" | "press";
export type Interview = {scene:number; probe:number; pivot:number; context?:LastRun};
export type Decisions = [number,number,number];
export type DiscussionRecord = Interview & {choices:Decisions};
export const discussionTopics:ConversationTopic[]=["role","form","contract","development","ice-time","morale","injury","future"];

const inside=(n:number,count:number)=>Number.isInteger(n)&&n>=0&&n<count;
export function validDiscussion(x:DiscussionRecord){
  return !!x && (x.context===undefined||x.context==="champion"||x.context==="finalist") && inside(x.scene,72)&&inside(x.probe,8)&&inside(x.pivot,4)&&
    Array.isArray(x.choices)&&x.choices.length===3&&
    [4,3,4].every((n,i)=>inside(x.choices[i],n));
}

// A follow-up belongs to the proposal just made. Each second-stage answer
// takes a different approach (input from others, evidence or a personal call).
// Only the live node and short transcript need to be materialised.
export function roundTable(room:Room,path:Interview,answers:readonly number[]){
  if(answers.length>3||!validDiscussion({...path,choices:[answers[0]??0,answers[1]??0,answers[2]??0]}))
    throw Error("Invalid discussion route");
  const openings=room==="locker"?players:reporters;
  const turns=room==="locker"?playerTurns:pressTurns;
  const topic=openings[Math.floor(path.scene/9)];
  const lines:L[]=[topic[path.scene%9]];
  let options=topic.slice(9);
  if(answers.length){
    lines.push(options[answers[0]]);
    if(path.context){
      const row=lastSeason[room][path.context];
      lines.push(row[0]);
      options=row.slice(1);
    }else if(path.probe<4){
      // Keep old saved transcripts stable.
      const row=turns[answers[0]],i=path.probe*4;
      lines.push(row[i]);
      options=row.slice(i+1,i+4);
    }else{
      const row=followUps[Math.floor(path.scene/9)+(room==="press"?8:0)];
      lines.push(row[(path.probe-4+answers[0])%4]);
      options=row.slice(4);
    }
  }
  if(answers.length>1){
    const row=turns[4+answers[1]],i=path.pivot*5;
    lines.push(options[answers[1]],row[i]);
    options=row.slice(i+1,i+5);
  }
  if(answers.length===3){lines.push(options[answers[2]]);options=[]}
  return {lines,options};
}

// Buttons in different topics can occupy the same slots while saying very
// different things. Listeners recognise repeated wording, not button indices.
export function repeatsMessage(room:Room,lines:L[],prior?:DiscussionRecord){
  if(!prior||!validDiscussion(prior))return false;
  const before=roundTable(room,prior,prior.choices).lines;
  return [1,3,5].filter(i=>before[i].en===lines[i].en).length>=2;
}

const roll=(key:string,n:number)=>Math.floor(hashText(key)/4294967296*n);
function draw(key:string,group:number,history:DiscussionRecord[],preferred?:number){
  const first=9*group;
  const recent=history.filter(h=>Math.floor(h.scene/9)===group).slice(0,7);
  const available=Array.from({length:9},(_,i)=>i+first).filter(s=>!recent.some(h=>h.scene===s));
  const suggested=first+(preferred??-1);
  const scene=available.includes(suggested) ? suggested:available[roll(key+"/opening",available.length)];
  // Separate draws prevent correlations between the two follow-ups.
  // Don't replay the same follow-up beat in back-to-back talks on a subject.
  const possible=Array.from({length:8},(_,i)=>i).filter(i=>i!==recent[0]?.probe &&
    (i<4||(recent[0]?.probe??0)<4));
  const probe=possible[roll(key+"/follow/"+scene,possible.length)];
  const pivot=roll(key+"/pivot/"+scene,4);
  return {scene,probe,pivot};
}

export function personalRoute(g:Game,p:Player,topic:ConversationTopic){
  const prior=(p.conversationHistory??[]).flatMap(e=>e.discussion?[e.discussion]:[]);
  const preferred=topic==="ice-time"&&p.fatigue>55?2:
    topic==="injury"&&p.injury?8:topic==="future"&&p.tradeRequest?1:
    topic==="form"&&p.morale<45?3:topic==="contract"&&p.years===1?0:
    topic==="morale"&&(p.relationship??50)<40?7:undefined;
  const key=[g.marketSeed??g.id,g.year,g.user,g.round,g.last?.date,p.id,topic].join("/");
  const route:Interview=draw(key,discussionTopics.indexOf(topic),prior,preferred);
  // A goalie isn't sent out for a last shift in a tie game.
  if(p.pos==="G"&&topic==="ice-time"&&route.probe>=4)route.probe-=4;
  if(g.round<12&&p.pos!=="G"&&(topic==="role"||topic==="future"||topic==="morale")&&
      !p.injury&&!p.tradeRequest&&!(p.conversationHistory??[]).some(e=>e.year===g.year&&e.discussion?.context)){
    const run=lastRun(g,g.user);
    if(run)route.context=run;
  }
  return route;
}

export function reporterRoute(g:Game,type:"pre-match"|"post-match",date:string,reporter:string){
  const prior=(g.pressHistory??[]).filter(h=>h.club===g.user).flatMap(e=>e.discussion?[e.discussion]:[]);
  const team=g.teams.find(t=>t.id===g.user)!;
  const key=[g.marketSeed??g.id,g.user,date,type,reporter].join("/");
  const match=type==="post-match"&&g.last?.date===date?g.last:undefined;
  // Use the opener once. Keep post-game questions tied to the game just played.
  if(type==="pre-match"&&g.round<10){
    const context=lastRun(g,g.user);
    if(context&&!(g.pressHistory??[]).some(h=>h.club===g.user&&h.date>=g.year+"-07-01"&&h.discussion?.context))
      return {...draw(key,context==="champion"?5:7,prior),context};
  }
  const priorities:number[]=[];
  if(match){
    const side=match.home===g.user?0:1;
    if(match.pp[1-side]||match.ppo[side]>=3&&!match.pp[side])priorities.push(3);
    if(match.goals[side]<2)priorities.push(2);
    if(match.goals[1-side]>=4)priorities.push(1);
    if(match.shots[side]+8<match.shots[1-side])priorities.push(0);
  }
  if(team.players.filter(p=>p.injury||p.fatigue>=55).length>=3)priorities.push(4);
  if(team.players.some(p=>p.tradeRequest))priorities.push(5);
  if(team.players.some(p=>p.age<=21&&p.stats.gp>0))priorities.push(6);
  if(team.record.form.filter(x=>x==="L").length>=3)priorities.push(7);
  const fresh=(i:number)=>!prior.slice(0,3).some(h=>Math.floor(h.scene/9)===i);
  const all=Array.from({length:8},(_,i)=>i).filter(fresh);
  const pool=priorities.filter(fresh);
  const choices=pool.length&&roll(key+"/bias",4)!==0?pool:all;
  return draw(key,choices[roll(key+"/subject",choices.length)],prior);
}
