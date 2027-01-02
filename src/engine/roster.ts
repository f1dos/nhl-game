import {minorVeto} from "./tradeProtection";
import { needsWaivers, listWaiver, wireDate, endEmergency } from "./waivers";
import { assignmentBlock } from "./nhlReserve";
import {payrollLimit} from "./europePay";
import {licenceBlock,localBlock} from "./registration";
import { juniorRestriction } from "./dealRules";
import { teamOverall } from "./ratings";
import { capCharge } from "./cap";
import { tx } from "./text";
import { autoLines, rankTeams } from "./database";
import { salaryTotal } from "./contracts";
import type { Game, Player, Team } from "./types";

const unit = (player: Player) =>
  player.pos === "D" ? "D" : player.pos === "G" ? "G" : "F";

const legalActiveRoster = (players: Player[]) =>
  players.length >= 20 &&
  players.length <= 30 &&
  players.filter((p) => unit(p) === "F").length >= 12 &&
  players.filter((p) => unit(p) === "D").length >= 6 &&
  players.filter((p) => unit(p) === "G").length >= 2;

export function reserveMove(g: Game, team: Team, out?: Player, incoming?: Player) {
  const available = payrollLimit(g,team) - salaryTotal(team) + (out ? capCharge(out,out.salary,team.khlYear) : 0) - (incoming ? capCharge(incoming,incoming.salary,team.khlYear) : 0);
  const next=team.players.filter(p=>p!==out);
  if(incoming) next.push(incoming);
  let issue="";
  if(out && !team.players.includes(out) || incoming && !team.farm?.includes(incoming) || !out && !incoming)
    issue=tx(g,"Игрок недоступен","Player unavailable");
  else if(g.waivers?.some(w=>w.player===out?.id||!!incoming&&(w.recall===incoming.id||w.player===incoming.id)))
    issue=tx(g,"Ожидается решение по драфту отказов","Awaiting waiver decision");
  else if(incoming&&assignmentBlock(g,incoming))issue=assignmentBlock(g,incoming);
  else if(out&&!g.competition&&out.injury>0)
    issue=tx(g,"Дождитесь восстановления игрока","Wait for medical clearance");
  else if(out && !g.competition && minorVeto(out,g.year,g.calendar?.date))
    issue=tx(g,"NMC · без согласия игрока отправка в АХЛ запрещена","NMC · Cannot assign to AHL without player consent");
  else if(out && !g.competition && juniorRestriction(out,g.year))
    issue=tx(g,"До 20 лет доступна только основа или юниорская команда","NHL or junior team only before age 20");
  else if(out&&assignmentBlock(g,out)) issue=assignmentBlock(g,out);
  else if(incoming&&licenceBlock(g,team,incoming,out?[out]:[]))issue=licenceBlock(g,team,incoming,out?[out]:[]);
  else if(out&&localBlock(g,team,[out],incoming?[incoming]:[]))issue=localBlock(g,team,[out],incoming?[incoming]:[]);
  else if(incoming?.contractType==="AHL")
    issue=tx(g,"Игрок имеет только контракт AHL — сначала подпишите NHL/ELC соглашение","The player only has an AHL contract — sign an NHL/ELC deal first");
  else if(out && g.competition && (team.captainId===out.id || team.alternateCaptainIds?.includes(out.id)))
    issue=tx(g,"Сначала переназначьте капитана или ассистента","Reassign the captain or alternate first");
  else if(out && incoming && (unit(out)!==unit(incoming) || incoming.injury>0))
    issue=tx(g,"Игрок недоступен","Player unavailable");
  else if(next.length>30) issue=tx(g,"Основной состав заполнен","Active roster is full");
  else if(out && !legalActiveRoster(next.filter(p=>!p.loan)))
    issue=tx(g,"Оставьте в основе 12 нападающих, 6 защитников и 2 вратарей","Active roster must retain 12 forwards, 6 defensemen and 2 goalies");
  else if(incoming && available < -1e-8)
    issue=tx(g,"Вызов превысит потолок зарплат","Call-up would exceed the salary cap");
  return {issue,available,overall:teamOverall({...team,players:next})};
}

function moveBetweenSquads(g:Game, outId?:string, inId?:string,team=g.teams.find(t=>t.id===g.user)!) {
  const out=team.players.find(p=>p.id===outId);
  const incoming=team.farm?.find(p=>p.id===inId);
  if(outId!==undefined&&!out)throw Error("Player is not on the active roster");
  if(inId!==undefined&&!incoming)throw Error("Player is not in organizational reserve");
  const {issue}=reserveMove(g,team,out,incoming);
  if(issue)throw Error(issue);
  if(out){
    const cover=g.coverLog?.find(c=>c.player===out.id&&c.team===team.id&&!c.returned);
    if(cover){cover.returned=wireDate(g);endEmergency(g,out,cover.returned)}
  }
  if(out&&needsWaivers(g,out)){
    listWaiver(g,team,out,incoming);
    return;
  }
  completeMove(g,team,out,incoming);
}

export function completeMove(g:Game,team:Team,out?:Player,incoming?:Player){
  if(incoming?.clearance)incoming.clearance.checked=wireDate(g);
  if(!g.competition){
    if(incoming)incoming.league="NHL";
    if(out)out.league="AHL";
  }
  if(out&&!g.competition){
    if(team.captainId===out.id)delete team.captainId;
    if(team.alternateCaptainIds)team.alternateCaptainIds=team.alternateCaptainIds.filter(id=>id!==out.id);
  }
  // Check the final payroll and position counts before mutating either roster.
  team.players=team.players.filter(p=>p!==out);
  team.farm=(team.farm??[]).filter(p=>p!==incoming);
  if(incoming)team.players.push(incoming);
  if(out)team.farm.push(out);
  if(out && incoming){
    // A one-for-one swap preserves the coach's units, including special teams.
    const replace=(id:string)=>id===out.id?incoming.id:id;
    team.lines=team.lines.map(row=>row.map(replace));
    team.defense=team.defense.map(row=>row.map(replace));
    team.goalie=replace(team.goalie);
    for(const unit of Object.values(team.specialTeams??{}))unit.players=unit.players.map(replace);
    const plan=team.tactics.iceTime;
    if(plan?.doubleShift===out.id)plan.doubleShift=incoming.id;
  } else autoLines(team);
  if(out && team.tactics.iceTime?.doubleShift===out.id)delete team.tactics.iceTime.doubleShift;
  rankTeams(g);
  const lines=[
    out && tx(g,`${out.name} переведён в резерв.`,`${out.name} assigned to organizational reserve.`),
    incoming && tx(g,`${incoming.name} вызван в основу.`,`${incoming.name} recalled to the active roster.`),
  ].filter(Boolean);
  const message=team.id+": "+lines.join(" ");
  (g.transactions??=[]).push({year:g.year,round:g.round,message});
  g.news.unshift(message);
}
export function sendToFarm(g:Game,playerId:string){moveBetweenSquads(g,playerId)}
export function callUpFromFarm(g:Game,playerId:string,team?:Team){moveBetweenSquads(g,undefined,playerId,team)}
export function exchangeReserve(g:Game,outId:string,inId:string){moveBetweenSquads(g,outId,inId)}

export function swapLineupPlayer(
  team: Team,
  group: "lines" | "defense",
  row: number,
  slot: number,
  playerId: string,
) {
  const units = team[group];
  const previous = units[row]?.[slot];
  if (!previous || previous === playerId) return;
  const player = team.players.find((item) => item.id === playerId);
  const correctGroup =
    group === "defense"
      ? player?.pos === "D"
      : player && player.pos !== "D" && player.pos !== "G";
  if (!correctGroup || player?.injury)
    throw Error("Player is unavailable for this lineup slot");
  let existing: [number, number] | undefined;
  units.forEach((unitPlayers, unitIndex) =>
    unitPlayers.forEach((id, slotIndex) => {
      if (id === playerId) existing = [unitIndex, slotIndex];
    }),
  );
  units[row][slot] = playerId;
  if (existing) units[existing[0]][existing[1]] = previous;
  const active = [...team.lines.flat(), ...team.defense.flat(), team.goalie];
  if (new Set(active).size !== active.length) {
    units[row][slot] = previous;
    if (existing) units[existing[0]][existing[1]] = playerId;
    throw Error("Each player can occupy only one active lineup slot");
  }
}
