import type { Game, Team, Result } from "./types";
import { leagues } from "./worldRules";
import { penaltyLog } from "./discipline";

type Split = { pts: number; rw: number; w: number; gf?:number; ga?:number; gp?:number;
  meetings?: [side:number,points:number,goalsFor:number,goalsAgainst:number][];
};
type TableResult = Pick<Result,"home"|"away"|"goals"|"ot"> & Partial<Pick<Result,"events">>;
const newSplits = new Set(["ELH","MAXA","DEL2","POL2","NL","SL"]);
export interface SeasonSplits {
  opponents: Record<string, Split>;
  away: Split;
  pim: number;
}
const empty = (): Split => ({ pts: 0, rw: 0, w: 0 });
export function addSplits(
  t: Team,
  res: TableResult,
  side: number,
  points: number,
  win: boolean,
) {
  if (!t.competition || !(newSplits.has(t.competition)||t.competition==="EIHL"||t.competition==="LAT2"||t.competition==="OHLV")) return;
  const data = (t.record.splits ??= { opponents: {}, away: empty(), pim: 0 });
  const versus = side === 0 ? res.away : res.home;
  const update = (s: Split) => {
    s.gp=(s.gp??0)+1;
    s.pts += points;
    s.rw += Number(win && !res.ot);
    s.w += Number(win);
    if(t.competition!=="EIHL"){
      s.gf=(s.gf??0)+res.goals[side];
      s.ga=(s.ga??0)+res.goals[1-side];
    }
  };
  const matchup=(data.opponents[versus] ??= empty());
  update(matchup);
  if(t.competition==="NL"||t.competition==="SL")
    (matchup.meetings??=[]).push([side,points,res.goals[side],res.goals[1-side]]);
  if (side === 1) update(data.away);
  if (newSplits.has(t.competition)) return;
  for (const event of penaltyLog(res.events ?? []))
    if (event.team === t.id)
      data.pim += event.infraction === "fighting" ? 5 : 2;
}

/** The live division and its promotion partner must award points the same way. */
export function recordLeagueGame(club:Team,res:TableResult,side:number,points:number){
  const gf=res.goals[side],ga=res.goals[1-side],won=gf>ga;
  const s=club.record;
  s.gp++;
  s.gf+=gf;
  s.ga+=ga;
  s.w+=Number(won);
  s.l+=Number(!won&&!res.ot);
  s.otl+=Number(!won&&res.ot);
  const earned=won?(res.ot?2:points):res.ot?1:0;
  s.pts+=earned;
  if(club.split)club.split.points+=earned;
  s.rw+=Number(won&&!res.ot);
  addSplits(club,res,side,earned,won);
  return won;
}

// Old saves still have the score of each played fixture. Never re-award points
// or overwrite the official standings from a season with an incomplete archive.
export function restoreSplits(g:Game){
  if(!g.competition || !newSplits.has(g.competition))return;
  const missing=g.teams.filter(t=>t.record.gp>0 &&
    Object.values(t.record.splits?.opponents??{}).reduce((n,x)=>n+(x.gp??0),0)!==t.record.gp);
  if(!missing.length)return;
  const byId=new Map(missing.map(t=>[t.id,{...t,record:{...t.record,splits:undefined}} as Team]));
  for(const f of g.schedule){
    const r=f.result;
    if(!r||!Array.isArray(r.goals)||r.goals.length!==2||!r.goals.every(Number.isInteger)||r.goals[0]===r.goals[1])continue;
    for(let i=0;i<2;i++){
      const t=byId.get(i===0?f.home:f.away);
      if(!t)continue;
      const won=r.goals[i]>r.goals[1-i];
      addSplits(t,{...r,home:f.home,away:f.away},i,won?(r.ot?2:leagues[g.competition].points):r.ot?1:0,won);
    }
  }
  for(const t of missing){
    const data=byId.get(t.id)!.record.splits;
    if(data&&Object.values(data.opponents).reduce((n,x)=>n+(x.gp??0),0)===t.record.gp)t.record.splits=data;
  }
}

const compare = (a: Split, b: Split) =>
  b.pts - a.pts || b.rw - a.rw || b.w - a.w;
const goals = (a: Team, b: Team) => b.record.gf - a.record.gf;
const diff = (a: Team, b: Team) => goals(a, b) - b.record.ga + a.record.ga;
const fallback = (a: Team, b: Team) => a.id.localeCompare(b.id);

// Czech federation, SDŘ arts. 416–417. Resolve a tied group together, so a
// circular set of wins cannot make playoff seeding depend on the input order.
function czechOrder(teams:Team[],league:"ELH"|"MAXA"){
  const overall=(a:Team,b:Team)=>diff(a,b)||goals(a,b);
  const table=teams.slice().sort((a,b)=>b.record.pts-a.record.pts||overall(a,b)||fallback(a,b));
  if(!teams.every(t=>t.record.gp===leagues[league].games))return table;
  const line=(t:Team,vs:Team)=>t.record.splits?.opponents[vs.id];
  const margin=(s:Split)=>(s.gf??0)-(s.ga??0);
  const rank=(a:Split,b:Split)=>b.pts-a.pts||margin(b)-margin(a)||(b.gf??0)-(a.gf??0);
  for(let i=0,j;i<table.length;i=j){
    j=i+1;
    while(j<table.length&&table[j].record.pts===table[i].record.pts)j++;
    if(j===i+1)continue;
    const pool=table.slice(i,j);
    const mini=new Map<Team,Split>();
    const counts=new Set<number>();
    for(const t of pool){
      const total=empty();
      for(const opp of pool){
        if(t===opp)continue;
        const row=line(t,opp);
        counts.add(row?.gp??0);
        if(!row)continue;
        total.pts+=row.pts;
        total.gf=(total.gf??0)+(row.gf??0);
        total.ga=(total.ga??0)+(row.ga??0);
      }
      mini.set(t,total);
    }
    const balanced=counts.size===1&&!counts.has(0);
    const outside=[...table.slice(0,i).reverse(),...table.slice(j)].filter(opp=>
      pool.every(t=>line(t,opp)?.gp&&line(t,opp)?.gp===line(pool[0],opp)?.gp));
    pool.sort((a,b)=>{
      const first=(balanced?rank(mini.get(a)!,mini.get(b)!):0)||overall(a,b);
      if(first)return first;
      for(const rival of outside){
        const d=rank(line(a,rival)!,line(b,rival)!);
        if(d)return d;
      }
      return fallback(a,b);
    });
    table.splice(i,pool.length,...pool);
  }
  return table;
}

// NL and SL section 6.2: retain the latest balanced home/away sample.
// In SL each pair plays five times, so one home game must be discarded.
function swissOrder(teams:Team[]){
  const table=teams.slice().sort((a,b)=>b.record.pts-a.record.pts||diff(a,b)||goals(a,b)||fallback(a,b));
  for(let i=0,j;i<table.length;i=j){
    j=i+1;
    while(j<table.length&&table[j].record.pts===table[i].record.pts)j++;
    if(j===i+1)continue;
    const pool=table.slice(i,j);
    const lines=pool.map(t=>pool.filter(o=>o!==t).flatMap(o=>{
      const meetings=t.record.splits?.opponents[o.id]?.meetings??[];
      return [meetings.filter(m=>m[0]===0),meetings.filter(m=>m[0]===1)];
    }));
    const count=Math.min(...lines.flat().map(row=>row.length));
    const mini=new Map(pool.map((t,k)=>{
      let points=0,gd=0,gf=0,away=0;
      if(count)for(const row of lines[k])for(const [side,p,f,a] of row.slice(-count)){
        points+=p;gd+=f-a;gf+=f;
        if(side===1)away+=f;
      }
      return [t,{points,gd,gf,away,awayAll:t.record.splits?.away.gf??0}];
    }));
    pool.sort((a,b)=>{
      const x=mini.get(a)!,y=mini.get(b)!;
      return y.points-x.points||diff(a,b)||goals(a,b)||y.gd-x.gd||y.gf-x.gf||
        y.awayAll-x.awayAll||y.away-x.away||fallback(a,b);
    });
    table.splice(i,pool.length,...pool);
  }
  return table;
}

export function orderTeams(teams: Team[]) {
  const league = teams[0]?.competition;
  if(league==="NL"||league==="SL")return swissOrder(teams);
  if(league==="ELH"||league==="MAXA")return czechOrder(teams,league);
  if((league==="ROU"||league==="HUN2") && teams.every(t=>t.split)){
    const cut=league==="HUN2"?6:4;
    return teams.slice().sort((a,b)=>Number(a.split!.seed>cut)-Number(b.split!.seed>cut) ||
      b.split!.points-a.split!.points || diff(a,b) || goals(a,b) || a.split!.seed-b.split!.seed);
  }
  if (
    league === "SHL" ||
    league === "HA" ||
    league === "DEL"
  )
    return teams
      .slice()
      .sort(
        (a, b) =>
          b.record.pts - a.record.pts ||
          diff(a, b) ||
          goals(a, b) ||
          fallback(a, b),
      );
  const baltic = league==="DEL2" || league==="POL2" || league==="OHLV" || league==="LAT2";
  if (league !== "EIHL" && !baltic)
    return teams
      .slice()
      .sort(
        (a, b) =>
          compare(a.record, b.record) ||
          diff(a, b) ||
          goals(a, b) ||
          fallback(a, b),
      );

  // One mini-table per tied group, never pairwise comparisons that could
  // create a cyclic ordering when three clubs beat each other.
  const table = teams
    .slice()
    .sort(
      (a, b) =>
        b.record.pts - a.record.pts ||
        (league==="DEL2"?diff(a,b)||goals(a,b):0) ||
        a.record.gp - b.record.gp ||
        compare(a.record, b.record),
    );
  for (let i = 0, j; i < table.length; i = j) {
    j = i + 1;
    while (
      j < table.length &&
      (league==="DEL2" ? table[i].record.pts===table[j].record.pts&&!diff(table[i],table[j])&&!goals(table[i],table[j]):
       baltic ? table[i].record.pts===table[j].record.pts :
        table[i].record.gp === table[j].record.gp && !compare(table[i].record, table[j].record))
    )
      j++;
    if (j === i + 1) continue;
    const pool = table.slice(i, j);
    const head = new Map<Team, Split>();
    const tracked = pool.every((t) => !!t.record.splits);
    for (const t of pool) {
      const combined = empty();
      for (const rival of pool) {
        const row = t.record.splits?.opponents[rival.id];
        if (row) {
          combined.pts += row.pts;
          combined.rw += row.rw;
          combined.w += row.w;
          if(baltic){
            combined.gf=(combined.gf??0)+(row.gf??0);
            combined.ga=(combined.ga??0)+(row.ga??0);
          }
        }
      }
      head.set(t, combined);
    }
    if(baltic)pool.sort((a,b)=>{
      const x=head.get(a)!,y=head.get(b)!;
      const goalDiff=(s:Split)=>(s.gf??0)-(s.ga??0);
      if(league==="DEL2")return (tracked?y.pts-x.pts || goalDiff(y)-goalDiff(x) || (y.gf??0)-(x.gf??0):0) || fallback(a,b);
      if(league==="POL2")return (tracked?y.pts-x.pts || goalDiff(y)-goalDiff(x):0) || diff(a,b) || goals(a,b) || b.record.rw-a.record.rw || fallback(a,b);
      return (tracked ? y.pts-x.pts || goalDiff(y)-goalDiff(x) || (y.gf??0)-(x.gf??0) : 0) ||
        b.record.w-a.record.w || diff(a,b) || goals(a,b) ||
        (tracked ? a.record.splits!.pim-b.record.splits!.pim : 0) || fallback(a,b);
    });
    else pool.sort(
      (a, b) =>
        (tracked ? compare(head.get(a)!, head.get(b)!) : 0) ||
        a.record.l - b.record.l ||
        (tracked ? compare(a.record.splits!.away, b.record.splits!.away) : 0) ||
        goals(a, b) ||
        diff(a, b) ||
        (tracked ? a.record.splits!.pim - b.record.splits!.pim : 0) ||
        fallback(a, b),
    );
    table.splice(i, pool.length, ...pool);
  }
  return table;
}
