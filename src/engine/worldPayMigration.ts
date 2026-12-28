import type {Game,Player} from "./types";
import {worldClub,leagueTeams} from "./worldDatabase";
import {leagues,type LeagueId} from "./worldRules";
import {askingSalary} from "./contracts";
import {foreignDemand,usdPerEuro,roundMoney,wageRound,wageMin,transferScale,wageMarkets} from "./europePay";
import {reportPrice} from "./scouting";

// Only applies to pre-EUR saves. Opening contract matches take precedence.
// Preserve role, term, age, line assignments, loan ownership and match history.
export function migrateWorldPay(g:Game){
  if((g.worldPayRevision??0)>=1)return;
  const id=g.competition;
  const cache=new Map<LeagueId,Map<string,Player>>();
  const opening=(p:Player)=>{
    const source=worldClub(p.id.match(/^world-[^-]+-([^-]+)-/)?.[1]??"")?.league;
    if(!source)return;
    if(!cache.has(source)){
      const players=leagueTeams(source).flatMap(t=>[...t.players,...(t.farm??[])]);
      cache.set(source,new Map(players.map(q=>[q.id,q])));
    }
    const row=cache.get(source)!.get(p.id);
    return row?.name===p.name?row:undefined;
  };
  const migrated=new Map<string,number>();
  if(id)g.rules.cap=leagues[id].cap;
  const convert=(v:number,lg:LeagueId)=>Math.max(wageMin(lg),Math.min(wageMarkets[lg][2]/1000,
    wageRound(v*transferScale(lg),lg)));
  function price(p:Player,lg:LeagueId,external=false){
    if(p.salary>0){
      const base=!p.firstPaidSeason&&p.contractSource!=="generated"?opening(p):undefined;
      const original=base&&(external||base.id.startsWith("world-"+lg+"-"));
      if(original&&base?.euroOpening)p.euroOpening=true;
      p.salary=original?base!.salary:convert(p.salary,lg);
      p.contractRemainingValue=roundMoney(p.salary*p.years);
    }
    if(p.extension)p.extension.salary=convert(p.extension.salary,lg);
    if(!external)migrated.set(p.id,p.extension?.salary??p.salary);
  }
  for(const candidate of g.internationalMarket??[]){
    const p=candidate.player;
    const source=worldClub(p.id.match(/^world-[^-]+-([^-]+)-/)?.[1]??"")?.league;
    if(source)price(p,source,true);
    candidate.releaseRate=source?(id?1:usdPerEuro):(id?1/usdPerEuro:1);
    if(id)candidate.desiredSalary=foreignDemand(g,p,askingSalary(p,g),p.salary*candidate.releaseRate,candidate.transferStatus==="free");
  }
  if(id){
    const money=(v:number)=>roundMoney(v*transferScale(id));
    for(const t of [...g.teams,...(g.pyramid?.other??[])]){
      const league=t.competition??id;
      for(const p of [...t.players,...(t.farm??[])])price(p,league);
      for(const item of t.terminations??[])for(const bill of item.payments){
        bill.cash=roundMoney(bill.cash*transferScale(league));
        bill.cap=roundMoney(bill.cap*transferScale(league));
      }
    }
    for(const p of g.freeAgents??[])price(p,id);
    for(const h of g.contractHistory??[])h.salary=convert(h.salary,id);
    for(const x of g.transferBook??[]){x.fee=money(x.fee);x.bonus=money(x.bonus)}
    for(const x of g.clubBids??[])x.fee=money(x.fee);
    for(const x of g.internationalOffers??[]){
      x.salary=convert(x.salary,id);
      x.transferFee=money(x.transferFee);
      x.signingBonus=Math.min(x.salary,money(x.signingBonus));
    }
    for(const x of g.freeAgentOffers??[]){
      x.salary=convert(x.salary,id);
      if(x.counterSalary)x.counterSalary=convert(x.counterSalary,id);
    }
    for(const file of Object.values(g.internationalReports??{}))
      file.spent=Math.max(reportPrice(g,file.service),money(file.spent));
    for(const request of g.playerRequests?.requests??[]){
      const ctx=request.context;
      if(ctx.askingAav)ctx.askingAav=convert(ctx.askingAav,id);
    }
    for(const x of g.playerRequests?.promises??[])
      if(x.kind==="contract"&&x.target>0)x.target=convert(x.target,id);
    for(const x of g.contractHistory??[]){
      const price=x.playerId&&migrated.get(x.playerId);
      if(price&&x.year===g.year)x.salary=price;
    }
  }
  g.worldPayRevision=1;
}
