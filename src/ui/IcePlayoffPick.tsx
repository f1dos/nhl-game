import type {Game} from "../engine/types";
import {standings} from "../engine/season";
import {chooseIceOpponent,pendingIcePick} from "../engine/icePlayoffPick";
import {Crest} from "./components";
import {clubTitle} from "../engine/worldRules";

const copy:Record<NonNullable<Game["language"]>,[string,string,string]>={
  en:["Choose your playoff opponent","Select a club to lock in the series.","Season series"],
  ru:["Выберите соперника в плей-офф","Нажмите на клуб, чтобы закрепить пару.","Личные встречи"],
  cs:["Vyberte soupeře pro play off","Kliknutím na klub potvrdíte dvojici.","Vzájemné zápasy"],
  sk:["Vyberte súpera v play-off","Kliknutím na klub potvrdíte dvojicu.","Vzájomné zápasy"],
  de:["Playoff-Gegner wählen","Mit einem Klick auf den Club steht die Paarung fest.","Direkter Vergleich"],
  sv:["Välj motståndare i slutspelet","Klicka på ett lag för att bekräfta valet.","Inbördes möten"],
  fi:["Valitse pudotuspelivastustaja","Vahvista valinta napsauttamalla seuraa.","Keskinäiset ottelut"],
  da:["Vælg modstander i slutspillet","Klik på en klub for at bekræfte valget.","Indbyrdes kampe"],
  no:["Velg motstander i sluttspillet","Klikk på en klubb for å bekrefte valget.","Innbyrdes oppgjør"],
  fr:["Choisissez votre adversaire en séries","Cliquez sur un club pour confirmer votre choix.","Confrontations directes"],
  es:["Elige rival para los playoffs","Pulsa en un club para confirmar el cruce.","Duelos directos"],
  it:["Scegli l’avversario per i playoff","Seleziona un club per confermare l’abbinamento.","Scontri diretti"],
  pt:["Escolha o adversário dos playoffs","Clique no clube para confirmar o confronto.","Confrontos diretos"],
  lv:["Izvēlies pretinieku izslēgšanas spēlēm","Nospied uz kluba, lai apstiprinātu izvēli.","Savstarpējās spēles"],
  zh:["选择季后赛对手","点击球队即可确认对阵，确认后无法更改。","本赛季交锋"],
};
export function IcePlayoffPick({game:g,edit}:{game:Game;edit:(change:(g:Game)=>void)=>void}){
  const pick=pendingIcePick(g);
  if(!pick)return null;
  const table=standings(g.teams);
  const [title,hint,meetings]=copy[g.language??"en"]??copy.en;
  return <section className="ice-pick" aria-label={title}>
    <header><small>ICEHL · #{table.findIndex(t=>t.id===g.user)+1}</small><h2>{title}</h2><p>{hint}</p></header>
    <div>{pick.pool.slice().sort((a,b)=>table.indexOf(a)-table.indexOf(b)).map(team=>{
      const matches=g.schedule.filter(f=>f.result&&((f.home===g.user&&f.away===team.id)||(f.away===g.user&&f.home===team.id)));
      const won=matches.filter(f=>f.result!.goals[f.home===g.user?0:1]>f.result!.goals[f.home===g.user?1:0]).length;
      const r=team.record;
      return <button type="button" key={team.id} onClick={()=>edit(game=>chooseIceOpponent(game,team.id))}>
        <Crest team={team} size={46}/>
        <span><small>#{table.indexOf(team)+1} · {r.pts} PTS · {r.gf}–{r.ga}</small>
          <strong translate="no">{clubTitle(team)}</strong>
          <small>{meetings} · {won}–{matches.length-won}</small></span>
      </button>;
    })}</div>
  </section>;
}
