import type {Game,Player,Team,ManagementEvent} from "./types";
import {stableHash} from "./potential";
import {calculateTeamNeeds} from "./franchiseWorld";
import {leagueOutlook} from "./leagueOutlook";
import {fitsPlan} from "./payrollPlan";
import {pledgedDraftPick} from "./pledgedDraftPick";
import {prospectFirsts,tradeProtectionRating,coreReturnFits,bidFloor,tradeWindowOpen,tradeDeadlineDate,evaluateTrade,executeTrade,tradeValue,tradeRating,starFirstRounds,starReturnRating,premiumTradeRating} from "./trades";
import {blockedTrade} from "./tradeProtection";
import {tx} from "./text";

export interface TradeCall {
  team:string;
  give:string;
  take:string;
  picks:string[];
  motive:"injury"|"rental"|"upgrade";
  status:"open"|"accepted"|"declined"|"withdrawn"|"expired";
}
type BidEvent=ManagementEvent & {bid:TradeCall};
export function openCalls(g:Game){
  return (g.events??[]).filter((e):e is BidEvent=>e.bid?.status==="open"&&!e.resolved&&e.teamId===g.user);
}
const movable=(g:Game,p:Player,to:string)=>!p.injury&&!p.loan&&!p.extension&&!blockedTrade(g,p,to);
const requiredFirsts = (target: Player) => {
  const price = tradeProtectionRating(target);
  return price>tradeRating(target) ? prospectFirsts(price) : starFirstRounds(price);
};
function fair(target:Player,replacement:number,rounds:number[]) {
  const price=tradeProtectionRating(target), firsts=rounds.filter(r=>r===1).length;
  return price<premiumTradeRating ? coreReturnFits(price,replacement,firsts) :
    replacement>=starReturnRating(price)&&firsts>=requiredFirsts(target);
}

export function playerView(g:Game,b:TradeCall){
  const here=g.teams.find(t=>t.id===g.user),there=g.teams.find(t=>t.id===b.team);
  const p=here?.players.find(x=>x.id===b.give);
  if(!p||!here||!there)return "consider";
  if(p.tradeRequest||g.playerRequests?.listed.some(l=>l.playerId===p.id))return "move";
  const ahead=(t:Team)=>t.players.filter(x=>x.id!==b.take&&!x.injury&&x.pos===p.pos&&tradeRating(x)>tradeRating(p)).length;
  const diff=ahead(there)-ahead(here);
  return diff>0?"stay":diff<0?"ice":"consider";
}

export function callAvailable(g:Game,b:TradeCall){
  if(g.competition||g.phase!=="regular"||!tradeWindowOpen(g))return false;
  const own=g.teams.find(t=>t.id===g.user),other=g.teams.find(t=>t.id===b.team);
  const target=own?.players.find(p=>p.id===b.give),offered=other?.players.find(p=>p.id===b.take);
  if(!own||!other||!target||!offered||!movable(g,target,b.team)||!movable(g,offered,g.user))return false;
  if(!fair(target,tradeRating(offered),b.picks.map(id=>g.draftAssets?.find(a=>a.id===id)?.round??0)))return false;
  if(!fitsPlan(g,other,other.players.map(x=>x===offered?target:x)))return false;
  return evaluateTrade(g,b.team,[b.give],[b.take],{takePicks:b.picks}).accepted;
}
function close(event:BidEvent,status:TradeCall["status"]){
  event.bid.status=status;
  event.resolved=true;
  event.read=true;
  event.requiresResponse=false;
}
export function reviewCalls(g:Game,date=g.calendar?.date){
  for(const event of openCalls(g)){
    if(!date||!event.responseDue||date>event.responseDue||g.phase!=="regular")close(event,"expired");
    else if(!callAvailable(g,event.bid))close(event,"withdrawn");
  }
}

export function answerCall(g:Game,id:string,accept:boolean){
  const event=openCalls(g).find(e=>e.id===id);
  if(!event)return false;
  const b=event.bid;
  if(!event.responseDue||!g.calendar||g.calendar.date>event.responseDue){close(event,"expired");return false}
  if(!accept){close(event,"declined");return true}
  if(!callAvailable(g,b)){close(event,"withdrawn");return false}
  executeTrade(g,b.team,[b.give],[b.take],{takePicks:b.picks});
  close(event,"accepted");
  return true;
}

export function incomingPackage(g:Game,own:Team,date:string,canAsk:(p:Player)=>boolean){
  if(g.competition||g.phase!=="regular"||!tradeWindowOpen(g,date)||date>=tradeDeadlineDate(g.year)||openCalls(g).length)return;
  const plans=leagueOutlook(g);
  const buyers=g.teams.filter(t=>t!==own&&plans.get(t.id)?.direction!=="sell"&&
    (plans.get(t.id)?.direction==="buy"||t.aiProfile?.strategy==="stanley-cup"||t.aiProfile?.strategy==="playoff-breakthrough"));
  const listed=new Set(g.playerRequests?.listed.map(l=>l.playerId));
  // Don't bring the same package back unchanged after a refusal or a timeout.
  const previous=(g.events??[]).flatMap(e=>e.bid&&e.teamId===own.id&&e.date>=g.year+"-09-01"?[e.bid]:[]);
  const interest=new Set((g.events??[]).filter(e=>e.inquiryFrom&&e.date<=date&&
    Date.parse(date)-Date.parse(e.date)<14*86400000).map(e=>e.inquiryFrom+"/"+e.playerId));
  const options:{buyer:Team;target:Player;injury:boolean;priority:number}[]=[];
  for(const buyer of buyers){
    const needs=calculateTeamNeeds(g,buyer).map(x=>x.position);
    for(const target of own.players){
      const shopping=listed.has(target.id)||!!target.tradeRequest;
      const rating=tradeRating(target);
      if(!canAsk(target)||(!shopping&&(target.id===own.captainId||rating<74))||!movable(g,target,buyer.id))continue;
      const injury=buyer.players.some(p=>p.pos===target.pos&&p.injury>=6&&tradeRating(p)>=rating-4);
      if(!injury&&!needs.includes(target.pos))continue;
      const depth=buyer.players.filter(p=>p.pos===target.pos&&!p.injury).map(tradeRating).sort((a,b)=>b-a);
      const slot=target.pos==="G"?1:target.pos==="D"?5:3;
      const upgrade=rating-(depth[Math.min(slot,depth.length-1)]??67);
      if(upgrade<2)continue;
      const rental=target.years===1;
      const priority=(interest.has(buyer.id+"/"+target.id)?14:0)+(shopping?18:0)+(injury?13:0)+Math.min(11,upgrade)+
        (rental&&plans.get(buyer.id)?.direction==="buy"?6:0)+
        stableHash(date+"/"+target.id+"/"+buyer.id)%9;
      options.push({buyer,target,injury,priority});
    }
  }
  for(const {buyer,target,injury} of options.sort((a,b)=>b.priority-a.priority)){
    const picks=(g.draftAssets??[]).filter(p=>p.currentTeam===buyer.id&&p.year>g.year&&
      !pledgedDraftPick(g,p.id)&&!p.history?.some(h=>h.date===date)).sort((a,b)=>a.year-b.year);
    const rating=tradeRating(target),price=tradeProtectionRating(target),star=price>=premiumTradeRating;
    const rounds=[...new Set(picks.map(p=>p.round))];
    const budget=tradeValue(target);
    const pool=buyer.players.filter(p=>p.id!==buyer.captainId&&!buyer.alternateCaptainIds?.includes(p.id)&&
      p.pos===target.pos&&tradeRating(p)<rating&&movable(g,p,g.user)&&
      (!star?tradeRating(p)<premiumTradeRating:tradeRating(p)>=starReturnRating(rating))&&
      !(p.age<23&&p.potential>=87&&!star));
    let best:{bid:TradeCall;score:number;returning:Player;labels:string[]}|undefined;
    for(const returning of pool){
      if(!fitsPlan(g,buyer,buyer.players.map(p=>p===returning?target:p)))continue;
      for(const round of rounds){
        if(star&&round!==1)continue;
        // An established top-six forward / top-four defender should not be
        // offered a veteran minor-leaguer and a token late pick.
        const drop=rating-tradeRating(returning);
        const prospect=returning.age<=23&&returning.potential>=rating-2;
        const core=target.age<=24&&target.potential>=81;
        if(core&&round>1&&!(prospect&&returning.potential>=target.potential-2&&drop<=5&&round<=3))continue;
        if(!star&&drop>9&&!(prospect&&drop<=13)&&round>1)continue;
        if(!star&&drop>6&&returning.age>=30&&round>3)continue;
        if(!star&&returning.salary>target.salary+2.5&&round>3)continue;
        if(!star&&rating>=80&&drop>5&&round>4)continue;
        const bundle=picks.filter(p=>p.round===round).slice(0,star?requiredFirsts(target):1);
        if(!fair(target,tradeRating(returning),bundle.map(p=>p.round)))continue;
        if(previous.some(x=>x.team===buyer.id&&x.give===target.id&&x.take===returning.id&&
          x.picks.length===bundle.length&&bundle.every(p=>x.picks.includes(p.id))))continue;
        const worth=tradeValue(returning)+bundle.reduce((s,p)=>s+p.value,0);
        if(worth>budget*1.11||worth<budget*.86)continue;
        const bid:TradeCall={team:buyer.id,give:target.id,take:returning.id,picks:bundle.map(p=>p.id),
          status:"open",motive:injury?"injury":target.years===1?"rental":"upgrade"};
        const value=evaluateTrade(g,buyer.id,[bid.give],[bid.take],{takePicks:bid.picks});
        if(value.ratio<bidFloor(value.threshold)||value.ratio>value.threshold+.07)continue;
        const score=Math.abs(value.ratio-1.025)+Math.max(0,drop-6)*.009+(returning.age>29?.025:0);
        if(!best||best.score>score)best={bid,score,returning,labels:bundle.map(a=>a.year+" R"+a.round+" ("+a.originalTeam+")")};
      }
    }
    if(best)return {target,...best};
  }
}

export function validateCalls(g:Game){
  for(const e of g.events??[]){
    const b=e.bid;
    if(b===undefined)continue;
    if(!b||e.category!=="trade"||e.teamId===b.team||b.give!==e.playerId||
      ![b.take,b.give,b.team,e.responseDue].every(x=>typeof x==="string"&&x.length>0)||
      !Array.isArray(b.picks)||b.picks.length<1||b.picks.length>2||!b.picks.every(p=>typeof p==="string")||
      new Set(b.picks).size!==b.picks.length||!["open","withdrawn","expired","accepted","declined"].includes(b.status)||
      !["injury","rental","upgrade"].includes(b.motive))throw Error(tx(g,"Неверное предложение обмена","Invalid trade offer"));
  }
}
