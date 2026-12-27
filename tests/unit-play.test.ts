import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame} from '../src/engine/database';
import {createClubMatch} from '../src/engine/careerMatch';
import {KeyPlays, type Sample, type Frequency} from '../src/engine/keyPlays';
import {PowerUnit,chaseDump,rushFeed,openThird,relayWindow} from '../src/engine/unitPlay';
import type {Dot} from '../src/engine/rink';

const game=newGame('TOR',26435);
const club=(id:string)=>game.teams.find(t=>t.id===id)!;
const fixture=()=>createClubMatch(club('TOR'),club('MTL'),26435,false,false);
const skaters=()=>fixture().frame.bodies.filter(b=>!b.goalie&&!b.side)
 .map((b,i)=>({...b,x:[10,22,18,16,15][i],z:[1,0,-6,0,6][i]}));

test('power play holds its point and two flanks on a switch, with no phantom bumper at 4v3',()=>{
  for(const d of [1,-1])for(const count of [4,5]){
    const unit=new PowerUnit(),p=skaters();
    if(count===4)p.splice(3,1);
    p.forEach(b=>b.x*=d);
    const spots=new Map<string,Dot>();
    const station=(i:number,style:'overload'|'umbrella',width:number)=>
      unit.set(p,p[i],p[i],d,5,style,width,spots,b=>b===p[0]);
    station(2,'umbrella',65);
    const wide=spots.get(p[2].id)!.z;
    assert.ok(wide< -7);
    assert.ok(spots.get(p[0].id)!.x*d<12);
    assert.ok(spots.get(p[1].id)!.x*d>23);
    assert.equal(spots.size,count);
    assert.equal(unit.entering(0,6),true);
    unit.received(0);
    station(count-1,'overload',30);
    assert.equal(unit.entering(0,6),false);
    assert.ok(spots.get(p[0].id)!.x*d<13);
    assert.ok(spots.get(p[2].id)!.z>wide && spots.get(p[2].id)!.z< -4);
    assert.ok(spots.get(p.at(-1)!.id)!.x*d>20);
    assert.equal(unit.forming(0,7),true);
    unit.received(0);
    assert.equal(unit.forming(0,7),false);
    assert.equal(unit.forming(0,7,'possession'),true);
    unit.clear();
    assert.equal(unit.forming(0,7,'possession'),false);
  }
});

test('a trapped return at 4.34 m counts, a deflection is not a controlled catch',()=>{
  for(const contact of ['trap','deflection'] as const){
    const m=fixture(),f=m.frame;
    f.stoppage=undefined;
    const [cutter,wing,cover]=f.bodies.filter(b=>!b.goalie&&!b.side);
    const d=m["direction"](0);
    const pocket={x:20.76*d,z:4.34};
    Object.assign(cutter,{x:20.67*d,z:3.72});
    m.benchOrders[0].points='exchange';
    m["cycle"]={side:0,cutter:cutter.id,wall:wing.id,cover:cover.id,called:true,controlled:true,
      returning:true,depth:12,start:0,pocket};
    const before=m.result.planReview![0].catches;
    m["takePuck"](cutter,wing.id,pocket,{vx:12*d,vz:-4,contact});
    assert.equal(m.result.planReview![0].catches-before,Number(contact==='trap'));
  }
});

test('dump support follows forecheck depth and preserves the best carom route',()=>{
  const p=skaters(),spots=new Map<string,Dot>();
  const carom={x:24,z:10};
  const hunt={side:0,runner:p[2].id,wing:1,until:10,aim:{x:22,z:12}};
  spots.set(p[1].id,carom);
  const read=(call:string)=>{
    chaseDump(hunt,p,spots,1,{x:14,z:6},call,undefined,p[1].id);
    assert.equal(spots.get(p[1].id),carom);
    assert.equal(spots.size,5);
    return [...spots.values()].filter(b=>b!==carom).sort((a,b)=>b.x-a.x);
  };
  const attack=read('2-1-2'),trap=read('1-3-1');
  assert.ok(attack[0].z>trap[0].z+4 && attack[0].x>trap[0].x+4);
  assert.ok(attack[1].x>trap[1].x+6);
});

test('rush support reads cover and an open stick, preserving a clean breakaway',()=>{
  const [owner,mate,marker]=skaters();
  const pass=(laneGap:number,blocked:boolean)=>rushFeed([{mate,target:{x:14,z:-5},length:7,
    laneGap,space:3,value:4,progress:4}],owner,1,owner,4,blocked?[{...marker,x:14,z:1}]:[],club('TOR').tactics,'wide');
  assert.equal(pass(1.9,true)?.mate,mate);
  assert.equal(pass(.2,true),undefined);
  assert.equal(pass(1.9,false),undefined);
});

function boardClip(level:Frequency){
  const m=fixture(),f=m.frame,source=new KeyPlays(m);
  source.setFrequency(level);
  const inside=f.bodies.find(b=>!b.goalie&&!b.side)!.id;
  const outside=f.bodies.find(b=>!b.goalie&&b.side)!.id;
  let tick=0;
  f.stoppage=undefined; f.cues=[];
  m.step=()=>{
    f.tick=++tick;
    f.puck.x=tick<76?3:21;
    f.puck.z=tick<76?4:12;
    f.chipPlay=tick===75?{id:inside,target:inside,age:0,dx:0,dz:0,vx:12,vz:6}:undefined;
    f.duel=tick===113?{inside,outside,zone:'boards',age:.4,nx:1,nz:0,drive:.8,counter:.6,
      lean:.6,phase:.5,cycle:1,side:0}:undefined;
  };
  const clip:Sample[]=[];
  for(let i=0;i<145;i++){const s=source.next();if(s.show)clip.push(s)}
  return clip;
}
test('extended highlights start before the dump, with no board cut on goals-only or danger',()=>{
  for(const n of [1,2] as const)assert.equal(boardClip(n).length,0);
  const clip=boardClip(3);
  assert.ok(clip.some(s=>s.frame.tick<75));
  assert.ok(clip.some(s=>s.frame.tick===113 && s.event==='battle'));
});


test('a third forward opens the weak circle on the first flight and reads the actual blade on the second',()=>{
  for(const d of [1,-1])for(const wing of [1,-1]){
    const [a,b,c]=skaters();
    Object.assign(a,{x:d*12,z:wing*3,vx:0,vz:0});
    Object.assign(b,{x:d*17,z:wing*7,vx:0,vz:0});
    Object.assign(c,{x:d*17,z:-wing*5,vx:0,vz:0});
    const p=[a,b,c];
    const move=openThird(p,a.id,b,d,10,'auto',()=>true);
    assert.ok(move);
    assert.equal(move.runner,c.id);
    assert.equal(move.role,'slip');
    assert.ok(move.spot.x*d>17 && move.spot.z*wing<0);
    const l={mate:c,target:move.spot,laneGap:2,space:3,length:11,value:5,progress:2};
    assert.equal(relayWindow(move,[l],b.id,a.id,d,11,2),l);
    assert.equal(relayWindow(move,[{...l,laneGap:.4}],b.id,a.id,d,11,2),undefined);
    assert.equal(relayWindow(move,[l],b.id,c.id,d,11,2),undefined);
    assert.equal(relayWindow(move,[l],b.id,a.id,d,13,2),undefined);
    assert.equal(openThird(p,a.id,b,d,10,'auto',r=>r!==c),undefined);
    b.x=d*22;
    const high=openThird(p,a.id,b,d,10,'high',()=>true);
    assert.equal(high?.role,'trail');
    assert.ok(high && high.spot.x*d<19);
  }
});
