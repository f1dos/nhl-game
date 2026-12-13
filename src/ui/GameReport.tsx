import {useState} from "react";
import type {Game,Result,Event} from "../engine/types";
import {badgeFor} from "./ClubBriefing";
import {scoringTime} from "./ScoringSummary";

const period=(e:Event)=>Math.min(4,Math.max(1,Math.ceil(e.time/1200)));
function stamp(e:Event){
  if(e.type==="shootout")return "SO";
  return (period(e)===4?"":"P")+scoringTime(e,false);
}

export default function GameReport({game,result:r}:{game:Game;result:Result}){
  const ru=game.language==="ru";
  const [filter,show]=useState(0);
  const [selected,select]=useState<Event>();
  const shots=r.events.filter(e=>(e.type==="shot"||e.type==="goal")&&(!filter||period(e)===filter));
  const goals=r.events.filter(e=>e.type==="goal"||e.type==="shootout");
  const club=(id:string)=>game.teams.find(t=>t.id===id)!;
  const teams=[r.away,r.home].map(club);
  const describe=(e:Event)=>[stamp(e),e.player,e.type==="goal"?(ru?"Гол":"Goal"):"",e.xg==null?"":e.xg.toFixed(2)+" xG"].filter(Boolean).join(" · ");
  return <section className="game-report">
    <div className="report-strip">
      {teams.map((team,i)=><div key={team.id}>
        <img src={badgeFor(team.id)} alt=""/>
        <div><small>{team.city}</small><strong>{team.name}</strong></div>
        <b>{r.goals[1-i]}</b>
      </div>)}
      <small>{r.so?"SO":r.ot?"OT":ru?"Итог":"Final"}</small>
    </div>
    <div className="report-shots">
      <div className="report-filters">
        <h3>{ru?"Карта бросков":"Shot map"}</h3>
        {[0,1,2,3,...(r.ot?[4]:[])].map(n=><button key={n} aria-pressed={filter===n} onClick={()=>{show(n);select(undefined)}}>{!n?(ru?"Все":"All"):n===4?"OT":n}</button>)}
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
          <circle key={i} cx={6*e.x} cy={2.6*e.y} r={e===selected?10:e.type==="goal"?8:5} fill={e.team===r.away?"#7551ac":"#126981"} stroke={e===selected?"#14111e":e.type==="goal"?"#ffc554":"#fff"} strokeWidth={e.type==="goal"?3:1.4} role="button" aria-label={describe(e)} tabIndex={0} onFocus={()=>select(e)} onClick={()=>select(e)} onMouseEnter={()=>select(e)} onKeyDown={k=>{if(k.key==="Enter"||k.key===" ")select(e)}}>
            <title>{describe(e)}</title>
          </circle>)}
      </svg>
      <div className="report-legend">{teams.map(t=><b key={t.id}>{t.id} · {shots.filter(e=>e.team===t.id).length}</b>)}<span>{ru?"Золотое кольцо — гол":"Gold ring · goal"}</span></div>
      <p aria-live="polite">{selected?describe(selected):ru?"Выберите бросок на схеме":"Select a shot to see the player and chance quality"}</p>
    </div>
    <div className="report-scoring">
      <div className="report-totals">
        {[[ru?"Броски":"Shots",r.shots],[ru?"Ожидаемые голы":"Expected goals",r.xg.map(n=>n.toFixed(2))],[ru?"Большинство":"Power play",r.pp.map((n,i)=>n+"/"+r.ppo[i])]].map(([label,values])=>
          <div key={String(label)}><b>{values[1]}</b><span>{label}</span><b>{values[0]}</b></div>)}
      </div>
      <h3>{ru?"Ход матча":"Scoring plays"}</h3>
      <div className="scoring-list">
        {goals.map((e,i)=><button key={i} onClick={()=>{show(0); select(e)}} disabled={e.type==="shootout"} aria-pressed={selected===e}>
          <img src={badgeFor(e.team)} alt={e.team}/><span><strong>{e.player}</strong><small>{stamp(e)}{e.assists?.length?" · "+e.assists.join(", "):""}</small></span><b>{e.score[1]}–{e.score[0]}</b>
        </button>)}
      </div>
    </div>
  </section>
}
