import type {Shootout} from "../engine/shootout";
import {contenders,finishing,shootoutRounds} from "../engine/shootout";
import type {Team} from "../engine/types";

export function ShootoutOrder({team,order,update,ru,rounds=shootoutRounds(team)}:{
  team:Team;order:string[];update:(v:string[])=>void;ru:boolean;rounds?:3|5
}){
  const pool=contenders(team,order);
  function pick(i:number,id:string){
    const ids=pool.map(p=>p.id);
    const j=ids.indexOf(id);
    if(j<0)return;
    [ids[i],ids[j]]=[ids[j],ids[i]];
    update(ids.slice(0,rounds));
  }
  return <section className="so-queue">
    <div><h3>{rounds===5?(ru?"Буллиты · первая пятёрка":"Shootout · first five"):(ru?"Буллиты · первая тройка":"Shootout · first three")}</h3>
      <button disabled={!order.length} onClick={()=>update([])}>{ru?"Автоподбор":"Auto-select"}</button></div>
    <p>{ru?"Оценка учитывает точность, контроль шайбы и хладнокровие. Травмированных и отбывающих штраф на сирене заменим автоматически.":
      "Finishing weighs accuracy, puck control and composure. Injured players and skaters in the box at the horn are replaced automatically."}</p>
    <div>{pool.slice(0,rounds).map((p,i)=><label key={i}>
      <span>{ru?"Попытка":"Attempt"} {i+1}</span>
      <select value={p.id} onChange={event=>pick(i,event.target.value)}>
        {pool.map(candidate=><option key={candidate.id} value={candidate.id}>
          {candidate.name} · {Math.round(finishing(candidate))}
        </option>)}
      </select>
    </label>)}</div>
  </section>;
}

export default function ShootoutRecap({series,home,away,ru}:{
  series:Shootout;home:string;away:string;ru:boolean
}){
  const {attempts,tally,deciding}=series;
  const winner=attempts[deciding];
  if(!winner)return null;
  const labels=[home,away];
  return <details className="so-recap">
    <summary>
      <span><b>{ru?"Буллиты":"Shootout"} · {away} {tally[1]} – {tally[0]} {home}</b>
        <span>{ru?"Решающий бросок":"Deciding shot"} · {winner.name}</span></span>
      <span className="so-rounds">{[1,0].map(side=><span key={side}>
        {labels[side]} {attempts.map((a,i)=>a.side===side&&<i key={i} title={a.name} data-goal={a.scored} data-winner={i===deciding}>{a.scored?"✓":"×"}</i>)}
      </span>)}</span>
      <strong>{ru?"Все попытки":"All attempts"} <span aria-hidden="true">⌄</span></strong>
    </summary>
    <ol>{attempts.map((a,i)=><li key={i} data-winner={i===deciding}>
      <span>{Math.floor(i/2)+1} · {labels[a.side]}</span>
      <b>{a.name}</b>
      <span data-goal={a.scored}>{i===deciding?(ru?"Решающий гол":"Winner"):a.scored?(ru?"Гол":"Goal"):(ru?"Нет гола":"No goal")}</span>
    </li>)}</ol>
    <p>{ru?"За победу в серии к счёту матча добавляется одна шайба. Буллиты не входят в личную статистику бросков и голов.":
      "The winner gets one team goal. Shootout attempts don't count towards individual shots or goals."}</p>
  </details>;
}
