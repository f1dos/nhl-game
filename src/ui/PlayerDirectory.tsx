import {funds} from "../engine/europePay";
import { draftEstimate, isOutsideLeague, scoutingGrade } from "../engine/scouting";
import { PlayerPortrait } from "./PlayerCard";
import Select from "./Select";
import { useMemo, useState } from "react";
import type { Game, Player } from "../engine/types";
import { askingSalary } from "../engine/contracts";
import { PlayerLink } from "./links";
import { AbilityRating } from "./components";
import { baseOverall, formatPotential, scoutedPotentialFor } from "../engine/potential";

import { searchKey as normalize, playerMatchRank } from "./playerSearch";
type Entry = { player: Player; club: string; level: string; grade?:ReturnType<typeof scoutingGrade> };

export default function PlayerDirectory({ game, onNegotiate }: {
  game: Game;
  onNegotiate?: (player: Player) => void;
}) {
  const ru = game.language === "ru";
  const tr = (r: string, e: string) => ru ? r : e;
  const market = !!onNegotiate;
  const [query,setQuery] = useState("");
  const [agent,setAgent] = useState("");
  const [position,setPosition] = useState("");
  const [level,setLevel] = useState("");
  const [order,setOrder] = useState(market?"rating":"relevance");
  const [limit,setLimit] = useState(25);
  const rows = useMemo(() => {
    const entries = new Map<string,Entry>();
    function add(players: Player[] | undefined, club: string, level: string) {
      for (const player of players ?? []) if (!entries.has(player.id)) entries.set(player.id,{player,club,level,grade:level==="DRAFT"?draftEstimate(game,player):!market&&isOutsideLeague(game,player)?scoutingGrade(game,player):undefined});
    }
    if (!market) for (const team of game.teams) {
      add(team.players,`${team.id} · ${team.name}`,game.competition??"NHL");
      add(team.farm,`${team.id} · ${team.name}`,game.competition?"RES":"AHL");
      add(team.prospects,`${team.id} · ${team.name}`,"RES");
    }
    add(game.freeAgents,"","UFA");
    if (!market) {
      for (const entry of game.internationalMarket ?? []) add([entry.player],entry.club,entry.league);
      for (const entry of game.draft?.prospects ?? []) if (!entry.draftedBy) add([entry.player],"","DRAFT");
      add(game.juniorPlayers,"","JR");
      for (const entry of game.retired ?? []) add([entry.player],String(entry.year),"RET");
    }
    return [...entries.values()];
  },[game,market]);
  const levels = [...new Set(rows.map(x=>x.level))];
  const needle = normalize(query);
  const terms = needle.split(" ");
  const matches=(value:string)=>terms.every(word=>value.includes(word));
  const chosenAgent = rows.some(x => x.player.id === agent) ? agent : "";
  const filtered = rows.filter(({player:p,club,level:league}) =>
    (!market || !chosenAgent || p.id === chosenAgent) && (!level || league === level) && (!position || p.pos === position) &&
    (!needle || matches(normalize([p.name,club,league,p.nation].join(" ")))));
  const cost = (p:Player) => market ? askingSalary(p,game,game.user) : p.salary;
  const sortCost=(e:Entry)=>e.grade&&!e.grade.exact?Infinity:cost(e.player);
  const gradeValue=(e:Entry)=>e.grade?.mid??baseOverall(e.player);
  const rank=(e:Entry)=>{
    if(!needle || order!=="relevance")return 0;
    const level=e.level===(game.competition??"NHL") ? "active" : e.level==="RET" ? "retired" : "reserve";
    return playerMatchRank(e.player.name,needle,level,e.club.startsWith(game.user+" · "));
  };
  filtered.sort((a,b) => rank(a)-rank(b) || (order === "age" ? a.player.age-b.player.age :
    order === "salary" ? sortCost(a)-sortCost(b) : gradeValue(b)-gradeValue(a)) || a.player.name.localeCompare(b.player.name));
  function change(set:(v:string)=>void,v:string) {set(v);setLimit(25)}
  return <section className="player-directory">
    {market ? <h2>{tr("Рынок свободных агентов","Free agent market")}</h2> : <h1>{tr("Поиск игроков","Player search")}</h1>}
    <div className="directory-tools">
      {market ? <label>{tr("Свободный агент","Free agent")}<Select aria-label={tr("Свободный агент","Free agent")} value={chosenAgent} disabled={!rows.length} onChange={e=>change(setAgent,e.target.value)}>
        <option value="">{rows.length ? tr("Все доступные игроки","All available players") : tr("Рынок пуст","No free agents available")}</option>
        {rows.filter(x=>!position || x.player.pos===position).sort((a,b)=>a.player.name.localeCompare(b.player.name)).map(({player:p})=><option key={p.id} value={p.id}>{p.name} · {p.pos} · {baseOverall(p)}</option>)}
      </Select></label> : <label>{tr("Поиск","Search")}<input type="search" value={query} placeholder={tr("Фамилия, клуб или страна","Name, club or country")} onChange={e=>change(setQuery,e.target.value)}/></label>}
      <label>{tr("Позиция","Position")}<select value={position} onChange={e=>{change(setPosition,e.target.value);setAgent("")}}><option value="">{tr("Все позиции","All positions")}</option>{["C","LW","RW","D","G"].map(v=><option key={v}>{v}</option>)}</select></label>
      {!market && <label>{tr("Лига / статус","League / status")}<select value={level} onChange={e=>change(setLevel,e.target.value)}><option value="">{tr("Весь мир","Worldwide")}</option>{levels.map(v=><option key={v} value={v}>{v==="RET"?tr("Завершил карьеру","Retired"):v}</option>)}</select></label>}
      <label>{tr("Сортировка","Sort by")}<select value={order} onChange={e=>change(setOrder,e.target.value)}>{!market&&<option value="relevance">{tr("По совпадению","Best match")}</option>}<option value="rating">{tr("Сильнейшие","Highest rating")}</option><option value="age">{tr("Самые молодые","Youngest")}</option><option value="salary">{tr("По зарплате ↑","Lowest salary")}</option></select></label>
    </div>
    <p aria-live="polite">{tr("Найдено игроков","Players found")} · {filtered.length}</p>
    {market && !rows.length && <p className="market-empty">{tr("Сейчас свободных агентов нет. Продления доступны во вкладке «Переговоры».", "No free agents are available. Open Negotiations to extend expiring contracts.")}</p>}
    {market && <div className="agent-shortlist">{filtered.slice(0,limit).map(({player:p})=><article className="agent-profile" key={p.id}>
      <PlayerPortrait player={p} size={58}/><div><small>{p.pos} · {p.age} {tr("лет","yrs")} · {p.nation}</small><strong><PlayerLink player={p}/></strong></div>
      <div className="agent-ovr"><b>{baseOverall(p)}</b><small>OVR</small></div>
      <footer><span><small>{tr("Запрос за сезон","Asking AAV")}</small><b>{funds(cost(p),game)}</b></span><button onClick={()=>onNegotiate?.(p)}>{tr("Переговоры","Negotiate")} ↗</button></footer>
    </article>)}</div>}
    {!market && !!filtered.length && <div className="table-scroll"><table><thead><tr><th>{tr("Хоккеист","Player")}</th><th>{tr("Возраст","Age")}</th><th>OVR</th><th>{tr("Потенциал","Potential")}</th><th>{tr("Клуб / статус","Club / status")}</th></tr></thead><tbody>
      {filtered.slice(0,limit).map(({player:p,club,level,grade})=><tr key={p.id}><td><small>{p.pos}</small> <PlayerLink player={p}/></td><td>{p.age}</td><td>{grade?.ovr??<AbilityRating player={p} ru={ru}/>}</td><td>{grade?.potential??formatPotential(scoutedPotentialFor(game,p))}</td><td>{[club,level==="RET"?tr("Завершил карьеру","Retired"):level].filter(Boolean).join(" · ")}</td></tr>)}
    </tbody></table></div>}
    {filtered.length>limit && <button onClick={()=>setLimit(limit+25)}>{tr("Показать ещё","Show more")}</button>}
  </section>;
}
