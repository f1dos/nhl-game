import {useEffect, useMemo, useState} from "react";
import { ChevronLeft, ChevronRight, Landmark, Trophy } from "lucide-react";
import { initialsUrl } from "./portrait";
import type { Locale } from "../i18n/locales";
import { asset, mounted, readPack } from "./contentLibrary";
import { legacyLabels } from "./legacyStrings";
import { careerTrend, type ArchiveStats as Stats, type ArchiveSplit as Split } from "./careerTrend";
import logos from "../assets/scoreboard-crests.json";

type HistoricClub = {
  code:string;name:string;f:number;roster:boolean;
  gp:number;w:number;l:number;ot:number;ties:number;pts:number;gf:number;ga:number;
};
type Series=[number,string,number,number,string];
type Season = {y:number;clubs:HistoricClub[];champ:string|null;final:Series|null;series:Series[]};
type Coach=[string,string|null,number|null,number|null,string,string[],number|null,number|null,number|null,number|null];
type Skater=[number,string,string,...Stats];
type Visit=(year:number,club:string,player:number)=>void;

function useData<T>(path:string,pack:"History"|"Alumni"="History"){
  const [value,setValue]=useState<{path:string;data:T|null}>();
  useEffect(()=>{
    if(!path)return;
    const c=new AbortController();
    readPack<T>(pack,path,c.signal).then(data=>{
      if(!c.signal.aborted)setValue({path,data});
    }).catch(()=>{if(!c.signal.aborted)setValue({path,data:null})});
    return ()=>c.abort();
  },[path,pack]);
  return path&&value?.path===path?value.data:undefined;
}
function season(y:number){return y+"/"+String((y+1)%100).padStart(2,"0")}
function badge(t?:HistoricClub){
  // Historical clubs without a matching crest keep their tricode.
  const url=t&&logos[t.code as keyof typeof logos];
  return url?<img className="leg-badge" alt="" src={url}/>:<span className="leg-badge">{t?.code}</span>
}
const search=(s:string)=>s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").trim();
const statistic=(v:number|null,places:number)=>v===null?"–":v.toFixed(places);
function StatLine({row,goalie}:{row:Stats;goalie:boolean}){
  const [gp,g,a,p,pm,w,sv,gaa,so]=row;
  return <><td>{gp}</td>{goalie?<><td>{w??"–"}</td><td>{so??"–"}</td><td>{statistic(gaa,2)}</td><td>{statistic(sv,3)}</td></>:<><td>{g}</td><td>{a}</td><td>{p}</td><td>{pm??"–"}</td></>}</>;
}
function labels(goalie:boolean){
  return (goalie?["GP","W","SO","GAA","SV%"]:["GP","G","A","PTS","+/-"]).map(l=><th key={l}>{l}</th>);
}
function Roster({club,year,t,player,visit}:{club:HistoricClub;year:number;t:string[];player?:number;visit:Visit}){
  const rows=useData<Skater[]>(club.roster?year+"-"+club.code+".json":"");
  const photos=useData<Record<string,string>>(mounted("Alumni")?"photos.json":"","Alumni");
  const row=rows?.find(p=>p[0]===player)??rows?.[0];
  const bucket=useData<Record<string,Split[]>>(row?"careers/"+row[0]%128+".json":"");
  const portrait=(p:Skater)=>photos?.[p[0]]?"./"+photos[p[0]]:initialsUrl(p[1]);
  if(!club.roster||rows===null)return <div className="leg-empty">{t[11]}</div>;
  if(!row||!rows)return <div className="leg-empty">…</div>;
  const splits=bucket?.[row[0]]??[];
  const g=row[2]==="G";
  return <>
    <div className="leg-flex leg-player">
      <img className="leg-head" src={portrait(row)} key={row[0]} alt="" onError={e=>{e.currentTarget.onerror=null;e.currentTarget.src=initialsUrl(row[1])}}/>
      <div><small>{club.name} · {row[2]} · {season(year)}</small><b>{row[1]}</b>
        <span>{g?row[3]+" GP · "+(row[8]??"–")+" W · "+statistic(row[9],3)+" SV%":row[3]+" GP · "+row[4]+" G · "+row[5]+" A · "+row[6]+" PTS"}</span>
      </div>
    </div>
    <div className="leg-scroll leg-roster">
    {[false,true].map(goalie=><table key={String(goalie)}><thead><tr><th>{goalie?"G":t[13]}</th>{labels(goalie)}</tr></thead>
      <tbody>{rows.filter(p=>(p[2]==="G")===goalie).map(p=>
        <tr key={p[0]} data-active={row[0]===p[0]}><td><button onClick={()=>visit(year,club.code,p[0])}><img loading="lazy" src={portrait(p)} alt=""/>{p[1]}</button></td>
          <StatLine row={p.slice(3) as Stats} goalie={goalie}/></tr>)}</tbody></table>)}
    </div>
    {splits.length>0&&<><h4>{t[16]} · {row[1]}</h4><div className="leg-scroll leg-career">
      <table><thead><tr><th>{t[5]}</th><th>{t[14]}</th>{labels(g)}</tr></thead>
      <tbody>{splits.map(s=><tr data-active={year===s[0]&&club.code===s[1]} key={s[0]+s[1]}><td><button onClick={()=>visit(s[0],s[1],row[0])}>{season(s[0])}</button></td><td>{s[1]}</td><StatLine row={s.slice(2) as Stats} goalie={g}/></tr>)}</tbody></table>
    </div></>}
  </>;
}

function CoachRegister({t}:{t:string[]}){
  const coaches=useData<Coach[]>("coaches.json");
  const [needle,set]=useState("");
  const matches=coaches?.filter(p=>search(p[0]+" "+p[5].join(" ")).includes(search(needle)))??[];
  return <><div className="leg-controls"><input type="search" aria-label={t[9]} placeholder={t[9]} value={needle} onChange={e=>set(e.target.value)}/>
    <strong>{matches.length} / {coaches?.length??"…"}</strong></div>
    <div className="leg-scroll"><table><thead><tr><th>{t[9]}</th><th>{t[18]}</th><th>GP</th><th>W</th><th>{t[2]} · GP</th><th>{t[2]} · W</th><th>Jack Adams</th><th>Stanley Cup</th></tr></thead>
      <tbody>{matches.map(([name,country,cups,awards,birth,clubs,gp,w,playoff,wins],i)=><tr key={name+i}><td>{name} <small>{[country,birth].filter(Boolean).join(" · ")}</small></td><td>{clubs.join(" · ")||"–"}</td><td>{gp??"–"}</td><td>{w??"–"}</td><td>{playoff??"–"}</td><td>{wins??"–"}</td><td>{awards??"–"}</td><td>{cups?<b><Trophy size={14}/> {cups}</b>:cups??"–"}</td></tr>)}</tbody></table>
    {matches.length===0&&<div className="leg-empty">{coaches?t[10]:coaches===null?t[11]:"…"}</div>}</div></>;
}

type Leader=[number,string,string,number,number,number,string,number,number,number,number?];
function Trend({leader,year,visit}:{leader:Leader;year:number;visit:Visit}){
  const [id,name,pos]=leader;
  const bucket=useData<Record<string,Split[]>>("careers/"+id%128+".json");
  const [hover,inspect]=useState<number>();
  const seasons=useMemo(()=>careerTrend(bucket?.[id]??[]),[bucket,id]);
  if(!seasons.length)return null;
  const goalie=pos==="G";
  const measure=(s:typeof seasons[number])=>goalie?s.wins:s.points;
  const ceiling=Math.max(1,...seasons.map(s=>measure(s)??0));
  const current=seasons.find(s=>s.year===(hover??year))??seasons[seasons.length-1];
  const caption=(s:typeof current)=>season(s.year)+" · "+s.clubs.join(" / ")+" · "+s.gp+" GP · "+
    (goalie?(s.wins??"–")+" W · "+(s.shutouts??"–")+" SO":s.goals+" G · "+s.assists+" A · "+s.points+" PTS");
  return <section className="leg-trend">
    <header><b>{name}</b><strong>{measure(current)??"–"} {goalie?"W":"PTS"}</strong></header>
    <small>{caption(current)}</small>
    <div className="leg-bars" onMouseLeave={()=>inspect(undefined)} onBlur={()=>inspect(undefined)}>
      {seasons.map(s=><button key={s.year} aria-label={caption(s)} aria-pressed={year===s.year}
        onFocus={()=>inspect(s.year)} onMouseEnter={()=>inspect(s.year)}
        onClick={()=>visit(s.year,s.primary,id)} data-active={current.year===s.year}>
        <i style={{height:Math.max(3,100*(measure(s)??0)/ceiling)+"%"}}/>
      </button>)}
    </div>
    <footer><span>{season(seasons[0].year)}</span>{seasons.length>1&&<span>{season(seasons[seasons.length-1].year)}</span>}</footer>
  </section>;
}
function Leaders({t,visit,year,person}:{t:string[];visit:Visit;year:number;person?:number}){
  const all=useData<Leader[]>("leaders.json");
  const [query,filter]=useState(""),[goalie,goalies]=useState(false),[column,order]=useState(10),[limit,more]=useState(80);
  const filtered=useMemo(()=>{
    const q=search(query);
    const results=(all??[]).filter(p=>(p[2]==="G")===goalie&&(!q||search(p[1]).includes(q)));
    return results.sort((a,b)=>Number(b[column])-Number(a[column]));
  },[query,goalie,all,column]);
  const columns=goalie?["GP","W","SO"]:["GP","G","A","PTS"];
  const active=useMemo(()=>all?.find(p=>p[0]===person),[all,person]);
  return <>
    <div className="leg-controls"><input type="search" aria-label={t[9]} value={query} placeholder={t[9]} onChange={e=>{filter(e.target.value);more(80)}}/>
      <div className="leg-nav">{[false,true].map(g=><button key={String(g)} aria-pressed={goalie===g} onClick={()=>{goalies(g);order(g?8:10);more(80)}}>{g?"G":"F / D"}</button>)}</div>
    </div>
    {active&&<Trend key={active[0]} leader={active} year={year} visit={visit}/>}
    <div className="leg-scroll leg-leaders" key={query+String(goalie)+column}><table>
      <thead><tr><th>{t[8]}</th><th>{t[16]}</th>{columns.map((c,i)=><th key={c}><button aria-pressed={i+7===column} onClick={()=>order(i+7)}>{c}{i+7===column?" ↓":""}</button></th>)}</tr></thead>
      <tbody>{filtered.slice(0,limit).map(p=><tr key={p[0]} data-active={person===p[0]}><td><button onClick={()=>visit(p[5],p[6],p[0])}>{p[1]}<small>{p[2]}</small></button></td>
        <td>{p[3]}–{p[4]+1}</td>
        {columns.map((c,i)=><td key={c}>{column===i+7?<b>{p[column]}</b>:p[i+7]}</td>)}</tr>)}</tbody>
    </table>
    {!filtered.length&&<div className="leg-empty">{!all?(all===null?t[11]:"…"):t[10]}</div>}
    {limit<filtered.length&&<button className="leg-more" onClick={()=>more(limit+80)}>{limit} / {filtered.length} ↓</button>}
    </div>
  </>
}

type LiveSeason={year:number;record:{gp:number;pts:number;gf:number;ga:number;w:number}};
function Almanac({club,t,live}:{club:string;t:string[];live?:LiveSeason}){
  const all=useData<Season[]>("seasons.json");
  const [y,year]=useState(0),[code,team]=useState(club),[tab,view]=useState(1),[query,filter]=useState("");
  const [person,focus]=useState<number>();
  const index=Math.max(0,all?.findIndex(s=>s.y===y)??0);
  const a=all?.[index];
  const selected=a?.clubs.find(c=>c.code===code)??a?.clubs[0];
  const records=useMemo(()=>!selected?[]:(all??[]).flatMap(s=>s.clubs.filter(c=>c.f===selected.f).map(c=>({...c,year:s.y}))),[selected,all]);
  if(!all||!a||!selected)return <div className="leg-empty">{all===null?t[11]:"…"}</div>;
  const champ=a.clubs.find(c=>c.code===a.champ);
  const userFranchise=all[0].clubs.find(c=>c.code===club)?.f;
  const current=selected.f===userFranchise&&live?.record.gp?live.record:undefined;
  const change=(yr:number)=>{
    const dest=all.find(s=>s.y===yr);
    const same=dest?.clubs.find(c=>c.f===selected.f);
    filter("");year(yr);team(same?.code??dest?.clubs[0].code??"");
  };
  const subset=a.clubs.filter(c=>search(c.name+" "+c.code).includes(search(query)));
  const pick=(k:string)=>{filter("");focus(undefined);team(k);if(tab===5)view(1)};
  const visit:Visit=(when,where,who)=>{year(when);team(where);focus(who)};
  return <div className="leg-inside">
    <div className="leg-controls">
      <div className="leg-nav">{[1,2,3,4,5].map(i=><button key={i} aria-pressed={tab===i} onClick={()=>view(i)}>{i===5?t[16]+" · "+t[19]:t[i]}</button>)}</div>
      {tab!==4&&tab!==5&&<div className="leg-nav">
        <button aria-label="−1" disabled={index>=all.length-1} onClick={()=>change(all[index+1].y)}><ChevronLeft size={17}/></button>
        <select aria-label={t[5]} value={a.y} onChange={e=>change(Number(e.target.value))}>{all.map(s=><option key={s.y} value={s.y}>{season(s.y)}</option>)}</select>
        <button aria-label="+1" disabled={!index} onClick={()=>change(all[index-1].y)}><ChevronRight size={17}/></button>
      </div>}
    </div>
    {tab===4?<CoachRegister t={t}/>:<>
    {champ&&<button className="leg-flex leg-champ" onClick={()=>pick(champ.code)}>
      <Trophy size={20}/>{badge(champ)}<div><small>{t[6]} · {season(a.y)}</small><b>{champ.name}</b></div>
      {a.final&&<strong>{a.final[1]} {a.final[2]} – {a.final[3]} {a.final[4]}</strong>}
    </button>}
    <div className="leg-cols"><div>
    {tab===5&&<Leaders t={t} visit={visit} year={a.y} person={person}/>}
    {tab===1&&<>
      <div className="leg-controls"><input placeholder={t[7]} aria-label={t[7]} type="search" value={query} onChange={e=>filter(e.target.value)}/><small>{t[20]}</small></div>
      <div className="leg-scroll" key={a.y}><table>
        <thead><tr>{[t[14],"GP","W","L",a.y>=1999?"OT":"T",...(a.y>=1999&&a.y<=2003?["T"]:[]),"PTS","GF","GA"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{subset.map(c=><tr key={c.code} data-active={selected.code===c.code}><td><button onClick={()=>team(c.code)}>{badge(c)}{c.name}</button></td>
        <td>{c.gp}</td><td>{c.w}</td><td>{c.l}</td>{a.y>=1999&&<td>{c.ot}</td>}{a.y<=2003&&<td>{c.ties}</td>}<td><b>{c.pts}</b></td><td>{c.gf}</td><td>{c.ga}</td></tr>)}</tbody>
      </table>{!subset.length&&<div className="leg-empty">{t[10]}</div>}</div>
    </>}
    {tab===2&&<div className="leg-scroll">
      {!a.series.length&&<div className="leg-empty">{t[11]}</div>}
      {a.series.map(([r,u,x,z,v],i)=><div className="leg-series" key={i}>
        <small>R{r}</small><button onClick={()=>pick(u)}>{badge(a.clubs.find(t=>t.code===u))}{u}</button>
        <strong>{x} – {z}</strong><button onClick={()=>pick(v)}>{v}{badge(a.clubs.find(t=>t.code===v))}</button>
      </div>)}
    </div>}
    {tab===3&&<>
      <select aria-label={t[18]} value={selected.code} onChange={e=>team(e.target.value)}>{a.clubs.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select>
      <div className="leg-records">{(["w","pts","gf"] as const).map(col=>{
        const top=records.reduce((best,c)=>best[col]>c[col]?best:c);
        return <button key={col} onClick={()=>change(top.year)}><small>{col.toUpperCase()}</small><b>{top[col]}</b>{season(top.year)}</button>
      })}</div>
      {current&&live&&<div className="leg-comparison">
        <b>{club} · {season(live.year)} · {current.gp} GP</b>
        {(["pts","gf","ga"] as const).map(col=>{
          const a=current[col]/current.gp,b=selected[col]/selected.gp;
          const sign=col==="ga"?-1:1;
          return <div key={col}>
            <span>{col.toUpperCase()}/GP</span>
            <strong>{a.toFixed(2)}</strong>
            <small data-ahead={sign*(a-b)>0} data-behind={sign*(a-b)<0}>{a>b?"+":""}{(a-b).toFixed(2)} · {season(y||all[0].y)}</small>
          </div>
        })}
      </div>}
      <div className="leg-scroll leg-franchise"><table><thead><tr>{[t[5],"GP","W","L","PTS","GF","GA"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{records.map(c=><tr key={c.year} data-active={a.y===c.year}><td><button onClick={()=>change(c.year)}>{season(c.year)} · {c.code}</button></td>
        <td>{c.gp}</td><td>{c.w}</td><td>{c.l}</td><td>{c.pts}</td><td>{c.gf}</td><td>{c.ga}</td></tr>)}</tbody></table></div>
    </>}
    </div><div><h4>{selected.name} · {season(a.y)}</h4><Roster key={a.y+selected.code} visit={visit} player={person} club={selected} year={a.y} t={t}/></div></div>
    </>}
    <small className="leg-source">NHL Records · NHL Stats · {all[all.length-1].y}–{all[0].y+1}</small>
  </div>
}
export function LeagueArchive({language,club,live}:{language:Locale;club:string;live?:LiveSeason}){
 const [open,expand]=useState(false);
 const t=legacyLabels(language);
 if(!mounted("History"))return null;
 return <section className="leg-archive" data-no-translate lang={language}>
   <button className="leg-toggle" aria-expanded={open} onClick={()=>expand(!open)}>
     <Landmark size={22}/><strong>{t[0]}</strong><span>NHL</span><ChevronRight size={19}/>
   </button>
   {open&&<Almanac club={club} t={t} live={live}/>}
 </section>
}
