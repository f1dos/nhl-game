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
