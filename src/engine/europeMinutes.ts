import {northCareer,developmentAge} from "./expandedRules";
import {stableHash} from "./potential";
import {annualKhlPay,eligibleKhlPay,khlFloor,regulatedKhl} from "./khlFinance";
import {ensureSpecialTeams} from "./tactics";
import type {Game,Player,Team} from "./types";

// Use competitive minutes, not roster entries. A night in the stands must
// count towards the opportunity to play again, not a bad performance.
export function recentSkater(p:Player,t:Team,year:number){
  const outlook=p.outlook;
  const games=outlook?.club===t.id&&outlook.year===year?outlook.usage:[];
  const rated=p.stats.rated??0;
  const avg=rated?(p.stats.ratingSum??0)/rated:6.5;
  const form=Math.min(1,rated/6)*Math.max(-1.75,Math.min(1.75,(avg-6.5)*2.8));
  const missed=games.slice(-5).filter(m=>!m).length;
  const minutes=games.reduce((n,m)=>n+m,0)/10;
  return {games:games.length,missed,minutes,form};
}

export function europeanSenior(t:Team){
  return !!t.competition&&!northCareer(t.competition)&&!developmentAge(t.competition);
}

// The same sheet is passed to the live engine and to the quick simulator.
// Only change the visiting coach's copy. Protected players and the two
// scoring lines are never scratched to supply development minutes.
export function youthRotation(g:Game,t:Team,rest:boolean,developer:boolean){
  if(t.id===g.user||!europeanSenior(t))return;
  const dressed=new Set([...t.lines.flat(),...t.defense.flat()]);
  const byId=new Map(t.players.map(p=>[p.id,p]));
  const development=t.aiProfile?.strategy==="draft-lottery"||developer;
  const protectedRole=(p:Player)=>p.roleCommitment||p.tradeRequest||t.captainId===p.id||
    t.alternateCaptainIds?.includes(p.id)||p.loan;
  // In the KHL an unused contracted skater does not help the spending
  // floor. Give a comparable depth player an actual run of games before
  // deciding that another signing is necessary. Never take a junior's spot.
  const book=regulatedKhl(g)&&t.khlSeason?.year===g.year?t.khlSeason:undefined;
  let depthTrial=!!book&&book.samples>=4&&book.samples<=32&&eligibleKhlPay(t)<khlFloor(g.year)*1.03;
  const appearances=(p:Player)=>book?.players["p:"+p.id]?.games??0;
  let changed=false;
  for(const key of ["lines","defense"] as const){
    const units=t[key];
    const last=units.length-1;
    if(last<2)continue;
    const spare=t.players.filter(p=>p.age<=22&&p.age>=16&&p.pos!=="G"&&!p.injury&&p.fatigue<57&&
      (key==="defense")===(p.pos==="D")&&!dressed.has(p.id));
    let best:{id:string;slot:number;score:number}|undefined;
    for(const junior of spare){
      const recent=recentSkater(junior,t,g.year);
      const tryout=recent.missed>=2||rest||junior.loan||
        (!recent.games&&stableHash(junior.id+"/"+g.year+"/"+t.record.gp)%4===0);
      if(!tryout)continue;
      const experience=recent.form+Math.min(1.4,Math.max(0,junior.potential-junior.ovr)*.18);
      for(const [slot,id] of units[last].entries()){
        const vet=byId.get(id);
        if(!vet||vet.injury||vet.age<=22||protectedRole(vet)||vet.ovr-junior.ovr>6)continue;
        if((vet.pos==="C")!==(junior.pos==="C"))continue;
        const v=recentSkater(vet,t,g.year);
        if(v.missed>=2&&!rest)continue;
        const freshness=(vet.fatigue-junior.fatigue)*.055;
        const score=junior.ovr-vet.ovr+experience-v.form+freshness+Math.min(2,recent.missed*.62)
          +Number(development)+Number(rest)+Number(!!junior.loan)-Number(junior.pos!==vet.pos);
        if(score>=0&&(!best||best.score<score))best={id:junior.id,slot,score};
      }
    }
    if(!best&&depthTrial){
      for(const depth of t.players){
        if(depth.pos==="G"||depth.age<=22||depth.injury||depth.fatigue>=55||dressed.has(depth.id)||
          (key==="defense")!==(depth.pos==="D")||appearances(depth)>=3||annualKhlPay(depth)<.06)continue;
        for(const [slot,id] of units[last].entries()){
          const regular=byId.get(id);
          if(!regular||regular.age<=22||protectedRole(regular)||regular.injury||appearances(regular)<3||
             regular.pos!==depth.pos||regular.ovr-depth.ovr>4||recentSkater(regular,t,g.year).missed>=2)continue;
          const score=depth.ovr-regular.ovr+appearances(depth)+
            .05*(regular.fatigue-depth.fatigue)+Math.min(1,annualKhlPay(depth));
          if(!best||best.score<score)best={id:depth.id,slot,score};
        }
      }
      if(best)depthTrial=false;
    }
    if(!best)continue;
    const next=units.map(row=>[...row]);
    dressed.delete(next[last][best.slot]);dressed.add(best.id);
    next[last][best.slot]=best.id;t[key]=next;changed=true;
  }
  // The press-box veteran must not reappear on a special team.
  if(changed){
    t.matchSelection=true;
    if(t.specialTeams&&Object.values(t.specialTeams).some(u=>u.players.some(id=>!dressed.has(id)))){
      const eligible={...t,players:t.players.filter(p=>p.pos==="G"||dressed.has(p.id)),specialTeams:undefined};
      t.specialTeams=ensureSpecialTeams(eligible);
    }
  }
  // A rookie who wins a role earns a little more even-strength time. Keep
  // all four lines in rotation and leave tactical shortening intact.
  const plan=t.tactics.iceTime;
  if(!plan||plan.preset==="top"||plan.preset==="short")return;
  const row=t.lines[3]??[];
  const earn=row.some(id=>{
    const p=byId.get(id);
    if(!p||p.age>22||p.fatigue>=55)return false;
    const sample=recentSkater(p,t,g.year);
    return sample.games>=3&&sample.form>=.25&&sample.minutes<sample.games*12;
  });
  if(earn&&plan.forwards[3]<21){
    const add=Math.min(3,21-plan.forwards[3]);
    const forwards=[...plan.forwards];
    forwards[0]-=add;forwards[3]+=add;
    t.tactics={...t.tactics,iceTime:{...plan,preset:"custom",forwards}};
  }
}
