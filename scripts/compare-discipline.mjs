// node --import tsx scripts/compare-discipline.mjs [count] [first] [standard|contrast|realtime]
// Paired runs use fresh teams. The normal controller retains the broadcast
// clock and the entire match, without paying for WebGL or saving replay film.
import {newGame} from "../src/engine/database.ts";
import {simulateMatch} from "../src/engine/match.ts";
import {createClubMatch} from "../src/engine/careerMatch.ts";
import {SpatialMatch} from "../src/engine/spatialMatch.ts";
import {RNG} from "../src/engine/random.ts";

const count=Number(process.argv[2]??32), start=Number(process.argv[3]??0), mode=process.argv[4]??"standard";
if(!Number.isSafeInteger(count)||!Number.isSafeInteger(start)||count<1||start<0||
  !["standard","contrast","realtime"].includes(mode))throw Error("Invalid sample");
const game=newGame("EDM",12345);
const total=()=>({games:0,minors:0,majors:0,pim:0,ppo:0,pp:0,shots:0,goals:0,assisted:0,unassisted:0,two:0,
  contrastAggressive:0,contrastPatient:0,noMinors:0,tenOrMore:0});
const live=total(),fast=total();
const sum=a=>a[0]+a[1];
function measure(result,teams,out) {
  const calls=result.events.filter(e=>e.type==="penalty");
  const majors=calls.filter(e=>e.infraction==="fighting" || (!e.infraction && /Драка|fighting/i.test(e.text)));
  let minors=0;
  for(let i=0;i<2;i++){
    const club=teams[i];
    const n=calls.filter(e=>e.team===club.id && !majors.includes(e)).length;
    minors+=n;
    if(mode==="contrast")out[club.tactics.physical>50?"contrastAggressive":"contrastPatient"]+=n;
    const pim=club.players.reduce((v,p)=>v+p.stats.pim,0);
    if(pim!==n*2+majors.filter(e=>e.team===club.id).length*5)throw Error("PIM mismatch "+club.id);
    out.pim+=pim;
    if(result.pp[i]>result.ppo[i])throw Error("More PPG than advantages "+club.id);
  }
  out.games++;
  out.minors+=minors;
  out.majors+=majors.length;
  out.noMinors+=Number(minors===0);
  out.tenOrMore+=Number(minors>=10);
  out.ppo+=sum(result.ppo);
  out.pp+=sum(result.pp);
  out.shots+=sum(result.shots);
  for(const e of result.events)if(e.type==="goal"){
    out.goals++;
    if(e.assists?.length)out.assisted++;
    else out.unassisted++;
    if(e.assists?.length===2)out.two++;
  }
}
for(let i=start;i<start+count;i++){
  const h=i%32,v=(h+11+2*Math.floor(i/32))%32,seed=8912+71*i;
  const pair=[game.teams[h],game.teams[v]].map(team=>structuredClone(team));
  if(mode==="contrast"){
    pair[i%2].tactics.physical=85;
    pair[1-i%2].tactics.physical=15;
  }
  const quick=structuredClone(pair);
  measure(simulateMatch(...quick,new RNG(seed)),quick,fast);
  const m=mode==="realtime"?new SpatialMatch(...pair,seed,false):createClubMatch(...pair,seed,false,false);
  while(!m.done){
    if(m.intermission)m.resume();
    m.step();
  }
  measure(m.result,m.teams,live);
  if(live.games%8===0||live.games===count) console.log(JSON.stringify({start,mode,live,fast}));
}
