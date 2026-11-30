import { useState } from "react";
import archive from "../data/pre-career-stats.json";
import type { Player } from "../engine/types";

type Season = [number, string, string, number, number, number, number, number | null, number | null, number | null];
const records = archive as unknown as Record<string, Season[]>;
export default function PreCareerStats({ player, ru }: { player: Player; ru: boolean }) {
  const [phase, setPhase] = useState(2);
  const key = String(player.externalId ?? player.id.replace(/^draft-\d{4}-/, ""));
  const all = records[key];
  if (!all?.length) return null;
  const seasons = all.filter(s => s[3] === phase).sort((a,b) => b[0]-a[0]);
  const goalie = player.pos === "G";
  const nhl = seasons.filter(s => s[1] === "NHL");
  const games = nhl.reduce((sum,s) => sum+s[4],0);
  const points = nhl.reduce((sum,s) => sum+(goalie ? s[7] ?? 0 : s[5]+s[6]),0);
  return <section className="pc-section">
    <h2>{ru ? "Карьера до начала сохранения" : "Career before this save"}</h2>
    <div className="career-archive-tools" role="group" aria-label={ru ? "Этап сезона" : "Season stage"}>
      {[[2,ru ? "Регулярный сезон" : "Regular season"],[3,ru ? "Плей-офф" : "Playoffs"]].map(([id,label]) =>
        <button key={id} aria-pressed={phase===id} onClick={()=>setPhase(Number(id))}>{label}</button>)}
    </div>
    {games>0 && <p className="pc-career-line">NHL · {games} GP · {points} {goalie ? "W" : "PTS"}</p>}
    {seasons.length ? <div className="table-scroll"><table className="pc-table"><thead><tr>
      {[ru?"Сезон":"Season",ru?"Лига":"League",ru?"Команда":"Team","GP",...(goalie?["W","SV%","GAA"]:["G","A","PTS"])].map(h=><th key={h}>{h}</th>)}
    </tr></thead><tbody>{seasons.map(([year,league,team,,gp,g,a,w,sv,gaa],i)=><tr key={i}>
      <td>{year}/{String(year+1).slice(-2)}</td><td>{league}</td><td>{team}</td><td>{gp}</td>
      <td>{goalie ? w ?? "—" : g}</td><td>{goalie ? sv == null ? "—" : (sv<=1 ? sv*100 : sv).toFixed(1) : a}</td><td>{goalie ? gaa?.toFixed(2) ?? "—" : g+a}</td>
    </tr>)}</tbody></table></div> : <p>{ru?"Нет матчей в архиве за этот этап.":"No archived games for this stage."}</p>}
  </section>;
}
