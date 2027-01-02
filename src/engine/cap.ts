import {importedPay} from "./europePay";
import { retainedOnPlayer } from "../data/annual-contracts";
import type { Player, Team } from "./types";
export const fixedCharge=(team:Team)=>(team.retainedSalary??0)+(team.buyoutCharge??0)+(team.loanCharge??0);
// KHL legal regulations §57.9.9. Cohorts turn together at the season
// boundary. The exemption affects the ceiling, never the player's pay.
import {khlAge} from "./khlWage";
export {khlAge};
export function underKhlCap(p:Player,year:number|undefined,value:number){
  return year!==undefined&&khlAge(p,year)<=20?0:value;
}
// The game grants replacement room only to an injured player explicitly designated LTIR.
export function capCharge(p: Player, salary = p.salary,khlYear?:number) {
  if(khlYear!==undefined&&khlAge(p,khlYear)<=20)return 0;
  if (khlYear===undefined && p.injury > 0 && p.injuryStatus === "LTIR") return 0;
  if(salary===p.salary&&p.euroOpening)salary=importedPay(p)?.cost??salary;
  if(p.loan)return Math.round(salary*p.loan.share*10000)/1e6;
  const retained = p.contractSource === "capwages" && p.annualContractKey && salary === p.salary
    ? retainedOnPlayer[p.annualContractKey]?.[p.contractSalaryYear ?? 2026] ?? 0 : 0;
  return Math.max(0, salary - retained / 1e6);
}
export function rosterCharge(players: Player[],khlYear?:number) {
  return (
    players.reduce(
      (dollars, p) => dollars + Math.round(capCharge(p,p.salary,khlYear) * 1_000_000),
      0,
    ) / 1_000_000
  );
}
