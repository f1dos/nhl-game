import { useState } from "react";
import { Trophy, ArrowRight } from "lucide-react";
import { AWARDS } from "../engine/awards";
import { standings } from "../engine/season";
import { likelyStrategy } from "../engine/franchiseWorld";
import { STRATEGY_LABELS } from "../engine/strategy";
import type { Game, FranchiseStrategy } from "../engine/types";
import { Crest } from "./components";

export default function SeasonSummit({game, edit, finish}: {
  game: Game; edit: (fn: (g: Game) => void) => void; finish: () => void;
}) {
  const lang = game.language === "en" ? "en" : "ru";
  const tr = (ru: string,en: string) => lang === "ru" ? ru : en;
  const club = game.teams.find(t => t.id === game.user)!;
  const entry = game.seasonSummit?.year === game.year ? game.seasonSummit : undefined;
  const stage = entry?.stage ?? "league";
  const final = game.bracket.at(-1)?.[0];
  const winner = game.history.find(h => h.year === game.year)?.champion ?? final?.winner;
  const champion = game.teams.find(t => t.id === winner);
  const awards = (game.awards ?? []).filter(a => a.year === game.year);
  const objectives = (game.franchiseObjectives ?? []).filter(o => o.season === game.year);
  const series = game.bracket.flat().filter(s => s.a === club.id || s.b === club.id);
  const recommended = likelyStrategy(club);
  const [proposal,setProposal] = useState<FranchiseStrategy>(recommended);
  const fired = game.managerEmployment?.status === "fired";
  const tabs = [tr("Лига","League"),tr("Клуб","Club"),tr("Руководство","Board")];
  const index = stage === "league" ? 0 : stage === "club" ? 1 : 2;
  const season = game.year + "/" + String(game.year+1).slice(-2);
  const forward = () => {
    edit(g => {
      g.seasonSummit = {year:g.year,stage:index === 0 ? "club" : index === 1 ? "board" : "done",
        plan:index === 2 && !fired ? proposal : undefined};
    });
    if (index === 2) finish();
  };
  return <main className="summit-shell"><section className="summit-card" aria-labelledby="summit-title" key={stage}>
    <header><strong>NHL Manager 27</strong><span>{season}</span></header>
    <ol className="summit-steps">{tabs.map((tab,i) => <li key={tab} aria-current={i === index ? "step" : undefined}>{tab}</li>)}</ol>
    <h1 id="summit-title">{[tr("Итоги сезона","Season in review"),tr("Сезон клуба","Club review"),tr("Совещание с руководством","Board meeting")][index]}</h1>
    {index === 0 && <>
      {champion && <div className="summit-feature"><Crest team={champion} size={80}/><div><small><Trophy size={16}/> {tr("Обладатель Кубка Стэнли","Stanley Cup champion")}</small><h2>{champion.city} {champion.name}</h2>
        {final && <span>{tr("Финал","Final")} · {final.a} {final.wins.join(" – ")} {final.b}</span>}</div></div>}
      <h3>{tr("Индивидуальные награды","Individual awards")}</h3>
      <div className="summit-awards">{awards.map(a => <article key={a.key}><small>{AWARDS[a.key][lang]}</small><strong>{a.player}</strong><span>{a.team} · {a.line}</span></article>)}</div>
    </>}
    {index === 1 && <>
      <div className="summit-feature"><Crest team={club} size={72}/><div><h2>{club.city} {club.name}</h2><span>{tr("Место в лиге","League rank")} · {standings(game.teams).findIndex(t => t.id === club.id)+1} / {game.teams.length}</span></div></div>
      <div className="summit-awards">{[[tr("Очки","Points"),club.record.pts],[tr("Победы","Wins"),club.record.w],[tr("Шайбы","Goals"),club.record.gf+" : "+club.record.ga]].map(([label,val]) => <article key={label}><small>{label}</small><strong>{val}</strong></article>)}</div>
      <h3>{tr("Путь в плей-офф","Playoff run")}</h3>
      {series.length ? series.map(s => <p key={s.a+s.b}>{s.a} <b>{s.wins.join(" – ")}</b> {s.b} · {tr("Победитель","Winner")} {s.winner}</p>) : <p>{tr("Команда завершила сезон после регулярного чемпионата.","The club finished its season after the regular season.")}</p>}
      {awards.filter(a => a.team === club.id).map(a => <p key={a.key}>{a.player} · {AWARDS[a.key][lang]}</p>)}
    </>}
    {index === 2 && <>
      <div className="summit-feature"><div><small>{tr("Оценка сезона","Season assessment")}</small><h2>{tr("Доверие совета","Board confidence")} · {game.managerEmployment?.confidence ?? 50}%</h2>
        <span>{objectives.length ? tr("Выполнено задач","Objectives met")+" · "+objectives.filter(o => o.completed).length+" / "+objectives.length : tr("Совет рассматривает результаты чемпионата.","The board is reviewing the season results.")}</span></div></div>
      {objectives.map(o => <p key={o.id}>{o.completed ? "✓" : "–"} {o.title} · {o.progress} / {o.target}</p>)}
      {fired ? <p>{tr("Совет завершает сотрудничество с генеральным менеджером.","The board has decided to dismiss the general manager.")}</p> : <>
        <label className="summit-plan">{tr("Какой курс вы предлагаете на следующий сезон?","What direction do you propose for next season?")}
          <select value={proposal} onChange={e => setProposal(e.target.value as FranchiseStrategy)}>{(Object.keys(STRATEGY_LABELS) as FranchiseStrategy[]).map(k => <option key={k} value={k}>{STRATEGY_LABELS[k][lang]}</option>)}</select></label>
        <p aria-live="polite">{proposal === recommended ? tr("Совет поддерживает этот курс с учётом силы состава.","The board supports this direction given the current roster.") :
          tr("Совет предпочитает другой курс","The board prefers another direction")+" · "+STRATEGY_LABELS[recommended][lang]+". "+tr("Ваше предложение будет внесено в планирование следующего сезона.","Your proposal will be recorded for next season’s planning.")}</p></>}
    </>}
    <footer><button className="primary" onClick={forward}>{[tr("К отчёту клуба","Club report"),tr("На совещание","Meet the board"),fired ? tr("Завершить встречу","Conclude meeting") : tr("Согласовать план и продолжить","Record plan and continue")][index]} <ArrowRight size={16}/></button></footer>
  </section></main>;
}
