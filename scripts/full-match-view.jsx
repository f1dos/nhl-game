import React from "react";
import {createRoot} from "react-dom/client";
import {newGame} from "../src/engine/database";
import {createClubMatch} from "../src/engine/careerMatch";
import {KeyPlays} from "../src/engine/keyPlays";
import Arena from "../src/ui/MatchArena3D";
const game=newGame("NJD",275865);
const teams=["NJD","NYR"].map(id=>game.teams.find(t=>t.id===id));
const match=createClubMatch(...teams,game.seed,false,false);
const source=new KeyPlays(match);
source.setFrequency(4);
const root=createRoot(document.getElementById("root"));
localStorage.setItem("nhl.arena.quality","high");
window.hmPacks=['Gear','Motion','Rinks','Ice','Media','History','Alumni','Sound'];
let s=source.next(), last=-1, t0, prev, ack=-1, due;
const info=window.bench={seq:-1,done:false,frames:[],n:0,skips:0};
const failed=()=>{info.failure="Arena unavailable"};
function render(){
  const remaining=Math.ceil(Math.max(0,(s.period>3?s.overtimeEnd??3900:s.period*1200)-s.time));
  const clock=Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0");
  root.render(<Arena home={teams[0]} away={teams[1]} camera="broadcast" visible={true}
    running={true} spatial={s.frame} height="100vh" cutEnd={s.attackEnd}
    sequence={s.seq} playback={1} presented={presented} onFailure={failed}
    scoreboard={{home:s.score[0],away:s.score[1],clock,period:"P"+s.period}}/>);
}
// Real render completions. Never mint slices of time, never jump a sample.
function presented(seq){
  if(info.done)return;
  const now=performance.now();
  const a=window.__arena3d;
  if(a.quality!=="high"||!a.reflections){info.failure="Quality switched";return}
  if(t0===undefined){
    const c=document.querySelector("canvas");
    const gl=c.getContext("webgl2"), gpu=gl.getExtension("WEBGL_debug_renderer_info");
    info.hardware=[c.width,c.height,gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):"unknown",navigator.userAgent];
    info.start=new Date().toISOString();
    t0=now;due=now+100;
    setTimeout(pump,100);
  }
  if(a.renders===last)return;
  if(last>=0&&last+1!==a.renders)info.skips++;
  last=a.renders;
  if(seq!==ack){
    if(seq!==ack+1){info.failure="Missing sequence "+(ack+1);return}
    ack=info.seq=seq;info.time=s.time;info.score=s.score;info.shots=s.shots;info.period=s.period;
  }
  if(prev!==undefined){
    info.frames.push([+(now-t0).toFixed(2),+(now-prev).toFixed(2),s.period,seq,s.time,a.shot,a.dressedOnIce,a.verdict,s.frame.stoppage?.phase??"live",a.offIce??0,a.offOfficials??0]);
    info.n++;
  }
  prev=now;info.t=now-t0;
  if(s.final&&seq===s.seq){info.done=true;info.end=new Date().toISOString()}
}
function pump(){
  if(info.failure||info.done)return;
  const now=performance.now();
  if(ack!==s.seq||now<due)return setTimeout(pump,Math.max(1,due-now));
  s=source.next();render();
  if(s.final)return;
  due=Math.max(due+100,now+55);
  setTimeout(pump,Math.max(1,due-performance.now()));
}
render();
