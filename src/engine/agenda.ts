import type {Game, ManagementEvent} from "./types";

// A warning from the board also links to strategy, but has a real deadline.
export function isStrategyEvent(event:ManagementEvent){
  return event.action==="strategy" &&
    (event.title==="Утвердите стратегию франшизы" || event.title==="Approve the franchise strategy");
}

// A dated report can outlive its usefulness. Never archive a conversation
// that still accepts a reply, or a required season-opening decision.
export function expiredNotice(e:ManagementEvent,today:string){
  return !!e.responseDue && e.responseDue<today && !e.replies?.length &&
    !isStrategyEvent(e) && e.action!=="leadership";
}

export function needsDecision(e:ManagementEvent,today:string){
  if(e.resolved || e.date>today || expiredNotice(e,today))return false;
  if(e.replies?.length)return !e.replyId;
  return !!e.requiresResponse || !!(e.action&&e.responseDue);
}

export function dailyAgenda(game:Game){
  const today=game.calendar!.date;
  const priority={critical:4,high:3,normal:2,low:1};
  const decisions=(game.events??[]).filter(e=>needsDecision(e,today))
    .sort((a,b)=>(a.responseDue??"9999").localeCompare(b.responseDue??"9999")
      ||priority[b.priority]-priority[a.priority]||b.date.localeCompare(a.date));
  const recent=(game.events??[]).filter(e=>!e.resolved&&!e.read&&e.date===today&&
    !needsDecision(e,today)&&(!e.teamId||e.teamId===game.user)&&e.priority!=="low")
    .sort((a,b)=>priority[b.priority]-priority[a.priority]);
  return {count:decisions.length,items:[...decisions,...recent].slice(0,3)};
}
