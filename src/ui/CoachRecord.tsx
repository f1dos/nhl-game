import type {Game} from "../engine/types";
import {coachRecord} from "../engine/coachRecord";
import {roleNames} from "../engine/roleTrial";
import {publicTargets} from "../engine/mediaPledge";

export default function CoachRecord({game}:{game:Game}){
  const {media,room,pulls,goals,conceded}=coachRecord(game);
  if(!media.length && !room.length && !pulls)return null;
  const ru=game.language==="ru",lang=ru?"ru":"en";
  const mediaMet=media.filter(m=>m.kept).length;
  const roomMet=room.filter(a=>a.status==="kept").length;
  const dates=[
    ...room.map(t=>({date:t.checked??t.made,title:t.name+" · "+roleNames[t.role][lang],actual:t.used+"/3",kept:t.status==="kept"})),
    ...media.map(m=>({date:m.date,title:m.opponent+" · "+publicTargets[m.target].label[lang],actual:m.actual,kept:m.kept}))
  ].sort((a,b)=>b.date.localeCompare(a.date));
  return <section className="coach-record">
    <h3>{ru?"Решения тренера":"Coaching decisions"}</h3>
    <div>
      {!!media.length&&<div><span>{ru?"Публичные цели достигнуты":"Media targets met"}</span><b>{mediaMet} / {media.length}</b></div>}
      {!!room.length&&<div><span>{ru?"Сдержанные обещания игрокам":"Role promises kept"}</span><b>{roomMet} / {room.length}</b></div>}
      {!!pulls&&<div><span>{ru?"Голы без вратаря · матчей ":"Goals with the goalie pulled · Games "}{pulls}</span>
        <b>{goals} – {conceded}</b></div>}
    </div>
    {!!dates.length&&<details><summary>{ru?"История договорённостей":"Commitment history"} · {dates.length}</summary>
      <ol>{dates.map((d,i)=><li key={i}><time>{d.date}</time><span>{d.title}</span><b>{d.actual}</b>
        <strong className={d.kept?"met":"missed"}>{d.kept?(ru?"Выполнено":"Met"):(ru?"Не выполнено":"Missed")}</strong></li>)}</ol>
    </details>}
  </section>;
}