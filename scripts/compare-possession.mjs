// node --import tsx scripts/compare-possession.mjs [games] [standard|switch]
// In switch mode both teams swap their attack plan halfway through the
// match. Alternate the first call between home and away on each fixture.
import {newGame} from "../src/engine/database.ts";
import {createClubMatch} from "../src/engine/careerMatch.ts";
import {RINK} from "../src/engine/rink.ts";

const count=Number(process.argv[2]??32), mode=process.argv[3]??"standard";
if(!Number.isSafeInteger(count)||count<1||!["standard","switch"].includes(mode))
  throw Error("Invalid sample");
const game=newGame("EDM",12345);
const total=()=>({passes:0,flank:0,slot:0,received:0,two:0,three:0,
  settledAttempts:0,settledGoals:0,settledTwoAssists:0});
const report=mode==="switch"?{wide:total(),slot:total()}:{standard:total()};

for(let i=0;i<count;i++){
  const h=i%32,v=(h+11+2*Math.floor(i/32))%32;
  const pair=[game.teams[h],game.teams[v]].map(team=>structuredClone(team));
  const m=createClubMatch(...pair,8912+71*i,false,false);
  const plans=["standard","standard"];
  let zone=0, passes=0, lastCue=0, switched=false, enteredAt=0, event=0;
  function call(){
    for(const side of [0,1]){
      const plan=side===(i+Number(switched))%2?"wide":"slot";
      plans[side]=plan;
      for(let line=0;line<4;line++)m.setLinePlan(side,line,plan);
    }
    passes=0;
    enteredAt=m.skatingTime;
  }
  if(mode==="switch")call();
  while(!m.done){
    if(m.intermission)m.resume();
    if(mode==="switch" && !switched && m.time>=1800){
      switched=true;
      call();
    }
    m.step();
    const frame=m.frame;
    // The whistle on a goal resets the puck to centre on this tick.
    // Attribute it to the preceding stay in the zone. Recoveries after
    // a shot remain in the same attack until the other team controls it.
    while(event<m.result.events.length){
      const e=m.result.events[event++];
      if(e.type!=="goal" || !zone || m.skatingTime-enteredAt<=3)continue;
      const side=m.teams[0].id===e.team ? 0:1;
      if(m.direction(side)!==zone)continue;
      const row=report[plans[side]];
      row.settledGoals++;
      if(e.assists?.length===2)row.settledTwoAssists++;
    }
    const x=frame.puck.x;
    const next=!frame.stoppage && Math.abs(x)>RINK.blueLine?Math.sign(x):0;
    if(next!==zone || !next){passes=0;enteredAt=m.skatingTime;}
    zone=next;
    const carrier=zone && frame.bodies.find(b=>b.id===frame.carrierId);
    if(carrier && m.direction(carrier.side)!==zone){passes=0;enteredAt=m.skatingTime;}

    // Count each pass cue once. A sequence counts at most once at each
    // threshold and only after a teammate actually receives the feed.
    for(const cue of frame.cues){
      if(cue.seq<=lastCue)continue;
      lastCue=cue.seq;
      if(cue.kind==="shot" && zone && m.skatingTime-enteredAt>3){
        const shooter=frame.bodies.find(b=>b.id===cue.id);
        if(shooter && m.direction(shooter.side)===zone)report[plans[shooter.side]].settledAttempts++;
      }
      if(!cue.target || (cue.kind!=="pass" && cue.kind!=="receive"))continue;
      const owner=frame.bodies.find(b=>b.id===cue.id);
      if(!owner)continue;
      const dir=m.direction(owner.side);
      if(owner.x*dir<=RINK.blueLine)continue;
      const row=report[plans[owner.side]];
      if(cue.kind==="pass"){
        const target=frame.bodies.find(b=>b.id===cue.target);
        row.passes++;
        if(target && Math.abs(target.z)>6)row.flank++;
        if(target && Math.abs(target.z)<4.5 && target.x*dir>17)row.slot++;
      }else if(m.teams[owner.side].players.some(p=>p.id===cue.target)){
        row.received++;
        if(++passes===2)row.two++;
        if(passes===3)row.three++;
      }
    }
  }
  if((i+1)%8===0 || i+1===count)console.log(JSON.stringify({games:i+1,...report}));
}
