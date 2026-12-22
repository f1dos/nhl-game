import { WorldRace } from "./WorldLeague";
import { seedConference, standings } from "../engine/season";
import type { Game, Team } from "../engine/types";
import { badgeFor } from "./ClubBriefing";
import { ClubLink } from "./links";

/** Match the simulation's three division berths plus two wild cards.
 * The eighth team by points is not necessarily the last qualifier. */
export function raceFor(team:Team,league:Team[]){
  const conference=standings(league.filter(c=>c.conference===team.conference));
  const division=conference.filter(c=>c.division===team.division);
  const pairs=seedConference(conference);
  const series=pairs.find(s=>s.a===team.id||s.b===team.id);
  const opponent=series&&(series.a===team.id?series.b:series.a);
  const direct=new Set(pairs.flatMap((s,i)=>i%2?[s.a,s.b]:[s.a]));
  const chase=conference.filter(c=>!direct.has(c.id));
  return {division,chase,direct:direct.has(team.id),opponent};
}

export default function PlayoffRace({game:g,team}:{game:Game;team:Team}){
  if(g.competition)return <WorldRace game={g} team={team}/>;
  const t=(ru:string,en:string)=>g.language==="ru"?ru:en;
  const club=(id:string)=><ClubLink id={id} crest={0}>
    <img alt="" src={badgeFor(id)}/>{id}
  </ClubLink>;
  if(g.phase!=="regular"){
    const series=g.bracket.flatMap((round,i)=>round.filter(s=>s.a===team.id||s.b===team.id)
      .map(s=>({round:i+1,rival:s.a===team.id?s.b:s.a,
        score:s.a===team.id?s.wins:[s.wins[1],s.wins[0]],winner:s.winner})));
    const winner=g.bracket[3]?.[0]?.winner;
    return <div className="race-board">
      {winner&&<div className="race-lead">{t("Чемпион","Champion")} {club(winner)}</div>}
      {!series.length&&<p>{t("Команда не вышла в плей-офф.","The club missed the playoffs.")}</p>}
      {series.map(s=><div className="race-round" key={s.round}>
        <small>{s.round===4?t("Финал","Final"):t("Раунд ","Round ")+s.round}</small>
        {club(s.rival)}<b>{s.score.join(" – ")}</b>
        <span>{s.winner?s.winner===team.id?t("Победа","Won"):t("Поражение","Lost"):t("Серия идёт","In progress")}</span>
      </div>)}
    </div>;
  }
  if(!team.record.gp){
    return <div className="race-board"><h3>{t("Два пути в плей-офф","Two ways into the playoffs")}</h3>
      <p>{t("В каждом дивизионе проходят три лидера. Ещё два места в конференции получают лучшие из оставшихся команд.",
        "The top three in each division qualify. The two best remaining teams in each conference take the wild cards.")}</p>
    </div>;
  }
  const {division,chase,direct,opponent}=raceFor(team,g.teams);
  const rank=division.findIndex(c=>c.id===team.id)+1;
  const wc=chase.findIndex(c=>c.id===team.id)+1;
  const remaining=g.schedule.filter(f=>!f.result&&f.round>=g.round&&(f.home===team.id||f.away===team.id)).length;
  const ceiling=team.record.pts+2*remaining;
  const out=!opponent && ceiling<Math.min(division[2].record.pts,chase[1].record.pts);
  const difference=(ref:Team)=>{
    const gap=team.record.pts-ref.record.pts;
    return gap===0?t("Поровну","Tied"):(gap>0?"+":"")+gap+t(" очк."," pts");
  };
  const landmarks:[string,Team][]=[
    [direct?t("4-е в дивизионе","Division 4th"):t("3-е в дивизионе","Division 3rd"),division[direct?3:2]],
    [wc===2?t("Вне зоны","First out"):"WC2",chase[wc===2?2:1]],
  ];
  return <div className="race-board">
    <div className="race-lead">
      <span>{direct?t("Место в дивизионе","Division rank")+" · "+rank:
        opponent?t("Уайлд-кард ","Wild card ")+wc:out?t("Шансов на плей-офф не осталось","Eliminated from playoff contention"):t("Вне зоны плей-офф","Outside the playoffs")}</span>
      <b>{team.record.pts} {t("очк.","PTS")}</b>
    </div>
    {landmarks.map(([label,peer])=><div className="race-round" key={label}>
      <small>{label}</small>{club(peer.id)}
      <b>{difference(peer)}</b>
      <span>{peer.record.pts} {t("очк.","pts")} · {peer.record.gp} {t("игр","GP")}</span>
    </div>)}
    {opponent?<p>{t("Если бы плей-офф начался сегодня, в первом раунде нас ждал бы ",
      "If the playoffs started today, we would face ")}<ClubLink id={opponent}/>.</p>:
      <p>{t(`Осталось матчей — ${remaining}. Максимум за сезон — ${ceiling} очк.`,
        `${remaining} games left. Maximum possible finish — ${ceiling} pts.`)}</p>}
  </div>;
}
