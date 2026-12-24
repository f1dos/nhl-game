import { intlLocale } from "../i18n/locales";
import {penaltyTotals} from "../engine/discipline";
import PenaltyLedger from "./PenaltyLedger";
import ShootoutRecap from "./Shootout";
import EntryReport from "./EntryReport";
import { PlanDebrief } from "./OpeningBoard";
import { clockLabel } from "./GameFlow";
import {PledgeCard} from "./PledgeCard";
import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ClubMatch, Game } from "../engine/types";
import { clubArchive, clubForm, matchStats, opponentOf, scoringLead, seasonOf } from "../engine/clubForm";
import { badgeFor } from "./ClubBriefing";
import { ClubLink, PlayerLink } from "./links";
import { scoringTime } from "./ScoringSummary";

const pageSize=10;
const pct=(goals:number,total:number)=>total?(100*goals/total).toFixed(1)+"%":"—";
function FormReport({games,id,ru}:{games:ClubMatch[];id:string;ru:boolean}) {
  const s=clubForm(games,id), leaders=scoringLead(games,id);
  const [picked,pick]=useState(0);
  const index=leaders?picked%leaders.length:0;
  const top=leaders?.[index];
  const metric=(title:string,value:string,note:string)=><div><small>{title}</small><strong>{value}</strong><span>{note}</span></div>;
  const coverage=s.tracked<games.length && s.tracked>0;
  const logs=games.flatMap(m=>m.penaltyLog?[penaltyTotals(m.penaltyLog,id)]:[]);
  const minutes=logs.reduce((sum,g)=>sum+g.pim,0);
  return <div className="cr-report" aria-live="polite">
    {metric(ru?"В – П – П в ОТ":"W – L – OTL",s.wins+"–"+s.losses+"–"+s.extra,id+" · "+(ru?"Игр · ":"Games · ")+games.length)}
    {metric(ru?"Забито / пропущено":"Goals for / against",s.gf+" : "+s.ga,(ru?"Поражений в одну шайбу · ":"One-goal losses · ")+s.closeLosses)}
    {s.tracked>0&&<>
      {metric(ru?"Броски в створ":"Shots on goal",s.shotsFor+" : "+s.shotsAgainst,"xG · "+s.xgf.toFixed(1)+" : "+s.xga.toFixed(1))}
      {metric(ru?"Большинство":"Power play",pct(s.pp,s.ppo),s.pp+" / "+s.ppo+(ru?" реализовано":" converted"))}
      {metric(ru?"Меньшинство":"Penalty kill",pct(s.pko-s.conceded,s.pko),(s.pko-s.conceded)+" / "+s.pko+(ru?" отбито":" killed"))}
    </>}
    {logs.length>0&&metric(ru?"Штраф за матч":"PIM per game",(minutes/logs.length).toFixed(1),
      minutes+(ru?" мин · матчей с протоколом ":" min · games tracked ")+logs.length+"/"+games.length)}
    {leaders&&top&&<div className="cr-lead">
      <small>{leaders.length>1?(ru?"Лучшие снайперы":"Top goal scorers"):(ru?"Лучший снайпер":"Top goal scorer")}</small>
      <strong><PlayerLink id={top.id} name={top.name}/></strong>
      <span>{ru?"Голы":"Goals"} · {top.goals}
        {leaders.length>1&&<button type="button" aria-label={ru?"Следующий снайпер":"Next goal scorer"}
          onClick={()=>pick(index+1)}>{index+1} / {leaders.length}<ChevronRight size={12}/></button>}
      </span>
    </div>}
    {coverage&&<small>{ru?"Броски, xG и спецбригады рассчитаны по матчам с полной статистикой":"Shots, xG and special teams include games with full data only"} · {s.tracked} / {games.length}</small>}
  </div>;
}
function GameStats({game:m,ru}:{game:ClubMatch;ru:boolean}) {
  const stats=matchStats(m);
  if(!stats) return null;
  const {shots,xg,pp,ppo}=stats;
  const row=(title:string,values:string[])=><div><b>{values[1]}</b><span>{title}</span><b>{values[0]}</b></div>;
  return <div className="cr-duel">
    {row(ru?"Броски в створ":"Shots on goal",shots.map(String))}
    {row(ru?"Ожидаемые голы":"Expected goals",xg.map(x=>x.toFixed(2)))}
    {row(ru?"Большинство":"Power play",pp.map((n,i)=>ppo[i]?n+" / "+ppo[i]:"—"))}
    {m.penaltyLog&&row(ru?"Штраф, мин":"Penalty minutes",[m.home,m.away].map(id=>String(penaltyTotals(m.penaltyLog!,id).pim)))}
  </div>;
}

export default function ClubResults({game,ru,initialDate,initialOpponent}:{game:Game;ru:boolean;initialDate?:string;initialOpponent?:string}){
  const [id,setId]=useState(game.user);
  const employers=[...new Set([game.user,...(game.clubMatchHistory??[]).flatMap(m=>m.club?[m.club]:[])])];
  const all=clubArchive({...game,user:id});
  const seasons=[...new Set(all.map(m=>seasonOf(m.date)))];
  const [season,setSeason]=useState(initialDate?seasonOf(initialDate):seasons[0]);
  const [opponent,setOpponent]=useState(initialOpponent??"");
  const [venue,setVenue]=useState("");
  const [stage,setStage]=useState(initialOpponent?"regular":"");
  const [limit,setLimit]=useState(0);
  const [detail,setDetail]=useState(initialDate);
  const rival=(m:ClubMatch)=>opponentOf(m,id);
  const schedule=all.filter(m=>seasonOf(m.date)===season);
  const clubs=[...new Set(schedule.map(rival))].sort();
  const filtered=schedule.filter(m=>(!opponent||opponent===rival(m))&&(!venue||(m.home===id)===(venue==="home"))&&(!stage||m.kind===stage));
  const matches=limit?filtered.slice(0,limit):filtered;
  const [page,setPage]=useState(()=>Math.max(0,Math.floor(matches.findIndex(m=>m.date===initialDate)/pageSize)));
  const pages=Math.ceil(matches.length/pageSize);
  const reset=()=>{setDetail(undefined);setPage(0)};
  const resetAll=()=>{reset();setOpponent("");setStage("");setVenue("");setLimit(0)};
  const stages={regular:ru?"Регулярный сезон":"Regular season",playoffs:ru?"Плей-офф":"Playoffs",preseason:ru?"Предсезонка":"Preseason"};
  const date=new Intl.DateTimeFormat(intlLocale(game.language),{day:"numeric",month:"short",timeZone:"UTC"});
  const name=(id:string)=>game.teams.find(c=>c.id===id)?.name??id;
  const club=(id:string)=><span className="cr-team"><img src={badgeFor(id)} alt=""/><span>{name(id)}</span><b>{id}</b></span>;
  return <section className="club-results">
    <header>
      {employers.length>1&&<select aria-label={ru?"Клуб":"Club"} value={id} onChange={e=>{
        const next=e.target.value;
        setId(next);resetAll();
        const last=clubArchive({...game,user:next})[0];
        setSeason(last?seasonOf(last.date):game.year);
      }}>{employers.map(team=><option key={team} value={team}>{team}</option>)}</select>}
      {seasons.length>0&&<select aria-label={ru?"Сезон":"Season"} value={season} onChange={e=>{resetAll();setSeason(Number(e.target.value))}}>
        {seasons.map(y=><option key={y} value={y}>{y}/{String(y+1).slice(2)}</option>)}
      </select>}
      <select aria-label={ru?"Соперник":"Opponent"} value={opponent} onChange={e=>{reset();setOpponent(e.target.value)}}>
        <option value="">{ru?"Все соперники":"All opponents"}</option>
        {clubs.map(id=><option key={id} value={id}>{id} · {name(id)}</option>)}
      </select>
      <select aria-label={ru?"Этап":"Stage"} value={stage} onChange={e=>{reset();setStage(e.target.value)}}>
        <option value="">{ru?"Все этапы":"All stages"}</option>
        {Object.entries(stages).map(([k,v])=>schedule.some(m=>m.kind===k)&&<option key={k} value={k}>{v}</option>)}
      </select>
      <select aria-label={ru?"Площадка":"Venue"} value={venue} onChange={e=>{reset();setVenue(e.target.value)}}>
        <option value="">{ru?"Все площадки":"All venues"}</option>
        <option value="home">{ru?"Дома":"Home"}</option>
        <option value="away">{ru?"В гостях":"Away"}</option>
      </select>
      <div className="cr-range">{[0,5,10].map(n=><button type="button" key={n} aria-pressed={limit===n} onClick={()=>{reset();setLimit(n)}}>
        {n?(ru?"Посл. ":"Last ")+n:(ru?"Все":"All")}
      </button>)}</div>
      <small>{ru?"Гости — Хозяева":"Away — Home"}</small>
    </header>
    {matches.length?<FormReport key={[id,season,stage,opponent,venue,limit].join("/")} games={matches} id={id} ru={ru}/>:<div className="cr-empty">
      {ru?"Нет матчей для выбранных условий":"No games match this selection"}
      {all.length>0&&<button type="button" onClick={resetAll}>{ru?"Сбросить фильтры":"Clear filters"}</button>}
    </div>}
    {matches.slice(page*pageSize,(page+1)*pageSize).map(m=>{
      const won=m.goals[m.home===id?0:1]>m.goals[m.home===id?1:0];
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
          <div className="cr-title"><strong>{m.kind?stages[m.kind]:(ru?"Протокол матча":"Game report")}</strong>
            <ClubLink id={m.away} label="id"/> @ <ClubLink id={m.home} label="id"/>
          </div>
          <GameStats game={m} ru={ru}/>
          {m.stretch && <div className="cr-stretch">
            <span>{ru?"Наибольший перевес":"Biggest edge"} · {clockLabel(m.stretch.from)}–{clockLabel(m.stretch.to)}</span>
            <strong>{m.away} {m.stretch.away} – {m.stretch.home} {m.home}</strong>
            <span>{m.stretch.key==="xg"?"xG":ru?"Броски":"Shots"}</span>
          </div>}
          {m.plan && <PlanDebrief result={m} club={id} ru={ru}/>}
          {m.penaltyLog&&<details className="cr-calls">
            <summary>{ru?"Удаления":"Penalties"} · {m.penaltyLog.length}</summary>
            <PenaltyLedger calls={m.penaltyLog} ru={ru}/>
          </details>}
          {m.mediaPledge && <PledgeCard ru={ru} promise={m.mediaPledge}/>}
          {m.shootout&&<ShootoutRecap series={m.shootout} home={m.home} away={m.away} ru={ru}/>}
          <EntryReport match={m} ru={ru}/>
          {goals?.length?goals.map((e,i)=><div className="cr-goal" key={i}>
            <time>{scoringTime(e,ru)}</time><img src={badgeFor(e.team)} alt={e.team}/>
            <b>{e.score[1]}–{e.score[0]}</b>
            <strong><PlayerLink id={e.playerId} name={e.player}/></strong><span>{e.assists?.join(" · ")}</span>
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
