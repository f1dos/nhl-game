import { useEffect, useRef } from "react";
import type { Game } from "../engine/types";
import { advanceDeadline, answerDeadlineOffer } from "../engine/management";
import TradeCenter from "./TradeCenter";

export default function TradeDeadline({ game, edit, close }: {
  game: Game;
  edit: (update: (game: Game) => void) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const window = dialog.current!;
    window.showModal();
    return () => window.close();
  }, []);
  const ru = game.language === "ru";
  const state = game.deadlineMarket?.year === game.year ? game.deadlineMarket : undefined;
  const hour = state?.hour ?? 9;
  const closed = hour >= 15;
  const trades = (game.transactions ?? []).filter(t => t.kind === "trade" && t.date === game.calendar?.date);
  return <dialog ref={dialog} className="deadline-room" aria-labelledby="deadline-title"
    onCancel={event => { event.preventDefault(); if (closed) close(); }}>
    <header className="deadline-mast">
      <div><small>{closed ? (ru ? "РЫНОК ЗАКРЫТ" : "MARKET CLOSED") : (ru ? "РЫНОК ОТКРЫТ" : "MARKET OPEN")} · {game.calendar?.date}</small>
        <h1 id="deadline-title">{game.competition ? (ru ? "Дедлайн переходов" : "Transfer deadline") : (ru ? "Дедлайн обменов" : "Trade deadline")}</h1>
        <p>{ru ? "Приём предложений до 15:00. В конце дня открытые предложения истекают." : "Offers close at 15:00. Outstanding proposals expire at the deadline."}</p></div>
      <div className="deadline-clock"><time aria-live="polite">{hour}:00</time>
        {closed ? <button onClick={close}>{ru ? "Вернуться в клуб" : "Back to club"}</button> : <>
          <button autoFocus onClick={() => edit(g => advanceDeadline(g))}>{ru ? "Пропустить час" : "Advance one hour"}</button>
          <button onClick={() => edit(g => advanceDeadline(g,true))}>{ru ? "До конца дедлайна" : "Skip to deadline"}</button></>}
      </div>
    </header>
    <section className="deadline-wire"><strong>{ru ? "Лента сделок" : "Trade wire"} · {trades.length}</strong>
      {trades.length ? <ul>{trades.slice().reverse().map((t,i) => <li key={i}>{t.message}</li>)}</ul> :
        <span>{ru ? "Сегодня пока нет зарегистрированных обменов" : "No trades registered today"}</span>}</section>
    <section className="deadline-incoming"><h2>{ru ? "Входящие предложения" : "Incoming offers"}</h2>
      {!state?.offers.length && <p>{ru ? "Пока предложений нет." : "No offers yet."}</p>}
      {state?.offers.slice().reverse().map(o => <article key={o.hour}>
        <strong>{o.hour}:00 · {game.teams.find(t=>t.id===o.team)?.name ?? o.team}</strong>
        <span>{ru ? "Предлагают" : "Offering"} <b>{o.incoming}</b> {ru ? "за" : "for"} <b>{o.outgoing}</b></span>
        {o.status === "pending" ? <div>
          <button onClick={() => edit(g => answerDeadlineOffer(g,o.hour,true))}>{o.fee!==undefined ? (ru ? "Продать" : "Sell") : (ru ? "Принять" : "Accept")}</button>
          <button onClick={() => edit(g => answerDeadlineOffer(g,o.hour,false))}>{ru ? "Отклонить" : "Decline"}</button>
        </div> : <small>{ru ? {accepted:"Сделка оформлена",declined:"Отклонено",expired:"Предложение истекло"}[o.status] : o.status}</small>}
      </article>)}
    </section>
    {!closed && <TradeCenter game={game} edit={edit}/>}
  </dialog>;
}
