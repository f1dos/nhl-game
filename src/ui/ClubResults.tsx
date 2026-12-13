import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { Game } from "../engine/types";
import { badgeFor } from "./ClubBriefing";
import { ClubLink } from "./links";
import { scoringTime } from "./ScoringSummary";

type Match = NonNullable<Game["clubMatchHistory"]>[number];
const seasonOf = (date:string) => Number(date.slice(0,4))-Number(date.slice(5,7)<"09");
const pageSize=10;

export default function ClubResults({game,ru,initialDate}:{game:Game;ru:boolean;initialDate?:string}){
  const all=(game.clubMatchHistory??[]).slice().reverse();
  const seasons=[...new Set(all.map(m=>seasonOf(m.date)))];
  const [season,setSeason]=useState(initialDate?seasonOf(initialDate):seasons[0]);
  const [opponent,setOpponent]=useState("");
  const [page,setPage]=useState(0);
  const [detail,setDetail]=useState(initialDate);
  const rival=(m:Match)=>m.home===game.user?m.away:m.home;
  const schedule=all.filter(m=>seasonOf(m.date)===season);
  const clubs=[...new Set(schedule.map(rival))].sort();
  const matches=schedule.filter(m=>!opponent||opponent===rival(m));
  const pages=Math.ceil(matches.length/pageSize);
  const reset=()=>{setDetail(undefined);setPage(0)};
  const date=new Intl.DateTimeFormat(ru?"ru":"en",{day:"numeric",month:"short",timeZone:"UTC"});
  const name=(id:string)=>game.teams.find(c=>c.id===id)?.name??id;
  const club=(id:string)=><span className="cr-team"><img src={badgeFor(id)} alt=""/><span>{name(id)}</span><b>{id}</b></span>;
  return <section className="club-results">
    <header>
      <select aria-label={ru?"Сезон":"Season"} value={season} onChange={e=>{reset();setSeason(Number(e.target.value));setOpponent("")}}>
        {seasons.map(y=><option key={y} value={y}>{y}/{String(y+1).slice(2)}</option>)}
      </select>
      <select aria-label={ru?"Соперник":"Opponent"} value={opponent} onChange={e=>{reset();setOpponent(e.target.value)}}>
        <option value="">{ru?"Все соперники":"All opponents"}</option>
        {clubs.map(id=><option key={id} value={id}>{id} · {name(id)}</option>)}
      </select>
      <small>{ru?"Гости — Хозяева":"Away — Home"}</small>
    </header>
    {matches.slice(page*pageSize,(page+1)*pageSize).map(m=>{
      const won=m.goals[m.home===game.user?0:1]>m.goals[m.home===game.user?1:0];
      const selected=detail===m.date;
      const goals=m.events?.filter(e=>e.type==="goal"||e.type==="shootout");
      const phase=m.so?(ru?"БУЛ":"SO"):m.ot?"OT":"";
      return <article key={m.date+m.away+m.home} className={selected?"expanded":""}>
        <button type="button" className="cr-score" aria-expanded={selected} onClick={()=>setDetail(selected?undefined:m.date)}>
          <time dateTime={m.date}>{date.format(new Date(m.date))}</time>
          <span className={won?"win":"loss"}>{won?(ru?"В":"W"):(ru?"П":"L")}</span>
          {club(m.away)}
          <strong>{m.goals[1]} – {m.goals[0]}</strong>
          {club(m.home)}
          <small>{phase}</small>
          <ChevronDown size={16}/>
        </button>
        {selected&&<div className="cr-sheet">
          <div className="cr-title"><strong>{ru?"Протокол голов":"Scoring summary"}</strong>
            <ClubLink id={m.away} label="id"/> @ <ClubLink id={m.home} label="id"/>
          </div>
          {goals?.length?goals.map((e,i)=><div className="cr-goal" key={i}>
            <time>{scoringTime(e,ru)}</time><img src={badgeFor(e.team)} alt={e.team}/>
            <b>{e.score[1]}–{e.score[0]}</b>
            <strong>{e.player}</strong><span>{e.assists?.join(" · ")}</span>
          </div>):<p>{ru?"В этом сохранении нет протокола матча.":"Scoring details unavailable for this game."}</p>}
        </div>}
      </article>
    })}
    {pages>1&&<footer>
      <button disabled={!page} aria-label={ru?"Назад":"Previous"} onClick={()=>{setPage(page-1);setDetail(undefined)}}><ChevronLeft size={16}/></button>
      <span>{page+1} / {pages}</span>
      <button disabled={page+1>=pages} aria-label={ru?"Далее":"Next"} onClick={()=>{setPage(page+1);setDetail(undefined)}}><ChevronRight size={16}/></button>
    </footer>}
  </section>;
}
