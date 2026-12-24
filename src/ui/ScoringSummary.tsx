import type { Event } from "../engine/types";

export function scoringTime(e:Pick<Event,"time"|"type">,ru:boolean){
  if(e.type==="shootout")return ru?"БУЛ":"SO";
  const seconds=Math.max(0,Math.floor(e.time));
  const period=Math.max(1,Math.ceil(seconds/1200));
  const elapsed=seconds-(period-1)*1200;
  const phase=period<=3?period:period===4?"OT":(period-3)+"OT";
  return phase+" · "+Math.floor(elapsed/60)+":"+String(elapsed%60).padStart(2,"0");
}

export default function ScoringSummary({
  events,
  ru,
}: {
  events?: Event[];
  ru: boolean;
}) {
  const goals = events?.filter(
    (e) => e.type === "goal" || e.type === "shootout",
  );
  if (!goals?.length) return null;
  return (
    <details className="calendar-protocol">
      <summary>{ru ? "Протокол голов" : "Scoring summary"}</summary>
      {goals.map((e, i) => {
        const time=scoringTime(e,ru);
        return (
          <p key={i}>
            <b>
              {e.score[1]}–{e.score[0]} · {e.team}
            </b>
            <br />
            {time} · {e.player}
            {e.assists?.length ? " (" + e.assists.join(", ") + ")" : ""}
          </p>
        );
      })}
    </details>
  );
}
