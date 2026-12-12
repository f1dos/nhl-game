import { strict as assert } from 'node:assert';
import {newGame} from '../src/engine/database';
import {createClubMatch} from '../src/engine/careerMatch';
import {KeyPlays} from '../src/engine/keyPlays';
import {boardEdge} from '../src/engine/rink';

const totals={live:0,body:0,pin:0,farPin:0,maxPin:0,miss:0,hard:0,showHit:0,showBattle:0,
              duel:0,looseDuel:0,boards:0,screen:0,secondEffort:0,overlap:0,maxTied:0};
for(const [i,[home,away]] of [['TOR','MTL'],['EDM','COL'],['NYR','CAR'],['FLA','DAL']].entries()){
  const game=newGame(home,260027+7919*Math.floor(i/2));
  const match=createClubMatch(game.teams.find(t=>t.id===home)!,game.teams.find(t=>t.id===away)!,game.seed,false,false);
  const stream=new KeyPlays(match);
  stream.setFrequency(4);
  const moments:number[]=[];
  for(;;){
    const s=stream.next();
    assert(s.seq<60000);
    const f=s.frame;
    if(s.final)break;
    if(f.stoppage||s.pause)continue;
    totals.live++;
    if(s.event==="hit"){totals.showHit++;moments.push(s.seq)}
    if(s.event==="battle"){totals.showBattle++;moments.push(-s.seq)}
    for(const a of f.bodies){
      assert(Number.isFinite(a.x+a.z+a.vx+a.vz));
      for(const b of f.bodies)if(!a.goalie&&!b.goalie&&a.side<b.side&&Math.hypot(a.x-b.x,a.z-b.z)<.80)totals.overlap++;
    }
    for(const c of f.cues){
      if(c.kind!=="check"||!c.impact||!c.contact||c.contact==="stick")continue;
      totals[c.contact]++;
      const a=f.bodies.find(b=>b.id===c.id)!, b=f.bodies.find(b=>b.id===c.target)!;
      const gap=Math.hypot(a.x-b.x,a.z-b.z);
      if(gap>1.03)totals.miss++;
      assert(Math.abs(Math.hypot(c.impact.nx,c.impact.nz)-1)<1e-6);
      if(c.impact.load>.83)totals.hard++;
      if(c.contact==="pin"){
        const wall=boardEdge(b.x,b.z);
        totals.maxPin=Math.max(totals.maxPin,wall.distance);
        if(wall.distance>1.3 || wall.nx*c.impact.nx+wall.nz*c.impact.nz<.2)totals.farPin++;
      }
    }
    const d=f.duel;
    if(!d)continue;
    totals.duel++;
    const a=f.bodies.find(b=>b.id===d.inside)!, b=f.bodies.find(b=>b.id===d.outside)!;
    if(Math.hypot(a.x-b.x,a.z-b.z)>1.24&&d.lean>.5)totals.looseDuel++;
    totals.maxTied=Math.max(totals.maxTied,d.age);
    if(d.zone!=="puck")totals[d.zone]++;
    if(d.cycle>0&&d.drive>.5)totals.secondEffort++;
  }
  console.log(home,away,match.result.goals,moments);
}
console.log(totals);
assert(totals.pin && totals.body && totals.hard && totals.showHit && totals.showBattle);
assert(totals.screen && totals.boards && totals.secondEffort);
assert.equal(totals.miss,0,'body check while out of pad range');
assert.equal(totals.farPin,0,'pin off the wall or directed away from it');
assert.equal(totals.looseDuel,0,'disconnected duel');
assert.equal(totals.overlap,0,'opponents interpenetrating');
assert(totals.maxTied<3.1,'same pair locked indefinitely');
