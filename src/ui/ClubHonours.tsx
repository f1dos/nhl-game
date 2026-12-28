import {useEffect,useRef,useState, type CSSProperties} from "react";
import {createPortal} from "react-dom";
import {Flag, Trophy, X} from "lucide-react";
import type {Game,Team} from "../engine/types";
import {clubSeasons,type ArchiveSeason} from "../engine/honours";
import {clubTitle} from "../engine/worldRules";
import {Pennant} from "./Pennant";
import {clubArchive} from '../engine/clubArchive';
import {mounted,readPack} from "./contentLibrary";
import {Crest} from "./components";
import {archiveLabels,bannerWords,stageLabel} from "./bannerWords";


type Props={game:Game;team:Team};
const label=(year:number)=>year+"/"+String(year+1).slice(-2);
export function ClubHonours({game,team}:Props){
  const [open,setOpen]=useState(false);
  return <>
    <button className="cc-kit-open" type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Flag size={15}/>{bannerWords(game.language)[1]}
    </button>
    {open&&createPortal(<Cabinet game={game} team={team} close={()=>setOpen(false)}/>,document.body)}
  </>;
}

function Cabinet({game,team,close}:Props&{close:()=>void}){
  const t=bannerWords(game.language);
  const [unverified,goals]=archiveLabels[game.language]??archiveLabels.en;
  const ref=useRef<HTMLDialogElement>(null);
  const packed=!game.competition&&mounted("History");
  const [archive,setArchive]=useState<ArchiveSeason[]>([]);
  const [pending,setPending]=useState(true);
  const [failed,setFailed]=useState(false);
  const [onlyWins,setWins]=useState(false);
  const [year,select]=useState<number>();
  useEffect(()=>{
    const d=ref.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  useEffect(()=>{
    setPending(true);setFailed(false);
    const controller=new AbortController();
    const open=()=>clubArchive(team.id,!!game.competition);
    const request=packed ? readPack<ArchiveSeason[]>("History","seasons.json",controller.signal)
      .catch(()=>controller.signal.aborted?[]:open()) : open();
    request.then(data=>{
      if(!Array.isArray(data))throw Error("Invalid league archive");
      if(!controller.signal.aborted)setArchive(data);
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
      .finally(()=>{if(!controller.signal.aborted)setPending(false)});
    return ()=>controller.abort();
  },[packed,game.competition,team.id]);
  const all=clubSeasons(game,team,archive);
  const wins=all.filter(h=>h.won);
  const list=onlyWins?wins:all;
  const row=list.find(r=>r.year===year)??wins[0]??all[0];
  const r=row.record;
  const teamName=row.source==="archive"&&r?.code!==team.id&&r?.name?r.name:clubTitle(team);
  const opponent=game.teams.find(x=>x.id===row.series?.opponent);
  return <dialog ref={ref} className="club-cabinet" aria-label={t[1]} lang={game.language} data-no-translate
    onCancel={e=>{if(!e.defaultPrevented)close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div style={{"--fabric":team.color} as CSSProperties}>
      <section className="club-fabric">
        <Pennant team={team} name={teamName} season={label(row.year)} league={row.division}
          title={row.won?t[5]:row.series?t[4]:r?.code??team.id} winner={row.won} finalist={!!row.series&&!row.won}/>
      </section>
      <section className="club-chronicle">
        <header><span>{t[1]}</span><button aria-label={t[10]} onClick={close}><X size={20}/></button></header>
        <h2>{teamName}</h2>
        <div className="pennant-facts">
          <div>{row.source==="archive"?t[6]:row.source==="save"?t[7]:t[8]} · {row.division} · {label(row.year)}</div>
          {r&&<strong>#{r.rank}　{r.pts} {game.language==="ru"?"очк.":"PTS"}　{r.w}–{r.l}–{r.ties&&!r.ot?r.ties:r.ot}{r.ot&&r.ties?"–"+r.ties:""}{r.gf!=null&&r.ga!=null&&<span className="honour-goals" title={goals} aria-label={goals}>　<small>{game.language==="ru"?"Ш":"GF–GA"}</small> {r.gf} – {r.ga}</span>}</strong>}
          {row.series&&!row.run.length&&<p>{t[4]} · {r?.code??team.id} <b>{row.series.score.join(" – ")}</b> {opponent&&<Crest team={opponent} size={24}/>}{row.series.opponent}</p>}
        </div>
        {!!row.run.length&&<div className="pennant-run">
          {row.run.map(s=>{
            const other=game.teams.find(club=>club.id===s.opponent);
            const finalRound=row.series?row.run.at(-1)?.round:undefined;
            return <div key={s.round+"-"+s.opponent} title={other?clubTitle(other):s.opponent}>
              <small>{stageLabel(game.language,s.round,finalRound)}</small>
              <span title={other?clubTitle(other):s.opponent}>{other&&<Crest team={other} size={27}/>}<span className="series-code">{s.opponent}</span></span>
              <b className={s.wins>s.losses?"won":""}>{s.wins} – {s.losses}</b>
            </div>;
          })}
        </div>}
        <nav>
          <button aria-pressed={!onlyWins} onClick={()=>setWins(false)}>{t[2]} · {all.length}</button>
          <button aria-pressed={onlyWins} onClick={()=>setWins(true)}><Trophy size={14}/>{t[3]} · {wins.length}</button>
        </nav>
        <div className="cabinet-years">
          {pending&&<p role="status">{t[14]}</p>}
          {failed&&<p role="alert">{t[13]}</p>}
          {!pending&&!failed&&archive.length===0&&<p>{unverified}</p>}
          {!list.length&&!pending&&archive.length>0&&<p>{t[9]}</p>}
          {list.map(s=><button type="button" key={s.year} title={s.division+' · '+label(s.year)} onClick={()=>select(s.year)} aria-pressed={s.year===row.year}>
            {s.won&&<Trophy aria-label={t[5]} size={14}/>} {label(s.year)}
          </button>)}
        </div>
      </section>
    </div>
  </dialog>;
}
