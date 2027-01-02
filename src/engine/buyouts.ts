import {assignmentBlock,hostedNhlPlayer} from "./nhlReserve";
import {nhlBreakdown} from "./nhlTerms";
import {minorVeto} from "./tradeProtection";
import {recordTransfer} from "./leagueMarket";
import {funds,payrollLimit} from "./europePay";
import {localBlock} from "./registration";
import type { Game, Player, Team } from "./types";
import { annualContracts } from "../data/annual-contracts";
import { autoLines, rankTeams } from "./database";
import { capCharge } from "./cap";
import { clubGames } from "./worldRules";
import { domesticLevel } from "./domesticBalance";
import { tx } from "./text";
import {
  cents,
  chargeFor,
  transferAccount,
  tradeDeadlineDate,
  type Settlement,
} from "./leagueMarket";

export const unitOf = (p: Player) =>
  p.pos === "G" ? "G" : p.pos === "D" ? "D" : "F";
export function coverFor(team: Team, p: Player) {
  const pos = unitOf(p);
  const required =
    !p.loan && team.players.filter((x) => !x.loan && unitOf(x) === pos).length <=
    { F: 12, D: 6, G: 2 }[pos];
  const replacement = required
    ? (team.farm ?? [])
        .filter(
          (x) => unitOf(x) === pos && x.injury <= 0 && x.contractType !== "AHL",
        )
        .sort((a, b) => b.ovr - a.ovr)[0]
    : undefined;
  return { required, replacement };
}

export function detachPlayer(
  g: Game,
  t: Team,
  p: Player,
  replacement?: Player,
) {
  const active = t.players.includes(p);
  if (active) t.players = t.players.filter((x) => x !== p);
  t.farm = (t.farm ?? []).filter((x) => x !== p && x !== replacement);
  if (replacement) {
    if(!g.competition)replacement.league="NHL";
    t.players.push(replacement);
  }
  if(t.alternateCaptainIds?.includes(p.id))
    t.alternateCaptainIds=t.alternateCaptainIds.filter(id=>id!==p.id);
  if(t.captainId===p.id){
    const deputy=t.alternateCaptainIds?.find(id=>t.players.some(x=>x.id===id&&x.pos!=="G"));
    const replacementId=deputy??(t.id===g.user?undefined:t.players.find(x=>x.pos!=="G")?.id);
    t.captainId=replacementId;
    if(deputy)t.alternateCaptainIds=t.alternateCaptainIds?.filter(id=>id!==deputy);
  }
  if (t.tactics.iceTime?.doubleShift === p.id)
    delete t.tactics.iceTime.doubleShift;
  if (active) autoLines(t);
  if (g.user === t.id && g.playerRequests) {
    const inbox = g.playerRequests;
    inbox.listed = inbox.listed.filter((x) => x.playerId !== p.id);
    for (const x of inbox.requests)
      if (
        x.playerId === p.id &&
        (x.status === "open" || x.status === "accepted")
      )
        x.status = "expired";
    for (const x of inbox.promises)
      if (x.playerId === p.id && x.status === "active") x.status = "void";
  }
  g.clubBids = g.clubBids?.filter((b) => b.playerId !== p.id);
  delete p.tradeRequest;
}

const money = (n: number) => Math.round(n * 1e6) / 1e6;
// In the compressed offseason only the regular June buyout window exists.
// The Cup can end before June 15 or push the opening back by 48 hours.
export function buyoutDate(g:Game){
  const june=(g.year+1)+"-06-15";
  if(g.buyoutDate&&g.buyoutDate>=june)return g.buyoutDate;
  const end=g.calendar?.date;
  return end&&end>=(g.year+1)+"-06-14"&&end<=(g.year+1)+"-06-30"
    ?new Date(Date.parse(end)+172800000).toISOString().slice(0,10):june;
}
export function quoteBuyout(g: Game, team: Team, p: Player) {
  const off = g.phase === "offseason",
    skip = Number(off && p.firstPaidSeason !== g.year + 1);
  const left = Math.max(0, p.years - skip),
    start = g.year + skip;
  const active = team.players.includes(p);
  const { required, replacement } = active
    ? coverFor(team, p)
    : { required: false, replacement: undefined };
  const model: Settlement["model"] =
    g.competition === "KHL"
      ? "khl"
      : g.competition || p.contractType === "AHL"
        ? "agreement"
        : "nhl";
  const payments: Settlement["payments"] = [];
  // Under article 11.8 a player with NMC can refuse waivers. We model
  // the default election (no consent), not a veto on the buyout itself.
  const unconditional=model==="nhl"&&p.contractType!=="AHL"&&!minorVeto(p,g.year,buyoutDate(g));
  let reason = "";
  if (!active && !team.farm?.includes(p))
    reason = tx(g, "Игрок недоступен", "Player unavailable");
  else if(g.waivers?.some(w=>w.player===p.id||w.recall===p.id))reason=tx(g,"Драфт отказов","Waivers pending");
  else if(g.summerMarket?.sheets.some(s=>!s.result&&s.player===p.id))reason=tx(g,"Ожидание решения по оффер-шиту","Offer sheet pending");
  else if (assignmentBlock(g,p)||hostedNhlPlayer(g,p))reason=tx(g,"Контракт принадлежит другому клубу","Parent club holds the contract");
  else if(active&&localBlock(g,team,[p],replacement?[replacement]:[]))reason=localBlock(g,team,[p],replacement?[replacement]:[]);
  else if (p.injury > 0)
    reason = tx(
      g,
      "Дождитесь восстановления игрока",
      "Wait for medical clearance",
    );
  else if (p.extension || p.firstPaidSeason === g.year + 1)
    reason = tx(g, "Уже подписано продление", "Extension already signed");
  else if (!left)
    reason = tx(
      g,
      "Контракт истекает этим летом",
      "Contract expires this summer",
    );
  else if (g.phase === "playoffs" || (!off && model === "nhl"))
    reason = tx(
      g,
      "Выкуп доступен в межсезонье",
      "Buyouts open in the offseason",
    );
  else if(model==="nhl"&&(g.summerMarket||buyoutDate(g)>(g.year+1)+(unconditional?"-06-29":"-06-30")))
    reason=tx(g,"Окно выкупа закрыто. Следующее откроется после финала.","The buyout window is closed until after the next Cup Final.");
  else if (team.captainId === p.id || team.alternateCaptainIds?.includes(p.id))
    reason = tx(
      g,
      "Сначала переназначьте капитана или ассистента",
      "Reassign the captain or alternate first",
    );
  else if (required && !replacement)
    reason = tx(
      g,
      "Сначала найдите замену на этой позиции",
      "Find a replacement at this position first",
    );
  else if (model === "nhl" && capCharge(p) < p.salary - 1e-6)
    reason = tx(
      g,
      "Часть оклада удерживает другой клуб",
      "Salary retained by another team",
    );

  if (model === "nhl" && left) {
    // Offseason follows the completed season, so exclude its earned salary.
    const deal =
      p.contractSource === "capwages" && p.annualContractKey
        ? annualContracts[p.annualContractKey]
        : undefined;
    const annual = Array.from({ length: left }, (_, i) => {
      const index = start + i - 2026;
      const cap = deal?.[1][index] ?? Math.round(p.salary * 1e6);
      const split=deal?nhlBreakdown(p,start+i):undefined;
      const guaranteed=deal?split?.bonus??0:Math.round((p.contractExtras?.bonus??0)*1e6);
      // Separate deferred salary from the guaranteed signing bonus. Never
      // deduct a deferred bonus twice from the buyout-eligible salary.
      const base=split?split.base+(split.deferredSalary??0):(deal?.[2][index]??cap)-guaranteed;
      return { cap, cash: Math.max(0,base), guaranteed };
    });
    const total = Math.round(
      (annual.reduce((n, x) => n + x.cash, 0) * (p.age < 26 ? 1 : 2)) / 3,
    );
    const count = left * 2;
    for (let i = 0; i < count; i++) {
      const cash = Math.floor(total / count) + Number(i < total % count);
      const offset = annual[i] ? annual[i].cap - annual[i].cash : 0;
      payments.push({
        year: start + i,
        cash: (cash+(annual[i]?.guaranteed??0)) / 1e6,
        cap: (cash + offset) / 1e6,
      });
    }
  } else if (left) {
    const played =
      team.record.gp /
      Math.max(1, g.competition ? clubGames(g.competition, team) : 82);
    const unpaid = off ? 1 : Math.max(0, 1 - played);
    const near =
      Date.parse(tradeDeadlineDate(g.year, g.competition)) -
        Date.parse(g.calendar?.date ?? g.year + "-09-15") <=
      14 * 86400000;
    const early =
      off || (!team.record.gp && (g.calendar?.date ?? "") < g.year + "-09-23");
    const current = early ? 0.25 : near ? 1 : 0.5;
    // Outside the KHL model a negotiated settlement. A player asking out
    // accepts less, while a veteran has fewer alternatives on the market.
    const fraction =
      p.tradeRequest?.year === g.year
        ? 0.25
        : p.age >= 33
          ? 0.72
          : p.ovr >= domesticLevel(team) + 5
            ? 0.62
            : 0.5;
    let accrued = 0;
    for (let i = 0; i < left; i++) {
      const rate = model === "khl" ? (i === 0 ? current : 0.2) : fraction;
      const before = cents(accrued);
      accrued += p.salary * (i === 0 ? unpaid : 1) * rate;
      payments.push({
        year: start + i,
        cash: cents(cents(accrued) - before),
        cap: 0,
      });
    }
  }
  const settlement: Settlement = {
    name: p.name,
    playerId: p.id,
    model,
    year: g.year,
    noReturnThrough: start,
    payments,
  };
  const rosterRelief=(active?capCharge(p):0)-(replacement?capCharge(replacement):0);
  const room=money(rosterRelief-(payments[0]?.cap??0));
  if (
    !reason &&
    model !== "nhl" &&
    payments.some(
      (x) => x.cash > transferAccount(g, team, x.year).available + 1e-8,
    )
  )
    reason = tx(
      g,
      "Не хватает трансферного бюджета для выплаты",
      "Insufficient transfer funds for settlement",
    );
  if (
    !reason &&
    replacement &&
    team.players.reduce((n, x) => n + capCharge(x), 0) +
      (team.retainedSalary ?? 0) +
      (team.loanCharge ?? 0) +
      (team.buyoutCharge ?? 0) -
      rosterRelief >
      payrollLimit(g,team) + 1e-8
  )
    reason = tx(
      g,
      "Замена не помещается под потолок",
      "Replacement would exceed the cap",
    );
  const total = money(payments.reduce((n, x) => n + x.cash, 0));
  return { settlement, total, room, reason, replacement, unconditional };
}

// Settle a cleared buyout. User actions enter via requestBuyout on the wire.
export function buyOut(g: Game, playerId: string, owner=g.user, clearedOn?:string) {
  const t = g.teams.find((x) => x.id === owner)!;
  const p = [...t.players, ...(t.farm ?? [])].find((x) => x.id === playerId);
  if (!p) throw Error("Player unavailable");
  const { settlement, total, reason, replacement } = quoteBuyout(g, t, p);
  if (reason) throw Error(reason);
  detachPlayer(g, t, p, replacement);
  (t.terminations ??= []).push(settlement);
  t.buyoutCharge = chargeFor(t, g.year);
  releasePlayer(g,p);
  const message =
    t.id +
    " · " +
    p.name +
    " · " +
    tx(g, "Выкуп контракта", "Contract buyout") +
    " · " + funds(cents(total),g);
  (g.transactions ??= []).push({
    year: g.year, round: g.round, date: g.competition?g.calendar?.date:clearedOn??buyoutDate(g),
    mechanism: "buyout", playerIds: [p.id], message,
  });
  g.news.unshift(message);
  return settlement;
}

function releasePlayer(g:Game,p:Player) {
  delete p.releaseClause;
  delete p.contractExtras;
  delete p.clearance;
  delete p.tradeProtection;
  p.years = 0;
  p.salary = 0;
  p.contractExpiryYear = g.year;
  p.contractRemainingValue = 0;
  p.contractStatus = "UFA";
  p.contractSource = "generated";
  delete p.firstPaidSeason;
  delete p.contractSalaryYear;
  delete p.annualContractKey;
  delete p.currentClub;
  (g.freeAgents ??= []).push(p);
  rankTeams(g);
}

// Voluntary negotiated release. This is separate from a unilateral notice
// period, a transfer paid by another club, and an employer buyout.
export function playerExitQuote(g:Game,t:Team,p:Player) {
  const khl=g.competition==="KHL";
  const {required,replacement}=t.players.includes(p)?coverFor(t,p):{required:false,replacement:undefined};
  const done=g.phase==="offseason"?1:Math.min(1,t.record.gp/Math.max(1,g.competition?clubGames(g.competition,t):82));
  const balance=p.salary*Math.max(0,p.years-done);
  const standard=balance*(p.age<29?2:1)/3;
  const fee=cents(khl?Math.min(standard,p.contractExtras?.playerExit??standard):p.contractExtras?.playerExit??0);
  const wantsOut=!!p.tradeRequest||(p.morale??50)<32;
  let issue="";
  if(!g.competition||(!khl&&!p.contractExtras?.playerExit))
    issue=tx(g,"В контракте нет права на выкуп игроком","No player-funded exit option");
  else if(!t.players.includes(p)&&!t.farm?.includes(p)||assignmentBlock(g,p)||hostedNhlPlayer(g,p)||p.extension||p.firstPaidSeason===g.year+1||!fee||p.injury>0)
    issue=tx(g,"Контракт недоступен для расторжения","Contract cannot be terminated");
  else if(!wantsOut)issue=tx(g,"Игрок не просит об уходе","The player wants to stay");
  else if(t.captainId===p.id||t.alternateCaptainIds?.includes(p.id)||required&&!replacement)
    issue=tx(g,"Сначала найдите замену","Find a replacement first");
  else if(t.players.includes(p)&&localBlock(g,t,[p],replacement?[replacement]:[]))
    issue=localBlock(g,t,[p],replacement?[replacement]:[]);
  else if(replacement&&t.players.reduce((n,x)=>n+capCharge(x,x.salary,t.khlYear),0)+
     (t.retainedSalary??0)+(t.loanCharge??0)+(t.buyoutCharge??0)-
     capCharge(p,p.salary,t.khlYear)+capCharge(replacement,replacement.salary,t.khlYear)>payrollLimit(g,t)+1e-8)
    issue=tx(g,"Замена не помещается под потолок","Replacement would exceed the cap");
  return {fee,issue,replacement,khl};
}

export function acceptPlayerExit(g:Game,id:string){
  const t=g.teams.find(q=>q.id===g.user)!;
  const p=[...t.players,...t.farm??[]].find(q=>q.id===id);
  if(!p)throw Error("Player unavailable");
  const {fee,issue,replacement,khl}=playerExitQuote(g,t,p);
  if(issue)throw Error(issue);
  detachPlayer(g,t,p,replacement);
  p.exitRights={club:t.id,through:khl?g.year+p.years:g.year+1,league:khl?"KHL":undefined};
  recordTransfer(g,p,t.id,"@player",fee);
  releasePlayer(g,p);
  const message=p.name+" · "+tx(g,"Выкуп игроком","Player-funded exit")+" · "+t.id+" +"+funds(fee,g);
  (g.transactions??=[]).push({year:g.year,round:g.round,date:g.calendar?.date,mechanism:"buyout",playerIds:[p.id],message});
  g.news.unshift(message);
  return fee;
}
