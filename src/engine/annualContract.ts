import { annualContracts, contractAliases } from "../data/annual-contracts";
import type { Player } from "./types";
import {nhlBreakdown} from "./nhlTerms";

export function applyAnnualContract(player: Player, key: string, year: number) {
  const resolved = annualContracts[key + "|" + player.pos] ? key + "|" + player.pos : contractAliases[key] ?? key;
  const record = annualContracts[resolved];
  const index = year - 2026;
  if (!record || index < 0 || index >= record[1].length) return false;
  const [status, caps, cash] = record;
  player.annualContractKey = resolved;
  player.contractSalaryYear = year;
  player.contractSource = "capwages";
  player.salary = caps[index] / 1e6;
  player.years = caps.length - index;
  player.contractStatus = status;
  player.contractExpiryYear = 2026 + caps.length;
  player.contractRemainingValue = caps.slice(index).reduce((sum, cap, i) => {
    const term=nhlBreakdown(player,year+i);
    return sum+(term?.deferred?term.base+term.bonus+(term.deferredSalary??0):cash[index+i]??cap);
  }, 0) / 1e6;
  return true;
}
