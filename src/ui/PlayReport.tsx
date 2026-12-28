import {embeddedMarks} from '../engine/worldMarks';
import {useState} from "react";
import type {Sample} from "../engine/keyPlays";
import type {SpatialMatch} from "../engine/spatialMatch";
import type {Team} from "../engine/types";
import logos from "../assets/scoreboard-crests.json";
import {MessagesSquare} from "lucide-react";

export function MatchSplits({periods,teams,ru}:{periods:Sample[],teams:Team[],ru:boolean}){
  const last=periods.at(-1);
  const so=last?.event==="shootout";
  const bonus=(side:number)=>Number(so && last!.score[side]>last!.score[1-side]);
  return <div className="kg-splits">
    <table><thead><tr><th>{ru?"По периодам":"By period"}</th>
      {periods.map(s=><th key={s.period}>{s.period>3?(s.period>4?String(s.period-3):"")+(ru?"ОТ":"OT"):s.period}</th>)}
      {so&&<th>{ru?"БУЛ":"SO"}</th>}
      <th>{ru?"Итог":"Total"}</th>
    </tr></thead><tbody>
      {[1,0].map(side=><tr key={side}>
        <th><img src={logos[teams[side].id as keyof typeof logos]??embeddedMarks[teams[side].id]??teams[side].logoUrl} alt=""/>{teams[side].id}</th>
        {periods.map((s,i)=>{
          const prev=periods[i-1];
          const goals=s.score[side]-(prev?.score[side]??0)-(s===last?bonus(side):0);
          const shots=s.shots[side]-(prev?.shots[side]??0);
          return <td key={s.period}>{goals}<small>{shots} {ru?"бр.":"SOG"}</small></td>
        })}
        {so&&<td>{bonus(side)}</td>}
        <td>{periods.at(-1)?.score[side]}<small>{periods.at(-1)?.shots[side]} {ru?"бр.":"SOG"}</small></td>
      </tr>)}
    </tbody></table>
  </div>
}

export function BreakTalk({match,side,ru}:{match:SpatialMatch;side:0|1;ru:boolean}){
  const [reactions,review]=useState(()=>match.roomReaction(side));
  const team=match.teams[side];
  const options=[
    ["trust","Я вам доверяю. Ищите друг друга, моменты будут.","I trust you. Keep finding each other and the chances will come."],
    ["push","Будьте первыми на подборе. Сразу поддерживайте партнёра.","Win that second puck. Give the carrier an outlet."],
    ["composure","Спокойнее с шайбой. Держим короткие смены.","Stay composed. Protect the puck and keep the shifts short."],
  ] as const;
  const ranked=reactions?.slice().sort((a,b)=>b.change-a.change);
  return <div className="kg-talk">
    <h3><MessagesSquare size={18}/>{team.id} · {ru?"Раздевалка":"Dressing room"}</h3>
    {ranked?<div aria-live="polite">
      {ranked.filter((_,i)=>i===0||i===Math.floor(ranked.length/2)||i===ranked.length-1)
        .map(r=><p key={r.id}><b>{r.name}</b>
          <span data-mood={Math.sign(r.change)}>{r.change>=3?(ru?"Воодушевлён":"Inspired"):r.change>0?(ru?"Увереннее":"Encouraged"):r.change<0?(ru?"Напряжён":"Under pressure"):(ru?"Спокоен":"Composed")}</span></p>)}
    </div>:<div>{options.map(([key,r,e])=><button key={key} onClick={()=>review(match.addressRoom(side,key))}>{ru?r:e}</button>)}</div>}
  </div>
}
