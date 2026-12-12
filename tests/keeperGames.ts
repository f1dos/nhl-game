import {strict as assert} from "node:assert";
import {newGame} from "../src/engine/database";
import {createClubMatch} from "../src/engine/careerMatch";
import {KeyPlays} from "../src/engine/keyPlays";
import {GOAL_HEIGHT,PUCK_RADIUS} from "../src/engine/goalGeometry";
import {RINK} from "../src/engine/rink";

const totals={live:0,saves:0,held:0,rebound:0,screened:0,shown:0,planned:0,post:0,late:0,maxSpeed:0,repeat:0};
for(const [i,[home,away]] of [["TOR","MTL"],["EDM","COL"],["NYR","CAR"]].entries()){
  const game=newGame(home,260027+7919*i);
  const match=createClubMatch(game.teams.find(t=>t.id===home)!,game.teams.find(t=>t.id===away)!,game.seed,false,false);
  const stream=new KeyPlays(match);
  stream.setFrequency(4);
  const arrivals=new Map<number,{x:number;z:number;y:number}>();
  let last=-100,lastKeeper="";
  for(;;){
    const sample=stream.next(),f=sample.frame;
    assert(sample.seq<60000);
    if(sample.final)break;
    if(f.catchPath && !f.catchPath.goal){
      const p=f.catchPath;
      assert(p.ticks>0 && Number.isFinite(p.x+p.z+p.y));
      arrivals.set(sample.seq+p.ticks,p);
    }
    for(const cue of f.cues){
      if(cue.kind!=="save")continue;
      totals.saves++;
      if(cue.screened)totals.screened++;
      if(sample.seq-last<15 && cue.id===lastKeeper)totals.repeat++;
      last=sample.seq;lastKeeper=cue.id;
      const b=f.bodies.find(a=>a.id===cue.id);
      assert(b?.goalie && cue.x!==undefined && cue.z!==undefined);
      assert(Math.abs(cue.x)<=RINK.goalLine-PUCK_RADIUS);
      assert(Math.abs(cue.z-b.z)<=.84);
      if(cue.saveOutcome==="rebound"){
        assert(cue.reboundDirection && Number.isFinite(cue.reboundDirection.x+cue.reboundDirection.z));
        totals.rebound++;
      }else totals.held++;
      if(sample.show){
        totals.shown++;
        const p=arrivals.get(sample.seq);
        if(p){
          assert(Math.abs(p.x-cue.x)+Math.abs(p.z-cue.z)<1e-6);
          assert(Math.abs(p.y-Math.max(.018,(cue.height??.2)*GOAL_HEIGHT))<1e-6);
          totals.planned++;
        }else totals.late++;
      }
    }
    if(f.stoppage || sample.pause)continue;
    totals.live++;
    for(const body of f.bodies){
      if(!body.goalie)continue;
      assert(Number.isFinite(body.x+body.z+body.vx+body.vz));
      totals.maxSpeed=Math.max(totals.maxSpeed,Math.hypot(body.vx,body.vz));
      if(Math.abs(body.x)>24.8 && Math.sign(body.x)*f.puck.x>25 && Math.abs(f.puck.z)<5.3)totals.post++;
    }
  }
}
console.log(totals);
assert(totals.live && totals.held && totals.rebound && totals.planned && totals.post);
