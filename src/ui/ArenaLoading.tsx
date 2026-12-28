import {embeddedMarks} from '../engine/worldMarks';
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import type { Team } from "../engine/types";
import {homeRink} from "./homeRinks";
import {mounted} from "./contentLibrary";
import {ClubStudio} from "./ClubStudio";
import logos from "../assets/scoreboard-crests.json";

// A single load spans many highlights. The per-cut presentation ack must
// never reset it. Only a new arena can start this sequence again.
export function useArenaLoading(){
  const [percent,setPercent]=useState(0);
  const [done,setDone]=useState(false);
  const report=useCallback((value:number)=>setPercent(p=>Math.max(p,Math.min(100,Math.floor(value)))),[]);
  useEffect(()=>{
    if(percent!==100)return;
    const id=window.setTimeout(()=>setDone(true),260);
    return ()=>window.clearTimeout(id);
  },[percent]);
  const reset=useCallback(()=>{setPercent(0);setDone(false);},[]);
  return {percent,done,report,reset};
}

function ArenaBadge({url,code}:{url?:string;code:string}){
  const [unavailable,fail]=useState(false);
  return url&&!unavailable?<img src={url} alt="" draggable={false} onError={()=>fail(true)}/>:<span>{code}</span>;
}
function stage(percent:number,ru:boolean){
  if(percent>=100)return ru?"Арена готова":"Arena ready";
  if(percent>=95)return ru?"Выводим первый кадр":"Rendering the first frame";
  if(percent>=85)return ru?"Настраиваем тени и отражения":"Preparing shadows and reflections";
  if(percent>=40)return ru?"Компиляция шейдеров":"Compiling shaders";
  if(percent>=16)return ru?"Загружаем игроков и экипировку":"Loading players and equipment";
  if(percent>=5)return ru?"Готовим лёд и трибуны":"Preparing the ice and stands";
  return ru?"Запускаем 3D-движок":"Starting the 3D engine";
}

type Props={home:Team; away:Team; ru:boolean; percent:number};
export function ArenaLoading({home,away,ru,percent}:Props){
  const title=ru?"Загрузка арены":"Loading arena";
  const detail=stage(percent,ru);
  return <div className="arena-load" data-complete={percent===100}
    style={{"--away-ink":away.color,"--home-ink":home.color} as CSSProperties}>
    {mounted("Rinks")&&<div className="al-room room-backdrop"><ClubStudio team={home} wide/></div>}
    <svg className="al-ice" aria-hidden="true" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor">
      <path d="M800 0V900" strokeWidth="9" strokeDasharray="15 7" opacity=".55"/>
      <circle cx="800" cy="450" r="272" strokeWidth="2"/>
      <circle cx="800" cy="450" r="273" strokeDasharray="1 13.3" strokeWidth="9"/>
      {[0,1].map(side=><g key={side} transform={side?"translate(1600) scale(-1 1)":undefined}>
        <path d="M138 0V900" strokeWidth="13"/>
        <circle cx="-64" cy="450" r="336" strokeWidth="2"/>
        <path d="M257 393h40m-40 114h40" strokeWidth="3"/>
      </g>)}
    </svg>
    <div className="al-content">
      <div className="al-brand"><span>{home.id}</span> {homeRink(home.id).name}</div>
      <div className="al-pair">
        {[away,home].map(team=>{
          const crest=logos[team.id as keyof typeof logos]??embeddedMarks[team.id]??team.logoUrl;
          return <div key={team.id} className="al-side">
            <ArenaBadge url={crest} code={team.id}/>
            <div>
              {team.city && !team.name.startsWith(team.city)&&<span className="al-city">{team.city}</span>}
              {team.name}
            </div>
          </div>;
        })}
        <div className="al-versus" aria-hidden="true">VS</div>
      </div>
      <div className="al-meter">
        <div className="al-label"><div>{title}</div><span>{percent}<em>%</em></span></div>
        <div className="al-track" role="progressbar" aria-label={title} aria-valuenow={percent}
          aria-valuemin={0} aria-valuemax={100} aria-valuetext={percent+"% · "+detail}>
          <div style={{transform:"scaleX("+percent/100+")"}}/>
        </div>
        <div className="al-stage" role="status">{detail}</div>
      </div>
    </div>
  </div>;
}
