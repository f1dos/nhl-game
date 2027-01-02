import { nationalTable } from "../engine/crossLeague";
import { gateQuote } from "../engine/clubOperations";
import { funds, payrollLimit, wageMarkets, wageBreakdown, homeSample, developmentSupport } from "../engine/europePay";
import { europeanPlan } from "../engine/payrollPlan";
import { northCareer } from "../engine/expandedRules";
import { developmentAge } from "../engine/expandedRules";
import {playoffRounds} from "../engine/worldRules";
import {LicenceList} from "./EuropeanOffice";
import {tradeDeadlineDate} from "../engine/leagueMarket";
import {pathway,eligible} from "../engine/promotion";
import { useState } from "react";
import { clubTitle,domesticName } from "../engine/worldRules";
import type { Game, Team } from "../engine/types";
import { clubGames, isSecondDivision, leagues, seriesFormat, trophy, qualification, displayedSeries, type LeagueId } from "../engine/worldRules";
import { raceSnapshot } from "../engine/domesticRace";
export { WorldAcademy } from "./WorldAcademy";

import { Crest } from "./components";
import { ClubLink } from "./links";

export function stageLabel(id:LeagueId, i:number, ru:boolean){
  if(i===0&&["HET","OBER","AHL"].includes(id))return ru?"Квалификация":"Play-in";
  const n=4-playoffRounds(id)+i;
  if(n===-1&&id!=="NL")return ru?"Предварительный раунд":"First round";
  if(n<=0){
    if(!["NL","LIIGA","SHL","HA","ELH","DEL","DEL2","ICE","SVK","SHL2","ALPS","SL","MAXA","FRA2","BELR","USHL"].includes(id))return ru?"1/8 финала":"Round of 16";
    return (ru?"Квалификация":"Play-in")+(id==="NL"?" "+(i+1):"");
  }
  return (ru?["","Четвертьфинал","Полуфинал","Финал"]:["","Quarterfinals","Semifinals","Final"])[n];
}
export const seriesScore=displayedSeries;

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
        <small>{mode==="aggregate"?(ru?"Сумма голов":"Aggregate goals"):mode===1?(ru?"Один матч":"Single game"):(ru?"До побед":"Wins needed")+" · "+mode}</small>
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
  const maxAge=developmentAge(id),shared=nationalTable(g);
  const payroll=wageBreakdown(team),gate=homeSample(team);
  const future=northCareer(id)?undefined:europeanPlan(g,team,1);
  const match=team.id===g.user&&(!northCareer(id)||isSecondDivision(id))?gateQuote(g,undefined):undefined;
  const support=developmentSupport(id);

  const rounds=playoffRounds(id);
  const criterion=id==="ELH"||id==="MAXA"?l("По ходу сезона — разница шайб и голы. После последнего тура сначала сравниваются очки, разница шайб и голы в личных встречах.","During the season, goal difference then goals scored. After the last round, head-to-head points, goal difference and goals scored come first."):
    id==="NL"||id==="SL"?l("Очки в личных встречах с равным числом игр дома и в гостях, затем общая разница шайб и голы","Head-to-head points over equal home and away games, then overall goal difference and goals scored"):
    id==="LAT2"||id==="OHLV"?l("Личные встречи, все победы, разница шайб, голы","Head-to-head, wins, goal difference, goals scored"):
    id==="POL2"?l("Личные встречи, разница шайб, голы, победы в основное время","Head-to-head points and margin, goal difference, goals scored, regulation wins"):
    id==="EIHL"?l("Победы в основное время, все победы, личные встречи","Regulation wins, wins, head-to-head"):
    id==="DEL2"?l("Разница шайб, голы, личные встречи","Goal difference, goals scored, head-to-head"):
    ["DEL","SHL","HA"].includes(id)?l("Разница шайб, забитые голы","Goal difference, goals scored"):l("Победы в основное время, все победы","Regulation wins, wins");
  return <>{shared.length>0&&<details className="wr-rulebook"><summary>OB I · {l("Чемпионат Венгрии","Hungarian championship")}</summary>
    <p>{l("Очные встречи венгерских команд идут в зачёт обоих турниров.","Head-to-head results between Hungarian clubs count in both competitions.")}</p>
    {shared.map(({team:t,gp,gf,ga,pts},i)=><article key={t.id}>
      <small>#{i+1}</small><Crest team={t} size={26}/><b translate="no">{t.name}</b>
      <small>{gp} GP · {gf}–{ga}</small><strong>{pts} PTS</strong>
    </article>)}
  </details>}
  {id==="DEL2"&&<p>{l("Места 11–14 играют за сохранение места. При отрыве в 11–20 очков старшему посеву нужны три победы, при большем отрыве — две. Сопернику всегда нужны четыре.","Seeds 11–14 play down. The higher seed needs three wins with an 11–20 point lead or two with a larger lead. The lower seed always needs four.")}</p>}
  {id==="OBER"&&<p>{l("Север — 44 матча, юг — 52. Первые шесть в каждой группе выходят в 1/8 финала, места 7–10 играют до двух побед. Затем север встречается с югом.","North plays 44 games and South plays 52. The top six in each pool advance. Seeds 7–10 play best-of-three qualifiers before the North–South round of 16.")}</p>}
  {id==="HTV"&&<p>{l("Девять групп, четыре региона. В каждом регионе выходят лидеры групп и лучшие по очкам за матч. Четыре победителя регионов получают места в Hockeyettan.","Nine pools across four regions. Pool leaders qualify first. Points per game decide remaining regional berths. All four regional winners earn promotion to Hockeyettan.")}</p>}
  {id==="HET"&&<p>{l("Серии за сохранение места до трёх побед. В группе из 19 клубов играют 18-е и 19-е места. При 20 клубах играют 17-е с 20-м и 18-е с 19-м.","Best-of-five playdowns. In a 19-team pool, 18th faces 19th. In a 20-team pool, 17th faces 20th and 18th faces 19th.")}</p>}
  {id==="HUN2"&&!team.legacyDraw&&<p>{l("После 12 игр три лучшие команды каждой конференции выходят в верхнюю группу. Стартовые очки — 3, 2, 1 в верхней группе и 3, 2, 1, 0 в нижней. После одного круга в плей-офф сыграют вся верхняя шестёрка и две лучшие команды нижней группы.","After 12 games the top three in each conference enter the upper pool on 3, 2 and 1 points. The other four start on 3, 2, 1 and 0. After one round robin the upper six and the lower pool’s top two advance.")}</p>}
  {id==="POL2"&&g.teams.some(t=>t.postseasonBarred)&&<p>{l("В сезоне 2026/27 Opole United участвует только в регулярном чемпионате. Остальные четыре клуба играют в полуфиналах.","Opole United is ineligible for the 2026/27 playoffs. The other four clubs qualify for the semifinals.")}</p>}
  {id==="ROU"&&<p>{l("После 14 матчей лига делится на две четвёрки. В каждой стартуют с 3, 2, 1 и 0 очками. Первая играет шесть матчей, вторая — двенадцать.","After 14 games the league splits into two groups of four. Seeds start on 3, 2, 1 and 0 points. The upper pool plays six games and the lower pool twelve.")}</p>}
  <details className="wr-rulebook"><summary>{l("Регламент лиги","League rules")} · {domesticName(g,ru)}</summary>
    <dl>
      <LicenceList game={g} team={team}/>
      <dt>{l("Бюджет состава в игре","In-game roster budget")}</dt><dd>{funds(payrollLimit(g,team),g)}</dd>
      <dt>{maxAge||support?l("Ориентир поддержки в год","Typical yearly support"):l("Ориентир зарплаты в лиге","Typical league salary")}</dt><dd>≈ {funds(wageMarkets[id][1]/1000,g)}</dd>
      {maxAge&&<><dt>{l("Предельный возраст в игре","Age ceiling in this career")}</dt><dd>{maxAge}</dd></>}
      {team.split&&<><dt>{l("Второй этап","Second phase")}</dt><dd>{team.split.seed<=(id==="HUN2"?6:4)?l("Верхняя группа","Upper pool"):l("Нижняя группа","Lower pool")} · {team.split.points} PTS</dd></>}
      <dt>{l("Дедлайн переходов","Transfer deadline")}</dt><dd>{tradeDeadlineDate(g.year,id)}</dd>
      <dt>{l("Очки за победу / в ОТ / поражение в ОТ","Points for win / OT win / OT loss")}</dt><dd>{league.points} / 2 / 1</dd>
      {(id==="NL"||id==="SL")&&<><dt>{l("Переходы игроков со швейцарским статусом","Swiss-status transfers")}</dt><dd>{g.year+1}-02-01</dd></>}
      <dt>{l("При равенстве очков","Tiebreakers")}</dt><dd>{criterion}</dd>
      <dt>{l("Выход в плей-офф","Postseason")}</dt><dd>{id==="KHL"?l("8 из каждой конференции","8 per conference"):id==="NED2"?l("2 из каждой группы","2 per pool"):
        league.seeds===league.direct?league.seeds:league.direct+" + "+(league.seeds-league.direct)+" "+l("в квалификации","in play-in")}</dd>
      {Array.from({length:rounds},(_,i)=>{
        const mode=seriesFormat(id,i);
        return <div key={i}><dt>{stageLabel(id,i,ru)}</dt><dd>{mode==="aggregate"?l("Сумма голов за два матча","Two-leg aggregate"):mode===1?l("Один матч","Single game"):l("Побед для прохода","Wins needed")+" · "+mode}</dd></div>
      })}
      <dt>{l("Смена дивизиона","Division movement")}</dt><dd>{id==="NOR"&&g.teams.length===9?l("Расширение до 10 клубов без вылета","Expansion to 10 clubs, no relegation"):!path?l("Нет перехода между дивизионами","No automatic movement"):path.upper===id?l("Возможен вылет","Relegation possible"):eligible(g,team.id)?l("Допущен к повышению","Eligible for promotion"):l("Нет допуска к повышению","Not eligible for promotion")}</dd>
    </dl>
  </details>
  {(!northCareer(id)||isSecondDivision(id))&&<details className="wr-rulebook wr-financials">
    <summary>{l("Финансы клуба","Club finances")}<b>{funds(payroll.first+payroll.reserves,g)}</b></summary>
    <div className="wr-salary-share" aria-hidden="true"><i style={{width:100*payroll.first/Math.max(.000001,payroll.first+payroll.reserves)+"%"}}/></div>
    <dl>
      <dt>{l("Основной состав","Senior squad")}</dt><dd>{funds(payroll.first,g)}</dd>
      <dt>{l("Резерв","Reserves")}</dt><dd>{funds(payroll.reserves,g)}</dd>
      {future&&<>
        <dt>{l("Контракты на следующий сезон","Next season commitments")}</dt><dd>{funds(future.committed,g)}</dd>
        <dt>{l("Вакансии и оценка затрат","Open spots and estimated cost")}</dt><dd>{future.holes} · {funds(future.fill,g)}</dd>
        <dt>{l("Резерв на замены","Injury cover reserve")}</dt><dd>{funds(future.buffer,g)}</dd>
        <dt>{l("Остаток бюджета на следующий сезон","Projected room next season")}</dt><dd>{funds(future.room,g)}</dd>
      </>}
      {payroll.source&&<>
        <dt>{l("Опубликованные суммы","Reported wages")}</dt><dd>{payroll.documented} / {payroll.count}</dd>
        <dt>{l("Оценки EuroCap","EuroCap estimates")}</dt><dd>{payroll.estimates} / {payroll.count}</dd>
      </>}
      <dt>{support?l("Поддержка игроков по модели игры","Modelled player allowances"):l("Контракты по модели игры","Simulated contracts")}</dt><dd>{payroll.simulation} / {payroll.count}</dd>
      {gate&&<><dt>{l("Зрителей дома за матч","Average home crowd")} · 2026/27</dt><dd><a href={gate.source} target="_blank" rel="noopener noreferrer">{gate.average.toLocaleString(ru?"ru":"en")} · {gate.games} {l("дом. матчей","home games")}</a></dd></>}
      {match&&<><dt>{l("Прогноз на домашний матч","Home gate forecast")}</dt><dd>≈ {match.attendance.toLocaleString(ru?"ru":"en")} × {funds(match.ticket/1e6,g)} = {funds(match.income/1e6,g)}</dd></>}
    </dl>
    <p>{support?l("Выплаты включают игровую оценку стипендий и покрытия расходов.","Player support includes simulated stipends and expense allowances."):l("Указаны годовые затраты клуба на контракты.","Figures show annual contract costs to the club.")} {payroll.source&&<a href="https://eurocaphockey.com/methodology.html" target="_blank" rel="noopener noreferrer">EuroCap 2026/27</a>}</p>
  </details>}</>
}

export function WorldRace({game:g,team}:{game:Game;team:Team}){
  const id=g.competition!,ru=g.language==="ru";
  const {rank,markers,remaining,ceiling,eliminated,opponent}=raceSnapshot(g,team);
  const q=qualification(team,rank);
  const preSplit=id==="HUN2"&&!team.split&&!team.legacyDraw;
  const pool=ru?"Верхняя группа":"Upper pool";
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
        <h3>{!team.record.gp?trophy(id,ru):preSplit?(rank<=3?pool:ru?"Нижняя группа":"Lower pool"):team.postseasonBarred?(ru?"Вне зачёта плей-офф":"Regular season only"):eliminated?"Eliminated from playoff contention":q==="out"?"Outside the playoffs":q==="playin"?"Play-in":"Playoffs"}</h3>
      </section>
      {team.record.gp>0&&<strong>#{rank}</strong>}
    </header>
    <RuleBook game={g} team={team}/>
    <section className="wr-meter">
      <small><span>Games</span> · {team.record.gp} / {clubGames(id,team)}</small>
      <b>{team.split?.points??team.record.pts} <span>PTS</span></b>
      <i><i style={{width:Math.min(100,100*team.record.gp/clubGames(id,team))+"%"}}/></i>
    </section>
    {!team.postseasonBarred&&markers.map(({place,peer,gap,headToHead},i)=><article key={place}>
      <small><span>{preSplit?pool:i===0?"Playoffs":"Play-in"}</span> · #{place}</small>
      {team.record.gp>0 && peer ? <>
        {club(peer.id)}
        <strong className={gap>0?"ahead":gap<0?"behind":""}>{gap>0?"+":""}{gap||"Tied"}{gap!==0&&" PTS"}</strong>
        <small>{peer.split?.points??peer.record.pts} PTS · {peer.record.gp} GP{headToHead>0&&" · H2H ×"+headToHead}</small>
      </>:<b>{i===0?1:markers[0].place+1} – {place}</b>}
    </article>)}
    {opponent&&<div className="wr-projected"><small>{ru?"Первый раунд по текущей таблице":"Projected first round"}</small>{club(opponent)}</div>}
    <small>{preSplit?(ru?"Первый этап · ":"First phase · "):""}{ru?`Осталось матчей — ${remaining}. Максимум за сезон — ${ceiling} очк.`:`${remaining} games left. Maximum possible finish — ${ceiling} pts.`}</small>
  </section>;
}
