import type {Game,Player,Team} from "../engine/types";
import {assignedRole,roleNames,roleTerms,type RoleTrial} from "../engine/roleTrial";

export function TrialCard({trial:a,team,player,ru}:{trial:RoleTrial;team:Team;player?:Player;ru:boolean}){
  const lang=ru?"ru":"en";
  const set=player && assignedRole(team,player,a.role);
  return <div className={"trial-card "+a.status}>
    <div><small>{a.name} · {roleNames[a.role][lang]}</small>
      <strong>{a.status==="active"?(ru?"Обещание в силе":"Active promise"):
        a.status==="kept"?(ru?"Слово сдержано":"Promise kept"):
        a.status==="broken"?(ru?"Обещание нарушено":"Promise broken"):(ru?"Отменено":"Void")}</strong>
      <span>{roleTerms(a.role)[lang]}</span>
      {a.status==="active"&&<span className={set?"":"needs-role"}>{set?(ru?"В текущем плане":"In current plan"):
        (ru?"Проверьте назначение в тактике":"Check assignment in Tactics")}</span>}
    </div>
    <div className="trial-games">{[0,1,2].map(n=>{
      const g=a.log[n];
      return <div key={n} className={!g?"":g.played?"took":"missed"} title={g?.date}>
        <small>{g?g.opponent:"—"}</small>
        <b>{g?a.role==="start"?g.played?(ru?"Старт":"Start"):(ru?"Запас":"Backup"):
          Math.floor(g.seconds/60)+":"+String(g.seconds%60).padStart(2,"0"):"·"}</b>
      </div>
    })}</div>
  </div>;
}

export default function RoleTrials({game,team,id}:{game:Game;team:Team;id?:string}){
  const trials=(game.roleTrials??[]).filter(t=>t.year===game.year && t.club===team.id &&
    (id?t.playerId===id:t.status==="active"));
  if(!trials.length)return null;
  return <div className="trial-list">{(id?trials.slice(0,1):trials).map(a=>
    <TrialCard key={a.playerId} trial={a} team={team} player={team.players.find(p=>p.id===a.playerId)}
      ru={game.language==="ru"}/>)}</div>;
}