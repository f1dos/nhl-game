import type {Game,Player,Team} from "./types";
import {recordTransfer,transferAccount,cents} from "./leagueMarket";
import {contractMinimum} from "./dealRules";
import {tx} from "./text";

/** Monetary values in the same millions as salary. NHL bonuses are
 * annual and inside AAV. A European signing fee is a one-off expense. */
export interface Extras {bonus?:number; playerExit?:number; agreedSalary?:number}

export function checkedExtras(g:Game,t:Team,p:Player,salary:number,extra?:Extras,renewal=false){
  if(!extra)return;
  const bonus=extra.bonus??0,fee=extra.playerExit??0;
  if(![bonus,fee].every(n=>Number.isFinite(n)&&n>=0&&n<=1000)||fee>0&&!g.competition)
    throw Error(tx(g,"Недопустимые условия контракта","Invalid contract terms"));
  if(!g.competition&&bonus>0&&(bonus>salary*.6+1e-8||salary-bonus<contractMinimum(g,p,renewal)-1e-8))
    throw Error(tx(g,"Уменьшите бонус и сохраните минимальный оклад","Reduce the bonus to protect the minimum base salary"));
  if(g.competition&&bonus>0&&(bonus>salary+1e-8||cents(bonus)>transferAccount(g,t).available+1e-8))
    throw Error(tx(g,"Бонус превышает оклад или свободный бюджет","Bonus exceeds the salary or transfer funds"));
  if(fee>0&&(fee>salary*4||fee<salary*.05))
    throw Error(tx(g,"Выкуп игроком от 5 до 400% годового оклада","Player exit fee must be 5–400% of annual salary"));
  const value:Extras={};
  if(bonus>0)value.bonus=Math.round(bonus*1e6)/1e6;
  if(fee>0)value.playerExit=Math.round(fee*1e6)/1e6;
  return value.bonus||value.playerExit?value:undefined;
}
export function paySigningFee(g:Game,t:Team,p:Player,extra?:Extras){
  if(g.competition&&extra?.bonus)recordTransfer(g,p,"@bonus",t.id,0,extra.bonus);
}
