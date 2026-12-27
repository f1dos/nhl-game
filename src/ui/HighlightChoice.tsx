import type {Frequency} from "../engine/keyPlays";
import {useMatchText} from "./playLanguage";
import {useState} from "react";
import {Check,Clapperboard} from "lucide-react";

export const modes=[
  [1,"Только голы","Все голевые атаки, голы и празднования."],
  [2,"Опасные моменты","Плюс выходы на ворота, подставления, сложные сейвы и драки."],
  [3,"Расширенный обзор","Плюс позиционные атаки, броски, блоки и борьба у борта после вброса."],
  [4,"Все ключевые моменты","Плюс борьба на пятаке, удаления и силовые приёмы."]
] as const;
const key="nhlm27-highlights";
export function highlightPreference():Frequency{
  try {
    const saved=Number(localStorage.getItem(key));
    return modes.find(([v])=>v===saved)?.[0]??2;
  }catch{return 2}
}
export function rememberFrequency(frequency:Frequency){
  try{localStorage.setItem(key,String(frequency))}catch{/* Ephemeral browser session. */}
}
export function HighlightChoice({ru}:{ru:boolean}){
  const [selected,select]=useState(highlightPreference);
  const t=useMatchText(ru);
  return <section className="prep-highlights">
    <div><Clapperboard size={18}/><h3>{ru?"Моменты в 3D":"3D highlights"}</h3>
      <span>{ru?"Между эпизодами — тактическая схема":"Tactical view between plays"}</span>
    </div>
    <div role="group" aria-label={t("Частота показа моментов")}>
      {modes.map(([id,label,detail])=><button key={id} aria-pressed={selected===id} onClick={()=>{rememberFrequency(id);select(id)}}>
        <b>{t(label)}{id===selected&&<Check size={16}/>}</b><span>{t(detail)}</span>
      </button>)}
    </div>
  </section>
}
