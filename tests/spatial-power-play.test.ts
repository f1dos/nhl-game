import assert from "node:assert/strict";
import {test} from "node:test";
import {newGame} from "../src/engine/database";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {RINK, type Dot} from "../src/engine/rink";

test("overlapping minors count chances only when the relative advantage changes or converts",()=>{
  const game=newGame();
  const match=new SpatialMatch(game.teams[0],game.teams[1],112,false);
  const state=match as unknown as {penalties:{id:string;side:number;until:number}[]; syncPenaltyBox(converted?:boolean):void};
  const add=(side:number,id:string)=>state.penalties.push({id,side,until:120});
  add(0,"a"); add(1,"b");
  state.syncPenaltyBox();
  assert.deepEqual(match.result.ppo,[0,0]); // 4 on 4
  state.penalties.shift();
  state.syncPenaltyBox();
  state.syncPenaltyBox();
  assert.deepEqual(match.result.ppo,[1,0]); // 5 on 4 after expiry
  add(1,"c");
  state.syncPenaltyBox();
  assert.deepEqual(match.result.ppo,[1,0]); // continuous pressure, 5 on 3
  state.penalties.shift();
  state.syncPenaltyBox(true);
  assert.deepEqual(match.result.ppo,[2,0]); // a goal leaves a second minor
  add(0,"d");
  state.syncPenaltyBox();
  assert.deepEqual(match.result.ppo,[2,0]); // equal numbers
  state.penalties.shift();
  state.syncPenaltyBox();
  assert.deepEqual(match.result.ppo,[2,1]);
});

for(const rate of [1,2] as const) test("special teams control territory and shots at clock rate "+rate,()=>{
  const game=newGame(), n=48;
  let ppHeld=0,pkHeld=0,attack=0,live=0,ppShots=0,pkShots=0,ppGoals=0,pkGoals=0,blank=0;
  for(let seed=0;seed<n;seed++){
    const pp=seed%2, pk=1-pp, direction=pp===0 ? 1 : -1;
    const m=new SpatialMatch(game.teams[seed%32],game.teams[(seed+11)%32],19001+seed,false,{clockRate:rate,presentation:rate===2});
    const state=m as unknown as {penalties:{id:string;side:number;until:number}[]; zoneDot(side:number):Dot;
      stopPlay(kind:"penalty",side:number,id:string,dot:Dot):void};
    const offender=m.frame.bodies.find(b=>b.side===pk && !b.goalie)!;
    state.penalties.push({id:offender.id,side:pk,until:120});
    state.stopPlay("penalty",pk,offender.id,state.zoneDot(pk));
    while(state.penalties.length===1 && m.time<120){
      const before=m.time;
      m.step();
      if(m.time===before) continue;
      live++;
      if(m.frame.puck.x*direction>RINK.blueLine) attack++;
      const carrier=m.frame.bodies.find(b=>b.id===m.frame.carrierId);
      if(carrier?.side===pp) ppHeld++;
      if(carrier?.side===pk) pkHeld++;
    }
    ppShots+=m.result.shots[pp]; pkShots+=m.result.shots[pk];
    ppGoals+=m.result.goals[pp]; pkGoals+=m.result.goals[pk];
    if(!m.result.shots[pp]) blank++;
  }
  const possession=ppHeld/(ppHeld+pkHeld), territory=attack/live;
  console.log({rate,n,possession,territory,ppShots,pkShots,ppGoals,pkGoals,blank});
  assert(possession>.65 && territory>.55);
  assert(ppShots>=n && ppShots>4*pkShots && blank<n*.35);
  assert(pkGoals<=n*.09 && ppGoals>pkGoals);
});
