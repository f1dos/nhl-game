import { intlLocale } from "../i18n/locales";
import { clubTitle, trophy, domesticName } from "../engine/worldRules";
import { stageLabel, seriesScore } from "./WorldLeague";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Trophy } from "lucide-react";
import { honours } from "../engine/awards";
import { standings } from "../engine/season";
import { recommendedPlan } from "../engine/franchiseWorld";
import { strategyLabels } from "../engine/strategy";
import type { Game, FranchiseStrategy } from "../engine/types";
import { Crest } from "./components";
import DivisionRace from "./DivisionRace";
import { SeasonCupTree } from "./LeagueStandings";
import { portraitUrl } from "./portrait";

import CoachRecord from "./CoachRecord";
const stages = ["league","awards","club","board"] as const;

export default function SeasonSummit({game, edit, finish}: {
  game: Game; edit: (fn: (g: Game) => void) => void; finish: () => void;
}) {
  const STRATEGY_LABELS=strategyLabels(game);
  const AWARDS=honours(game);
  const lang = game.language === "ru" ? "ru" : "en";
  const tr = (ru:string,en:string) => lang === "ru" ? ru : en;
  const club = game.teams.find(t => t.id === game.user)!;
  const entry = game.seasonSummit?.year === game.year ? game.seasonSummit : undefined;
  const stage = entry?.stage ?? "league";
  const index = stages.findIndex(s => s === stage);
  const final = game.bracket.at(-1)?.[0];
  const champion = game.teams.find(t => t.id === (final?.winner ?? game.history.find(h=>h.year === game.year)?.champion));
  const awards = (game.awards ?? []).filter(a=>a.year === game.year);
  const clubAwards = awards.filter(a=>a.team===club.id);
  const objectives = (game.franchiseObjectives ?? []).filter(o=>o.season === game.year);
  const met = objectives.filter(o=>o.completed).length;
  const series = game.bracket.flat().filter(s=>s.a === club.id || s.b === club.id);
  const recommended = recommendedPlan(game, club, true);
  const [proposal,setProposal] = useState<FranchiseStrategy>(entry?.plan ?? recommended);
  const status = game.managerEmployment?.status;
  const fired = status === "fired";
  const titleOfCup=game.competition==="MESTIS"?domesticName(game,lang==="ru"):trophy(game.competition,lang==="ru");
  const tabs = [titleOfCup,tr("Награды","Awards"),tr("Мой клуб","My club"),tr("Руководство","Board")];
  const titles = [tr("Итоги сезона","Season in review"),tr("Индивидуальные награды","Individual awards"),tr("Сезон клуба","Club review"),tr("Совещание с руководством","Board meeting")];
  const rounds = game.competition ? series.map(s=>stageLabel(game.competition!,game.bracket.findIndex(r=>r.includes(s)),lang==="ru")) : [tr("Первый раунд","First round"),tr("Второй раунд","Second round"),tr("Финал конференции","Conference final"),tr("Финал Кубка","Cup final")];
  const decision=game.pyramid?.current;
  const blocked=index===0&&!!decision&&(!!decision.pending||decision.outside.includes(game.user)&&!decision.job);
  const go = (i:number) => edit(g=>{g.seasonSummit={year:g.year,stage:stages[i]};});
  const next = () => {
    if (index < 3) return go(index+1);
    edit(g=>{g.seasonSummit={year:g.year,stage:"done",plan:fired ? undefined : proposal};});
    finish();
  };
  const ranked = standings(game.teams);
  const rank = (teams:typeof ranked) => teams.findIndex(t=>t.id === club.id)+1;
  const metrics = [[tr("Очки","Points"),club.record.pts],[tr("Победы · поражения · ОТ","Wins · losses · OT"),[club.record.w,club.record.l,club.record.otl].join("–")],[tr("Место в конференции","Conference rank"),"#"+rank(ranked.filter(t=>t.conference===club.conference))],[tr("Шайбы за / против","Goals for / against"),club.record.gf+" / "+club.record.ga]];
  return <main className="summit-shell"><section className="summit-card" aria-labelledby="summit-title">
    <header><strong>Hockey Manager 27</strong><span>{game.year}/{String(game.year+1).slice(-2)}</span></header>
    <ol className="summit-steps">{tabs.map((tab,i)=><li key={tab} aria-current={i===index?"step":undefined}>{tab}</li>)}</ol>
    <h1 id="summit-title">{titles[index]}</h1>
    {stage==="league" && <>
      {champion && <div className="summit-feature summit-champion"><Crest team={champion} size={90}/><div><small><Trophy size={18}/> {game.competition?tr("Чемпион","Champion")+" · "+titleOfCup:tr("Обладатель Кубка Стэнли","Stanley Cup champion")}</small><h2>{clubTitle(champion)}</h2>{final && <span>{game.competition==="EIHL"?tr("Финал","Final"):tr("Финальная серия","Final series")} · {final.a} {seriesScore(game,final).join(" – ")} {final.b}</span>}</div></div>}
      <DivisionRace game={game} edit={edit}/>
      <SeasonCupTree game={game}/>
    </>}
    {stage==="awards" && <div className="summit-gallery">{[...awards].sort((a,b)=>Number(["hart","conn-smythe"].includes(b.key))-Number(["hart","conn-smythe"].includes(a.key))).map(a=>{
      const team=game.teams.find(t=>t.id===a.team);
      const p=team?.players.find(p=>p.id===a.playerId);
      const photo=p && portraitUrl(p);
      const award=AWARDS[a.key];
      return <article key={a.key} className={["hart","conn-smythe"].includes(a.key)?"featured":""}>
        <small><Trophy size={15}/>{award[lang]}</small><div className="award-person">{team && <Crest team={team} size={36}/>}<div><h2>{a.player}</h2><span>{a.team} · {a.pos}</span></div></div>
        <p>{lang==="ru"?award.aboutRu:award.aboutEn}</p><strong>{a.line}</strong>
        {photo && <img className="award-photo" alt="" src={photo} onError={e=>{e.currentTarget.hidden=true;}}/>}
      </article>;
    })}{!awards.length && <p>{tr("Награды за этот сезон отсутствуют в архиве.","No awards are recorded for this season.")}</p>}</div>}
    {stage==="club" && <>
      <div className="summit-feature"><Crest team={club} size={80}/><div><small>{tr("Место в лиге","League rank")} · {rank(ranked)} / {ranked.length}</small><h2>{clubTitle(club)}</h2><span>{champion?.id===club.id ? game.competition?tr("Чемпион","Champion")+" · "+titleOfCup:tr("Обладатель Кубка Стэнли","Stanley Cup champion") : series.length ? rounds[series.length-1] : tr("Вне плей-офф","Missed the playoffs")}</span></div></div>
      {clubAwards.length>0 && <section className="club-honours" aria-labelledby="club-honours-title">
        <h3 id="club-honours-title">{tr("Награды игроков клуба","Club award winners")}</h3>
        <div>{clubAwards.map(a=>{
          const player=club.players.find(p=>p.id===a.playerId);
          const photo=player && portraitUrl(player);
          return <article key={a.key}><div className="honours-portrait"><Crest team={club} size={54}/>{photo && <img src={photo} alt="" onError={e=>{e.currentTarget.hidden=true;}}/>}</div>
            <div><small><Trophy size={16}/> {AWARDS[a.key][lang]}</small><h4>{a.player}</h4><p>{a.line}</p></div></article>;
        })}</div>
      </section>}
      <div className="summit-awards">{metrics.map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div>
      {!!game.operations?.games && <div className="op-summary">
        {[["Home games",game.operations.games],["Gate receipts",game.operations.gross],["Invested",game.operations.spent],["Investment fund",game.operations.budget]].map(([k,v],i)=><div key={k}><small>{k}</small><b>{i>0?"$":""}{v.toLocaleString(intlLocale(game.language))}</b></div>)}
      </div>}
      {series.length>0 && <><h3>{tr("Путь в плей-офф","Playoff run")}</h3><div className="summit-run">{series.map((s,i)=>{
        const own=s.a===club.id?0:1;
        const other=game.teams.find(t=>t.id===(own===0?s.b:s.a))!;
        return <article key={i}><small>{rounds[i]}</small><Crest team={other} size={32}/><strong>{clubTitle(other)}</strong><b>{seriesScore(game,s)[own]} – {seriesScore(game,s)[1-own]}</b><span>{s.winner===club.id?tr("Победа","Won"):tr("Поражение","Lost")}</span></article>;
      })}</div></>}
      <CoachRecord game={game}/>
    </>}
    {stage==="board" && <>
      <div className={"summit-feature board-verdict "+(fired?"dismissed":status==="under-pressure"||status==="final-warning"?"warning":"")}><div><small>{tr("Решение руководства","Board decision")}</small><h2>{fired?tr("Вы уволены","You have been dismissed"):status==="under-pressure"||status==="final-warning"?tr("Руководство недовольно","The board is dissatisfied"):objectives.length?tr("Совет принимает итоги сезона","The board accepts your season"):tr("Обсуждение сезона","Season assessment")}</h2><span>{tr("Доверие совета","Board confidence")} · {game.managerEmployment?.confidence ?? 50}%</span></div>
      {objectives.length>0 && <div className="board-total"><b>{met} / {objectives.length}</b><small>{tr("задач выполнено","objectives met")}</small></div>}</div>
      {status==="final-warning" ? <p>{tr("За рост очков и доверие молодёжи вы получили последний шанс. В следующем сезоне выполните хотя бы половину задач.", "Improved results and regular roles for young players earned one last chance. Meet at least half the objectives next season.")}</p>
      : !game.competition && game.franchiseStrategy==="draft-lottery" && !fired ?
        <p>{tr("Выполните хотя бы половину задач. В первые три сезона перестройки один раз можно получить отсрочку за рост на 2 очка и 40 матчей у трёх игроков до 24 лет включительно.",
          "Meet half the objectives. In the first three seasons of a rebuild, gain two points over last season and give three players aged 24 or under 40 games each to qualify for a one-time reprieve.")}</p>
      : <p>{tr("Начиная со второго сезона, для продолжения работы необходимо выполнить не менее половины сезонных задач.","From season two, you must meet at least half of your season objectives to keep your job.")}</p>}
      <div className="summit-objectives">{objectives.map(o=><div key={o.id}><span data-met={o.completed}>{o.completed?tr("Выполнено","Met"):tr("Не выполнено","Missed")}</span><strong>{o.title}</strong><b>{o.progress} / {o.target}</b></div>)}</div>
      {!fired && <><label className="summit-plan">{tr("Какой курс вы предлагаете на следующий сезон?","What direction do you propose for next season?")}
        <select value={proposal} onChange={e=>setProposal(e.target.value as FranchiseStrategy)}>{(Object.keys(STRATEGY_LABELS) as FranchiseStrategy[]).map(k=><option key={k} value={k}>{STRATEGY_LABELS[k][lang]}</option>)}</select></label>
        <p aria-live="polite">{proposal===recommended ? tr("Совет поддерживает предложенный курс.","The board supports your proposed direction.") : tr("Рекомендация руководства","The board recommends")+" · "+STRATEGY_LABELS[recommended][lang]}</p></>}
    </>}
    <footer>{index>0 && <button onClick={()=>go(index-1)}><ArrowLeft size={15}/>{tabs[index-1]}</button>}<button className="primary" disabled={blocked} onClick={next}>{[titles[1],tr("К отчёту клуба","Club report"),tr("На совещание","Meet the board"),fired ? tr("Завершить встречу","Conclude meeting") : tr("Согласовать план и продолжить","Record plan and continue")][index]} <ArrowRight size={16}/></button></footer>
  </section></main>;
}
