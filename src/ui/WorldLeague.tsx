import {LicenceList} from "./EuropeanOffice";
import {tradeDeadlineDate} from "../engine/leagueMarket";
import {pathway,eligible} from "../engine/promotion";
import { useState } from "react";
import { clubTitle,domesticName } from "../engine/worldRules";
import type { Game, Team, Series } from "../engine/types";
import { clubGames, leagues, seriesFormat, trophy, qualification, type LeagueId } from "../engine/worldRules";
import { raceSnapshot } from "../engine/domesticRace";
export { WorldAcademy } from "./WorldAcademy";

import { Crest } from "./components";
import { ClubLink } from "./links";

export function stageLabel(id:LeagueId, i:number, ru:boolean){
  const n=i+(id==="NED2"||id==="MESTIS"?2:id==="VHL"?0:leagues[id].direct===leagues[id].seeds?1:id==="NL"?-1:0);
  if(n<=0){
    if(id==="KHL"||id==="VHL")return ru?"1/8 финала":"Round of 16";
    return (ru?"Квалификация":"Play-in")+(id==="NL"?" "+(i+1):"");
  }
  return (ru?["","Четвертьфинал","Полуфинал","Финал"]:["","Quarterfinals","Semifinals","Final"])[n];
}
export function seriesScore(g:Game,s:Series){
  if(g.competition!=="EIHL"&&g.competition!=="NIHL")return s.wins;
  const total=[0,0];
  for(const game of s.games)for(let i=0;i<2;i++)total[i]+=game.goals[game.home===s.a?i:1-i];
  return total;
}

export function WorldBracket({game:g}:{game:Game}){
  const id=g.competition!,ru=g.language==="ru";
  const [detail,setDetail] = useState("");
  return <section className="world-cup">
    <h3>{id==="MESTIS"?domesticName(g,ru):trophy(id,ru)}</h3>
    {!g.bracket.length&&<p>{ru?"Сетка появится после регулярного чемпионата. Команд в плей-офф":"The bracket opens after the regular season. Playoff field"} · {leagues[id].seeds}</p>}
    <div>{g.bracket.map((round,i)=>{
      const mode=seriesFormat(id,i);
      return <section key={i}>
        <h4>{stageLabel(id,i,ru)}</h4>
        <small>{mode==="aggregate"?(ru?"Сумма голов":"Aggregate goals"):mode==="points"?(ru?"Две встречи":"Two games"):mode===1?(ru?"Один матч":"Single game"):(ru?"До побед":"Wins needed")+" · "+mode}</small>
        <div>{round.map(s=>{
          const score=seriesScore(g,s);
          const ref=g.year+"-"+i+"-"+s.a+"-"+s.b;
          const full=(key:string)=>clubTitle(g.teams.find(t=>t.id===key)!);
          return <article key={s.a} className={s.a===g.user||s.b===g.user?"mine":""}>
            <button type="button" className="series-toggle" aria-expanded={detail===ref}
              title={full(s.a)+" · "+full(s.b)}
              aria-label={(ru?"Матчи серии":"Series results")+" · "+full(s.a)+" "+score[0]+" – "+score[1]+" "+full(s.b)}
              onClick={()=>setDetail(detail===ref?"":ref)}/>
            {[s.a,s.b].map((key,j)=>{
              const club=g.teams.find(t=>t.id===key)!;
              return <div key={key} className={key===s.winner?"won":""} title={clubTitle(club)}>
                <Crest team={club} size={29}/><span>{club.id}</span>
                {key===s.tiebreak&&<small>{ru?"ОТ":"OT"}</small>}
                <b>{score[j]}</b>
              </div>
            })}
            {detail===ref&&<aside>
              <strong>{full(s.a)} · {full(s.b)}</strong>
              {!s.games.length&&<small>{ru?"Ожидается первая игра":"No games played"}</small>}
              {s.games.map((m,k)=><p key={k}>
                <small>{m.date??(ru?"Матч ":"Game ")+(k+1)}{m.so?(ru?" · Б":" · SO"):m.ot?(ru?" · ОТ":" · OT"):""}</small>
                <span>{m.home}<b>{m.goals.join("–")}</b>{m.away}</span>
              </p>)}
              {s.tiebreak&&<small>{ru?"Победитель в решающем ОТ":"Deciding OT winner"} · {s.tiebreak}</small>}
            </aside>}
          </article>;
        })}</div>
      </section>;
    })}</div>
  </section>;
}

function RuleBook({game:g,team}:{game:Game;team:Team}) {
  const id=g.competition!,league=leagues[id],ru=g.language==="ru";
  const l=(r:string,en:string)=>ru?r:en;
  const path=pathway(id);
  const rounds=id==="NL"?5:id==="NED2"||id==="MESTIS"?2:league.direct===league.seeds&&league.seeds===8?3:4;
  const criterion=id==="EIHL"?l("Победы в основное время, все победы, личные встречи","Regulation wins, wins, head-to-head"):
    ["DEL","DEL2","SHL","HA"].includes(id)?l("Разница шайб, забитые голы","Goal difference, goals scored"):l("Победы в основное время, все победы","Regulation wins, wins");
  return <details className="wr-rulebook"><summary>{l("Регламент лиги","League rules")} · {domesticName(g,ru)}</summary>
    <dl>
      <LicenceList game={g} team={team}/>
      <dt>{l("Дедлайн переходов","Transfer deadline")}</dt><dd>{tradeDeadlineDate(g.year,id)}</dd>
      <dt>{l("Очки за победу / в ОТ / поражение в ОТ","Points for win / OT win / OT loss")}</dt><dd>{league.points} / 2 / 1</dd>
      <dt>{l("При равенстве очков","Tiebreakers")}</dt><dd>{criterion}</dd>
      <dt>{l("Выход в плей-офф","Postseason")}</dt><dd>{id==="KHL"?l("8 из каждой конференции","8 per conference"):id==="NED2"?l("2 из каждой группы","2 per pool"):
        league.seeds===league.direct?league.seeds:league.direct+" + "+(league.seeds-league.direct)+" "+l("в квалификации","in play-in")}</dd>
      {Array.from({length:rounds},(_,i)=>{
        const mode=seriesFormat(id,i);
        return <div key={i}><dt>{stageLabel(id,i,ru)}</dt><dd>{mode==="aggregate"?l("Сумма голов за два матча","Two-leg aggregate"):mode==="points"?l("Две игры и решающий ОТ при равенстве","Two games, deciding OT if tied"):mode===1?l("Один матч","Single game"):l("Побед для прохода","Wins needed")+" · "+mode}</dd></div>
      })}
      <dt>{l("Смена дивизиона","Division movement")}</dt><dd>{!path?l("Нет перехода между дивизионами","No automatic movement"):path.upper===id?l("Возможен вылет","Relegation possible"):eligible(g,team.id)?l("Допущен к повышению","Eligible for promotion"):l("Нет допуска к повышению","Not eligible for promotion")}</dd>
    </dl>
  </details>
}

export function WorldRace({game:g,team}:{game:Game;team:Team}){
  const id=g.competition!,ru=g.language==="ru";
  const {rank,markers,remaining,ceiling,eliminated,opponent}=raceSnapshot(g,team);
  const q=qualification(team,rank);
  const club=(key:string)=>{
    const t=g.teams.find(t=>t.id===key);
    return t?<span className="wr-club"><Crest team={t} size={33}/><ClubLink id={key} crest={0}>{t.name}</ClubLink></span>:null;
  };
  if(g.phase!=="regular"){
    const path=g.bracket.flatMap((round,i)=>round.filter(s=>s.a===team.id||s.b===team.id).map(s=>({i,s})));
    const winner=g.bracket.at(-1)?.length===1?g.bracket.at(-1)![0].winner:undefined;
    return <section className="world-race">
      <RuleBook game={g} team={team}/>
      {winner&&<header><small>Champion</small>{club(winner)}</header>}
      {!path.length&&<p>{q==="out"?"The club missed the playoffs.":"Playoffs"}</p>}
      {path.map(({i,s})=>{
        const ours=s.a===team.id?0:1,score=seriesScore(g,s);
        return <article key={i}>
          <small>{stageLabel(id,i,ru)}</small>
          {club(ours?s.a:s.b)}
          <strong>{score[ours]} – {score[1-ours]}</strong>
          <small>{s.winner?s.winner===team.id?"Won":"Lost":"In progress"}</small>
        </article>
      })}
    </section>
  }
  return <section className="world-race">
    <header>
      <Crest team={team} size={48}/>
      <section><small>{domesticName(g,ru)}{(id==="KHL"||id==="NED2")&&" · "+team.conference}</small>
        <h3>{!team.record.gp?trophy(id,ru):eliminated?"Eliminated from playoff contention":q==="out"?"Outside the playoffs":q==="playin"?"Play-in":"Playoffs"}</h3>
      </section>
      {team.record.gp>0&&<strong>#{rank}</strong>}
    </header>
    <RuleBook game={g} team={team}/>
    <section className="wr-meter">
      <small><span>Games</span> · {team.record.gp} / {clubGames(id,team)}</small>
      <b>{team.record.pts} <span>PTS</span></b>
      <i><i style={{width:Math.min(100,100*team.record.gp/clubGames(id,team))+"%"}}/></i>
    </section>
    {markers.map(({place,peer,gap,headToHead},i)=><article key={place}>
      <small><span>{i===0?"Playoffs":"Play-in"}</span> · #{place}</small>
      {team.record.gp>0 && peer ? <>
        {club(peer.id)}
        <strong className={gap>0?"ahead":gap<0?"behind":""}>{gap>0?"+":""}{gap||"Tied"}{gap!==0&&" PTS"}</strong>
        <small>{peer.record.pts} PTS · {peer.record.gp} GP{headToHead>0&&" · H2H ×"+headToHead}</small>
      </>:<b>{i===0?1:markers[0].place+1} – {place}</b>}
    </article>)}
    {opponent&&<div className="wr-projected"><small>{ru?"Первый раунд по текущей таблице":"Projected first round"}</small>{club(opponent)}</div>}
    <small>{ru?`Осталось матчей — ${remaining}. Максимум за сезон — ${ceiling} очк.`:`${remaining} games left. Maximum possible finish — ${ceiling} pts.`}</small>
  </section>;
}
