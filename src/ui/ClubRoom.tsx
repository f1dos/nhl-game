import {useEffect,useRef,useState} from "react";
import {DoorOpen, Play, Square, Users, X, ChevronLeft, ChevronRight, Shirt, ArrowUpRight, MessageCircle} from "lucide-react";
import type {Player,Team} from "../engine/types";
import {familyName} from "../engine/familyName";
import {effectiveOverall} from "../engine/franchiseWorld";
import {PlayerPortrait} from "./PlayerCard";
import {asset,mounted} from "./contentLibrary";
import {gameAudio} from "./audio";
import {legacyLabels} from "./legacyStrings";
import {intlLocale,type Locale} from "../i18n/locales";
import {homeRink} from "./homeRinks";
import {StudioLight,ClubStudio,roomPrints} from "./ClubStudio";
import {roomBays,lockerRoster} from "./lockerLayout";
import {homeSweater} from "./homeSweater";
const actions:Record<Locale,string>={
 en:"Goal horn|Close",ru:"Сирена гола|Закрыть",fr:"Sirène de but|Fermer",de:"Torhorn|Schließen",
 it:"Sirena del gol|Chiudi",es:"Sirena de gol|Cerrar",pt:"Sirene de gol|Fechar",sk:"Gólová siréna|Zavrieť",
 cs:"Gólová siréna|Zavřít",sv:"Målsignal|Stäng",no:"Målsignal|Lukk",da:"Målhorn|Luk",fi:"Maalitorvi|Sulje",
 lv:"Vārtu sirēna|Aizvērt",zh:"进球号角|关闭"
};

const personal:Record<Locale,string>={
 en:"Energy|Talk to player",ru:"Энергия|Личная беседа",de:"Energie|Einzelgespräch",
 fr:"Énergie|Entretien individuel",es:"Energía|Hablar con el jugador",it:"Energia|Colloquio",
 pt:"Energia|Falar com o jogador",cs:"Energie|Osobní rozhovor",sk:"Energia|Osobný rozhovor",
 sv:"Energi|Enskilt samtal",no:"Energi|Spillersamtale",da:"Energi|Spillersamtale",
 fi:"Energia|Keskustele pelaajan kanssa",lv:"Enerģija|Individuāla saruna",zh:"体能|与球员交谈"
};
const labels:Record<Locale,string>={
 en:"Player lockers|Room view|Morale|Player profile",
 ru:"Места игроков|Общий вид|Мораль|Профиль игрока",
 de:"Spielerkabinen|Gesamtansicht|Moral|Spielerprofil",
 fr:"Casiers|Vue d’ensemble|Moral|Fiche du joueur",
 es:"Taquillas|Vista general|Moral|Ficha del jugador",
 it:"Armadietti|Vista generale|Morale|Profilo giocatore",
 pt:"Cacifos|Vista geral|Moral|Perfil do jogador",
 cs:"Skříňky hráčů|Celkový pohled|Morálka|Profil hráče",
 sk:"Skrinky hráčov|Celkový pohľad|Morálka|Profil hráča",
 sv:"Spelarskåp|Översikt|Moral|Spelarprofil",
 no:"Spillerskap|Oversikt|Moral|Spillerprofil",
 da:"Spillerskabe|Oversigt|Moral|Spillerprofil",
 fi:"Pelaajapaikat|Yleisnäkymä|Mieliala|Pelaajaprofiili",
 lv:"Spēlētāju skapīši|Kopskats|Morāle|Spēlētāja profils",
 zh:"球员衣柜|全景|士气|球员档案"
};
// The optical centre and the projected locker fronts are fixed by the
// Blender camera. Names and numbers come from the save, never the render.
function Markings({players,team}:{players:(Player|undefined)[];team:Team}){
  const kit=homeSweater(team);
  return <svg className="hm-stitch" viewBox="0 0 1248 998" aria-hidden="true">
    {players.map((p,i)=>{
      if(!p)return null;
      const sign=(team.captainId===p.id?"C  ·  ":"")+familyName(p.name).toUpperCase();
      return <g key={i} style={{opacity:i===1?1:.92}}>
        <text x={624+388*(i-1)} y="89" fontSize="32" fill={kit.name} textLength={Math.min(281,Array.from(sign).length*20)}
          lengthAdjust="spacingAndGlyphs">{sign}</text>
      </g>;
    })}
  </svg>
}

export function ClubRoom({team,language,title,capacity,onPlayer,onTalk}:{team:Team;language:Locale;title:string;capacity:number;onPlayer:(p:Player)=>void;onTalk?:(p:Player)=>void}){
  const club=team.id;
  const [detail,zoom]=useState(false);
  const [chosen,pick]=useState<string>();
  const bays=roomBays(team);
  const [lockers,panorama,morale,profile]=(labels[language]??labels.en).split("|");
  const [energy,talk]=(personal[language]??personal.en).split("|");
  const roster=lockerRoster(team.players,bays);
  const index=Math.max(0,roster.findIndex(p=>p.id===(chosen??team.captainId??team.players[0]?.id)));
  const player=roster[index];
  const adjacent=(n:number)=>roster[(index+n+roster.length)%roster.length];
  const change=(n:number)=>{if(player)pick(adjacent(n).id)};
  const dialog=useRef<HTMLDialogElement>(null);
  const horn=useRef<HTMLAudioElement>(null);
  const [playing,setPlaying]=useState(false);
  const [damaged,hide]=useState(false);
  const [open,show]=useState(false);
  const [preview,close]=(actions[language]??actions.en).split("|");
  const heading=legacyLabels(language)[17];
  const rink=homeRink(club);
  useEffect(()=>{
    if(!open)return;
    const modal=dialog.current;
    const sound=horn.current;
    modal?.showModal();
    return ()=>{sound?.pause()};
  },[open]);
  useEffect(()=>{
    if(open&&detail)dialog.current?.focus({preventScroll:true});
  },[open,detail]);
  function listen(){
    const sample=horn.current;
    if(!sample || !gameAudio.prefs.sound)return;
    if(!sample.paused){sample.pause();return}
    sample.volume=Math.min(1,gameAudio.prefs.volume*.58);
    sample.currentTime=0;
    void sample.play().catch(()=>{if(sample.isConnected)hide(true)});
  }
  if(!mounted("Rinks"))return null;
  const triplet=[roster.length>2?adjacent(-1):undefined,player,roster.length>1?adjacent(1):undefined];
  return <>
    <button className="cc-venue-open" onClick={()=>show(true)} aria-haspopup="dialog">
      <DoorOpen size={15}/>{heading}
    </button>
    {open&&<dialog className={"cc-venue-modal"+(detail?" hm-lockers":"")} ref={dialog} onClose={()=>{show(false);zoom(false)}} aria-label={heading+" · "+title}
      onKeyDown={e=>{
        if(!detail || e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey)return;
        if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();change(e.key==="ArrowLeft"?-1:1)}
      }}
      data-no-translate onClick={e=>{if(e.target===dialog.current)dialog.current?.close()}}>
      {detail&&player?<div className="hm-locker-deck">
        <div className="hm-bays">
          <StudioLight shot="stall" prints={roomPrints(triplet)} id={team.id} color={team.color} accent={team.accent}/>
          <Markings players={triplet} team={team}/>
          {roster.length>1&&<>
            <button aria-label={adjacent(-1).name} onClick={()=>change(-1)}><ChevronLeft/></button>
            <button aria-label={adjacent(1).name} onClick={()=>change(1)}><ChevronRight/></button>
          </>}
        </div>
        <div className="hm-locker-team">
          <div className="hm-locker-id" aria-live="polite">
            <PlayerPortrait key={player.id} player={player} color={team.color} size={76}/>
            <div><small>{club}　/　{player.pos}　 #{player.number}</small>
              <strong>{player.name}</strong></div>
          </div>
          <div className="hm-locker-stats">
            <span>OVR <b>{effectiveOverall(player)}</b></span>
            <span>{morale} <b>{Math.round(player.morale)}%</b></span>
            <span>{energy} <b>{Math.round(100-player.fatigue)}%</b></span>
          </div>
          {onTalk&&<button className="hm-locker-profile hm-meeting" onClick={()=>{dialog.current?.close();onTalk(player)}}>{talk}<MessageCircle size={16}/></button>}
          <button className="hm-locker-profile" onClick={()=>{dialog.current?.close();onPlayer(player)}}>{profile}<ArrowUpRight size={16}/></button>
          <select aria-label={legacyLabels(language)[13]} value={player.id} onChange={e=>pick(e.target.value)}>
            {roster.map(p=><option key={p.id} value={p.id}>#{p.number}　{p.name} · {p.pos}</option>)}
          </select>
        </div>
      </div>:<>
        <ClubStudio wide team={team}/>
        {bays.length>0&&<div className="hm-locker-map" aria-label={lockers} role="group">
          {bays.map((bay,i)=>{
            const wearer=bay.player;
            const x=bay.x/24,y=(bay.y+bay.sy*31)/13.5,width=bay.width/24,height=bay.sy*13;
            const caption="#"+wearer.number+" · "+wearer.name;
            return <button type="button" key={i} style={{left:x+"%",top:y+"%",width:width+"%",height:height+"%"}}
              aria-label={caption} onClick={()=>{pick(wearer.id);zoom(true)}}>
              <span style={{left:x<13?0:x>87?"auto":undefined,right:x>87?0:undefined,transform:x<13||x>87?"none":undefined}}>
                {caption}
              </span>
            </button>;
          })}
        </div>}
      </>}
      <button className="cc-venue-close" aria-label={close} onClick={()=>dialog.current?.close()}><X size={20}/></button>
      <section>
        <div><small>{heading} · {title}</small><strong>{rink.name}</strong></div>
        <span><Users size={16}/> {capacity.toLocaleString(intlLocale(language))}</span>
        {player&&<button className="hm-room-switch" aria-pressed={detail} onClick={()=>zoom(!detail)}>
          {detail?<DoorOpen size={16}/>:<Shirt size={16}/>}{detail?panorama:lockers}</button>}
        {mounted("Sound")&&gameAudio.prefs.sound&&!damaged&&<>
          <audio preload="none" ref={horn} src={asset("Sound","horn-"+club+".wav")}
            onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)}/>
          <button onClick={listen} aria-pressed={playing}>
            {playing?<Square size={15}/>:<Play size={15}/>}{preview}
          </button>
        </>}
      </section>
    </dialog>}
  </>
}

