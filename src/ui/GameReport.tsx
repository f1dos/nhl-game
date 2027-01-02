import {useState,type CSSProperties} from "react";
import type {Game,Result,Event} from "../engine/types";
import {teamSaveFraction} from "../engine/clubForm";
import {penaltyLog,penaltyTotals} from "../engine/discipline";
import PenaltyLedger from "./PenaltyLedger";
import {badgeFor} from "./ClubBriefing";
import {scoringTime} from "./ScoringSummary";
import {gameFlow} from "../engine/gameFlow";
import GameFlow from "./GameFlow";

const period=(e:Event)=>Math.min(4,Math.max(1,Math.ceil(e.time/1200)));
function stamp(e:Event){
  if(e.type==="shootout")return "SO";
  return (period(e)===4?"":"P")+scoringTime(e,false);
}

export default function GameReport({game,result:r}:{game:Game;result:Result}){
  const ru=game.language==="ru";
  const [filter,show]=useState<number | "PP" | "SH">(0);
  const [selected,select]=useState<Event>();
  const [penalties,setPenalties]=useState(false);
  const calls=penaltyLog(r.events);
  const flow=gameFlow(r);
  const [from,focus]=useState<number>();
  const stretch=flow?.windows.find(w=>w.from===from);
  const strength=(e:Event)=>e.specialTeam==="PP"?(ru?"БОЛ":"PP"):e.specialTeam==="SH"?(ru?"МЕН":"SH"):"";
  const shots=stretch?.events ?? r.events.filter(e=>(e.type==="shot"||e.type==="goal")&&
    (!filter||(typeof filter==="number"?period(e)===filter:e.specialTeam===filter)));
  const goals=r.events.filter(e=>e.type==="goal"||e.type==="shootout");
  const club=(id:string)=>game.teams.find(t=>t.id===id)!;
  const teams=[r.away,r.home].map(club);
  const describe=(e:Event)=>[stamp(e),e.player,strength(e),e.type==="goal"?(ru?"Гол":"Goal"):"",e.xg==null?"":e.xg.toFixed(2)+" xG"].filter(Boolean).join(" · ");
  const periods=[1,2,3,...(r.ot||r.so?[4]:[])];
  const saveRate=(i:number)=>{
    const value=teamSaveFraction(r,i);
    return value===undefined?"—":(100*value).toFixed(1)+"%";
  };
  const values=(i:number)=>[
    r.shots[i],r.xg[i].toFixed(2),r.ppo[i]?r.pp[i]+"/"+r.ppo[i]:"—",
    saveRate(i),
    penaltyTotals(calls,i===0?r.home:r.away).pim
  ];
  const stats=[values(1),values(0)];
  const labels=ru?["Броски в створ","Ожидаемые голы","Большинство","Отражено бросков","Штраф, мин"]:["Shots on goal","Expected goals","Power play","Save percentage","Penalty minutes"];
  const colors={"--visitor":teams[0].color,"--host":teams[1].color} as CSSProperties;
  return <section className="game-report" style={colors}>
    <div className="report-strip">
      {teams.map((team,i)=><div key={team.id} className={r.goals[1-i]>r.goals[i]?"report-winner":undefined}>
        <img src={badgeFor(team.id)} alt={team.id}/>
        <div><small>{team.city}</small><strong>{team.name}</strong></div>
        <b>{r.goals[1-i]}</b>
      </div>)}
      <small>{r.so?"SO":r.ot?"OT":ru?"Итог":"Final"}</small>
    </div>
    <div className="report-periods">
      {periods.map(n=><div key={n}><small>{n===4?"OT":ru?n+"-й период":"Period "+n}</small>
        <strong>{teams.map(t=>goals.filter(e=>e.type==="goal" && period(e)===n && e.team===t.id).length).join(" – ")}</strong></div>)}
      {r.so&&<div><small>{ru?"Буллиты":"Shootout"}</small><strong>{r.goals[1]>r.goals[0]?r.away:r.home}</strong></div>}
    </div>
    {flow && <GameFlow result={r} series={flow} active={stretch} ru={ru}
      pick={v=>{focus(v?.from);show(0);select(v?.events.find(e=>e.type==="goal"));setPenalties(false)}}/>}
    <div className="report-shots">
      <div className="report-filters">
        <h3>{ru?"Карта бросков":"Shot map"}</h3>
        {(["PP","SH"] as const).map(s=>r.events.some(e=>e.specialTeam===s)&&
          <button key={s} aria-pressed={!stretch && filter===s}
            title={s==="PP"?(ru?"Большинство":"Power play"):(ru?"Меньшинство":"Penalty kill")}
            onClick={()=>{focus(undefined);show(s);select(undefined)}}>{ru?(s==="PP"?"БОЛ":"МЕН"):s}</button>)}
        {[0,...periods].map(n=><button key={n} aria-pressed={!stretch && filter===n} onClick={()=>{focus(undefined);show(n);select(undefined)}}>{!n?(ru?"Все":"All"):n===4?"OT":n}</button>)}
      </div>
      <svg viewBox="-2 -2 604 264" role="group" aria-label={ru?"Броски в створ":"Shots on goal"}>
        <rect width="600" height="260" rx="79" fill="#e6edf5" stroke="#adbfcd" strokeWidth="2"/>
        <path d="M300 0V260" stroke="#d86571" strokeWidth="3" strokeDasharray="5 2"/>
        <circle cx="300" cy="130" r="44" stroke="#7eaad5" fill="none"/>
        {[0,1].map(i=><g key={i} transform={i?"translate(600 0) scale(-1 1)":""}>
          <path d="M223 0V260" stroke="#6096c8" strokeWidth="3"/>
          <path d="M40 112a18 18 0 0 1 0 36Z" fill="#a2cde7"/>
          <path d="M40 11V249 M40 120H29V140H40" fill="none" stroke="#d27582"/>
          {[61,199].map(z=><circle key={z} cx="95" cy={z} r="43" stroke="#d38c98" fill="none"/>)}
        </g>)}
        {shots.slice().sort((a,b)=>Number(a.type==="goal")-Number(b.type==="goal")).map((e,i)=>
          <circle key={i} cx={6*e.x} cy={2.6*e.y} r={e.type==="goal"?8:5} fill={e.team===r.away?"#7551ac":"#126981"} stroke={e.type==="goal"?"#ffc554":"#fff"} aria-pressed={e===selected} strokeWidth={e.type==="goal"?3:1.4} role="button" aria-label={describe(e)} tabIndex={0} onFocus={()=>select(e)} onClick={()=>select(e)} onMouseEnter={()=>select(e)} onKeyDown={k=>{if(k.key==="Enter"||k.key===" "){k.preventDefault();select(e)}}}>
            <title>{describe(e)}</title>
          </circle>)}
        {selected && shots.includes(selected) && <g aria-hidden="true" pointerEvents="none">
          <circle cx={6*selected.x} cy={2.6*selected.y} r="11" fill="none" stroke="#151b29" strokeWidth="2"/>
          <circle cx={6*selected.x} cy={2.6*selected.y} r="8" fill={selected.team===r.away?"#7551ac":"#126981"}
            stroke={selected.type==="goal"?"#ffc554":"#fff"} strokeWidth="3"/>
        </g>}
      </svg>
      <div className="report-legend">{teams.map(t=><b key={t.id}>{t.id} · {shots.filter(e=>e.team===t.id).length}</b>)}<span>{ru?"Золотое кольцо — гол":"Gold ring · goal"}</span></div>
      <p aria-live="polite">{selected?describe(selected):ru?"Выберите бросок на схеме":"Select a shot to see the player and chance quality"}</p>
    </div>
    <div className="report-scoring">
      <div className="report-summary"><b>{r.away}</b><h3>{ru?"Весь матч":"Team stats"}</h3><b>{r.home}</b></div>
      <div className="report-totals">
        {labels.map((label,j)=>{
          const a=j===2?r.pp[1]/(r.ppo[1]||1):parseFloat(String(stats[0][j]))||0;
          const b=j===2?r.pp[0]/(r.ppo[0]||1):parseFloat(String(stats[1][j]))||0;
          return <div key={label}><b>{stats[0][j]}{j===2&&!!r.ppo[1]&&<small> {(100*a).toFixed(0)}%</small>}</b>
            <span>{label}</span>
            <b>{j===2&&!!r.ppo[0]&&<small>{(100*b).toFixed(0)}% </small>}{stats[1][j]}</b>
            <i style={{visibility:a+b?"visible":"hidden",background:"linear-gradient(90deg, #c9acf5 "+100*a/(a+b||1)+"%, #75dad9 0)"}}/></div>;
        })}
      </div>
      <div className="report-log-choice" role="group" aria-label={ru?"Протокол матча":"Game log"}>
        <button type="button" aria-pressed={!penalties} onClick={()=>setPenalties(false)}>{ru?"Голы":"Scoring plays"} <b>{goals.length}</b></button>
        <button type="button" aria-pressed={penalties} onClick={()=>setPenalties(true)}>{ru?"Удаления":"Penalties"} <b>{calls.length}</b></button>
      </div>
      {penalties?<PenaltyLedger calls={calls} ru={ru}/>:<div className="scoring-list">
        {goals.map((e,i)=><button key={i} data-side={e.team===r.away?"away":"home"} onClick={()=>{
          if(stretch)focus(flow?.windows.find(w=>w.events.includes(e))?.from);
          if(filter && filter!==e.specialTeam)show(period(e));
          select(e);
        }} disabled={e.type==="shootout"} aria-pressed={selected===e}>
          <img src={badgeFor(e.team)} alt={e.team}/><span><strong>{e.player || e.team}</strong><small>{stamp(e)}{strength(e)&&" · "+strength(e)}{e.emptyNet?(ru?" · В пустые":" · EN"):""}{e.assists?.length?" · "+e.assists.join(", "):""}</small></span><b>{e.score[1]}–{e.score[0]}</b>
        </button>)}
      </div>}
    </div>
  </section>
}
