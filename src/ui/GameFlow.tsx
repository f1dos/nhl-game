import { gameFlow, type FlowWindow } from "../engine/gameFlow";
import type { Result } from "../engine/types";

export function clockLabel(time:number){
  const whole=Math.floor(time);
  return Math.floor(whole/60)+":"+String(whole%60).padStart(2,"0");
}

export default function GameFlow({result,series,active,pick,ru}:{
  result:Result;series:NonNullable<ReturnType<typeof gameFlow>>;active?:FlowWindow;
  pick:(w?:FlowWindow)=>void;ru:boolean
}){
  const {windows,key,peak,most}=series;
  const w=active??most;
  const metric=key==="xg"?"xG":ru?"Броски":"Shots";
  const value=(n:number)=>key==="xg"?n.toFixed(2):String(n);
  const interval=(v:FlowWindow)=>clockLabel(v.from)+"–"+clockLabel(v.to);
  const summary=(v:FlowWindow)=>result.away+" "+value(v.away[key])+" – "+value(v.home[key])+" "+result.home;
  return <section className="game-flow">
    <div className="gf-caption">
      <small>{ru?"Давление по ходу матча":"Game flow"} · {metric}</small>
      <h3>{interval(w)}</h3>
      <b>{summary(w)}</b>
      <span>{active?(ru?"Броски на карте":"Shots on map")+" · "+w.events.length:
        ru?"Самый большой перевес за отрезок":"Biggest edge in a single stretch"}</span>
    </div>
    <div className="gf-graph">
      <div className="gf-side"><b>{result.away}</b><b>{result.home}</b></div>
      <div className="gf-bars">
        {windows.map(v=><button type="button" key={v.from}
          data-period={v.from%1200===0} data-top={v===w} aria-pressed={active===v}
          aria-label={interval(v)+" · "+summary(v)+" · "+(ru?"Голы":"Goals")+" "+v.away.goals+"–"+v.home.goals}
          title={interval(v)+" · "+summary(v)} disabled={!v.events.length}
          onClick={()=>pick(v===active?undefined:v)}>
          {([v.away,v.home]).map((s,i)=><span key={i}>
            <i style={{height:(s[key]/peak*100)+"%"}}/>
            {s.goals>0 && <strong>{"●".repeat(s.goals)}</strong>}
          </span>)}
          <small>{v.from>=3600 && v.from%1200===0?"OT":v.from/60}</small>
        </button>)}
      </div>
      <div className="gf-note"><b>● {ru?"Гол":"Goal"}</b>
        {ru?"Выберите отрезок, чтобы увидеть броски на карте":"Select a stretch to filter the shot map"}
        {active && <button type="button" onClick={()=>pick()}>{ru?"Сбросить":"Reset"}</button>}</div>
    </div>
  </section>;
}
