import {prepareBench} from "./benchWorld";
import {europeanSenior} from "./europeMinutes";
import {shortOfTarget} from "./playerOutlook";
import {eligibleLineup} from "./registration";
import type {Game,Player,Team} from "./types";
import {clamp} from "./random";
import {goalieRecord} from "./playingStyle";

// For two comparable keepers the real workload is an opening-season prior.
// It fades once this club has evidence. Never overrule a manual assignment.
export function workloadPrior(p:Player,year:number) {
  if (year !== 2026 || p.stats.gp >= 15) return 0;
  const line = goalieRecord(p);
  if (!line || line[3] < 5) return 0;
  const minutesPerAppearance = line[6]/line[3];
  const experience = Math.min(line[6]/1500,1);
  return clamp((minutesPerAppearance-45)/20,0,.8) * experience * (1-p.stats.gp/15);
}

export type NetBooking={date:string;club:string;opponent:string;starter:string};
export type GoalieUse={date:string;minutes:number;shots:number;start:boolean};

type Fixture={date:string;home:string;away:string;kind:string};
function opponentOf(g:Game,f:Fixture){
  return f.home===g.user?f.away:f.home;
}

export function scheduleStarter(g:Game,f:Fixture,id:string){
  const goalie=g.teams.find(t=>t.id===g.user)?.players.find(p=>p.id===id);
  if((id && (!goalie || goalie.pos!=="G" || goalie.injury)) || f.kind==="preseason" ||
    (f.home!==g.user && f.away!==g.user) || !g.calendar?.date || f.date<g.calendar.date)
    throw Error("Unavailable start");
  const list=(g.netBookings??[]).filter(b=>b.club===g.user && b.date>=g.calendar!.date && b.date!==f.date);
  if(id)list.push({date:f.date,opponent:opponentOf(g,f),starter:id,club:g.user});
  g.netBookings=list.sort((a,b)=>a.date.localeCompare(b.date));
}

export function scheduledStarter(g:Game,t:Team,f:Fixture){
  if(f.kind==="preseason"||t.id!==g.user)return;
  const booking=g.netBookings?.find(b=>b.club===g.user && b.date===f.date && b.opponent===opponentOf(g,f));
  if(!booking)return;
  return t.players.find(p=>p.pos==="G" && p.id===booking.starter && !p.injury);
}

const days=(when:string,then:string)=>(Date.parse(when)-Date.parse(then))/86400000;
/** Minutes, relief duty and high shot counts matter more than appearances.
 * The rolling window expires without changing ratings or career growth. */
export function goalieWork(p:Player,when:string){
  let load=0,starts=0,minutes=0,shots=0,fortnight=0;
  for(const sample of p.goalieUse??[]){
    const age=days(when,sample.date);
    if(age>=1 && age<=14)fortnight+=Math.min(1.5,sample.minutes/60);
    if(!(age>=1&&age<=6))continue;
    const weight=[0,1,.46,.24,.14,.08,.04][age];
    minutes+=sample.minutes;shots+=sample.shots;
    starts+=Number(sample.start);
    load+=weight*(.67*Math.min(1.5,sample.minutes/60)+.33*Math.min(1.8,sample.shots/32));
  }
  // Three full starts in six days tax the legs even with a day off
  // between each. Relief stints and early pulls cost much less.
  const sustained=.26*Math.min(1,Math.max(0,(minutes-139)/43))+
    .12*Math.min(1,Math.max(0,(shots-90)/25));
  return {starts,minutes:Math.round(minutes),shots,load,fortnight,
    strain:Math.max(0,Math.min(1,Math.max(0,(load-.63)/.94)+sustained))};
}

// The goalie on the depth chart retains priority. A booking takes precedence
// over automatic rest and is valid for this fixture alone.
type Work=ReturnType<typeof goalieWork>;
export function goalieReadinessLoad(p:Player,work:Work){
  return clamp(work.strain+(1-work.strain)*p.fatigue/100,0,1);
}

// Match fatigue is measured against the actual minutes and shots of each
// keeper. A replacement doesn't inherit the previous goalie's workload.
export function gameGoalieLoad(prior:number,minutes:number,shots:number){
  const effort=Math.max(0,minutes-45)*.006+Math.max(0,shots-24)*.014;
  return clamp(prior+(1-prior)*effort,0,1);
}

export function finishGoalieShift(p:Player,minutes:number,shots:number){
  if(minutes<=0)return;
  p.fatigue=clamp(p.fatigue+minutes*.10+shots*.13,0,100);
}

function startValue(p:Player,primary:Player,best:number,work:Work,playoffs:boolean,restedBackup:boolean){
  const quality=12*Math.tanh((p.ovr-best)/12);
  const recent=work.load*3.1+goalieReadinessLoad(p,work)*11;
  const repeated=Math.max(0,work.fortnight-2.8)*1.45;
  // In leagues with a game every three to four days, the short window
  // alone would never rest a starter. Use the longer sample on those slates.
  const busy=work.minutes>=153 || work.load>=.9 || (work.fortnight>=3.7 && restedBackup);
  return quality+(p===primary?(playoffs?4:1.55):0)-recent-
    (playoffs?.24:1)*(repeated+(busy?9:0));
}

function projectedLoads(healthy:Player[],fixtures:Fixture[],plan:Player[]){
  const date=fixtures[plan.length].date;
  const loads=new Map(healthy.map(p=>{
    const prior=plan.flatMap((id,n)=>id===p?[fixtures[n].date]:[]);
    return [p,projectedWork(p,date,prior)] as const;
  }));
  const idle=healthy.slice(0,2).some(p=>loads.get(p)!.fortnight<.25);
  return {loads,idle};
}

export function rotationPlan(g:Game,team:Team,fixtures:Fixture[]){
  const healthy=team.players.filter(p=>p.pos==="G" && !p.injury).sort((a,b)=>b.ovr-a.ovr);
  if(!healthy.length)return [];
  const primary=healthy.find(p=>p.id===team.goalie)??healthy[0];
  const plan:Player[]=[];
  for(const f of fixtures){
    const fixed=scheduledStarter(g,team,f);
    if(fixed){plan.push(fixed);continue}
    const {loads,idle}=projectedLoads(healthy,fixtures,plan);
    let pick=primary, best=-Infinity;
    for(const p of healthy){
      const work=loads.get(p)!;
      const v=p.outlook;
      // A rested backup can ask for a start, never override a booked game,
      // ignore recovery or displace a clearly superior playoff starter.
      const opportunity=team.id!==g.user && f.kind==="regular" && !plan.includes(p) &&
        v?.year===g.year && v.club===team.id && v.strain>=4 && shortOfTarget(v,true) &&
        work.load<.25 && work.fortnight<1 && p.ovr>=healthy[0].ovr-7;
      // One selected start in a light stretch, never a guaranteed youth
      // start in a playoff series or in place of a manager's booking.
      const audition=team.id!==g.user && f.kind==="regular" && europeanSenior(team) &&
        p!==primary && p.age<=22 && p.ovr>=healthy[0].ovr-5 && p.fatigue<26 &&
        work.starts===0 && work.fortnight<.25 && !plan.includes(p) &&
        (loads.get(primary)?.fortnight??0)>=2;
      const value=startValue(p,primary,healthy[0].ovr,work,f.kind==="playoffs",idle)
        +(audition?4.75:0)
        +(team.id!==g.user && f.kind==="regular" && !work.load && p.ovr>=healthy[0].ovr-2 ? workloadPrior(p,g.year) : 0)
        +(opportunity?Math.min(7,2+v.strain*.5):0);
      if(value>best){pick=p;best=value}
    }
    plan.push(pick);
  }
  return plan;
}

export function withRotation(g:Game,t:Team,f:Fixture){
  if(f.kind==="preseason")return t;
  const [starter]=rotationPlan(g,t,[f]);
  const load:Record<string,number>={};
  for(const p of t.players)if(p.pos==="G"){
    const strain=goalieReadinessLoad(p,goalieWork(p,f.date));
    if(strain>0)load[p.id]=strain;
  }
  const rotated=starter?.id===t.goalie && !Object.keys(load).length?t:{...t,goalie:starter?.id??t.goalie,creaseLoad:load};
  return eligibleLineup(prepareBench(g,rotated,f),g.year);
}

export function logGoalieUse(p:Player,sample:GoalieUse){
  p.goalieUse=[sample,...(p.goalieUse??[]).filter(s=>s.date!==sample.date && days(sample.date,s.date)<=14)].slice(0,15);
}

export function projectedWork(p:Player,when:string,earlierStarts:string[]){
  const estimates=earlierStarts.map(date=>({date,minutes:60,shots:32,start:true}));
  return goalieWork({...p,goalieUse:[...(p.goalieUse??[]),...estimates]},when);
}

/** Evaluate complete five-game slates rather than always putting the
 * best goalie in tonight. Confirmed starts are constraints, not preferences.
 * The only data used for future dates are the schedule and today's roster. */
export function suggestRotation(g:Game,fixtures:Fixture[]){
  const team=g.teams.find(t=>t.id===g.user)!;
  const healthy=team.players.filter(p=>p.pos==="G"&&!p.injury).sort((a,b)=>b.ovr-a.ovr);
  if(!healthy.length || !fixtures.length || fixtures.length>5)return;
  const trial=g.roleTrials?.find(t=>t.role==="start" && t.club===g.user && t.status==="active" && t.year===g.year);
  const primary=healthy.find(p=>p.id===team.goalie)??healthy[0];
  const options=healthy.filter((p,i)=>i<2 || p===primary || p.id===trial?.playerId);
  const slots=fixtures.map(f=>{
    const fixed=scheduledStarter(g,team,f);
    const opp=g.teams.find(t=>t.id===opponentOf(g,f));
    const top=(opp?.players??[]).filter(p=>p.pos!=="G" && !p.injury)
      .sort((a,b)=>b.ovr-a.ovr).slice(0,6);
    const rating=top.length?top.reduce((n,p)=>n+p.ovr,0)/top.length:80;
    return {f,choices:fixed?[fixed]:options,weight:Math.max(.7,Math.min(1.3,1+(rating-82)*.025))};
  });
  const window=trial?Math.min(fixtures.length,3-trial.games):0;
  const needed=trial?Math.min(window,Math.max(0,2-trial.used)):0;
  let best=-Infinity,plan:Player[]=[],missing=0;
  const path:Player[]=[];
  function search(cost:number,starts:number){
    const i=path.length;
    if(i===slots.length){
      const unmet=Math.max(0,needed-starts);
      const score=cost-500*unmet;
      if(score>best){best=score;plan=path.slice();missing=unmet}
      return;
    }
    const {choices,f,weight}=slots[i];
    const {loads,idle}=projectedLoads(healthy,fixtures,path);
    for(const p of choices){
      const value=startValue(p,primary,healthy[0].ovr,loads.get(p)!,f.kind==="playoffs",idle)*weight;
      path.push(p);
      search(cost+value,starts+Number(i<window && p.id===trial?.playerId));
      path.pop();
    }
  }
  search(0,0);
  return {plan,missing};
}
