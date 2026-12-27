import { isOutsideLeague, scoutingGrade } from "../engine/scouting";
import { clubTitle } from "../engine/worldRules";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X, type LucideIcon } from "lucide-react";
import type { Game, Player } from "../engine/types";
import { badgeFor } from "./ClubBriefing";

type Entry = {
  key:string; ru:string; en:string; groupRu:string; groupEn:string; Icon:LucideIcon;
};

function normalize(text:string){
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[-'.]/g,"");
}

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
  const terms=normalize(query.trim()).split(/\s+/);
  const matches=(value:string)=>terms.every(w=>normalize(value).includes(w));
  const rows:{id:string;name:string;detail:string;icon:React.ReactNode;select:()=>void}[]=[];
  if(open){
    for(const entry of nav){
      if(!matches(entry.ru+" "+entry.en))continue;
      rows.push({id:entry.key,name:ru?entry.ru:entry.en,detail:ru?entry.groupRu:entry.groupEn,
        icon:<entry.Icon size={18}/>,select:()=>go(entry.key)});
    }
    if(query.trim().length>=2){
      for(const team of game.teams){
        const icon=<img width="28" height="28" src={badgeFor(team.id)} alt=""/>;
        if(matches([team.id,team.city,team.name].join(" "))){
          rows.push({id:team.id,name:clubTitle(team),detail:team.id,icon,select:()=>viewClub(team.id)});
        }
        for(const player of [...team.players,...team.farm??[]]){
          if(!matches(player.name))continue;
          rows.push({id:player.id,name:player.name,detail:team.id+" · "+player.pos+" · "+(isOutsideLeague(game,player)?scoutingGrade(game,player).ovr:player.ovr)+" OVR",icon,select:()=>viewPlayer(player)});
        }
      }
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
