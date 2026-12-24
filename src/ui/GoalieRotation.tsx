import { intlLocale } from "../i18n/locales";
import {useState} from "react";
import type {Game} from "../engine/types";
import {upcomingClubFixtures} from "../engine/careerMatch";
import {goalieReadinessLoad,goalieWork,projectedWork,rotationPlan,scheduledStarter,scheduleStarter,suggestRotation} from "../engine/creaseRotation";
import {badgeFor} from "./ClubBriefing";

export default function GoalieRotation({game,edit}:{game:Game;edit:(fn:(g:Game)=>void)=>void}){
  const [preview,show]=useState(false);
  const ru=game.language==="ru";
  const fixtures=upcomingClubFixtures(game,5).filter(f=>f.kind!=="preseason");
  const team=game.teams.find(t=>t.id===game.user)!;
  const goalies=team.players.filter(p=>p.pos==="G" && !p.injury);
  if(!fixtures.length || !goalies.length)return null;
  const automatic=rotationPlan(game,team,fixtures);
  const bookings=fixtures.map(f=>scheduledStarter(game,team,f));
  const free=bookings.some(b=>!b);
  const advice=preview && free?suggestRotation(game,fixtures):undefined;
  const assignments=advice?.plan??automatic;
  function confirm(){
    if(!advice)return;
    edit(g=>fixtures.forEach((f,i)=>{
      if(!bookings[i])scheduleStarter(g,f,advice.plan[i].id);
    }));
    show(false);
  }
  const recent=goalies.map(p=>({p,work:goalieWork(p,fixtures[0].date)}));
  const trial=game.roleTrials?.find(a=>a.club===team.id&&a.year===game.year&&a.role==="start"&&a.status==="active");
  return <section className="rotation-desk">
    <div className="rot-top"><div><small>{ru?"ТРЕНЕР ВРАТАРЕЙ":"GOALTENDING COACH"}</small>
      <h3>{ru?"План стартов":"Starting rotation"}</h3></div>
      {free && <div className="rot-action">
        {advice&&<button type="button" className="rot-apply" onClick={confirm}>{ru?"Утвердить план":"Confirm starts"}</button>}
        <button type="button" aria-pressed={!!advice} onClick={()=>show(!preview)}>
          {advice?(ru?"Отмена":"Cancel"):(ru?"План от тренера":"Suggest rotation")}</button>
      </div>}
    </div>
    <div className="rot-players">{recent.map(({p,work})=>
      <div key={p.id}><b>{p.name}</b> <span>{p.ovr} OVR · {p.stats.gp} {ru?"матч.":"GP"}</span>
      <p>{ru?"Готовность к ближайшей игре":"Next game readiness"} · <strong>{Math.round(100*(1-goalieReadinessLoad(p,work)))}%</strong></p>
      <p>{ru?"Последние 6 дней":"Last 6 days"} · {work.starts} {ru?"ст.":"GS"} · {work.minutes} {ru?"мин":"MIN"} · {work.shots} {ru?"бр.":"SA"}</p>
      </div>)}</div>
    {advice && <p className="rot-preview">{advice.missing?
      (ru?"Не получается уложиться в обещанные старты. Проверьте уже назначенных вратарей.":"The current bookings leave a promise short. Check the confirmed starters."):
      (ru?"Предварительный план учитывает отдых, силу соперника и обещанные старты. Ваши назначения сохранены.":
      "This preview accounts for rest, opponent strength and promised starts. Your bookings stay fixed.")}</p>}
    <div className="rot-days">{fixtures.map((f,i)=>{
      const home=f.home===game.user,opponent=home?f.away:f.home;
      const player=assignments[i];
      const prior=fixtures.slice(0,i).filter((_,j)=>assignments[j]===player).map(h=>h.date);
      const work=projectedWork(player,f.date,prior);
      const load=goalieReadinessLoad(player,work);
      const stale=!bookings[i]&&game.netBookings?.some(b=>b.club===team.id && b.date===f.date && b.opponent===opponent);
      const date=new Date(f.date+"T12:00Z").toLocaleDateString(intlLocale(game.language),{month:"short",day:"numeric",timeZone:"UTC"});
      return <div key={f.date} className={advice && !bookings[i]?"rot-suggested":""}>
        <div><img src={badgeFor(opponent)} alt=""/><b>{home?"vs":"@"} {opponent}</b><time>{date}</time></div>
        <select disabled={!!advice} value={advice?player.id:bookings[i]?.id??""} aria-label={(ru?"Стартовый вратарь ":"Starter ")+date+" "+opponent} onChange={e=>{
          const id=e.currentTarget.value;
          edit(g=>scheduleStarter(g,f,id));
        }}>
          <option value="">{ru?"Авто":"Auto"} · {automatic[i].name.split(" ").slice(1).join(" ")||automatic[i].name}</option>
          {goalies.map(g=><option key={g.id} value={g.id}>{g.name} · {g.ovr}</option>)}
        </select>
        <small className={load>=.18||(stale&&!advice)?"alert":""}>{stale&&!advice?(ru?"Назначенный вратарь недоступен":"Starter unavailable"):
          load>.58?(ru?"Высокая нагрузка":"Heavy workload"):load>=.18?(ru?"Мало отдыха":"Short rest"):(ru?"Готов":"Rested")}</small>
      </div>
    })}</div>
    {trial&&<b>{trial.name} · {ru?"Обещано два старта":"Two starts promised"} · {trial.used}/2</b>}
    <p>{ru?"В режиме «Авто» тренер даёт отдых уставшему вратарю. Выбор вручную действует один матч. При усталости вратарь медленнее смещается и чаще оставляет отскоки. Прогноз на каждый старт — 60 минут и 32 броска.":"Auto rests tired goalies. Your picks override the rotation for one game. Tired goalies move slower across the crease and give up more rebounds. Projections assume 60 minutes and 32 shots per start."}</p>
  </section>;
}