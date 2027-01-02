import type {Player} from "./types";
import {annualContracts,contractAliases} from "../data/annual-contracts";
import supplement from "../data/nhl-contract-terms.json";
import expiry from "../data/nhl-expiry-status.json";
import assigned from "../data/assigned-spc.json";

// Imported only when the CapWages player, date of birth, cap charge and annual
// cash agree with the opening roster. See docs/contract-evidence.md.
// Figures are exact USD amounts. A potential incentive is not guaranteed cash.
type Pay=[signing:number,performance:number,minor:number,entry:number,twoWay:number,
  base?:number,deferred?:number,presentValue?:number];
const details=supplement as unknown as Record<string,[string,number,(Pay|null)[]]>;
// Public projections at the snapshot date. The player's actual service
// in this career still determines eligibility for an offer sheet.
export function reportedExpiry(p:Player) {
  const key=p.annualContractKey;
  if(p.contractSource!=="capwages"||!key||p.birthDate!==details[key]?.[0])return;
  return (expiry as Record<string,string>)[key];
}
// A hosted player's local roster charge and NHL salary belong to different
// books. Return a read-only projection, never attach the NHL deal to the host.
export function parentDeal(p:Player,year:number,record?:{kind:string,team:string,until:string|null}) {
  const key=(assigned as Record<string,string>)[p.id];
  if(!key||record?.kind!=="contract"||!record.until||
    details[key]?.[0]!==p.birthDate||p.identitySource==="generated")return;
  // Traded SPCs retain the source key, including their former team's prefix.
  const atOwner=record.team+key.slice(key.indexOf("|"));
  if(key!==atOwner&&contractAliases[atOwner]!==key)return;
  const through=Number(record.until.slice(0,4));
  if(through<=year||annualContracts[key]?.[1].length!==through-2026)return;
  return {...p,contractSource:"capwages" as const,annualContractKey:key,years:through-year};
}
export function nhlBreakdown(p:Player,year:number) {
  const key=p.annualContractKey;
  if(!key||p.contractSource!=="capwages"||!p.years)return;
  const row=details[key];
  const index=year-2026;
  const part=row?.[2]?.[index],total=annualContracts[key]?.[2]?.[index];
  if(!row||!part||!total||row[0]!==p.birthDate)return;
  // With deferred pay the provider's annual total can represent cash today,
  // present value or nominal pay. Never infer the base from that total.
  const [bonus,performance,minor,entry,twoWay,base=total-bonus,deferred=0,presentValue=0]=part;
  // McCabe's CapWages row reports only the on-time part of his bonus.
  // Vatrano deferred salary, the other published deferrals concern bonuses.
  const guaranteed=key==="TOR|jake mccabe"?bonus+deferred:bonus;
  const deferredSalary=key==="ANA|frank vatrano"?deferred:0;
  return {bonus:guaranteed,base,performance,minor,entry:!!entry,twoWay:!!twoWay,waiverAge:row[1],
    ...(deferredSalary?{deferredSalary}:{}),
    ...(deferred?{deferred,presentValue}: {})};
}

