import type {CSSProperties} from "react";
import {ArrowUpRight,CalendarDays,SlidersHorizontal,Trophy} from "lucide-react";
import {nextClubFixture} from "../engine/careerMatch";
import type {Game,Team} from "../engine/types";
import {teamOverall} from "../engine/database";
import {STRATEGY_LABELS} from "../engine/strategy";
import logos from "../assets/scoreboard-crests.json";
import {ClubLink} from "./links";

export const badgeFor=(id:string)=>logos[id as keyof typeof logos];
function Club({team,ru}:{team:Team;ru:boolean}){
  const r=team.record;
  return <ClubLink team={team} crest={0} className="fixture-club">
    <img alt="" src={badgeFor(team.id)}/>
    <div><small>{team.city}</small><strong>{team.name}</strong>
      <span>{r.w}–{r.l}–{r.otl} <i/> {teamOverall(team)} {ru?"ОВР":"OVR"}</span>
    </div>
  </ClubLink>
}

export default function ClubBriefing({game:g,team,go,openResult}:{game:Game;team:Team;go:(page:string)=>void;openResult:(date:string)=>void}){
  const ru=g.language==="ru";
  const f=nextClubFixture(g);
  const opponent=g.teams.find(t=>t.id===(f?.home===g.user?f.away:f?.home));
  const recent=(g.clubMatchHistory??[]).filter(m=>m.date>=g.year+"-09-01"&&[m.home,m.away].includes(g.user)).slice(-5);
  const today=f && f.date===g.calendar?.date;
  const full=(date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString(ru?"ru-RU":"en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
  const year=g.year+" / "+String(g.year+1).slice(-2);
  const series=g.bracket[g.playoffRound]?.find(s=>!s.winner&&(s.a===g.user||s.b===g.user));
  const fired=g.managerEmployment?.status==="fired";
  const strategy=g.strategySeason===g.year && g.franchiseStrategy && STRATEGY_LABELS[g.franchiseStrategy][ru?"ru":"en"];
  const phase=f?.kind==="preseason"?(ru?"Предсезонка":"Preseason"):g.phase==="regular"?(ru?"Регулярный сезон":"Regular season"):g.phase==="playoffs"?(ru?"Плей-офф":"Playoffs"):(ru?"Межсезонье":"Offseason");
  return <section className="club-briefing" style={{"--ours":team.color,"--theirs":opponent?.color??team.color} as CSSProperties}>
    <div className="brief-strip">
      <span><CalendarDays size={15}/>{year} <i/> {phase}</span>
      {!fired && <button className="brief-mandate" onClick={()=>go("strategy")}>
        {strategy ? <><span>{ru?"Стратегия клуба утверждена":"Strategy approved"} · </span>{strategy}</> : ru?"Утвердите стратегию":"Set season strategy"} <ArrowUpRight size={14}/>
      </button>}
      <button onClick={()=>go("schedule")}>{ru?"Календарь":"Schedule"}<ArrowUpRight size={14}/></button>
    </div>
    {f&&opponent&&!fired?<div className="fixture-stage">
      <Club team={team} ru={ru}/>
      <div className="fixture-day">
        <small>{today?(ru?"Сегодня":"Today"):(ru?"Следующий матч":"Next game")}</small>
        <b>{full(f.date)}</b>
        <span>{f.home===g.user?(ru?"Дома":"Home ice"):(ru?"В гостях":"Away")}{series&&" · "+(series.a===g.user?series.wins:[...series.wins].reverse()).join("–")}</span>
      </div>
      <Club team={opponent} ru={ru}/>
    </div>:<div className="fixture-stage season-closed">
      <Club team={team} ru={ru}/>
      <div><Trophy size={22}/><strong>{fired?(ru?"Контракт завершён":"Contract ended"):g.phase==="playoffs"?(ru?"Кубок Стэнли":"Stanley Cup playoffs"):(ru?"Итоги сезона":"Season review")}</strong></div>
    </div>}
    <div className="brief-recent">
      <span>{ru?"Последние игры":"Recent games"}</span>
      {recent.map(m=>{
        const i=m.home===g.user?0:1, rival=i===0?m.away:m.home;
        const won=m.goals[i]>m.goals[1-i];
        return <button key={m.date+rival} className={won?"victory":"defeat"} title={full(m.date)+" · "+m.away+" @ "+m.home} onClick={()=>openResult(m.date)}>
          <img alt={rival} src={badgeFor(rival)}/>{m.goals[i]}–{m.goals[1-i]}{m.so?" SO":m.ot?" OT":""}
        </button>
      })}
      {!recent.length&&<span>{ru?"Сезон стартует":"Opening week"}</span>}
      {f&&!fired?<button className="brief-action" onClick={()=>go(today?"match":"tactics")}><SlidersHorizontal size={15}/>{today?(ru?"К матчу":"Matchday"):(ru?"Подготовка к матчу":"Game plan")}</button>:
        <button className="brief-action" onClick={()=>go("league")}>{ru?"Таблица и сетка":"Standings & bracket"} <ArrowUpRight size={14}/></button>}
    </div>
  </section>
}
