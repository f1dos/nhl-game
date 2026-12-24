import { intlLocale } from "../i18n/locales";
import type { Game } from "../engine/types";
import { recentMatchup, clubForm } from "../engine/clubForm";

export default function MatchupForm({game,opponent,ru,open}:{game:Game;opponent:string;ru:boolean;open:(tab:"special"|"tactics")=>void}) {
  const {home,away,meetings}=recentMatchup(game,opponent);
  if(!home.length || !away.length)return null;
  const us=clubForm(home,game.user), them=clubForm(away,opponent);
  const title=ru?"Форма перед матчем":"Recent form";
  const record=(s:typeof us)=>[s.wins,s.losses,s.extra].join("–");
  const success=(a:number,b:number)=>b?Math.round(a/b*100)+"%":"—";
  const stats=(s:typeof us)=>[record(s),s.gf+" : "+s.ga,
    success(s.pp,s.ppo),success(s.pko-s.conceded,s.pko),
    s.tracked?(s.pko/s.tracked).toLocaleString(intlLocale(game.language),{minimumFractionDigits:1,maximumFractionDigits:1}):"—"];
  const labels=ru?["В – П – П в ОТ","Шайбы","Большинство","Меньшинство","Меньшинств за матч"]:["W – L – OTL","Goals","Power play","Penalty kill","Times short per game"];
  const first=stats(us),second=stats(them);
  const danger=them.ppo>=4 && them.pp/them.ppo>=.25;
  const target=them.pko>=4 && them.conceded/them.pko>=.25;
  return <section className="matchup-form">
    <div>
      <h3>{title}</h3>
      <small>{ru?"Последние матчи регулярки":"Latest regular season games"} · {game.user} {home.length} / {opponent} {away.length}</small>
      {meetings.length>0&&<p>{ru?"Последняя встреча":"Last meeting"} · {meetings[0].away} {meetings[0].goals[1]}–{meetings[0].goals[0]} {meetings[0].home}</p>}
    </div>
    <div className="mf-table">
      <strong>{game.user}</strong>
      {labels.map((label,i)=><div key={label}><b>{first[i]}</b><span>{label}</span><b>{second[i]}</b></div>)}
      <strong>{opponent}</strong>
    </div>
    <div className="mf-call">
      <span>{danger?(ru?"Соперник забил в большинстве":"Their power play converted")+" · "+them.pp+"/"+them.ppo
        :target?(ru?"Соперник пропустил в меньшинстве":"Their penalty kill conceded")+" · "+them.conceded+"/"+them.pko
        :(ru?"Броски в среднем за матч":"Shots per game")+" · "+(us.shotsFor/us.tracked).toFixed(1)+" / "+(them.shotsFor/them.tracked).toFixed(1)}</span>
      <button type="button" onClick={()=>open(danger||target?"special":"tactics")}>
        {danger||target?(ru?"Настроить спецбригады":"Edit special teams"):(ru?"Настроить тактику":"Edit tactics")} ↗
      </button>
    </div>
  </section>;
}
