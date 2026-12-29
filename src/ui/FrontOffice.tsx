import {useState} from "react";
import {ArrowRightLeft,ArrowRight,CalendarClock,MessagesSquare,ClipboardList} from "lucide-react";
import {Crest} from "./components";
import {PlayerLink} from "./links";
import {portraitUrl} from "./portrait";
import {frontWords} from "./frontWords";
import type {Game,Player,Team} from "../engine/types";
import {coachStyle,opponentPlan,type MatchDate} from "../engine/benchWorld";
import {answerCall,openCalls,playerView,callAvailable,type TradeCall} from "../engine/tradeCalls";
import {capCharge} from "../engine/cap";
import {funds} from "../engine/europePay";
import {clubTitle} from "../engine/worldRules";
import {isOutsideLeague,scoutingGrade} from "../engine/scouting";

function Party({g,p,label}:{g:Game;p:Player;label:string}){
  const photo=portraitUrl(p),grade=isOutsideLeague(g,p)?scoutingGrade(g,p):undefined;
  const hidden=grade&&!grade.exact;
  return <div className="fo-party">
    {photo?<img src={photo} alt=""/>:<b>#{p.number}</b>}
    <div><small>{label}</small>
      <strong><PlayerLink player={p}>{p.name}</PlayerLink></strong>
      <span>{p.pos} · {p.age} · {hidden?grade.ovr:p.ovr} OVR{!hidden&&" · "+funds(p.salary,g)+" × "+p.years}</span>
    </div>
  </div>
}

type Edit=(fn:(g:Game)=>void)=>void;
export function IncomingCall({game:g,edit,load,clear}:{game:Game;edit:Edit;load:(b:TradeCall)=>void;clear:()=>void}){
  const [confirm,setConfirm]=useState<string>();
  const e=openCalls(g)[0];
  if(!e)return null;
  const b=e.bid,w=frontWords(g.language);
  const partner=g.teams.find(t=>t.id===b.team);
  const give=g.teams.find(t=>t.id===g.user)?.players.find(p=>p.id===b.give);
  const take=partner?.players.find(p=>p.id===b.take);
  const reply=(accept:boolean)=>{
    edit(draft=>{answerCall(draft,e.id,accept)});
    setConfirm(undefined);clear();
  };
  if(!partner||!give||!take||!e.responseDue||!g.calendar||e.responseDue<g.calendar.date||!callAvailable(g,b))
    return <div className="fo-panel fo-stale">{w.unavailable}<button type="button" onClick={()=>reply(false)}>OK</button></div>;
  const delta=capCharge(take)-capCharge(give);
  const picks=b.picks.map(id=>g.draftAssets?.find(a=>a.id===id)).map(p=>p&&p.year+" R"+p.round+" · "+p.originalTeam);
  const exact=!isOutsideLeague(g,take)||scoutingGrade(g,take).exact;
  return <section className="fo-panel call-desk" data-no-translate="true">
    <div className="fo-head">
      <Crest team={partner} size={48}/>
      <div><small>{w.bid}</small><strong>{clubTitle(partner)}</strong></div>
      <span>{w[b.motive]} · {give.pos}</span>
      <time><CalendarClock size={15}/>{w.deadline} {e.responseDue}</time>
    </div>
    <div className="fo-package">
      <Party g={g} p={give} label={w.send}/>
      <ArrowRightLeft size={18}/>
      <Party g={g} p={take} label={w.receive}/>
      <b>{picks.map(p=><span key={p}>+ {p}</span>)}</b>
    </div>
    <div className="fo-voice"><MessagesSquare size={16}/><b>{w.role} · {give.name}</b> {w[playerView(g,b)]}</div>
    <div className="fo-actions">
      {exact&&<span>{w.salary} <b className={delta>0?"fo-gold":"fo-mint"}>{delta>0?"+":delta<0?"−":""}{funds(Math.abs(delta),g)}</b></span>}
      {confirm===e.id?<><button type="button" onClick={()=>setConfirm(undefined)}>{w.cancel}</button>
        <button type="button" className="primary fo-confirm" onClick={()=>reply(true)}>{w.confirm}</button></>:
        <><button type="button" className="fo-decline" onClick={()=>reply(false)}>{w.decline}</button>
        <button type="button" className="fo-counter" onClick={()=>load(b)}>{w.counter}</button>
        <button type="button" className="primary fo-accept" onClick={()=>setConfirm(e.id)}>{w.accept}</button></>}
    </div>
  </section>
}

function PressureMap({system}:{system:Team["tactics"]["forecheck"]}){
  // Read from the opposing goal on the right back to the blue line.
  const stations={
    "1-2-2":[[152,51],[103,22],[103,80],[40,28],[40,74]],
    "1-3-1":[[147,51],[91,16],[91,51],[91,86],[36,51]],
    "2-1-2":[[143,23],[143,79],[103,51],[48,25],[48,77]]
  }[system];
  return <svg className="fo-scheme" viewBox="0 0 186 102" aria-hidden="true">
    <g fill="none" stroke="#afa4c8" strokeWidth="1">
      <path d="M1 1H146Q185 1 185 40V62Q185 101 146 101H1Z" fill="#171723" strokeOpacity=".4"/>
      <path d="M73 1V101" stroke="#79a2e3" strokeWidth="2" opacity=".65"/>
      <path d="M19 1V101M162 4V98" stroke="#cf748b" opacity=".65"/>
      <path d="M162 43Q146 51 162 59Z" fill="#446a9d" stroke="#79a2e3"/>
      <path d="M162 43H168Q172 51 168 59H162Z" stroke="#ed90a8"/>
      {[25,77].map(cy=><circle key={cy} cx="131" cy={cy} r="18" opacity=".25"/>)}
      {stations.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={6} fill={x>=138?"#efd599":"#c1a8e9"} stroke="#f5f0ff"/>)}
    </g>
  </svg>
}

export function CoachBrief({game:g,opponent,fixture}:{game:Game;opponent:Team;fixture:MatchDate}){
  const w=frontWords(g.language),club=g.teams.find(t=>t.id===g.user)!;
  const plan=opponentPlan(g,g.teams.find(t=>t.id===opponent.id)??opponent,club,fixture);
  return <section className="fo-panel fo-brief" data-no-translate="true">
    <div className="fo-head"><Crest team={opponent} size={40}/>
      <div><small>{w.preview} · {opponent.id}</small>
        <strong>{opponent.staff?.["head-coach"]?.name??clubTitle(opponent)}</strong></div>
    </div>
    <div className="fo-chalk">
      <PressureMap system={opponent.tactics.forecheck}/>
      <div><small>{w[plan.style]}</small><b>{opponent.tactics.forecheck}</b>
        <span>{w[plan.reason]}</span></div>
    </div>
    {plan.mark&&<div className="fo-marker"><span>{w.mark}</span><b>#{plan.mark.number}　{plan.mark.name}</b></div>}
  </section>
}

export function CoachWatch({game:g}:{game:Game}){
  const w=frontWords(g.language);
  const ai=g.teams.filter(t=>t.id!==g.user&&t.staff?.["head-coach"]);
  if(!ai.length)return null;
  const atRisk=ai.filter(t=>t.bench?.year===g.year&&t.bench.warningAt!==undefined);
  const news=g.benchNews?.filter(n=>n.year===g.year)??[];
  return <section className="fo-panel fo-watch" data-no-translate="true">
    <div className="fo-head"><ClipboardList size={20}/><strong>{w.news} · {news.length}</strong>
      {atRisk.length>0&&<span className="fo-gold">{w.pressure} · {atRisk.map(t=>t.id).join(" / ")}</span>}
    </div>
    {news.length>0&&<div className="fo-appointments">{news.map(n=>{
      const t=g.teams.find(team=>team.id===n.team);
      return t&&<article key={n.team}>
        <div><Crest team={t} size={35}/><div><small>{n.date} · {t.id}</small><strong>{w[n.style]}</strong></div></div>
        <span>{n.out} <ArrowRight size={13}/> <b className="fo-mint">{n.hire}</b></span>
        <div className="fo-results"><span>{w.won}</span><b>{w.before} {n.wins}/{n.games}</b><b className="fo-mint">{w.after} {n.afterGames?n.afterWins+"/"+n.afterGames:"—"}</b></div>
      </article>
    })}</div>}
    <details open={!news.length}>
      <summary>{w.coaches} · {ai.length}</summary>
      <div className="fo-staff">{ai.map(t=><div key={t.id}>
        <Crest team={t} size={31}/><div><strong>{t.staff!["head-coach"]!.name}</strong>
          <span>{t.id} · {w[coachStyle(t)]}</span></div>
      </div>)}</div>
    </details>
  </section>
}
