import type {ClubMatch} from "../engine/types";
import {ENTRY_WINDOW} from "../engine/entryReport";
import {badgeFor} from "./ClubBriefing";

type Report=Pick<ClubMatch,"away"|"home"|"entryReport"|"timeouts">;
const time=(n:number)=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
export default function EntryReport({match:m,ru}:{match:Report;ru:boolean}){
  if(!Array.isArray(m.entryReport) || m.entryReport.length!==2 ||
    m.entryReport.some(e=>!e || !Number.isFinite(e.controlled+e.dumps+e.recovered+e.carryChances+e.chipChances)))return null;
  const [home,away]=m.entryReport;
  function stat(left:number,right:number,label:string){
    const base=left+right;
    return <div className="er-row">
      <b>{left}</b><div>{label}
        <div className="er-track">{base>0 && <><i style={{flex:left}}/><i style={{flex:right}}/></>}</div></div><b>{right}</b>
    </div>;
  }
  return <section className="entry-report">
    <header><span><img src={badgeFor(m.away)} alt=""/>{m.away}</span>
      <strong>{ru?"Входы в зону":"Zone entries"} · 5v5</strong>
      <span>{m.home}<img src={badgeFor(m.home)} alt=""/></span></header>
    <div className="er-box">
      <div>
        {stat(away.controlled,home.controlled,ru?"С контролем":"Carry-ins")}
        {stat(away.carryChances,home.carryChances,ru?"Из них с броском":"Led to a shot")}
      </div>
      <div>
        {stat(away.dumps,home.dumps,ru?"Вбросы":"Dump-ins")}
        {stat(away.recovered,home.recovered,ru?"Выиграли подбор":"Recovered")}
        {stat(away.chipChances,home.chipChances,ru?"Подбор и бросок":"Recovered and shot")}
      </div>
    </div>
    <p>{ru?"Засчитан один бросок в створ за первые "+ENTRY_WINDOW+" секунд после входа до потери шайбы или выхода из зоны.":
      "At most one shot on target per entry, within "+ENTRY_WINDOW+" seconds and before a turnover or zone exit."}</p>
    {Array.isArray(m.timeouts) && m.timeouts.filter(t=>t && Number.isFinite(t.time)).map(t=>
      <div className="er-empty" key={t.team}>
        <strong>{t.team} · {ru?"Тайм-аут":"Timeout"} {time(t.time)}</strong>
        <span>{t.zone==="attack"?(ru?"В атаке":"Offensive zone"):t.zone==="defence"?(ru?"В защите":"Defensive zone"):(ru?"В средней зоне":"Neutral zone")}</span>
        <b>{ru?"Звено":"Line"} {t.line+1}</b>
      </div>)}
    {[away,home].map((e,i)=>e.emptySeconds>0 &&
      <div className="er-empty" key={i}>
        <strong>{i?m.home:m.away} · {ru?"Без вратаря":"Goalie pulled"} {time(e.emptySeconds)}</strong>
        <span>{ru?"Броски":"Shots"} <b>{e.extraShots} – {e.againstShots}</b></span>
        <span>{ru?"Голы":"Goals"} <b>{e.extraGoals} – {e.againstGoals}</b></span>
      </div>)}
  </section>;
}
