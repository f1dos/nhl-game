import {tx} from "./text";
import {shortOfTarget} from "./playerOutlook";
import {youthRotation} from "./europeMinutes";
import type {Game,Player,Team,Tactics,Result,FranchiseStrategy} from "./types";
import {ICE_TIME_PRESETS} from "./iceTime";
import {staffPayroll,staffBudget} from "./staff";
import {clubGames,leagues} from "./worldRules";
import {stableHash} from "./potential";
import {clamp} from "./random";

export type Style="press"|"trap"|"cycle"|"rush";
export type Adjustment="protect"|"attack"|"rest"|"rematch"|"base";
type Sample={date:string;opponent:string;won:boolean;gf:number;ga:number;shots:number;against:number;xg:number;xga:number};
export interface BenchSeason {
  year:number;
  target:FranchiseStrategy;
  recent:Sample[];
  nextReview:number;
  pressure:number;
  warningAt?:number;
  changedAt?:number;
  lastSwitch?:number;
}
export interface BenchNews {
  year:number;date:string;team:string;out:string;hire:string;
  wins:number;games:number;style:Style;afterWins:number;afterGames:number;
}
export type MatchDate={home:string;away:string;kind:string;date:string};
const hc=(t:Team)=>t.staff?.["head-coach"];
const styles:Style[]=["trap","cycle","rush","press"];
const identity:Record<string,Style>={
  "Structured system":"trap","Up-tempo style":"press","Player developer":"cycle","Motivator":"rush",
};
export function coachStyle(t:Team):Style {
  const boss=hc(t);
  return identity[boss?.trait?.en??""]??styles[stableHash(boss?.id??t.id)%4];
}
const pct=(t:Team)=>t.record.pts/(Math.max(1,t.record.gp)*(t.competition?leagues[t.competition].points:2));
const active=(g:Game,t:Team)=>t.bench?.year===g.year?t.bench:undefined;

function threat(t:Team){
  let best:Player|undefined, value=0;
  const dressed=new Set(t.lines.flat());
  for(const p of t.players){
    if(p.injury || !dressed.has(p.id) || p.stats.gp<5)continue;
    const score=(p.stats.g*2+p.stats.a+p.stats.sog*.22)/(p.stats.gp+3);
    if(score>value){best=p;value=score}
  }
  return value>=1.48?best:undefined;
}
const totals=(rows:Sample[])=>rows.reduce((s,r)=>{
  s.gf+=r.gf;s.ga+=r.ga;s.shots+=r.shots;s.against+=r.against;
  s.xg+=r.xg;s.xga+=r.xga;s.wins+=Number(r.won);
  return s;
},{gf:0,ga:0,shots:0,against:0,xg:0,xga:0,wins:0});

const defaults:Record<Style,[Tactics["forecheck"],number,number,number,number,number]>={
  press:["2-1-2",67,62,54,49,56],trap:["1-3-1",39,49,45,46,36],
  cycle:["1-2-2",48,57,44,60,44],rush:["1-2-2",63,43,51,55,61],
};
// This preview is also the actual game sheet for quick and live games. Never
// change either club's saved tactics while previewing or starting a game.
export function opponentPlan(g:Game,t:Team,rival:Team,f:MatchDate){
  const style=coachStyle(t);
  const recent=active(g,t)?.recent??[], last=recent.at(-1),run=recent.slice(-5);
  const sample=totals(run), meetings=recent.filter(s=>s.opponent===rival.id).slice(-2);
  const days=last?(Date.parse(f.date)-Date.parse(last.date))/86400000:10;
  const core=new Set([...t.lines.slice(0,2).flat(),...t.defense.slice(0,2).flat()]);
  const tired=t.players.filter(p=>core.has(p.id)&&!p.injury&&p.fatigue>=58).length;
  const exhausted=(days>0&&days<=1) || (days<=3&&tired>=6);
  const lostRematch=meetings.length>0&&meetings.every(r=>!r.won)&&
    (f.kind==="playoffs"||meetings.length===2);
  const [fc,pace,physical,shooting,width,risk]=defaults[style];
  const forecheckHeavy=rival.tactics.forecheck==="2-1-2";
  const speedThreat=rival.tactics.transition?.counter==="vertical" || rival.tactics.pace>=64 || rival.tactics.transition?.breakout==="stretch";
  const leaking=run.length>=4 && (sample.xga>=run.length*3.35||sample.against>=run.length*34) && sample.wins<=2;
  const dry=run.length>=4 && sample.gf<run.length*2.35 && sample.wins<=2;
  const reason:Adjustment=exhausted?"rest":lostRematch?"rematch":leaking?"protect":dry?"attack":"base";
  const tighten=reason==="protect"||reason==="rematch"&&totals(meetings).ga>=meetings.length*4;
  const push=reason==="attack"||reason==="rematch"&&!tighten;
  const short=reason==="rest";
  const direct=style==="rush"||push;
  const gamble=(t.aiProfile?.risk??50)-50;
  const mark=(hc(t)?.rating??60)>=65?threat(rival):undefined;
  const preset=short?"roll":push||f.kind==="playoffs"?"top":style==="cycle"?"roll":"balanced";
  const plan=ICE_TIME_PRESETS[preset];
  const tactics:Tactics={
    ...t.tactics,
    forecheck:short?"1-2-2":tighten?"1-3-1":push?"2-1-2":fc,
    pace:clamp(pace+(push?10:short?-10:tighten?-9:0),32,78),
    physical:physical+(short?-10:forecheckHeavy?4:0),
    shooting:shooting+(push?10:style==="cycle"?-3:0),
    width:width+(rival.tactics.forecheck==="1-3-1"?9:0),
    passingRisk:risk+Math.round(gamble*.15)+(short||tighten?-9:push?6:0),
    shiftSeconds:short?34:push?42:style==="press"?36:40,
    iceTime:{preset,forwards:[...plan.forwards],defense:[...plan.defense]},
    emptyNetSeconds:gamble>16?210:gamble< -10?90:150,
    markPlayer:mark?.id,
    transition:{
      backcheck:short||tighten||speedThreat?"middleLock":style==="press"||push?"hunt":"track",
      counter:short||forecheckHeavy?"support":rival.tactics.transition?.backcheck==="middleLock"?"switch":
        direct?"vertical":style==="cycle"?"switch":"support",
      join:short||tighten||speedThreat?"stay":push||style==="rush" && gamble>0?"fourth":"read",
      breakout:forecheckHeavy||short||tighten?"close":direct?"stretch":"read",
      entry:rival.tactics.forecheck==="1-3-1"?"soft":style==="press"?"chip":direct?"carry":"read",
      regroup:direct&&!short?"quickUp":"hinge",
      rush:direct?"middle":"delay", finish:push?"early":"read",
      gap:speedThreat||tighten||short?"retreat":style==="press"?"step":"read",
    },
    benchOpening:{points:tighten||short||speedThreat?"hold":push?"pinch":style==="cycle"?"exchange":"auto"},
  };
  return {style,reason,tactics,mark};
}

export function prepareBench(g:Game,t:Team,f:MatchDate){
  if(t.id===g.user||f.kind==="preseason")return t;
  const other=g.teams.find(x=>x.id===(t.id===f.home?f.away:f.home));
  if(!other)return t;
  const sheet={...t};
  balanceTriples(sheet);
  if(f.kind==="regular")offerTrial(sheet,g.year);
  const plan=opponentPlan(g,sheet,other,f);
  sheet.tactics=plan.tactics;
  if(f.kind==="regular")youthRotation(g,sheet,plan.reason==="rest",plan.style==="cycle");
  return sheet;
}

// The coach can give ONE underused skater a trial with the next unit.
// This is a game sheet, not a change to the saved lines or special teams.
export function offerTrial(sheet:Team,year:number){
  const pool=sheet.players.filter(p=>{
    const v=p.outlook;
    return !p.injury && !p.loan && p.pos!=="G" && !p.roleCommitment &&
      v?.year===year && v.club===sheet.id && v.target>0 && v.strain>=4 &&
      shortOfTarget(v,false) && p.fatigue<58;
  }).sort((a,b)=>b.outlook!.strain-a.outlook!.strain||b.ovr-a.ovr);
  if(!pool.length)return;
  const byId=new Map(sheet.players.map(p=>[p.id,p]));
  for(const p of pool){
    const key=p.pos==="D"?"defense":"lines";
    const units=sheet[key], from=units.findIndex(row=>row.includes(p.id));
    if(from<=0)continue;
    const slot=units[from-1].findIndex(id=>{
      const q=byId.get(id);
      if(!q||q.injury||q.roleCommitment||q.pos!==p.pos||q.id===sheet.captainId||
          (q.outlook?.strain??0)>=3||q.tradeRequest)return false;
      const gap=p.ovr-q.ovr+.05*(q.fatigue-p.fatigue);
      return gap>=(coachStyle(sheet)==="cycle"?-3:-1.5);
    });
    if(slot<0)continue;
    const lines=units.map(row=>[...row]);
    lines[from][units[from].indexOf(p.id)]=lines[from-1][slot];
    lines[from-1][slot]=p.id;
    sheet[key]=lines;
    return p.id;
  }
}

function promote(t:Team,b:BenchSeason){
  const gp=t.record.gp;
  if(gp<9||gp-(b.lastSwitch??0)<8)return;
  // A productive third-line winger can earn a top-six trial. Keep centres,
  // sides and all special-teams assignments intact.
  let best:{from:number;i:number;j:number;diff:number}|undefined;
  const byId=new Map(t.players.map(p=>[p.id,p]));
  const grade=(p:Player)=>p.ovr+clamp(((p.stats.ratingSum??0)/Math.max(1,p.stats.rated??0)-6.5)*5,-4,4)+
    clamp((p.stats.g+p.stats.a)*60/Math.max(1,p.stats.toi),0,4);
  const ready=(p?:Player):p is Player=>!!p&&!p.injury&&p.stats.gp>=6&&(p.stats.rated??0)>=5&&p.stats.toi>=50;
  for(let i=2;i<t.lines.length;i++)for(let j=0;j<t.lines[i].length;j++){
    const p=byId.get(t.lines[i][j]);if(!ready(p)||p.fatigue>34)continue;
    const to=t.lines[1]?.findIndex(id=>byId.get(id)?.pos===p.pos);
    if(!(to>=0))continue;
    const q=byId.get(t.lines[1][to]);
    if(!ready(q)||p.ovr+5<q.ovr||q.roleCommitment?.role==="top-six"||q.roleCommitment?.role==="star")continue;
    const diff=grade(p)-grade(q);
    if(diff>2.8&&(!best||diff>best.diff))best={from:i,i:j,j:to,diff};
  }
  if(best){
    const lower=t.lines[best.from],upper=t.lines[1];
    [lower[best.i],upper[best.j]]=[upper[best.j],lower[best.i]];
    b.lastSwitch=gp;
  }
}

// Preserve healthy combinations where possible, moving spare centres to lines
// without one before selecting wings. This never edits the GM's own lineup.
export function balanceTriples(t:Team){
  const pool=t.players.filter(p=>!p.injury&&p.pos!=="D"&&p.pos!=="G");
  if(pool.length<12 || t.lines.length!==4)return;
  const order=new Map(t.lines.flat().map((id,i)=>[id,i]));
  pool.sort((a,b)=>(order.get(a.id)??100)-(order.get(b.id)??100)||b.ovr-a.ovr);
  const centers=pool.filter(x=>x.pos==="C").slice(0,4);
  const spare=pool.filter(x=>!centers.includes(x));
  const take=(side:Player["pos"])=>{
    const i=spare.findIndex(p=>p.pos===side);
    // Avoid burying a top-line forward purely to enforce handedness.
    return spare.splice(i>=0&&i<3?i:0,1)[0].id;
  };
  t.lines=t.lines.map((_,i)=>[take("LW"),centers[i]?.id??take("C"),take("RW")]);
}

const targetPct:Record<FranchiseStrategy,number>={
  "stanley-cup":.63,"playoff-breakthrough":.56,"wild-card-hunt":.51,"draft-lottery":.42
};

export function benchResult(g:Game,t:Team,r:Result,date:string,po=false){
  const head=hc(t);
  if(head&&!po){
    const target=targetPct[t.bench?.target??t.aiProfile?.strategy??"wild-card-hunt"];
    const rec=head.record=(!head.record||head.record.year!==g.year||head.record.club!==t.id)
      ?{year:g.year,club:t.id,target,gp:0,wins:0,gf:0,ga:0,last:""}:head.record;
    if(rec.last!==date){
      const side=r.home===t.id?0:1;
      rec.gp++;rec.gf+=r.goals[side];rec.ga+=r.goals[1-side];
      rec.wins+=Number(r.goals[side]>r.goals[1-side]);rec.last=date;
    }
  }
  if(t.id===g.user)return;
  const b:BenchSeason=t.bench=active(g,t)??{
    year:g.year,target:t.aiProfile?.strategy??"wild-card-hunt",recent:[],nextReview:0,pressure:0
  };
  const i=r.home===t.id?0:1,opponent=i===0?r.away:r.home;
  if(b.recent.at(-1)?.date===date&&b.recent.at(-1)?.opponent===opponent)return;
  b.recent.push({date,opponent,won:r.goals[i]>r.goals[1-i],gf:r.goals[i],ga:r.goals[1-i],
    shots:r.shots[i],against:r.shots[1-i],xg:r.xg[i],xga:r.xg[1-i]});
  b.recent=b.recent.slice(-10);
  if(po)return;
  const gp=t.record.gp;
  if(b.changedAt!==undefined){
    const hire=g.benchNews?.find(n=>n.year===g.year&&n.team===t.id);
    if(hire){hire.afterGames++;hire.afterWins+=Number(r.goals[i]>r.goals[1-i])}
  }
  if(gp%4===0)promote(t,b);
  const games=t.competition?clubGames(t.competition,t):(g.schedule.at(-1)?.round??81)+1;
  if(gp<b.nextReview || gp<Math.max(9,Math.ceil(games*.2)) || gp>=games-4 || b.changedAt!==undefined)return;
  b.nextReview=gp+Math.max(3,Math.round(games/17));
  const run=totals(b.recent);
  const deficit=targetPct[b.target]-pct(t);
  const cover=t.players.filter(p=>p.injury>=4&&p.ovr>=(t.strengthRating??75)).length;
  // Look beyond a run of bad bounces. Missing starters and good shot quality
  // buy the coach more time, particularly with a patient owner.
  const patience=t.aiProfile?.patience??50;
  const alarming=deficit>.088 && run.wins<=Math.floor(b.recent.length*.4);
  const change=alarming?Math.round(7+Math.min(.23,deficit)*56+clamp((run.xga-run.xg)*.7,-8,8)+
    (4-run.wins)*3-(patience-50)*.22-Math.min(3,cover)*6):run.wins>=6?-39:-24;
  b.pressure=clamp(b.pressure+change,0,100);
  if(b.pressure<40)delete b.warningAt;
  if(b.pressure>=55&&b.warningAt===undefined){b.warningAt=gp;return}
  if(!alarming||b.pressure<87||!b.warningAt||gp-b.warningAt<3||!g.staffMarket)return;
  const old=hc(t);
  if(!old||!t.staff)return;
  const prior=(g.benchNews??[]).filter(n=>n.year===g.year);
  if(prior.some(n=>n.date===date))return;
  const payroll=staffPayroll(t)-old.salary;
  const defensive=run.ga>run.gf&&run.xga>run.xg;
  const options=g.staffMarket.filter(m=>m.role==="head-coach"&&m.rating>=Math.max(54,old.rating-17)&&
    payroll+m.salary<=staffBudget(g)+1e-8 && m.id!==old.id && m.priorClub!==t.id &&
    !g.teams.some(c=>hc(c)?.id===m.id)&&!prior.some(n=>n.out===m.name&&n.date===date));
  const score=(m:typeof old)=>m.rating+(m.trait.en!==old.trait.en?6:0)+
    (identity[m.trait.en]===(defensive?"trap":"press")?5:0);
  const hire=options.sort((a,b)=>score(b)-score(a))[0];
  if(!hire)return;
  t.staff["head-coach"]={...hire,availableSince:undefined,years:Math.max(2,hire.years)};
  g.staffMarket=g.staffMarket.filter(m=>m.id!==hire.id&&m.id!==old.id);
  g.staffMarket.push({...old,priorClub:t.id,availableSince:g.year,years:1});
  b.changedAt=gp;b.pressure=0;delete b.warningAt;
  const news={year:g.year,date,team:t.id,out:old.name,hire:hire.name,wins:run.wins,games:b.recent.length,
    style:coachStyle(t),afterWins:0,afterGames:0};
  g.benchNews=[news,...g.benchNews??[]].slice(0,48);
  return news;
}

/** Saved history feeds arithmetic and the league news screen after a reload. */
export function validateBenches(g:Game){
  const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  const validDate=(d:string)=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));
  const fail=()=>{throw Error(tx(g,"Неверная история тренеров","Invalid coaching history"))};
  for(const t of g.teams){
    const b=t.bench;
    if(b===undefined)continue;
    if(!b||!count(b.year)||!Object.prototype.hasOwnProperty.call(targetPct,b.target)||!Array.isArray(b.recent)||b.recent.length>10||
      !count(b.nextReview)||!count(b.pressure)||b.pressure>100||
      [b.warningAt,b.changedAt,b.lastSwitch].some(n=>n!==undefined&&!count(n)))fail();
    for(const s of b.recent){
      if(!s||!validDate(s.date)||typeof s.opponent!=="string"||typeof s.won!=="boolean"||
        ![s.gf,s.ga,s.shots,s.against].every(count)||![s.xg,s.xga].every(n=>Number.isFinite(n)&&n>=0))fail();
    }
  }
  if(g.benchNews===undefined)return;
  if(!Array.isArray(g.benchNews)||g.benchNews.length>48)fail();
  for(const n of g.benchNews){
    if(!n||!validDate(n.date)||!styles.includes(n.style)||![n.hire,n.out,n.team].every(x=>typeof x==="string")||
      ![n.year,n.games,n.wins,n.afterWins,n.afterGames].every(count)||n.wins>n.games||n.afterWins>n.afterGames)fail();
  }
}
