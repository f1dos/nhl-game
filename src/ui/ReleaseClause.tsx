import React from "react";
import {LockKeyhole,UnlockKeyhole} from "lucide-react";
import {wageFloor} from "../engine/dealRules";
import {clauseWage,clubLeague,destinationClubs,reportedExit,type ReleaseClause} from "../engine/releaseClauses";
import {leagues,leagueIds,type LeagueId} from "../engine/worldRules";
import {funds,roundMoney} from "../engine/europePay";
import type {Game,Player} from "../engine/types";

const words={
 en:"Release clause|None|Any club|Specific league|Specific club|League|Club|Release fee|Agent’s wage request|New contract|Current contract|NHL exit option|Fee undisclosed|Next contract|Clause activated",
 ru:"Отступные|Без отступных|Любой клуб|Только лига|Только клуб|Лига|Клуб|Сумма отступных|Запрос по зарплате|Новый контракт|Действующий контракт|Право уйти в НХЛ|Сумма не раскрыта|Следующий контракт|Отступные применены",
 cs:"Výstupní klauzule|Bez klauzule|Libovolný klub|Konkrétní liga|Konkrétní klub|Liga|Klub|Odstupné|Požadovaný plat|Nová smlouva|Platná smlouva|Možnost odchodu do NHL|Částka nezveřejněna|Příští smlouva|Klauzule uplatněna",
 sk:"Výstupná klauzula|Bez klauzuly|Ľubovoľný klub|Konkrétna liga|Konkrétny klub|Liga|Klub|Odstupné|Požadovaný plat|Nová zmluva|Platná zmluva|Možnosť odchodu do NHL|Suma nezverejnená|Ďalšia zmluva|Klauzula uplatnená",
 sv:"Utköpsklausul|Ingen|Alla klubbar|Viss liga|Viss klubb|Liga|Klubb|Utköpsbelopp|Lönekrav|Nytt avtal|Nuvarande avtal|NHL-klausul|Belopp ej offentliggjort|Nästa avtal|Klausul aktiverad",
 fi:"Ulosostopykälä|Ei ehtoa|Kaikki seurat|Tietty liiga|Tietty seura|Liiga|Seura|Ulosostohinta|Palkkatoive|Uusi sopimus|Nykyinen sopimus|NHL-pykälä|Summa ei ole julkinen|Seuraava sopimus|Ehto täyttyy",
 da:"Frikøbsklausul|Ingen|Alle klubber|Bestemt liga|Bestemt klub|Liga|Klub|Frikøbsbeløb|Lønkrav|Ny kontrakt|Nuværende kontrakt|NHL-klausul|Beløb ikke offentliggjort|Næste kontrakt|Klausul aktiveret",
 no:"Utkjøpsklausul|Ingen|Alle klubber|Bestemt liga|Bestemt klubb|Liga|Klubb|Utkjøpssum|Lønnskrav|Ny kontrakt|Gjeldende kontrakt|NHL-klausul|Beløpet er ikke offentlig|Neste kontrakt|Klausul aktivert",
 de:"Ausstiegsklausel|Keine|Jeder Verein|Bestimmte Liga|Bestimmter Verein|Liga|Verein|Ablösesumme|Gehaltsforderung|Neuer Vertrag|Aktueller Vertrag|NHL-Ausstiegsklausel|Summe nicht bekannt|Folgevertrag|Klausel aktiviert",
 fr:"Clause libératoire|Aucune|Tout club|Ligue précise|Club précis|Ligue|Club|Indemnité|Salaire demandé|Nouveau contrat|Contrat en cours|Clause de départ en NHL|Montant non divulgué|Prochain contrat|Clause activée",
 it:"Clausola rescissoria|Nessuna|Qualsiasi club|Lega specifica|Club specifico|Lega|Club|Importo|Stipendio richiesto|Nuovo contratto|Contratto attuale|Opzione NHL|Importo non divulgato|Prossimo contratto|Clausola attivata",
 es:"Cláusula de rescisión|Ninguna|Cualquier club|Una liga|Un club|Liga|Club|Importe|Salario solicitado|Nuevo contrato|Contrato actual|Salida a la NHL|Importe no revelado|Próximo contrato|Cláusula activada",
 pt:"Cláusula de rescisão|Nenhuma|Qualquer clube|Liga específica|Clube específico|Liga|Clube|Valor da cláusula|Salário pedido|Novo contrato|Contrato atual|Saída para a NHL|Valor não divulgado|Próximo contrato|Cláusula acionada",
 lv:"Izpirkuma klauzula|Nav|Jebkurš klubs|Noteikta līga|Noteikts klubs|Līga|Klubs|Izpirkuma summa|Prasītā alga|Jauns līgums|Esošais līgums|Iespēja pāriet uz NHL|Summa nav publiskota|Nākamais līgums|Klauzula aktivizēta",
 zh:"解约条款|无|任何俱乐部|指定联赛|指定俱乐部|联赛|俱乐部|解约金|薪资要求|新合同|当前合同|可转会至 NHL|金额未公开|下一份合同|条款已触发"
};
const labels=(g:Game)=>(words[g.language]??words.en).split("|");
type League=LeagueId|"NHL";
const leagueName=(id:League,g:Game)=>id==="NHL"?"NHL":g.language==="ru"?leagues[id].name:leagues[id].en;
export function clauseSummary(g:Game,c:ReleaseClause){
  if(c.scope==="any")return labels(g)[2];
  if(c.scope==="league")return leagueName(c.target,g);
  const league=clubLeague(g,c.target);
  return league?destinationClubs(g,league).find(t=>t.id===c.target)?.name??c.target:c.target;
}
export function ClauseNote({g,p,clause,next=false,active=false}:{g:Game;p?:Player;clause?:ReleaseClause;next?:boolean;active?:boolean}){
  const c=clause??p?.releaseClause;
  const known=p&&reportedExit(p,g.year);
  if(!c&&!known)return null;
  const w=labels(g);
  return <span className={"rc-note"+(active?" is-active":"")}>
    <UnlockKeyhole size={14}/><span><small>{active?w[14]:next?w[13]:w[10]} · {known?w[11]:w[0]}</small>
      <b>{c?clauseSummary(g,c)+" · "+funds(c.fee,true):w[12]}</b>
    </span>
  </span>;
}

export function ReleaseField({g,p,years,wage,value,onChange,disabled=false}:{
  g:Game;p:Player;years:number;wage?:number;value?:ReleaseClause;onChange:(c?:ReleaseClause)=>void;disabled?:boolean
}){
  if(!g.competition)return null;
  if(disabled)return <ClauseNote g={g} clause={value} next/>;
  const w=labels(g),scope=value?.scope??"none";
  const league=scope==="league"?value!.target as League:scope==="club"?clubLeague(g,value!.target!)??g.competition:g.competition;
  const teams=(id:League)=>destinationClubs(g,id).filter(t=>t.id!==g.user);
  const fee=value?.fee??roundMoney(Math.max(.001,(wage??.1)*1.25));
  function choose(kind:string,id:League){
    if(kind==="none")onChange();
    if(kind==="any")onChange({scope:"any",fee});
    if(kind==="league")onChange({scope:"league",target:id,fee});
    if(kind==="club")onChange({scope:"club",target:teams(id)[0].id,fee});
  }
  const discount=wage?1-clauseWage(g,p,years,wage,wageFloor(g),value)/wage:0;
  return <div className={"rc-editor"+(value?" is-open":"")}>
    <div className="rc-top">
      {value?<UnlockKeyhole size={16}/>:<LockKeyhole size={16}/>}
      <strong>{w[0]}</strong><small>{w[9]}</small>
    </div>
    <div className="rc-controls">
      <select aria-label={w[0]} value={scope} onChange={e=>choose(e.target.value,league)}>
        {["none","any","league","club"].map((item,i)=><option value={item} key={item}>{w[i+1]}</option>)}
      </select>
      {(scope==="league"||scope==="club")&&<select aria-label={w[5]} value={league} onChange={e=>choose(scope,e.target.value as League)}>
        {(["NHL",...leagueIds] as const).map(id=><option key={id} value={id}>{leagueName(id,g)}</option>)}
      </select>}
      {value?.scope==="club"&&<select aria-label={w[6]} value={value.target} onChange={e=>onChange({...value,target:e.target.value})}>
        {teams(league).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>}
      {value&&<label className="rc-fee"><span>€</span>
        <input aria-label={w[7]} type="number" step={1} min={1} max={1000000000} value={value.fee?Math.round(value.fee*1e6):""}
          onChange={e=>onChange({...value,fee:+e.target.value/1e6})}/>
      </label>}
    </div>
    {value&&<div className="rc-readout"><b>{clauseSummary(g,value)} · {funds(value.fee,true)}</b>
      {discount>=.0005&&<span>{w[8]} −{+(discount*100).toFixed(1)}%</span>}</div>}
  </div>;
}
