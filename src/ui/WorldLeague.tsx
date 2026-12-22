import { useState } from "react";
import { clubTitle } from "../engine/worldRules";
import type { Game, Player, Team, Series } from "../engine/types";
import { leagues, seriesFormat, trophy, qualification, type LeagueId } from "../engine/worldRules";
import { standings } from "../engine/season";
import { callUpFromFarm, sendToFarm } from "../engine/roster";
import { portraitUrl } from "./portrait";
import { Crest } from "./components";
import { ClubLink } from "./links";

export function stageLabel(id:LeagueId, i:number, ru:boolean){
  const n=i+(leagues[id].direct===leagues[id].seeds?1:id==="NL"?-1:0);
  if(n<=0){
    if(id==="KHL")return ru?"1/8 финала":"Round of 16";
    return (ru?"Квалификация":"Play-in")+(id==="NL"?" "+(i+1):"");
  }
  return (ru?["","Четвертьфинал","Полуфинал","Финал"]:["","Quarterfinals","Semifinals","Final"])[n];
}
export function seriesScore(g:Game,s:Series){
  if(g.competition!=="EIHL")return s.wins;
  const total=[0,0];
  for(const game of s.games)for(let i=0;i<2;i++)total[i]+=game.goals[game.home===s.a?i:1-i];
  return total;
}

export function WorldBracket({game:g}:{game:Game}){
  const id=g.competition!,ru=g.language==="ru";
  const [detail,setDetail] = useState("");
  return <section className="world-cup">
    <h3>{trophy(id,ru)}</h3>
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
  const id=g.competition!,ru=g.language==="ru",league=leagues[id];
  const table=standings(g.teams.filter(t=>t.conference===team.conference));
  const pos=table.indexOf(team)+1;
  const cutoff=id==="KHL"?8:league.seeds;
  const q=qualification(team,pos);
  const latest=g.bracket.flat().filter(s=>s.a===team.id||s.b===team.id).at(-1);
  const margin=team.record.pts-table[cutoff-1].record.pts;
  return <section className="world-race">
    <h3>{trophy(id,ru)} · {id==="KHL"?team.conference:league.en}</h3>
    <p>{latest?stageLabel(id,g.bracket.findIndex(r=>r.includes(latest)),ru)+" · "+latest.a+" "+seriesScore(g,latest).join(" – ")+" "+latest.b:
      (ru?"Проходное место":"Cut line")+" #"+cutoff+" · "+(margin>0?"+":"")+margin+" "+(ru?"очк.":"pts")}</p>
    {table.map((t,i)=>[pos-1,cutoff-2,cutoff-1,cutoff].includes(i)&&<div key={t.id} className={t===team?"mine":""}>
      <small>#{i+1}</small><Crest team={t} size={26}/><ClubLink id={t.id} crest={0}>{t.name}</ClubLink><b>{t.record.pts}</b>
    </div>)}
    <small>{ru?"Матчи":"Games"} · {team.record.gp} / {league.games} {team.record.gp>0&&" · "+(q==="out"?(ru?"Вне зоны":"Outside field"):q==="playin"?(ru?"Квалификация":"Play-in"):(ru?"Плей-офф":"Playoffs"))}</small>
  </section>;
}

export function WorldAcademy({game:g,edit,onPlayer}:{game:Game;edit:(fn:(g:Game)=>void)=>void;onPlayer:(p:Player)=>void}){
  const club=g.teams.find(t=>t.id===g.user)!,ru=g.language==="ru";
  const players=[...club.players.filter(p=>p.age<=23),...(club.farm??[])].sort((a,b)=>a.age-b.age||b.ovr-a.ovr);
  return <section className="world-academy">
    <h1>{ru?"Молодёжь и резерв":"Youth & reserves"}</h1>
    <p>{club.name} · {ru?"Игроки основы до 23 лет включительно и весь резерв клуба. Вызов в основу учитывает бюджет команды.":"First-team players aged 23 and under and all reserves. Call-ups count against your budget."}</p>
    {players.map(p=>{
      const active=club.players.includes(p);
      return <article key={p.id}><img alt="" src={portraitUrl(p)}/>
        <button onClick={()=>onPlayer(p)}>{p.name}</button><small>{p.pos} · {p.age} {ru?"лет":"yrs"}</small>
        <b>{p.ovr} OVR</b><span>${p.salary}M</span><button onClick={()=>edit(world=>(active?sendToFarm:callUpFromFarm)(world,p.id))}>
          {active?(ru?"В резерв":"To reserves"):(ru?"В основу":"Call up")}</button></article>;
    })}
    {!players.length&&<p>{ru?"В резерве и молодёжной группе нет игроков.":"No youth players or reserves."}</p>}
  </section>;
}
