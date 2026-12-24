import type {PenaltyCall} from "../engine/types";
import {penaltyMinutes} from "../engine/discipline";
import {badgeFor} from "./ClubBriefing";
import {scoringTime} from "./ScoringSummary";

const names={
  roughing:["Грубость","Roughing"],holding:["Задержка соперника","Holding"],
  fighting:["Драка · без изменения составов","Fighting · equal strength"],
  minor:["Малый штраф","Minor penalty"]
};

export default function PenaltyLedger({calls,ru}:{calls:PenaltyCall[];ru:boolean}) {
  if(!calls.length)return <p className="penalty-clean">{ru?"Матч прошёл без удалений.":"No penalties in this game."}</p>;
  return <ol className="penalty-ledger" aria-label={ru?"Удаления":"Penalties"}>
    {calls.map((e,i)=><li key={i}>
      <img src={badgeFor(e.team)} alt={e.team}/>
      <div><strong>{e.player}</strong>
        <small>{scoringTime({type:"penalty",time:e.time},ru)} · {names[e.infraction][ru?0:1]}</small>
      </div>
      <b>{penaltyMinutes(e.infraction)} {ru?"мин":"min"}</b>
    </li>)}
  </ol>;
}
