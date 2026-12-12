import {strict as assert} from "node:assert";
import {newGame} from "../src/engine/database";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {RINK,type Dot} from "../src/engine/rink";

// Run with 36 for a three-seed, 24-club sample. Observe public frames
// without asking either lineup about its private targets or assignments.
const pairs=["TOR MTL","EDM COL","NYR CAR","WPG MIN","PIT NYI","DAL NSH",
  "FLA TBL","BUF BOS","WSH NJD","CHI SJS","DET VGK","VAN ANA"];
const games=Number(process.argv[2]??3);
const total={games,goals:0,sog:0,pp:0,shots:0,tips:0,duels:0,settled:0,
  netFront:0,goalSide:0,screen:0,weakSide:0,covered:0,rebounds:0,defence:0,attack:0,free:0};
const gap=(a:Dot,b:Dot)=>Math.hypot(a.x-b.x,a.z-b.z);
assert(Number.isInteger(games) && games>0);
for(let i=0;i<games;i++){
  const [home,away]=pairs[i%pairs.length].split(" ");
  const game=newGame(home,260027+7919*i);
  const match=new SpatialMatch(game.teams.find(t=>t.id===home)!,game.teams.find(t=>t.id===away)!,
    game.seed,false,{presentation:true,openingDraw:true,clockRate:2});
  let seq=0,live=0,previous=-1,pressure=0,spill:{side:number;start:number}|undefined;
  while(!match.done){
    if(match.intermission)match.resume();
    match.step();
    const f=match.frame,players=f.bodies,p=f.puck,owner=players.find(b=>b.id===f.carrierId);
    for(const cue of f.cues){
      if(cue.seq<=seq)continue;
      seq=cue.seq;
      if(cue.kind==="tip")total.tips++;
      if(cue.kind==="shot")total.shots++;
      if(cue.kind!=="save" || cue.saveOutcome!=="rebound")continue;
      const keeper=players.find(b=>b.id===cue.id);
      if(keeper){total.rebounds++;spill={side:keeper.side,start:live}}
    }
    if(f.stoppage){pressure=0;spill=undefined;continue}
    live++;
    assert(live<50000,"simulation did not finish");
    if(spill && live-spill.start>25)spill=undefined;
    if(spill && owner){
      const team=spill.side;
      if(owner.side===team)total.defence++;
      else{
        total.attack++;
        if(!players.some(b=>!b.goalie && b.side===team && gap(b,owner)<=2))total.free++;
      }
      spill=undefined;
    }
    if(f.duel?.zone==="screen")total.duels++;
    const side=owner?.side??players.find(b=>b.id===f.passTarget)?.side;
    const d=(side===0?1:-1)*(match.time>=1200 && match.time<2400?-1:1);
    if(side===undefined || d*p.x<9){pressure=0;continue}
    if(previous!==side)pressure=0;
    previous=side;pressure++;
    if(pressure<7 || p.x*d<11 || !owner || owner.goalie || f.penaltyBox.length)continue;
    total.settled++;
    const off=players.filter(b=>b.side===side && b!==owner && !b.goalie);
    const def=players.filter(b=>b.side!==side && !b.goalie);
    const inside=off.filter(b=>b.x*d>21.5 && b.x*d<25.1 && Math.abs(b.z)<3.15);
    if(inside.length)total.netFront++;
    if(inside.some(a=>def.some(b=>gap(a,b)<1.9 && d*(b.x-a.x)>0)))total.goalSide++;
    const net=RINK.goalLine;
    if(inside.some(a=>(a.x-p.x)*d>1 && Math.abs(a.z-p.z*(net-d*a.x)/(net-d*p.x))<.8))total.screen++;
    if(Math.abs(p.z)<=4.4 || p.x*d<=17)continue;
    const weak=off.find(b=>b.x*d>19.75 && b.x*d<25.1 && Math.abs(b.z)<5.4 && b.z*p.z<0);
    if(!weak)continue;
    total.weakSide++;
    if(def.some(b=>gap(weak,b)<2.35 && (b.x-weak.x)*d>-.3))total.covered++;
  }
  for(const s of [0,1]){
    total.goals+=match.result.goals[s];
    total.sog+=match.result.shots[s];
    total.pp+=match.result.pp[s];
  }
}
console.log(total);
assert(total.netFront && total.duels && total.screen && total.weakSide && total.rebounds);
if(games>=12){
  assert(total.goalSide>total.netFront*.5 && total.covered>total.weakSide*.42);
  assert(total.defence>total.attack && total.free<total.attack*.22);
}
