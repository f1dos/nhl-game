import type {Sample} from "../engine/keyPlays";
import type {TransitionPlan} from "../engine/transition";
import {periodRead} from "../engine/periodRead";

export default function PeriodAdvice({periods,side,ru,team,plan,review}:{
  periods:Sample[];side:0|1;ru:boolean;team:string;plan?:TransitionPlan;
  review?:(change:TransitionPlan)=>void;
}){
  const read=periodRead(periods,side);
  if(!read)return null;
  const {reason,own,opp,plan:change}=read;
  const agreed=change && Object.entries(change).every(([k,v])=>plan?.[k as keyof TransitionPlan]===v);
  const notes={
    deny:ru?`После входа с шайбой соперник быстро бросил в створ в ${opp.fromCarry} из ${opp.carry} атак. Встречаем плотнее на синей.`:
      `They got quick shots on ${opp.fromCarry} of ${opp.carry} carry-ins. Step up at our blue line.`,
    retain:ru?`Подобрали ${own.recovered} из ${own.dumps} вбросов. Попробуем входить с шайбой.`:
      `We recovered ${own.recovered} of ${own.dumps} dump-ins. Let's carry it over the line.`,
    space:ru?`Быстрый бросок в створ после входа с контролем — ${own.fromCarry} из ${own.carry}. Подкинем шайбу крайнему за спину защитника.`:
      `Only ${own.fromCarry} of ${own.carry} carry-ins led to a quick shot. Chip it past the defender for our winger.`,
    support:ru?`Входы в зону — ${own.total} против ${opp.total}. Опустим центр под короткий первый пас.`:
      `They lead us ${opp.total} to ${own.total} in entries. Bring the centre low for a short outlet.`,
    sample:ru?"Пока мало входов в равных составах. Сохраним план.":"Too few entries at even strength to call a change.",
    hold:ru?`Входы с быстрым броском в створ — у нас ${own.quick}, у соперника ${opp.quick}. Сохраним план.`:
      `Entries that led to a quick shot — ${own.quick} for us, ${opp.quick} for them. Stick to our plan.`
  };
  return <div className="kg-analyst">
    <div><strong>{team} · {ru?"Помощник":"Assistant coach"}</strong>
      <span>{ru?"5 на 5 за период":"5-on-5 this period"}</span>
      <p>{notes[reason]}</p>
    </div>
    <div className="kg-quick-stat"><b>{own.quick} / {own.total}</b>
      <small>{ru?"Наши входы с броском за 8 с":"Entries with a shot within 8s"}</small></div>
    {change && review && (agreed?<span role="status">{ru?"Уже в плане":"In the plan"}</span>:
      <button onClick={()=>review(change)}>{ru?"Смотреть правку":"Review change"}</button>)}
  </div>;
}