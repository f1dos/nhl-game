import {publicTargets,type MediaPledge} from "../engine/mediaPledge";

export function PledgeCard({promise:p,ru}:{promise:MediaPledge;ru:boolean}){
  const label=publicTargets[p.target]?.label;
  if(!label)return null;
  const outcome=p.status==="void"?(ru?"Большинства не было":"No power plays"):
    p.status==="met"?(ru?"Выполнено":"Delivered"):p.status==="missed"?(ru?"Не выполнено":"Missed"):
      (ru?"Проверим после матча":"Review at the horn");
  const signed=(d:number)=>d>0?"+"+d:String(d);
  return <span className={"pledge-card "+(p.status??"open")}>
    <span>{label[ru?"ru":"en"]}{p.status && p.status!=="void"?` · ${ru?"Факт":"Actual"} ${p.actual}`:""}</span>
    <strong>{outcome}</strong>
    {(p.fanDelta!==undefined || p.boardDelta!==undefined)&&<span>
      {ru?"Фанаты":"Fans"} {signed(p.fanDelta??0)} · {ru?"Совет":"Board"} {signed(p.boardDelta??0)}
    </span>}
  </span>;
}