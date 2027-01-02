import {nhlBreakdown,reportedExpiry,parentDeal} from "../engine/nhlTerms";
import {nhlReserve} from "../engine/nhlReserve";
import type {Game,Player} from "../engine/types";
import {textFor} from "../engine/text";
import {intlLocale} from "../i18n/locales";

export function SalaryDetail({game:g,player}:{game:Game;player:Player}){
  const source=g.competition?nhlReserve(g,player):undefined;
  const p=g.competition?parentDeal(player,g.year,source):player;
  if(!p)return null;
  const row=nhlBreakdown(p,g.year);
  if(!row)return null;
  const l=textFor(g);
  const status=reportedExpiry(p);
  const money=(n:number)=>"$"+n.toLocaleString(intlLocale(g.language));
  return <details className="cr-pay">
    <summary>{source?source.team+" · "+l("Контракт НХЛ","NHL contract"):l("Выплаты по сезонам","Pay by season")} · {row.entry?l("Контракт новичка","Entry level"):row.twoWay||row.minor?l("Двусторонний","Two-way"):l("НХЛ","NHL")}</summary>
    {source&&<small>{l("Суммы по договору с клубом НХЛ. В бюджет принимающего клуба повторно не входят.","The NHL club holds this contract. Its payments are not added to the host club's payroll.")}</small>}
    {status&&<small>{l("Прогноз на дату окончания контракта","Projected at expiry")} · {status}
      {" · "}{status==="RFA (Arb)"?l("Право на зарплатный арбитраж","Salary arbitration rights"):
       status==="RFA (10.2)"?l("Без права на оффер-шит при недостаточном стаже","No offer sheets without enough pro seasons"):
       l("Свобода агента зависит от сыгранных матчей","Free agency depends on games played")}</small>}
    {Array.from({length:p.years},(_,i)=>{
      const y=g.year+i;
      const t=nhlBreakdown(p,y);
      return t&&<div key={y}>
        <strong>{y}/{String(y+1).slice(-2)}</strong>
        <span>{l("Оклад","Base salary")} <b>{money(t.base)}</b></span>
        {t.bonus>0&&<span>{l("Подписной бонус","Signing bonus")} <b>{money(t.bonus)}</b></span>}
        {t.deferred!=null&&<span>{t.deferredSalary?l("Отложенная часть оклада сверх текущей выплаты","Additional deferred salary"):l("Из бонуса отложено","Deferred portion of bonus")} <b>{money(t.deferred)}</b></span>}
        {t.performance>0&&<span>{l("За результат до","Performance bonus up to")} <b>{money(t.performance)}</b></span>}
        {t.minor>0&&<span>{l("Оклад в фарме","Minor league pay")} <b>{money(t.minor)}</b></span>}
      </div>
    })}
    <small>{l("Подписной бонус гарантирован при выкупе. Бонус за результат зависит от выполнения условий.","Signing bonuses survive a buyout. Performance bonuses are conditional.")}</small>
  </details>;
}
