import {leaveRoom} from "./playerOutlook";
import {payrollLimit} from "./europePay";
import {preservesKhlPlan} from "./khlFinance";
import {developmentAge} from "./potential";
import {hostedNhlPlayer} from "./nhlReserve";
import {blockedTrade} from "./tradeProtection";
import {reservePressure,keepsPayrollFloor} from "./payrollPlan";
import { buyerWeight, leagueOutlook, sellerWeight } from "./leagueOutlook";
import {waiverWindow} from "./leagueMarket";
import {groupBlock,noteMove} from "./registration";
import {fixedCharge} from "./cap";
import { pledgedDraftPick } from "./pledgedDraftPick";
import { rosterCharge as payroll } from "./cap";
import { domesticLevel } from "./domesticBalance";
import { tx } from "./text";
import type { Game, Player, Team } from "./types";
import { autoLines,rankTeams } from "./database";
import { rivalryBetween } from "./franchiseWorld";
export interface TradeAssets {
  givePicks?: string[];
  takePicks?: string[];
}
export { rosterCharge as payroll } from "./cap";
export { tradeDeadlineDate } from "./leagueMarket";
import { blockedRegistration,closedForSeason } from "./leagueMarket";

export function tradeWindowOpen(g: Game, date = g.calendar?.date) {
  if(closedForSeason(g,date))return false;
  if (g.phase === "offseason") return true;
  if(g.competition)return true;
  return !date || date < g.year + "-12-19" || date > g.year + "-12-27";
}
export const tradeRating = (p: Player) => p.ovr - (p.formAdjustment ?? 0);
// The price floor also covers top-line players below the 86+ blockbuster reporting tier.
export const premiumTradeRating = 84;
export const starReturnRating = (rating: number) => rating >= 90 ? 82 : 79;
export const starFirstRounds = (rating: number) => rating >= 90 ? 2 : 1;

// Between depth and stars, an NHL regular cannot be bought with a stack
// of minor-leaguers. A near-peer costs no mandatory pick, a downgrade does.
export const coreTradeRating = 80;
export const coreReturnRating = (rating: number) => Math.max(74, rating - 8);
export function coreReturnFits(rating: number, replacement: number, netFirsts: number) {
  return rating < coreTradeRating || replacement >= rating - 3 ||
    (replacement >= coreReturnRating(rating) && netFirsts > 0);
}

// Discount upside by development time remaining. Goalies mature later.
// Only real growth changes a quote, not the temporary ceiling bump from form.
function futureValue(p: Player) {
  const age = developmentAge(p.age, p.pos);
  const runway = Math.min(1, Math.max(0, (27 - age) / 5));
  const rating = tradeRating(p);
  const ceiling = Math.max(rating, p.potentialBeforeForm ?? p.potential);
  const upside = ceiling - rating;
  const quality = Math.max(0, ceiling - 78);
  const premium = runway * Math.min(1, Math.max(0, (ceiling - 74) / 8)) * (Math.min(upside, 14) * 2.4 + quality * 3 +
    Math.max(0, ceiling - 84) * 5 + Math.min(upside, 10) * Math.min(quality, 10) * .52);
  // Treat young high-ceiling players as core assets well before they hit
  // 80 OVR. This also covers farm players and inexpensive rookie contracts.
  const projected = age >= 26 ? rating : Math.round(rating + runway * (upside * .68 + 1.25));
  return { premium, floor: Math.max(rating, Math.min(ceiling, projected)) };
}

export const tradeProtectionRating = (p: Player) => futureValue(p).floor;

// A real blue-chip prospect can anchor a return. Keep a discount to
// developed players, and never let this bypass an established star's floor.
export const prospectReturnRating = (p: Player) =>
  Math.max(tradeRating(p), tradeProtectionRating(p) - 3);
export const prospectFirsts = (rating: number) => rating >= 88 ? 2 : 1;

export function tradeValue(p: Player, nhl = true) {
  const rating = tradeRating(p);
  const youth = p.age < 27 ? 15 : 0;
  const premium = rating >= premiumTradeRating ? 115 + (rating-86)*14 + youth :
    nhl && rating >= coreTradeRating ? 32 + (rating-coreTradeRating)*12 + youth : 0;
  // The replacement market has plenty of low-OVR players. Discount only
  // their present production, so a young prospect keeps the upside premium.
  const production = (rating - 40) * 2;
  const depthDiscount = nhl ? Math.max(0, Math.min(.45, (75-rating)*.035)) : 0;
  const bridge = nhl && rating < coreTradeRating ? Math.max(0,rating-74)*5 : 0;
  const value = Math.max(
    1,
    premium + bridge + (nhl ? futureValue(p).premium : 0) + production * (1-depthDiscount) +
      Math.max(0, (p.potentialBeforeForm ?? p.potential) - rating) * (p.age < 26 ? 1.8 : 0.3) -
      Math.max(0, p.age - 30) * 3 -
      p.salary * 2 +
      p.years,
  );
  // Shared by the trade desk, counteroffers and AI deals. Ignore temporary form.
  if (rating < 90) return value;
  const eliteMarkup = Math.min(0.18, 0.075 + (rating - 90) * 0.015);
  return value * (1 + eliteMarkup);
}
function legal(players: Player[]) {
  return (
    players.length >= 20 &&
    players.length <= 30 &&
    players.filter((p) => p.pos !== "D" && p.pos !== "G").length >= 12 &&
    players.filter((p) => p.pos === "D").length >= 6 &&
    players.filter((p) => p.pos === "G").length >= 2
  );
}
// A buyer that initiated talks has already agreed to pay market price. The
// usual premium applies again if the manager changes even one asset.
export const bidFloor=(threshold:number)=>Math.max(.94,threshold-.15);
export function evaluateTrade(
  g: Game,
  other: string,
  give: string[],
  take: string[],
  assets: TradeAssets = {},
) {
  const a = g.teams.find((t) => t.id === g.user)!,
    b = g.teams.find((t) => t.id === other);
  const reject = (reason: string) => ({
    accepted: false,
    reason,
    ratio: 0,
    threshold: 1.08,
    rivalry: undefined as string | undefined,
  });
  if (!tradeWindowOpen(g))
    return reject(tx(g, "Окно обменов закрыто", "Trade window is closed"));
  if (!b || a === b)
    return reject(tx(g, "Выберите другой клуб", "Select another club"));
  if (
    (!give.length && !assets.givePicks?.length) ||
    (!take.length && !assets.takePicks?.length) ||
    new Set([...give, ...take]).size !== give.length + take.length
  )
    return reject(tx(g, "Некорректные активы", "Invalid assets"));
  const givePicks =
    g.draftAssets?.filter((pick) => assets.givePicks?.includes(pick.id)) ?? [];
  const takePicks =
    g.draftAssets?.filter((pick) => assets.takePicks?.includes(pick.id)) ?? [];
  if (
    givePicks.length !== (assets.givePicks?.length ?? 0) ||
    takePicks.length !== (assets.takePicks?.length ?? 0) ||
    givePicks.some((pick) => pick.currentTeam !== g.user || pledgedDraftPick(g, pick.id)) ||
    takePicks.some((pick) => pick.currentTeam !== other || pledgedDraftPick(g, pick.id))
  )
    return reject(
      tx(g, "Права на драфт-пик изменились", "Draft-pick ownership changed"),
    );
  if (
    give.some(
      (id) => ![...a.players, ...(a.farm ?? [])].some((p) => p.id === id),
    ) ||
    take.some(
      (id) => ![...b.players, ...(b.farm ?? [])].some((p) => p.id === id),
    )
  )
    return reject(
      tx(g, "Игрок больше не принадлежит клубу", "Player ownership changed"),
    );
  const outgoing = [...a.players, ...(a.farm ?? [])].filter((p) =>
      give.includes(p.id),
    ),
    incoming = [...b.players, ...(b.farm ?? [])].filter((p) =>
      take.includes(p.id),
    );
  for(const [players,to] of [[outgoing,b.id],[incoming,a.id]] as const)for(const p of players){
    const veto=blockedTrade(g,p,to);
    if(veto)return reject(veto);
  }
  if(waiverWindow(g))return reject(tx(g,"В этот период доступны только заявки на отказников","Only waiver claims during this period"));
  const reason=groupBlock(g,a,outgoing,incoming)||groupBlock(g,b,incoming,outgoing)||
    incoming.map(p=>blockedRegistration(g,a,p,outgoing)).find(Boolean)||outgoing.map(p=>blockedRegistration(g,b,p,incoming)).find(Boolean);
  if(reason)return reject(reason);
  if(g.competition && [...incoming,...outgoing].some(p=>p.loan||hostedNhlPlayer(g,p)||p.extension||g.transferBook?.some(x=>x.year===g.year && x.playerId===p.id)))
    return reject(tx(g,"Игрок уже согласовал контракт","The player has already agreed a deal"));
  const incomingNhl = b.players.filter((p) => take.includes(p.id));
  const outgoingNhl = a.players.filter((p) => give.includes(p.id));
  const nextA = [
      ...a.players.filter((p) => !give.includes(p.id)),
      ...incomingNhl,
    ],
    nextB = [...b.players.filter((p) => !take.includes(p.id)), ...outgoingNhl];
  if (!legal(nextA) || !legal(nextB)||!legal(nextA.filter(p=>!p.loan))||!legal(nextB.filter(p=>!p.loan)))
    return reject(
      tx(g, "Недостаточно игроков по позициям", "Invalid roster balance"),
    );
  if (payroll(nextA) + fixedCharge(a) > payrollLimit(g,a)+1e-8 || payroll(nextB) + fixedCharge(b) > payrollLimit(g,b)+1e-8) {
    return reject(g.competition ? tx(g,"Превышен зарплатный бюджет клуба","Club payroll budget exceeded")
      : tx(g, "Превышен потолок зарплат", "Salary cap exceeded"));
  }
  if(g.competition==="KHL"&&!preservesKhlPlan(g,b,payroll(nextB)-payroll(b.players)))
    return reject(tx(g,"Партнёр не готов опускаться ниже пола зарплат КХЛ","Partner needs to protect its KHL payroll floor"));
  if(!keepsPayrollFloor(g,b,incomingNhl,outgoingNhl))
    return reject(tx(g,"После возврата временных замен клуб окажется ниже пола зарплат.",
      "The club would fall below the salary floor when temporary call-ups return."));
  // Each star requires a distinct NHL centerpiece. Picks moving back cancel out.
  const cutoff = g.competition ? domesticLevel(b)+7 : coreTradeRating;
  const stars = incoming.map(p => ({
    base: tradeRating(p), rating: g.competition ? tradeRating(p) : tradeProtectionRating(p),
  })).filter(p => p.rating >= cutoff).sort((x,y)=>y.rating-x.rating);
  const centers = [...outgoingNhl];
  let firsts = givePicks.filter(p=>p.round === 1).length - takePicks.filter(p=>p.round === 1).length;
  for (const {base, rating} of stars) {
    const grade = rating > base ? prospectReturnRating : tradeRating;
    centers.sort((a,b) => grade(b) - grade(a));
    const centerpiece = centers.length ? grade(centers.shift()!) : 0;
    if (rating > base) {
      const star = rating >= premiumTradeRating;
      const peer = star ? Math.max(rating-2, Math.min(86,rating)) : rating-3;
      const floor = star ? starReturnRating(rating) : coreReturnRating(rating);
      const picks = prospectFirsts(rating);
      if (centerpiece >= peer) continue;
      if (centerpiece < floor || firsts < picks) return reject(tx(g,
        `Высокий потенциал при ${base} OVR. Нужен лидер ${peer}+ либо игрок основы ${floor}+ или равноценный проспект с ${picks===1?"пиком первого раунда":"двумя пиками первого раунда"}.`,
        `High upside at ${base} OVR. Offer a star rated ${peer}+, or a regular rated ${floor}+ or equivalent prospect plus ${picks===1?"a first-round pick":"two first-round picks"}.`));
      firsts -= picks;
      continue;
    }
    if (!g.competition && rating < premiumTradeRating) {
      if (!coreReturnFits(rating, centerpiece, firsts)) return reject(tx(g,
        `За игрока ${rating} OVR нужен игрок основы ${rating-3}+ или игрок основы ${coreReturnRating(rating)}+ и пик первого раунда.`,
        `For ${rating} OVR, offer an NHL player rated ${rating-3}+ or a ${coreReturnRating(rating)}+ regular and a first-round pick.`));
      if (centerpiece < rating - 3) firsts--;
      continue;
    }
    if (centerpiece >= Math.min(86, rating) && centerpiece >= rating-2) continue;
    if(g.competition)return reject(tx(g,
      "Клуб готов обсуждать уход лидера только за сопоставимого игрока основы.",
      "The club wants a comparable first-team player for its star."));
    const floor = starReturnRating(rating);
    const required = starFirstRounds(rating);
    if (centerpiece < floor || firsts < required) return reject(tx(g,
      `За звезду ${rating} OVR нужен сопоставимый лидер или игрок основы ${floor}+ и пики первого раунда (минимум ${required}).`,
      `A ${rating} OVR star requires a comparable star or a ${floor}+ NHL player and at least ${required} first-round pick(s).`));
    firsts -= required;
  }
  const plan = leagueOutlook(g).get(b.id)!;
  // A club pays for a current need and protects its own core. Keep the
  // hard star-package checks above, regardless of its position in the table.
  const value = (ps: Player[], acquiring: boolean) =>
    ps.reduce((n,p) => {
      const fit=acquiring ? buyerWeight(plan,b,p) : -sellerWeight(plan,b,p);
      const premium=acquiring ? Math.max(-.1,Math.min(.08,fit*.006)) : Math.max(-.04,fit*.006);
      return n+tradeValue(p,!g.competition)*(1+premium);
    },0);
  // Buyers know a player who asked out has to be moved: they pay less.
  const listed = new Set(
    (g.playerRequests?.listed ?? []).map((item) => item.playerId),
  );
  const outgoingValue =
    value(outgoing, true) -
    outgoing
      .filter((p) => listed.has(p.id))
      .reduce((sum, p) => sum + tradeValue(p,!g.competition) * 0.1, 0) +
    givePicks.reduce((sum, pick) => sum + pick.value, 0);
  const incomingValue =
    value(incoming, false) + takePicks.reduce((sum, pick) => sum + pick.value, 0);
  const ratio = outgoingValue / Math.max(1, incomingValue);
  const rivalry = rivalryBetween(g, g.user, other);
  const ask = 1.08 + (rivalry?.heat ?? 0) / 500 + .12 * reservePressure(g,b,nextB);
  const standing=!g.competition&&g.phase==="regular"&&g.calendar&&give.length===1&&take.length===1&&
    !givePicks.length&&takePicks.length>0&&[...outgoing,...incoming].every(p=>!p.injury&&!p.loan&&!p.extension)&&
    g.events?.some(e=>e.bid?.status==="open"&&!e.resolved&&e.teamId===a.id&&e.bid.team===b.id&&
      e.responseDue&&e.responseDue>=g.calendar!.date&&e.bid.give===give[0]&&e.bid.take===take[0]&&
      e.bid.picks.length===takePicks.length&&e.bid.picks.every(id=>takePicks.some(p=>p.id===id)));
  const threshold=standing?bidFloor(ask):ask;
  return {
    accepted: ratio >= threshold,
    reason:
      ratio >= threshold
        ? tx(g, "Клуб согласен", "Club accepts")
        : rivalry
          ? tx(
              g,
              `Из-за принципиального соперничества ${rivalry.label} клуб требует серьёзную переплату`,
              `Because of the ${rivalry.label} rivalry, the club demands a significant premium`,
            )
          : tx(g, "Клуб требует больше ценности", "Club wants more value"),
    ratio,
    threshold,
    rivalry: rivalry?.label,
  };
}
export function executeTrade(
  g: Game,
  other: string,
  give: string[],
  take: string[],
  assets: TradeAssets = {},
) {
  const evaluation = evaluateTrade(g, other, give, take, assets);
  if (!evaluation.accepted) throw Error(evaluation.reason);
  const a = g.teams.find((t) => t.id === g.user)!,
    b = g.teams.find((t) => t.id === other)!;
  const outgoing = [...a.players, ...(a.farm ?? [])].filter((p) =>
      give.includes(p.id),
    ),
    incoming = [...b.players, ...(b.farm ?? [])].filter((p) =>
      take.includes(p.id),
    );
  const outgoingNhl = a.players.filter((p) => give.includes(p.id));
  const incomingNhl = b.players.filter((p) => take.includes(p.id));
  const outgoingFarm = (a.farm ?? []).filter((p) => give.includes(p.id));
  const incomingFarm = (b.farm ?? []).filter((p) => take.includes(p.id));
  const depth=(club:Team,p:Player)=>club.players.filter(x=>x.pos===p.pos&&!x.injury&&tradeRating(x)>tradeRating(p)).length;
  const before=new Map([...outgoing.map(p=>[p,depth(a,p)] as const),...incoming.map(p=>[p,depth(b,p)] as const)]);
  noteMove(g,a,outgoing,incoming);noteMove(g,b,incoming,outgoing);
  a.players = [
    ...a.players.filter((p) => !give.includes(p.id)),
    ...incomingNhl,
  ];
  b.players = [
    ...b.players.filter((p) => !take.includes(p.id)),
    ...outgoingNhl,
  ];
  a.farm = [
    ...(a.farm ?? []).filter((p) => !give.includes(p.id)),
    ...incomingFarm,
  ];
  b.farm = [
    ...(b.farm ?? []).filter((p) => !take.includes(p.id)),
    ...outgoingFarm,
  ];
  const givePicks =
    g.draftAssets?.filter((pick) => assets.givePicks?.includes(pick.id)) ?? [];
  const takePicks =
    g.draftAssets?.filter((pick) => assets.takePicks?.includes(pick.id)) ?? [];
  for (const pick of [...givePicks,...takePicks]) {
    const from = pick.currentTeam;
    pick.currentTeam = from === other ? g.user : other;
    (pick.history ??= []).push({date:g.calendar?.date ?? String(g.year),from,to:pick.currentTeam});
  }
  if (g.draft?.status === "draft") {
    for (const asset of [...givePicks,...takePicks]) {
      const slot = g.draft.picks.find(p=>p.year===asset.year && p.round===asset.round && p.originalTeam===asset.originalTeam && !p.prospectId);
      if (slot) slot.team = asset.currentTeam;
    }
  }
  // A request and promises to an old coach do not follow the player to the new room.
  for(const [players,from,to] of [[outgoing,a,b],[incoming,b,a]] as const)for(const p of players){
    const wanted=!!p.tradeRequest||from===a&&g.playerRequests?.listed.some(l=>l.playerId===p.id);
    const gain=before.get(p)!-depth(to,p);
    if(wanted||gain!==0)p.morale=Math.max(0,Math.min(100,p.morale+(wanted?6:Math.sign(gain)*3)));
    p.currentClub=to.id;
    leaveRoom(p);
  }
  if(g.playerRequests){
    const state=g.playerRequests;
    state.listed=state.listed.filter(l=>!give.includes(l.playerId));
    for(const promise of state.promises)if(promise.status==="active"&&give.includes(promise.playerId)){
      promise.status=promise.kind==="trade"?"kept":"void";
      promise.resolved=g.calendar?.date;
    }
    for(const req of state.requests)if(req.status==="open"&&give.includes(req.playerId)){
      req.status="expired";
      const letter=g.events?.find(e=>e.id===req.eventId);
      if(letter){letter.resolved=true;letter.requiresResponse=false;letter.read=true}
    }
  }
  if(g.clubBids)g.clubBids=g.clubBids.filter(o=>!give.includes(o.playerId));
  autoLines(a);
  autoLines(b);
  rankTeams(g);
  const describe = (players: Player[], picks: typeof givePicks) =>
    [
      ...players.map((player) => player.name),
      ...picks.map(
        (pick) => `${pick.year} R${pick.round} (${pick.originalTeam})`,
      ),
    ].join(", ");
  const message = `${a.id} → ${b.id}: ${describe(outgoing, givePicks)}; ${b.id} → ${a.id}: ${describe(incoming, takePicks)}`;
  (g.transactions ??= []).push({ year: g.year, round: g.round, date: g.calendar?.date, kind: "trade", pickIds:[...givePicks,...takePicks].map(p=>p.id), moves: [
    ...outgoing.map(p=>({id:p.id,from:a.id,to:b.id,ovr:p.ovr-(p.formAdjustment??0)})),
    ...incoming.map(p=>({id:p.id,from:b.id,to:a.id,ovr:p.ovr-(p.formAdjustment??0)})),
  ], playerIds: [...outgoing,...incoming].map(p=>p.id), message });
  for(const event of g.events??[]){
    const b=event.bid;
    if(!b||b.status!=="open"||event.teamId!==g.user)continue;
    if(!give.includes(b.give)&&!take.includes(b.take)&&!b.picks.some(id=>assets.takePicks?.includes(id)))continue;
    b.status=other===b.team&&give.length===1&&give[0]===b.give&&take.length===1&&take[0]===b.take&&
      !givePicks.length&&takePicks.length===b.picks.length&&b.picks.every(id=>takePicks.some(p=>p.id===id))
      ?"accepted":"withdrawn";
    event.read=true;event.resolved=true;event.requiresResponse=false;
  }
  g.news.unshift(message);
}
