import { isOutsideLeague, scoutingGrade } from "../engine/scouting";
import { clubTitle } from "../engine/worldRules";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X, type LucideIcon } from "lucide-react";
import type { Game, Player } from "../engine/types";
import { badgeFor } from "./ClubBriefing";

import { searchKey as normalize, playerMatchRank } from "./playerSearch";

type Entry = {
  key:string; ru:string; en:string; groupRu:string; groupEn:string; Icon:LucideIcon;
};

export default function OfficeSearch({game,nav,go,viewPlayer,viewClub}:{
  game:Game;
  nav:readonly Entry[];
  go:(page:string)=>void;
  viewPlayer:(p:Player)=>void;
  viewClub:(id:string)=>void;
}){
  const ru=game.language==="ru";
  const label=ru?"Быстрый переход":"Quick jump";
  const [query,change]=useState("");
  const [index,focus]=useState(0);
  const [open,toggle]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);

  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(!(e.ctrlKey||e.metaKey)||e.code!=="KeyK"||e.repeat)return;
      if(document.querySelector("dialog[open], [role=dialog], .matchday-window, .modal-backdrop, .busy-overlay, .time-advance-overlay, .standings-drawer-backdrop"))return;
      e.preventDefault();
      toggle(true);
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);
  useEffect(()=>{
    if(open){
      dialog.current?.showModal();
      input.current?.focus();
    }
  },[open]);
  function close(){
    dialog.current?.close();toggle(false);change("");focus(0);
  }
  const key=normalize(query);
  const terms=key.split(" ");
  const matches=(value:string)=>terms.every(w=>normalize(value).includes(w));
  const rows:{id:string;name:string;detail:string;icon:React.ReactNode;select:()=>void}[]=[];
  if(open){
    for(const entry of nav){
      if(!matches(entry.ru+" "+entry.en))continue;
      rows.push({id:entry.key,name:ru?entry.ru:entry.en,detail:ru?entry.groupRu:entry.groupEn,
        icon:<entry.Icon size={18}/>,select:()=>go(entry.key)});
    }
    if(key.length>=2){
      const players: {row: typeof rows[number]; rank: number; rating: number}[]=[];
      for(const team of game.teams){
        const icon=<img width="28" height="28" src={badgeFor(team.id)} alt=""/>;
        if(matches([team.id,team.city,team.name].join(" "))){
          rows.push({id:team.id,name:clubTitle(team),detail:team.id,icon,select:()=>viewClub(team.id)});
        }
        for(const [level,group] of [team.players,team.farm??[]].entries()) for(const player of group){
          if(!matches(player.name))continue;
          const grade=isOutsideLeague(game,player)?scoutingGrade(game,player):undefined;
          const league=level ? (game.competition?"RES":"AHL") : (game.competition??"NHL");
          const detail=[team.id,league,player.pos,(grade?.ovr??player.ovr)+" OVR"].join(" · ");
          players.push({
            rank:playerMatchRank(player.name,key,level?"reserve":"active",team.id===game.user),
            rating:grade?.mid??player.ovr,
            row:{id:player.id,name:player.name,detail,icon,select:()=>viewPlayer(player)},
          });
        }
      }
      players.sort((a,b)=>a.rank-b.rank || b.rating-a.rating || a.row.name.localeCompare(b.row.name));
      rows.push(...players.map(p=>p.row));
    }
  }
  const pick=(at:number)=>{
    const row=rows[at];
    if(row){close();row.select()}
  };
  return <>
    <button className="office-jump" aria-keyshortcuts="Control+k Meta+k" onClick={()=>toggle(true)}>
      <Search size={16}/><span>{label}</span><kbd>Ctrl K</kbd>
    </button>
    {open&&<dialog ref={dialog} className="office-search" aria-label={label}
      onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
      <div>
        <div className="finder-input">
          <Search size={20}/>
          <input ref={input} value={query} type="text" inputMode="search" autoComplete="off" aria-label={label}
            placeholder={ru?"Раздел, клуб или игрок NHL и АХЛ":"Find a screen, team or NHL / AHL player"}
            onChange={e=>{change(e.target.value);focus(0);dialog.current?.querySelector("section")?.scrollTo?.(0,0)}}
            onKeyDown={e=>{
              if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();return}
              if(e.key==="Enter"){e.preventDefault();pick(index)}
              if(!rows.length||!["ArrowDown","ArrowUp"].includes(e.key))return;
              e.preventDefault();
              const n=(index+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length;
              focus(n);dialog.current?.querySelectorAll("section button")[n]?.scrollIntoView?.({block:"nearest"});
            }}/>
          <button onClick={close} aria-label={ru?"Закрыть":"Close"}><X size={18}/></button>
        </div>
        <section>
          {rows.map((entry,i)=><button key={entry.id} data-current={i===index} onClick={()=>pick(i)}>
            {entry.icon}<strong>{entry.name}</strong><small>{entry.detail}</small><ArrowUpRight size={14}/>
          </button>)}
          {!rows.length&&<p>{ru?"Совпадений нет. Попробуйте часть названия или фамилии.":"No results. Try part of a name."}</p>}
        </section>
      </div>
    </dialog>}
  </>
}
