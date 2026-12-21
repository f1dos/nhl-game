import {useState} from "react";
import type {Game} from "../engine/types";
import {entryForm,entryRates} from "../engine/entryForm";
import {badgeFor} from "./ClubBriefing";

export default function EntryForm({history,ru}:{history:Pick<Game,"user"|"year"|"clubMatchHistory">;ru:boolean}){
  const {games,stage}=entryForm(history.clubMatchHistory??[],history.user,history.year);
  const [stamp,select]=useState("");
  if(!games.length)return null;
  const game=games.find(g=>g.date===stamp);
  const rows=game?[game]:games;
  const rates=entryRates(rows,"us"),other=entryRates(rows,"them");
  const names=ru?["Входы с контролем","Вход с контролем и бросок","Подбор после вброса","Вброс, подбор и бросок"]:
    ["Controlled entries","Carry-ins with a shot","Dump-ins recovered","Dump-ins with a shot"];
  const pct=(hits:number,total:number)=>total?Math.round(hits*100/total)+"%":"—";
  return <section className="entry-trend">
    <div className="et-title">
      <div><small>{stage==="playoffs"?(ru?"Плей-офф":"Playoffs"):(ru?"Регулярный чемпионат":"Regular season")} · 5v5</small>
        <h3>{ru?"Как проходим синюю":"Inside the blue line"}</h3></div>
      <div className="et-options" role="group" aria-label={ru?"Выбор матча":"Game sample"}>
        <button type="button" aria-pressed={!game} onClick={()=>select("")}>{ru?"Все":"All"} · {games.length}</button>
        {games.map(g=><button type="button" key={g.date} onClick={()=>select(g.date)}
          aria-pressed={g.date===game?.date} aria-label={g.opponent+" · "+g.date} title={g.date}>
          <img alt="" src={badgeFor(g.opponent)}/>{g.opponent}</button>)}
      </div>
    </div>
    <div className="et-legend">
      <span>{game?game.date+" · "+history.user+" "+game.goals.join(" – ")+" "+game.opponent:
        (ru?"Последние матчи с данными":"Recent game sheets")}</span>
      <b>{history.user}</b><b>{game?.opponent??(ru?"Соперники":"Opponents")}</b>
    </div>
    <div className="et-rates">{rates.map(([hit,total],i)=>{
      const [against,n]=other[i];
      return <div key={i}>
        <span>{names[i]}</span>
        <div><strong>{pct(hit,total)}</strong><small>{hit} / {total}</small></div>
        <i><i style={{width:total?pct(hit,total):0}}/></i>
        <i><i style={{width:n?pct(against,n):0}}/></i>
        <div><b>{pct(against,n)}</b><small>{against} / {n}</small></div>
      </div>
    })}</div>
    <p>{ru?"Доля входов с контролем посчитана среди входов с шайбой и вбросов. Бросок учитывается в первые восемь секунд, пока команда не потеряла зону или шайбу.":
      "Carry-in share excludes passes across the line. Shots count within eight seconds, before the team loses possession or leaves the zone."}</p>
  </section>;
}