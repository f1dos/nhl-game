import type {Game,Player} from "../engine/types";
import {importedPay, funds} from "../engine/europePay";
import type {ChangeEvent} from "react";

const labels = {
  en:"Estimate|Reported|Filed|Game estimate|Club cost|Net salary|Season salary|Budget|Active roster",
  ru:"Оценка|По данным СМИ|По отчётности|Оценка игры|Расход клуба|На руки|За сезон|Бюджет|Основной состав",
  cs:"Odhad|Dle médií|Dle výkazů|Herní odhad|Náklad klubu|Čistá mzda|Plat za sezónu|Rozpočet|A-tým",
  sk:"Odhad|Podľa médií|Podľa výkazov|Herný odhad|Náklad klubu|Čistý plat|Plat za sezónu|Rozpočet|A-tím",
  fi:"Arvio|Mediatieto|Ilmoitettu|Pelin arvio|Seuran kulut|Nettopalkka|Kausipalkka|Budjetti|Edustusjoukkue",
  sv:"Uppskattning|Medieuppgift|Redovisat|Spelets uppskattning|Klubbens kostnad|Nettolön|Säsongslön|Budget|A-lag",
  de:"Schätzung|Medienbericht|Gemeldet|Schätzung im Spiel|Vereinskosten|Nettogehalt|Saisongehalt|Budget|Profikader",
  da:"Skøn|Ifølge medier|Indberettet|Spillets skøn|Klubbens udgift|Nettoløn|Sæsonløn|Budget|Førstehold",
  no:"Anslag|Medieopplysning|Rapportert|Spillets anslag|Klubbens kostnad|Nettolønn|Sesonglønn|Budsjett|A-lag",
  es:"Estimación|Según la prensa|Declarado|Estimación del juego|Coste del club|Salario neto|Salario por temporada|Presupuesto|Primer equipo",
  pt:"Estimativa|Segundo a imprensa|Declarado|Estimativa do jogo|Custo para o clube|Salário líquido|Salário por temporada|Orçamento|Equipa principal",
  fr:"Estimation|Selon la presse|Déclaré|Estimation du jeu|Coût du club|Salaire net|Salaire par saison|Budget|Équipe première",
  it:"Stima|Secondo la stampa|Dichiarato|Stima di gioco|Costo per il club|Stipendio netto|Stipendio stagionale|Budget|Prima squadra",
  lv:"Aplēse|Pēc mediju ziņām|Deklarēts|Spēles aplēse|Kluba izmaksas|Neto alga|Sezonas alga|Budžets|Pamatsastāvs",
  zh:"估算|媒体报道|申报金额|游戏估算|俱乐部支出|税后工资|赛季工资|预算|一线队",
};
export const payWords=(g:Game)=>(labels[g.language]??labels.en).split("|");

export function PaySource({game,player}:{game:Game;player?:Player}){
  if(!game.competition)return null;
  const [estimate,reported,,model,cost]=payWords(game);
  const row=player&&importedPay(player);
  const active=game.teams.find(t=>t.id===game.user)?.players??[];
  const count=active.filter(p=>importedPay(p)).length;
  if(!player&&!count)return <small>{model} · €</small>;
  if(player&&!row)return player.contractSource==="generated"||!player.salary?null:<small>{model}</small>;
  const basis=row?.basis==="Reported"?reported:estimate;
  return <small style={{display:"block",lineHeight:1.55,fontSize:"12px",color:"var(--muted, #c0bacd)",marginBlock:6}}>
    {player?basis:count+" / "+active.length+" · "+payWords(game)[8]} · <a href={"https://eurocaphockey.com/"+(row?"club/"+row.slug+".html":"methodology.html")} target="_blank" rel="noopener noreferrer" style={{color:"inherit",textDecoration:"underline"}}>EuroCap 2026/27</a>
    {!player&&" · "+estimate}
    {row?.basis==="Filed"&&" · Expressen"}
    {row?.basis==="Reported"&&row.league==="KHL"&&" · Sport-Express"}
  </small>;
}

// The input boundary is the only place outside the formatter where EUR
// millions become whole euros. Never round a €500 supplement to €0.00M.
export function amountProps(g:Game,n:number,set:(n:number)=>void,min=0,step=.01,max?:number){
  const eu=!!g.competition;
  const amount=(x:number)=>eu?Math.round(x*1e6):x;
  return {type:"number",min:amount(min),max:max==null?undefined:amount(max),step:eu?1:step,
    value:amount(n),onChange:(e:ChangeEvent<HTMLInputElement>)=>set(+e.target.value/(eu?1e6:1))};
}
