import {funds} from "../engine/europePay";
import {bannerWords} from "./bannerWords";
import type { Game } from "../engine/types";
import { payrollYear, readyForCall, unitOf } from "../engine/payrollPlan";
import { clubTitle } from "../engine/worldRules";
import { Crest } from "./components";

const copy={
  ru:"Бюджет|Доступны для вызова|Запас на травмы|Остаток после заполнения состава и резерва на два вызова. Расчёт при возвращении всех травмированных. Свободные места оценены по минимальной ставке.",
  en:"Budget|Eligible for recall|Injury reserve|Room after filling the roster and reserving funds for two recalls. Assumes all injured players return. Vacancies are priced at league minimum.",
  sk:"Rozpočet|Možno povolať|Rezerva na zranenia|Zostatok po doplnení súpisky a odložení sumy na dve povolania. Ráta sa s návratom zranených a minimálnou mzdou na voľných miestach.",
  cs:"Rozpočet|K povolání|Rezerva na zranění|Zůstatek po doplnění soupisky a vyčlenění peněz na dvě povolání. Počítá se s návratem zraněných a minimální mzdou na volných místech.",
  de:"Budget|Abrufbereit|Verletzungsreserve|Rest nach Kaderplanung und Rücklage für zwei Nachrücker. Alle Verletzten kehren zurück und freie Plätze werden zum Mindestgehalt besetzt.",
  fi:"Budjetti|Kutsuttavissa|Loukkaantumisvara|Jäljellä kokoonpanon täyttämisen ja kahden noston jälkeen. Oletetaan loukkaantuneiden paluu ja vähimmäispalkka avoimille paikoille.",
  sv:"Budget|Kan kallas upp|Skadereserv|Kvar efter full trupp och reserv för två uppkallningar. Beräknat med alla skadade tillbaka och minimilön för vakanta platser.",
  da:"Budget|Kan indkaldes|Skadesreserve|Tilbage efter fuld trup og penge til to indkaldelser. Alle skadede er tilbage, og ledige pladser er sat til mindsteløn.",
  no:"Budsjett|Kan hentes opp|Skadereserve|Gjenstående beløp etter full tropp og reserve til to opprykk. Alle skadde er tilbake, og ledige plasser regnes til minstelønn.",
  es:"Presupuesto|Disponibles|Reserva por lesiones|Saldo tras completar la plantilla y reservar fondos para dos convocatorias. Se presupone el regreso de los lesionados y el salario mínimo para las vacantes.",
  pt:"Orçamento|Disponíveis|Reserva para lesões|Saldo após completar o elenco e reservar fundos para duas convocações. Considera o retorno dos lesionados e o salário mínimo para as vagas.",
  fr:"Budget|Rappels possibles|Réserve blessures|Solde après avoir complété l’effectif et prévu deux rappels. Tous les blessés sont de retour et les postes vacants sont au salaire minimum.",
  it:"Budget|Convocabili|Fondo infortuni|Saldo dopo il completamento della rosa e la riserva per due convocazioni. Si presume il rientro degli infortunati e lo stipendio minimo per i posti liberi.",
  lv:"Budžets|Var izsaukt|Rezerve traumu gadījumā|Atlikums pēc sastāva nokomplektēšanas un rezerves diviem izsaukumiem. Pieņemts, ka visi savainotie atgriezīsies un brīvās vietas aizpildīs par minimālo algu.",
  zh:"预算|可征召|伤病预留|补齐阵容并预留两次征召费用后的余额。假设所有伤员均已复出，空缺位置按联盟最低工资计算。"
};
export const budgetWords=(g:Game)=>(copy[g.language]??copy.en).split("|");


export default function RecallBudget({game:g}:{game:Game}){
  const money=(n:number)=>funds(n,g);
  const [,eligible,fund,info]=budgetWords(g);
  const copy=bannerWords(g.language);
  const relief=(g.transactions??[]).filter(tx=>tx.year===g.year && tx.capRelief).reverse();
  const rows=g.teams.map(team=>{
    const farm=team.farm?.filter(p=>readyForCall(g,p))??[];
    return {team,depth:(["F","D","G"] as const).map(u=>farm.filter(p=>unitOf(p)===u).length),
      plan:[0,1,2].map(n=>payrollYear(g,team,n))};
  }).sort((a,b)=>Number(b.team.id===g.user)-Number(a.team.id===g.user)||a.plan[0].room-b.plan[0].room);
  return <div className="lp-budget">
    <p>{info}</p>
    {!!relief.length&&<details className="lp-relief">
      <summary>{copy[11]} · {relief.length}</summary>
      {relief.map(tx=><article key={tx.date+"-"+tx.capRelief!.club}>
        <strong>{tx.capRelief!.club}　+{money(tx.capRelief!.saved)}</strong>
        <span>{tx.date}　{tx.message}</span>
      </article>)}
    </details>}
    <div><table>
      <thead><tr><th>NHL</th><th>{eligible}<br/>F · D · G</th><th>{fund}</th>
      {rows[0].plan.map(p=><th key={p.year}>{p.year}/{String(p.year+1).slice(-2)}</th>)}</tr></thead>
      <tbody>{rows.map(({team,depth,plan})=><tr key={team.id} data-own={team.id===g.user}>
        <th scope="row"><span className="lp-club" title={clubTitle(team)}><Crest team={team} size={29}/>{team.id}</span></th>
        <td>{depth.join(" · ")}</td><td>{money(plan[0].buffer)}</td>
        {plan.map(p=><td key={p.year} className={p.room<0?"lp-tight":""}>{money(p.room)}</td>)}
      </tr>)}</tbody>
    </table></div>
  </div>;
}
