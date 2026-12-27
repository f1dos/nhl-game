// Observe touch and release events, without taking any RNG draws.
import {newGame} from '../src/engine/database';
import {SpatialMatch} from '../src/engine/spatialMatch';
import {RINK} from '../src/engine/rink';
const games=Number(process.argv[2]??24),start=Number(process.argv[3]??12450),clockRate=Number(process.argv[4]??2) as 1|2;
const {teams}=newGame();
const out={games:0,carry:0,dump:0,recovered:0,wall:0,wallAfterDump:0,passes:0,inZone:0,routes:0,thirdFeeds:0,thirdCatches:0,ppIn:0,ppSet:0,ppWide:0,ppFeeds:0,goals:0,ppg:0,ppo:0,shots:0,solo:0,soloShots:0,soloEven:0,soloEvenShots:0,soloCounter:0,soloFlank:0,offPass:0,feedShots:0,two:0,one:0,none:0,tipGoals:0};
for(let i=0;i<games;i++){
 const ix=((i+start)*7)%32;
 const m=new SpatialMatch(teams[ix],teams[(ix+1+i%31)%32],start+i,false,{clockRate,presentation:clockRate===2,openingDraw:clockRate===2});
 const v=m as any;
 if(process.env.ENTRY)for(const team of v.teams)team.tactics.transition={...team.tactics.transition,entry:process.env.ENTRY};
 let last="",x=0,solo=false,feed=false,tip=false,goalCount=0,atWall=false,dump=-100;
 let oldDump=0,via='',runner='',until=-1,expected='',by=-1;
 let previousSide=-1,regained=false,even=false,counter=false,flank=false;
 let widest=0;
 while(!m.done){
   m.resume();
   const t=m.time;
   m.step();
   if(t===m.time)continue;
   const f=m.frame;
   const owner=f.carrierId && f.bodies.find(b=>b.id===f.carrierId);
   if(owner){
    const d=v.direction(owner.side),adv=owner.x*d;
    if(last!==owner.id){
      x=adv;widest=0;
      regained=previousSide===1-owner.side;
      previousSide=owner.side;
    }
    if(adv>0 && adv<11)widest=Math.max(widest,Math.abs(owner.z));
    if(v.penalties.length && adv>RINK.blueLine){
     const n=v.counts();
     if(n[owner.side]>n[1-owner.side]){
      out.ppIn++;
      const zone=f.bodies.filter(b=>!b.goalie && b.side===owner.side&&b.x*d>RINK.blueLine);
      if(zone.length===n[owner.side]){
        out.ppSet++;
        if(zone.some(b=>b.x*d<14)&&zone.some(b=>b.x*d>20&&Math.abs(b.z)<3.8)&&zone.some(b=>b.z>4)&&zone.some(b=>b.z< -4))out.ppWide++;
      }
      if(v.receivedFeed?.receiver===owner.id&&v.receivedFeed.at===v.skatingTime)out.ppFeeds++;
     }
    }
   }
   if(f.routes){
    for(const id in f.routes)if(f.routes[id]==='trail'||f.routes[id]==='slip'){
      if(runner!==id||t>until)out.routes++;
      via=v.third?.via;runner=id;until=t+clockRate;
    }
   }
   if(owner && expected){
    if(t<by && owner.id===expected && v.receivedFeed?.receiver===expected && v.receivedFeed?.at===v.skatingTime)out.thirdCatches++;
    expected='';
   }
   if(f.passPlay?.age===0){
    if(f.passPlay.id===via && f.passPlay.target===runner && t<until){
      out.thirdFeeds++;expected=runner;by=t+2*clockRate;runner='';
    }
    out.passes++;
    const passer=f.bodies.find(b=>b.id===f.passPlay!.id);
    if(passer&&v.direction(passer.side)*f.puck.x>RINK.blueLine)out.inZone++;
   }
   if(v.flight?.shot && v.flight.shooter===last && last){
     const s=v.flight;
     if(s?.shot){
       solo=x<=3 && s.shooter===last && s.releasePoint?.x*v.direction(s.side)>15;
       feed=s.setupQuality>0;
       tip=!!s.tipTarget;
       even=!v.penalties.length && !v.pullGoalie.some(Boolean) && m.time<3600;
       counter=regained;flank=widest>6;
       if(solo){out.soloShots++;if(even)out.soloEvenShots++;}
       if(feed)out.feedShots++;
     }
   }
   last=owner?owner.id:"";
   const n=v.entryLog.sides[0].dumps+v.entryLog.sides[1].dumps;
   if(n>oldDump){dump=m.time;oldDump=n}
   const wall=!!v.boardContact||!!f.wallRead||f.duel?.zone==='boards';
   if(f.stoppage){dump=-100;previousSide=-1;}
   if(wall&&!atWall){out.wall++;if(m.time-dump<=6*clockRate){out.wallAfterDump++;dump=-100}}
   atWall=wall;
   if(m.result.goals[0]+m.result.goals[1]>goalCount){
    goalCount++;
    const e=m.result.events.at(-1);
    if(e?.type==='goal'||f.cues.some(c=>c.kind==='goal')){
     out.goals++;
     if(solo&&!e?.emptyNet){
       out.solo++;
       if(even) {out.soloEven++;if(counter)out.soloCounter++;if(flank)out.soloFlank++}
     }
     if(feed&&!e?.emptyNet)out.offPass++;
     if(tip)out.tipGoals++;
     const a=e?.assists?.length??0;
     if(a===2)out.two++;else if(a===1)out.one++;else out.none++;
     if(process.env.TRACE)console.log(JSON.stringify({i,time:m.time,goal:e?.text,solo,x,feed,a}));
    }
   }
 }
 out.games++;
 for(const j of [0,1]){
  const log=v.entryLog.sides[j];
  out.carry+=log.controlled;out.dump+=log.dumps;out.recovered+=log.recovered;
  out.shots+=m.result.shots[j];out.ppo+=m.result.ppo[j];out.ppg+=m.result.pp[j]
 }
 console.log(JSON.stringify(out));
}

