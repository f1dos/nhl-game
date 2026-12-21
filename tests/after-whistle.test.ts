import {test} from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {fightSchedule,fightBeat,BOUTS_PER_GAME,FIGHT_LENGTH} from "../src/engine/afterWhistle";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {KeyPlays} from "../src/engine/keyPlays";
import {BENCH,RINK} from "../src/engine/rink";

function create(seed=172){
  const g=newGame("TOR",260027);
  const team=(id:string)=>g.teams.find(t=>t.id===id)!;
  return new SpatialMatch(team("TOR"),team("MTL"),seed,false,{presentation:true,clockRate:2});
}

test("independent fight frequency and one response for every punch",()=>{
  let total=0,multiple=0;
  for(let seed=0;seed<100000;seed++){
    const times=fightSchedule(seed);
    total+=times.length;
    if(times.length>1)multiple++;
  }
  assert.ok(Math.abs(total/100000-BOUTS_PER_GAME)<.005);
  assert.ok(multiple>0);
  for(let style=0;style<6;style++){
    let punches=0;
    for(let i=0;i<FIGHT_LENGTH*100;i++){
      const a=fightBeat(i/100,0,style),b=fightBeat(i/100,1,style);
      if(a.extend>.99){assert.ok(b.recoil>0);punches++}
      if(b.extend>.99){assert.ok(a.recoil>0);punches++}
      assert.ok(a.extend*b.extend===0);
    }
    assert.ok(punches>4);
  }
});

test("a real challenge results in two five-minute majors, full strength and a complete highlight",()=>{
  const m=create(),k=new KeyPlays(m);
  k.setFrequency(2);
  let rows=0;
  for(let i=0;i<6000;i++){
    const s=k.next();
    if(s.frame.stoppage?.fight){
      assert.ok(s.show);
      if(rows++===0)assert.equal(s.event,"fight");
    }else if(rows)break;
  }
  assert.equal(rows,Math.round(10*FIGHT_LENGTH));
  const box=m.frame.penaltyBox.filter(p=>p.coincidental);
  assert.equal(box.length,2);
  assert.notEqual(box[0].side,box[1].side);
  for(const p of box){
    assert.ok(m.teams[p.side].players.find(q=>q.id===p.id)!.stats.pim>=5);
    assert.ok(!m.frame.bodies.some(b=>b.id===p.id));
    assert.equal(m.frame.bodies.filter(b=>b.side===p.side&&!b.goalie).length,5);
  }
  while(m.time<box[0].until){
    if(m.intermission)m.resume();
    assert.ok(!m.frame.bodies.some(b=>box.some(p=>p.id===b.id)));
    m.step();
  }
  assert.ok(!m.frame.penaltyBox.some(p=>p.coincidental));
});

test("each reaction and both bench directions reach the line with teammates",()=>{
  for(const side of [0,1])for(const variant of [.12,.51,.84]){
    const m=create();
    const f=m.frame,b=f.bodies.find(b=>b.side===side&&!b.goalie)!;
    b.x=side?-22:22;b.z=6;
    m["stopPlay"]("goal",side,b.id,{x:0,z:0});
    const s=f.stoppage!;
    s.variant=variant;
    const passers=new Set<string>();
    const seats=new Set<number>();
    for(let j=0;j<125 && s.phase==="celebrate";j++){
      m.step();
      for(const player of f.bodies){
        if(player.goalie || player.side!==side || player.z>-RINK.boardsZ+1.12)continue;
        const seat=Math.round(player.x-BENCH.centerX[side]);
        if(Math.abs(seat)>5)continue;
        passers.add(player.id);
        if(player.id===b.id)seats.add(seat);
      }
    }
    assert.ok(passers.has(b.id));
    assert.ok(passers.size>=4);
    assert.ok(seats.size>=9);
  }
});

test("the whistle holds the clock while skaters peel away and the goalie resets",()=>{
  const m=create(),f=m.frame;
  const g=f.bodies.find(b=>b.goalie)!;
  m["stopPlay"]("save",g.side,g.id,{x:-20.5,z:6.7});
  const time=m.time;
  for(let i=0;i<10;i++)m.step();
  const starts=f.bodies.map(b=>({...b}));
  for(let i=0;i<8;i++)m.step();
  assert.equal(time,m.time);
  assert.ok(f.bodies.filter((b,i)=>Math.hypot(b.x-starts[i].x,b.z-starts[i].z)>.12).length>=8);
  assert.ok(Math.abs(g.z-starts.find(b=>b.id===g.id)!.z)>.025);
});
