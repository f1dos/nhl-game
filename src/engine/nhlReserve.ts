import { entryIdentity } from "./prospectIndex";
import snapshot from "../data/nhl-reserve-2026-27.json";
import type {Game,Player,InternationalCandidate} from "./types";
import {tx} from "./text";

export interface NHLReserve {
  name:string;
  team:string;
  kind:"rights"|"contract";
  until:string|null;
  year?:number;
  pick?:number;
  born?:string;
  loanThrough?:number;
  capHit?:number;
  feedIds?:string[];
}
const entries:Record<string,NHLReserve>=snapshot as Record<string,NHLReserve>;
const feeds=new Map<string,NHLReserve>();
const byName=new Map<string,NHLReserve[]>();
const normalized=(name:string)=>name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f. ’'-]/g,"");
for(const r of Object.values(entries)){
  for(const id of r.feedIds??[])feeds.set(id,r);
  const key=normalized(r.name);
  const known=byName.get(key)??[];
  if(!known.some(x=>x.team===r.team&&x.born===r.born))known.push(r);
  byName.set(key,known);
}
export function openingNhlRecord(p:Pick<Player,"id"|"name"|"identitySource"|"birthDate">){
  if(p.identitySource==="generated")return;
  const id=p.id.replace(/^draft-\d{4}-/,"");
  const row=entries[id]??feeds.get(id);
  if(row&&normalized(row.name)===normalized(p.name))return row;
  // Same real prospect may have a separate HockeyTech identifier. Never
  // match a generated player or two namesakes on the name alone.
  if(!p.birthDate)return;
  const matches=byName.get(normalized(p.name))?.filter(r=>r.born===p.birthDate);
  if(matches?.length===1)return matches[0];
}
function cutoff(g:Game,date?:string) {
  const d=date??g.calendar?.date;
  return d&&d>=g.year+"-07-01"?d:g.year+"-07-01";
}
export function nhlReserve(g:Game,p:Player,date?:string):NHLReserve|undefined{
  const right=p.nhlRights;
  const row=right?{
    name:p.name,team:right.nhl,year:right.year,pick:right.pick,kind:"rights" as const,
    until:(p.rightsThrough??right.year+4)+"-06-01"
  }:openingNhlRecord(p);
  if(!row||row.until&&cutoff(g,date)>row.until)return;
  return row;
}
export function nhlNotice(g:Game,p:Player,date?:string){
  const r=nhlReserve(g,p,date);
  if(!r)return "";
  const term=r.until?" · "+r.until:"";
  const loan=r.loanThrough&&g.year<r.loanThrough?" · "+tx(g,"Аренда","On loan")+" "+(r.loanThrough-1)+"/"+String(r.loanThrough).slice(-2):"";
  return (r.kind==="contract"?tx(g,"Контракт НХЛ","NHL contract"):tx(g,"Права НХЛ","NHL rights"))+
    " · "+r.team+term+loan;
}
// Draft rights confer NHL exclusivity only. A European team may still employ
// an unsigned prospect. A signed loan cannot be purchased from its host.
export function nhlBlock(g:Game,p:Player,buyer=g.user,date?:string,nhl=!g.competition){
  const r=nhlReserve(g,p,date);
  if(nhl&&!r&&!p.draftOverall&&!p.draftYear){
    const row=entryIdentity(p);
    if(row){
      const onBoard=g.draft&&g.draft.status!=="complete"&&g.draft.prospects.some(x=>!x.draftedBy&&entryIdentity(x.player)===row);
      if(g.year<row.year||onBoard)
        return tx(g,"Доступен через драфт НХЛ","NHL Entry Draft")+" · "+(onBoard?g.draft!.year:row.year);
    }
  }
  if(!r||r.kind==="rights"&&(!nhl||r.team===buyer))return "";
  return nhlNotice(g,p,date)+" · "+(r.kind==="contract"
    ?tx(g,"Действующий контракт нельзя выкупить у принимающего клуба.","The host club cannot sell this NHL contract.")
    :tx(g,"Сначала приобретите права у клуба НХЛ.","Acquire the NHL rights before negotiating."));
}
export function hostedNhlPlayer(g:Game,p:Player){
  return !!g.competition && p.id.startsWith("world-") && nhlReserve(g,p)?.kind==="contract" &&
    !!openingNhlRecord(p)?.loanThrough;
}
export function withNhlStatus(g:Game,c:InternationalCandidate):InternationalCandidate{
  const held=!!nhlBlock(g,c.player);
  if(held&&c.transferStatus!=="rights-restricted")
    return {...c,beforeNhlHold:c.transferStatus,transferStatus:"rights-restricted"};
  if(!held&&c.beforeNhlHold){
    const copy={...c,transferStatus:c.beforeNhlHold};
    delete copy.beforeNhlHold;
    return copy;
  }
  return c;
}
export function directNegotiationBlock(g:Game,c:InternationalCandidate,buyer=g.user,date?:string){
  const hold=nhlBlock(g,c.player,buyer,date);
  if(hold)return hold;
  if(c.transferStatus==="rights-restricted"&&!c.beforeNhlHold)
    return tx(g,"Права на игрока закреплены за другим клубом","Another club holds this player’s rights");
  // A transfer can complete days after the shortlist was saved. Check the
  // live roster as well as the opening register at the point of signature.
  const p=c.player, entry=entryIdentity(p);
  for(const team of g.teams){
    const same=(other:Player)=>other.id===p.id||
      !!entry && entryIdentity(other)===entry||other.id.endsWith("-"+p.id)&&other.id.startsWith("draft-")||
      !!p.birthDate&&p.birthDate===other.birthDate&&normalized(p.name)===normalized(other.name);
    if(team.players.some(same)||team.farm?.some(same)||team.prospects?.some(same))
      return tx(g,"Игрок уже в системе клуба","Player already belongs to")+" · "+team.id;
  }
  return "";
}

export function refreshNhlHolds(g:Game){
  for(const c of g.internationalMarket??[]){
    const updated=withNhlStatus(g,c);
    if(updated!==c){
      c.transferStatus=updated.transferStatus;
      if(updated.beforeNhlHold)c.beforeNhlHold=updated.beforeNhlHold;
      else delete c.beforeNhlHold;
    }
    const reason=nhlBlock(g,c.player);
    if(!reason)continue;
    delete c.contactedBy;
    for(const o of g.internationalOffers??[]){
      if(o.playerId!==c.player.id||o.status!=="pending")continue;
      o.status="rejected";o.message=reason;
      g.news.unshift(c.player.name+" · "+reason);
    }
  }
}

export const openingNhlLoans=Object.entries(entries).filter(([,r])=>r.loanThrough);
