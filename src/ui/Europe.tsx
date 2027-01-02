import Spengler,{DavosBadge} from "./Spengler";
import {davosTitle,pendingSpengler} from "../engine/spengler";
import {useState,useEffect} from "react";
import {createPortal} from "react-dom";
import {ArrowRight,Globe2,Play,Trophy} from "lucide-react";
import {cupRules,cupFor,cupSeed,cupTeams,cupTitle,europeanTable,playEuropeanFixture,cupRound,cupDate,stageName,winnerOf,type CupId,type EuropeanGame} from "../engine/europe";
import {worldClub} from "../engine/worldDatabase";
import {worldMarks} from "../engine/worldMarks";
import {isSecondDivision,leagues} from "../engine/worldRules";
import {SpatialMatch} from "../engine/spatialMatch";
import type {Game} from "../engine/types";
import KeyMatch from "./KeyMatch";

const owns=(id:string,f:EuropeanGame)=>f.home===id||f.away===id;
function Badge({id,size=28}:{id:string;size?:number}){
  return <img data-club={id} loading="lazy" alt="" width={size} height={size} src={worldMarks[id]}/>;
}
function score(f:EuropeanGame){
  return f.goals ? f.goals.join(" – ")+(f.so?" SO":f.ot?" OT":"") : "vs";
}
const name=(id:string)=>worldClub(id)?.name??id;
export function EuroNext({game:g,open}:{game:Game;open:()=>void}){
  if(!g.europe || !g.competition)return null;
  const c=cupFor(g.europe,g.user);
  const own=c.games.filter(f=>owns(g.user,f));
  const next=own.find(f=>!f.goals)??own.at(-1)!;
  const ru=g.language==="ru";
  const f=pendingSpengler(g);
  if(f)return <button className="euro-next euro-ready" onClick={open}><Trophy size={20}/><span><b>{davosTitle(ru)}</b><small>{ru?"Давос":"Davos"} · {f.time} CET</small></span><strong><DavosBadge id={f.home}/>{f.home} vs {f.away}<DavosBadge id={f.away}/></strong><span>{ru?"Сыграть сейчас":"Play now"}</span><ArrowRight size={17}/></button>;
  const active=!next.goals && g.round===cupRound(g,next.round);
  return <button className={"euro-next "+(active?"euro-ready":"")} onClick={open}>
    <Trophy size={20}/><span><b>{cupTitle(c.id,ru)}</b><small>{stageName(next.stage,ru)} · {ru?"после тура":"after round"} {cupRound(g,next.round)}</small></span>
    <strong><Badge id={next.home}/>{next.home}　{score(next)}　{next.away}<Badge id={next.away}/></strong>
    <span>{active?(ru?"Сыграть сейчас":"Play now"):(ru?"Еврокубки":"European cups")}</span><ArrowRight size={17}/>
  </button>
}

export default function Europe({game:g,edit,go}:{game:Game;edit:(fn:(game:Game)=>void)=>void;go:(page:string)=>void}){
  if(!g.competition||isSecondDivision(g.competition)||!g.europe)return null;
  const season=g.europe,ru=g.language==="ru";
  const own=cupFor(season,g.user);
  const davosDay=pendingSpengler(g)?.day;
  const [davos,setDavos]=useState(!!davosDay);
  useEffect(()=>{if(davosDay)setDavos(true)},[davosDay]);
  const clubCount=(n:number)=>n+" "+(!ru?"clubs":n%100>=11&&n%100<=14?"клубов":n%10===1?"клуб":n%10>=2&&n%10<=4?"клуба":"клубов");
  const [id,choose]=useState<CupId>(own.id);
  const [view,setView]=useState<"table"|"games"|"playoffs">(own.games.some(f=>f.stage)?"playoffs":"table");
  const [live,setLive]=useState<EuropeanGame>();
  const [round,selectRound]=useState(0);
  const t=(r:string,en:string)=>ru?r:en;
  const cup=season[id],mine=own.id===id;
  const table=europeanTable(cup);
  const games=cup.games.filter(f=>owns(g.user,f));
  const next=games.find(f=>!f.goals);
  const featured=next??games.at(-1);
  const last=cup.games.at(-1)!;
  const ready=!!next&&g.round===cupRound(g,next.round) && g.phase==="regular" && g.managerEmployment?.status!=="fired";
  const time=(f:Pick<EuropeanGame,"round">)=>cupDate(g,f.round)+" · "+t("после тура ","after round ")+cupRound(g,f.round);
  const schedule=[...new Set(cup.games.map(f=>f.round))];
  const show=round||cup.games.find(f=>!f.goals)?.round||last.round;
  const rank=table.findIndex(a=>a.id===g.user)+1;
  const club=(key:string)=><span className="ec-club"><Badge id={key}/><span>{name(key)}<small>{leagues[g.teams.find(t=>t.id===key)?.competition??worldClub(key)!.league].en}</small></span></span>;
  const fixture=(f:EuropeanGame)=>{
    const lead=f.leg===2 && cup.games.find(m=>m.leg===1 && m.stage===f.stage && m.home===f.away)?.goals;
    return <article key={f.round+f.home} className={owns(g.user,f)?"ec-own":""}>
      <small>{time(f)} · {stageName(f.stage,ru)}{f.leg?" · "+t("Матч ","Leg ")+f.leg:""}</small>
      <div className="ec-pair"><span title={name(f.home)}>{f.home}<Badge id={f.home}/></span><b>{score(f)}</b><span title={name(f.away)}><Badge id={f.away}/>{f.away}</span></div>
      {lead && <small>{f.goals?t("Сумма","Aggregate")+" "+(lead[1]+f.goals[0])+" – "+(lead[0]+f.goals[1])+" · "+winnerOf(cup,f):t("Первый матч ","First leg ")+lead[1]+" – "+lead[0]}</small>}
      {f.shots && <small>{t("Броски","Shots")} · {f.shots.join(" – ")}</small>}
    </article>
  };
  if(live)return createPortal(<div className="matchday-window"><KeyMatch ru={ru} side={live.home===g.user?0:1}
    createMatch={()=>{
      const [home,away]=cupTeams(g,live);
      return new SpatialMatch(home,away,cupSeed(g,live),!!live.stage,{presentation:true,openingDraw:true,clockRate:2,
        aggregate:cupRules(cup,live)});
    }} finishLabel={t("Вернуться к еврокубкам","Return to European cups")}
    again={m=>{
      if(!m.done)return;
      let saved=false;
      edit(current=>{playEuropeanFixture(current,id,live,m.result);saved=true});
      if(saved)setLive(undefined);
    }}/></div>,document.body);
  return <section className={"ec-page "+id}>
    <header><span>{t("Еврокубки","European cups")}</span><b>{g.year} / {String(g.year+1).slice(-2)}</b></header>
    <div className="ec-switch">{(["chl","ihl"] as const).map(key=>
      <button key={key} aria-pressed={!davos&&key===id} onClick={()=>{setDavos(false);choose(key);selectRound(0);setView(season[key].games.some(m=>m.stage)?"playoffs":"table")}}>
        {key==="chl"?<Trophy/>:<Globe2/>}<span>{cupTitle(key,ru)}<small>{clubCount(season[key].field.length)}{key===own.id?" · "+t("Ваш турнир","Your competition"):""}</small></span>
      </button>)}{season.spengler&&<button aria-pressed={davos} onClick={()=>setDavos(true)}><Trophy/><span>{davosTitle(ru)}<small>{ru?"Давос · 26–31 дек":"Davos · 26–31 Dec"}</small></span></button>}</div>
    {davos&&season.spengler?<Spengler game={g} edit={edit} go={go}/>:<>
    <div className="ec-hero">
      <div><small>{cup.champion?t("Чемпион","Champion"):mine?(next?t("Ближайшая встреча","Next fixture"):t("Последняя игра","Last fixture")):stageName(last.stage,ru)}</small>
        <h1>{cup.champion?<><Badge id={cup.champion} size={65}/>{name(cup.champion)}</>:featured?
          <><Badge id={featured.home} size={56}/>{featured.home} <em>{score(featured)}</em> {featured.away}<Badge id={featured.away} size={56}/></>:cupTitle(id,ru)}</h1>
        {featured && !cup.champion && <p>{name(featured.home)} · {name(featured.away)}<br/>{stageName(featured.stage,ru)} · {time(featured)}{featured.leg?" · "+t("Матч ","Leg ")+featured.leg:""}</p>}
      </div>
      <div>{ready&&next ? g.strategySeason!==g.year?<button onClick={()=>go("strategy")}>{t("Выбрать стратегию","Choose strategy")}</button>:
        <><button onClick={()=>setLive(next)}><Play size={16}/> {t("Сыграть в 3D","Play in 3D")}</button>
        <button onClick={()=>edit(game=>playEuropeanFixture(game,id,next))}>{t("Быстрый результат","Quick sim")}</button></>:
        mine?<><small>{t("Общий этап","League phase")}</small><strong>#{rank} · {table[rank-1].pts} {t("очк.","pts")}</strong></>:<strong>{table.length} → 16</strong>}</div>
    </div>
    <p>{t("Шесть соперников, три игры дома. 16 лучших выходят в плей-офф.","Six different opponents, three home games. The top 16 advance.")}
      {" "}{id==="chl"?t("До финала играют дома и в гостях. При равной сумме шайб после ответной встречи — 10 минут 3 на 3, затем по пять буллитов.","Two legs before the final. If level on aggregate, play 10 minutes of 3-on-3, then a five-round shootout."):t("В плей-офф одна игра на вылет.","Single-elimination playoffs.")}
    </p>
    <div className="ec-layout"><div className="ec-data">
      <div className="ec-tabs">{(["table","games","playoffs"] as const).map((v,i)=>
        <button key={v} onClick={()=>setView(v)} aria-pressed={view===v}>{[t("Таблица","Standings"),t("Матчи","Fixtures"),t("Плей-офф","Playoffs")][i]}</button>)}</div>
      {view==="table"?<div className="ec-scroll"><table>
        <thead><tr>{["#",t("Клуб","Club"),t("И","GP"),t("В","W"),t("Шайбы","GF – GA"),t("О","PTS")].map(s=><th key={s}>{s}</th>)}</tr></thead>
        <tbody>{table.map((row,i)=><tr key={row.id} className={(row.id===g.user?"ec-own ":"")+(i===15?"ec-cut":"")}>
          <td>{i+1}</td><td>{club(row.id)}</td><td>{row.gp}</td><td>{row.w}</td><td>{row.gf} – {row.ga}</td><td><b>{row.pts}</b></td></tr>)}</tbody></table></div>:
       view==="games"?<><div className="ec-days">{schedule.map((r,i)=><button key={r} title={time({round:r})} onClick={()=>selectRound(r)} aria-pressed={r===show}>{i+1}</button>)}</div>
         <div className="ec-ties">{cup.games.filter(f=>f.round===show).map(fixture)}</div></>:
         last.stage===0?<p>{t("Пары определятся по итогам общего этапа.","The draw follows the league phase.")}</p>:
           [4,3,2,1].map(s=><div key={s} className="ec-ties">{cup.games.filter(f=>f.stage===s).sort((a,b)=>[a.home,a.away].sort().join().localeCompare([b.home,b.away].sort().join())).map(fixture)}</div>)}
    </div>
    <aside><h3>{mine?t("Путь клуба","Club fixtures"):t("Квалификация","Qualification")}</h3>
      <p>{t("В вашей лиге мест в ЛЧ","CHL places in your league")} · {g.teams.filter(t=>season.chl.field.includes(t.id)).length}<br/>{t("В первом сезоне участвуют 24 клуба розыгрыша 2026/27. Затем действуют квоты лиг и отдельное место для победителя. Остальные играют в Международной лиге.","The 2026/27 field is followed by league berths and a place for the defending champion. Other clubs enter the International League.")}</p>
      {mine && <p>{t("Сыграйте после указанного тура. При продолжении календаря оставшиеся встречи пройдут автоматически.","Play after the listed round. Remaining fixtures simulate automatically as the calendar advances.")}</p>}
      {games.map(fixture)}
      {!!season.past.length && <h3>{t("Чемпионы","Champions")}</h3>}
      {[...season.past].reverse().map(h=><article key={h.year}>{h.year}/{String(h.year+1).slice(-2)} {club(h[id])}</article>)}
    </aside></div></>}
  </section>;
}
