import {directNegotiationBlock} from "./nhlReserve";
import {agreeProtection,type TradeProtection} from "./tradeProtection";
import {clauseWage,setClause,validateClause,type ReleaseClause} from "./releaseClauses";
import {funds} from "./europePay";
import {roundMoney} from "./europePay";
import {internationalClosed} from "./leagueMarket";
import {coverFor,detachPlayer} from "./buyouts";
import {licenceBlock,movementBlock,noteMove,localBlock} from "./registration";
import { recordTransfer,transferAccount } from "./leagueMarket";
import {recordContract} from "./contractLedger";
import { autoLines,rankTeams } from "./database";
import { domesticLevel,marketRank } from "./domesticBalance";
import { reportPrice, coverage, fileKey, internationalExit, internationalFee, isOutsideLeague, scoutServices, scoutTiers, type ScoutService } from "./scouting";
export { internationalFee } from "./scouting";
import { playingLeague } from "./worldDatabase";
import { promiseRole } from "./freeAgency";
import { contractMinimum,signingCharge,signingCap } from "./dealRules";
import { askingSalary, signingPayroll } from "./contracts";
import { clamp } from "./random";
import type { Game, InternationalOffer, InternationalRole } from "./types";
import { tx } from "./text";
import { scoutAccuracy, scoutPersuasion } from "./staff";
import {checkedExtras} from "./contractExtras";

export interface InternationalTerms {
  playerExit?:number;
  tradeProtection?:TradeProtection;
  releaseClause?:ReleaseClause;
  salary: number;
  years: number;
  signingBonus: number;
  role: InternationalRole;
  developmentPlan: boolean;
  transferFee: number;
}

const roleValue: Record<InternationalRole, number> = {
  depth: 0,
  rotation: 1,
  "top-six": 2,
};

export function internationalPoints(g: Game) {
  return g.competition ? (g.internationalScouting ?? 12) : (g.draft?.scoutingPoints ?? 0);
}

export function scoutInternationalPlayer(
  g: Game,
  playerId: string,
  service?: ScoutService,
  directoryPlayer?: import("./types").Player,
) {
  const listed = g.internationalMarket?.find(c => c.player.id === playerId);
  const player=listed?.player??directoryPlayer;
  if (!player || player.id!==playerId || (!listed&&!isOutsideLeague(g,player))) throw Error("International player unavailable");
  const current = coverage(g,playerId,listed);
  // Sequential requests from older clients buy the next useful grade.
  const tier = service ?? scoutTiers.find(t => scoutServices[t].coverage > current);
  if (!tier || !scoutTiers.includes(tier) || scoutServices[tier].coverage <= current)
    throw Error(tx(g,"Этот уровень отчёта уже есть","You already have this report or better"));
  const points = internationalPoints(g);
  if (points < 4) throw Error(tx(g,"Нужно 4 очка международного скаутинга","You need 4 international scouting points"));
  const team = g.teams.find(t=>t.id===g.user)!;
  const {coverage:level}=scoutServices[tier];
  const price=reportPrice(g,tier);
  if (transferAccount(g,team).available < price)
    throw Error(tx(g,"Недостаточно денег на скаутинг","Insufficient funds for scouting"));

  const key=fileKey(g,playerId);
  const spent=(g.internationalReports?.[key]?.spent??0)+price;
  const precision=clamp(Math.round((scoutAccuracy(team)+(g.operations?.levels.scouts??0))/4),0,2);
  if(g.competition)g.internationalScouting=points-4;
  else g.draft!.scoutingPoints -= 4;
  (g.internationalReports??={})[key]={
    playerId,league:listed?.league??player.league!,service:tier,year:g.year,club:g.user,precision,spent:roundMoney(spent)
  };
  if(listed){
    listed.scouted=level;
    listed.scoutedBy=g.user;
  }
  g.news.unshift(tx(g,"Отчёт скаута","Scouting report")+" · "+player.name+" · "+level+"% · −"+funds(price,g));
}

export function contactInternationalPlayer(g: Game, playerId: string) {
  const candidate = g.internationalMarket?.find(
    (x) => x.player.id === playerId,
  );
  if (!candidate) throw Error("International player unavailable");
  const hold=directNegotiationBlock(g,candidate);if(hold)throw Error(hold);
  const level=coverage(g,playerId,candidate);
  if (level < 40)
    throw Error(
      tx(
        g,
        "Сначала доведите международный скаутинг минимум до 40%",
        "Raise international scouting to at least 40% first",
      ),
    );
  candidate.scouted=level;
  candidate.scoutedBy=g.user;
  candidate.contactedBy = g.user;
  g.news.unshift(
    tx(
      g,
      `${g.user} получил разрешение агента на переговоры с ${candidate.player.name}.`,
      `${g.user} received the agent's permission to negotiate with ${candidate.player.name}.`,
    ),
  );
}

export function evaluateInternationalOffer(
  g: Game,
  playerId: string,
  terms: InternationalTerms,
) {
  const candidate = g.internationalMarket?.find(
    (x) => x.player.id === playerId,
  );
  const team = g.teams.find((x) => x.id === g.user)!;
  if (!candidate) throw Error("International player unavailable");
  const hold=directNegotiationBlock(g,candidate);if(hold)throw Error(hold);
  validateClause(g,g.user,terms.releaseClause);
  if(terms.playerExit!==undefined)checkedExtras(g,team,candidate.player,terms.salary,{playerExit:terms.playerExit});
  if(g.competition && internationalClosed(g))throw Error(tx(g,"Окно закрыто","Window closed"));
  const invalid=movementBlock(g,team,candidate.player)||licenceBlock(g,team,candidate.player);if(invalid)throw Error(invalid);
  if(terms.signingBonus+terms.transferFee>transferAccount(g,team).available+1e-8)
    throw Error(tx(g,"Бонус и компенсация превышают трансферный бюджет","Bonus and fee exceed available transfer funds"));
  if (candidate.contactedBy !== g.user)
    throw Error(
      tx(g, "Сначала установите контакт с агентом", "Contact the agent first"),
    );
  if (
    !Number.isFinite(terms.salary) ||
    terms.salary < contractMinimum(g,candidate.player) ||
    terms.salary > g.rules.cap * 0.2
  )
    throw Error(tx(g, "Некорректный AAV", "Invalid AAV"));
  if (!Number.isInteger(terms.years) || terms.years < 1 || terms.years > 3)
    throw Error(
      tx(
        g,
        "Первый контракт иностранного новичка ограничен 1–3 годами",
        "A foreign rookie's first contract is limited to 1–3 years",
      ),
    );
  if (!Number.isFinite(terms.transferFee) || terms.transferFee < 0)
    throw Error(tx(g, "Проверьте сумму компенсации", "Check the transfer fee"));
  if (!Number.isFinite(terms.signingBonus) || terms.signingBonus < 0 || terms.signingBonus > terms.salary)
    throw Error(
      tx(
        g,
        "Подписной бонус должен быть от 0 до одного AAV",
        "The signing bonus must be between 0 and one AAV",
      ),
    );
  if(!g.competition&&candidate.player.age>24)
    agreeProtection(g,candidate.player,g.user,terms.years,g.year+Number(g.phase==="offseason"),terms.tradeProtection);
  else if(terms.tradeProtection)throw Error(tx(g,"Запрет недоступен для этого контракта","Trade protection is unavailable for this contract"));
  if(terms.tradeProtection?.kind==="NMC"&&team.players.length>=30)
    throw Error(tx(g,"Для NMC нужно место в основе","NMC requires an active roster spot"));
  if (signingPayroll(g,team) + signingCharge(g,candidate.player,terms.salary) > signingCap(g,team) + 1e-8)
    throw Error(
      tx(g, "Предложение превышает потолок зарплат", "The offer exceeds the salary cap"),
    );
  const requiredFee = internationalFee(candidate,g);
  const target=clauseWage(g,candidate.player,terms.years,candidate.desiredSalary,contractMinimum(g,candidate.player),terms.releaseClause);
  const salaryFit = clamp(terms.salary / target, 0, 1.35);
  const termFit =
    terms.years === candidate.desiredYears
      ? 9
      : Math.abs(terms.years - candidate.desiredYears) === 1
        ? 5
        : 0;
  const roleFit =
    roleValue[terms.role] >= roleValue[candidate.desiredRole] ? 14 : -12;
  const samePosition = team.players.filter(
    (p) => p.pos === candidate.player.pos && p.ovr >= candidate.player.ovr,
  ).length;
  const opportunity = clamp(10 - samePosition * 2, -8, 10);
  const contender = clamp(11 - marketRank(team,g.teams.length) * 0.45, -4, 10);
  const feeFit =
    requiredFee === 0 ? 4 : terms.transferFee >= requiredFee ? 8 : -30;
  const score = Math.round(
    salaryFit * 28 +
      termFit +
      roleFit +
      opportunity +
      contender +
      feeFit +
      (terms.developmentPlan ? 8 : 0) +
      clamp(terms.signingBonus / Math.max(0.000001, terms.salary), 0, 1) * 8 +
      candidate.scouted * 0.08 -
      candidate.adaptationRisk * 0.08 -
      candidate.agentLeverage * 0.07 -
      candidate.competingOffers * 3 +
      // A well-connected head scout sells the club to the player's camp.
      scoutPersuasion(team),
  );
  return { score:clamp(score,0,100), requiredFee, salaryFit, roleFit, opportunity, contender };
}

export function submitInternationalOffer(
  g: Game,
  playerId: string,
  terms: InternationalTerms,
) {
  const evaluation = evaluateInternationalOffer(g, playerId, terms);
  // An unverified bid gets a real response at decision time, not a live price oracle.
  if(evaluation.requiredFee > terms.transferFee) {
    if(coverage(g,playerId)===100)
      throw Error(tx(g, "Клуб требует компенсацию от ", "The club requires a transfer fee of at least ")+funds(evaluation.requiredFee,g));
    if(!terms.transferFee) throw Error(tx(g,"Укажите сумму выкупа","Include a release fee"));
  }
  const candidate = g.internationalMarket!.find(
    (x) => x.player.id === playerId,
  )!;
  g.internationalOffers ??= [];
  const existing = g.internationalOffers.find(
    (x) =>
      x.playerId === playerId && x.team === g.user && x.status !== "accepted",
  );
  if(existing?.status==="pending")throw Error(tx(g,"Агент уже рассматривает предложение","The agent is already reviewing this offer"));
  const offer: InternationalOffer = {
    id: existing?.id ?? `intl-offer-${g.year}-${g.round}-${playerId}`,
    playerId,
    team: g.user,
    ...terms,
    playerExit:terms.playerExit,
    ...(terms.tradeProtection?{tradeProtection:structuredClone(terms.tradeProtection)}:{}),
    releaseClause:terms.releaseClause?{...terms.releaseClause}:undefined,
    submittedRound: g.round,
    decisionRound: g.round + 2,
    status: "pending",
    score: evaluation.score,
    message: tx(
      g,
      `Агент изучает предложение. Решение после тура ${g.round + 2}.`,
      `The agent is reviewing the offer. Decision after round ${g.round + 2}.`,
    ),
  };
  if (existing) Object.assign(existing, offer);
  else g.internationalOffers.push(offer);
  g.news.unshift(
    tx(
      g,
      `${g.user} направил официальное предложение ${candidate.player.name}.`,
      `${g.user} sent an official offer to ${candidate.player.name}.`,
    ),
  );
  return offer;
}

export function resolveInternationalOffers(g: Game, date=g.calendar?.date, close=false) {
  for (const offer of g.internationalOffers ?? []) {
    if (offer.status !== "pending" || (!close && offer.decisionRound > g.round)) continue;
    const candidate = g.internationalMarket?.find(
      (x) => x.player.id === offer.playerId,
    );
    const team = g.teams.find((x) => x.id === offer.team);
    if (!candidate || !team || (g.competition&&internationalClosed(g,date))) {
      offer.status="rejected";
      offer.message=tx(g,"Регистрация недоступна","Registration unavailable");
      continue;
    }
    const invalid=directNegotiationBlock(g,candidate,team.id,date)||movementBlock(g,team,candidate.player,[],date)||licenceBlock(g,team,candidate.player);
    if(invalid){offer.status="rejected";offer.message=invalid;g.news.unshift(candidate.player.name+" · "+invalid);continue;}
    const minimumFee=internationalFee(candidate,g);
    const activated=!!internationalExit(g,candidate);
    if (offer.transferFee < minimumFee) {
      offer.status="rejected";
      offer.message=tx(g,"Клуб отклонил сумму выкупа.","The club declined your release fee.");
      g.news.unshift(candidate.player.name+" · "+offer.message);
      continue;
    }
    if(activated)offer.transferFee=minimumFee;
    if(offer.signingBonus+offer.transferFee>transferAccount(g,team).available+1e-8){
      offer.status="rejected";
      offer.message=tx(g,"Недостаточно денег на переход","Insufficient transfer funds");
      g.news.unshift(candidate.player.name+" · "+offer.message);
      continue;
    }
    if (offer.tradeProtection?.kind==="NMC" && team.players.length>=30 || offer.salary < contractMinimum(g,candidate.player) || signingPayroll(g,team) + signingCharge(g,candidate.player,offer.salary) > signingCap(g,team) + 1e-8) {
      offer.status="rejected";
      offer.message=tx(g,"Бюджет клуба изменился, контракт не зарегистрирован.","No room left in the club budget to register this deal.");
      g.news.unshift(candidate.player.name+" · "+offer.message);
      continue;
    }
    const premium=team.competition ? domesticLevel(team)+5 : 80;
    const floor=askingSalary(candidate.player,g,team.id);
    // Compare the wage with the price visible in negotiations. If the club
    // strategy subsequently changes, honour the agent's original quote.
    const minimum=team.competition ? clauseWage(g,candidate.player,offer.years,candidate.desiredSalary,contractMinimum(g,candidate.player),offer.releaseClause) : floor;
    const realistic=team.competition ? offer.salary>=minimum*(candidate.player.ovr>=premium?1:.86) : candidate.player.ovr<premium||offer.salary>=minimum;
    if (offer.score >= 65 && realistic) {
      // In a linked division the directory carries a snapshot. Recheck the
      // actual roster at signature and pay the actual seller exactly once.
      const seller=g.pyramid?.other.find(t=>t.name===candidate.club);
      if(seller){
        const original=[...seller.players,...seller.farm??[]].find(p=>p.id===offer.playerId);
        const active=original&&seller.players.includes(original);
        const cover=active?coverFor(seller,original):undefined;
        const sub=cover?.replacement;
        if(!original||original.loan||original.extension||(cover?.required&&!sub)||
          (active&&localBlock(g,seller,[original],sub?[sub]:[]))||
          internationalFee({...candidate,player:original},g)>offer.transferFee){
          offer.status="rejected";
          offer.message=tx(g,"Клуб больше не может отпустить игрока на этих условиях.","The selling club can no longer release this player on these terms.");
          g.news.unshift(candidate.player.name+" · "+offer.message);
          continue;
        }
        noteMove(g,seller,[original],[],date);
        detachPlayer(g,seller,original,sub);
      }
      offer.status = "accepted";
      offer.message = tx(
        g,
        "Контракт принят после проверки трансферных документов.",
        "Contract accepted after the transfer documents were checked.",
      );
      const player = candidate.player;
      player.contractExtras=g.competition&&(offer.signingBonus||offer.playerExit)
        ?{bonus:offer.signingBonus||undefined,playerExit:offer.playerExit||undefined}:undefined;
      setClause(player,offer.releaseClause);
      player.tradeProtection=offer.tradeProtection;
      delete player.euroOpening;
      player.salary = offer.salary;
      player.years = offer.years;
      player.contractRemainingValue =
        roundMoney(offer.salary * offer.years);
      player.firstPaidSeason=g.year+Number(g.phase==="offseason");
      player.contractExpiryYear = player.firstPaidSeason + offer.years;
      player.contractStatus = !g.competition && player.age + offer.years + Number(g.phase==="offseason") < 27 ? "RFA" : "UFA";
      player.contractSource = "generated";
      player.contractType = g.competition?"international":player.age<=24?"ELC":"NHL";
      player.league = g.competition?playingLeague(g.competition):"NHL";
      player.currentClub = team.id;
      promiseRole(team,player,offer.role==="rotation"?"middle-six":offer.role);
      noteMove(g,team,[],[player],date);
      recordTransfer(g,player,seller?.id??"@"+candidate.club,team.id,offer.transferFee,offer.signingBonus,date,activated);
      recordContract(g,team.id,player,"sign");
      if (
        team.players.length < 30 &&
        signingPayroll(g,team) + signingCharge(g,player,player.salary) <= signingCap(g,team)+1e-8
      )
        team.players.push(player);
      else (team.farm ??= []).push(player);
      autoLines(team);
      rankTeams(g);
      g.internationalMarket = g.internationalMarket!.filter(
        (x) => x.player.id !== player.id,
      );
      g.news.unshift(
        tx(
          g,
          `${team.id}: международный контракт подписан — ${player.name}, ${offer.years} г. / ${funds(offer.salary,g)} AAV.`,
          `${team.id}: international contract signed — ${player.name}, ${offer.years} yr / ${funds(offer.salary,g)} AAV.`,
        ),
      );
    } else if (offer.score >= 52) {
      offer.status = "countered";
      offer.message = tx(
        g,
        `Контрпредложение агента: минимум ${funds(minimum,g)}, роль ${candidate.desiredRole}, бонус и план адаптации.`,
        `Agent's counteroffer: at least ${funds(minimum,g)}, a ${candidate.desiredRole} role, a bonus and an adaptation plan.`,
      );
      g.news.unshift(
        tx(
          g,
          `${candidate.player.name}: агент вернулся с контрпредложением.`,
          `${candidate.player.name}: the agent came back with a counteroffer.`,
        ),
      );
    } else {
      offer.status = "rejected";
      offer.message = tx(
        g,
        "Игрок выбрал другой вариант: предложение не компенсировало роль, риск адаптации и конкуренцию.",
        "The player chose another option: the offer did not make up for the role, adaptation risk and competition.",
      );
      g.news.unshift(
        tx(
          g,
          `${candidate.player.name} отклонил предложение ${team.id}.`,
          `${candidate.player.name} rejected the ${team.id} offer.`,
        ),
      );
    }
  }
}
