import type { ExchangeStats } from "../engine/gamePlan";

export default function ExchangeReadout({stats:s,ru,live=false}:{stats:ExchangeStats;ru:boolean;live?:boolean}) {
  const title=ru?"Стенка через фланг":"Give-and-go off the wall";
  const values=[s.cuts,s.wallControls,s.returnPasses,s.catches,s.releases];
  const labels=ru?["Рывок","Приём на фланге","Обратный пас","Приём в слоте","Бросок"]:
    ["Cut","Wall control","Return pass","Slot catch","Quick shot"];
  const losses=values.map((n,i)=>i?values[i-1]-n:0);
  const drop=Math.max(...losses);
  const step=losses.indexOf(drop);
  const tie=drop>0 && losses.lastIndexOf(drop)!==step;
  const note=ru?[
    "Все комбинации дошли до броска.",
    "Крайний не взял шайбу под контроль.",
    "Крайний принял шайбу, но не вернул её защитнику.",
    "Обратный пас не дошёл до крюка защитника в слоте.",
    "Защитник принял шайбу в слоте, но не бросил сразу."
  ]:[
    "Every cut led to a quick shot.",
    "The winger did not gain control.",
    "The winger gained control but did not send a return pass.",
    "The return did not reach the defender’s blade in the slot.",
    "The defender received the puck in the slot without a quick shot."
  ];
  return <section className="exchange-readout" aria-label={title}>
    <small>{title}</small>
    {!s.cuts?<p>{ru?"Защитники пока не начинали стенку.":"No give-and-go cuts recorded."}</p>:
    <><ol>{values.map((value,i)=><li key={i} data-drop={!live && !tie && step===i && drop>0}>
      <b>{value}</b><span>{labels[i]}</span><i style={{width:100*value/s.cuts+"%"}}/>
    </li>)}</ol>
    {!live && (tie?
      <p>{ru?"Завершились быстрым броском":"Ended with a quick shot"} · <b>{s.releases} / {s.cuts}</b></p>:
      <p>{drop>0 && <b>{drop} / {s.cuts} · </b>}{note[step]}</p>)}</>}
  </section>;
}
