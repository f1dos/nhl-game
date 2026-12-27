import {test} from 'node:test';
import assert from 'node:assert/strict';
import {UnitPosture,Sightline} from '../src/ui/unitPosture';
import {RinkExpression} from '../src/ui/rinkExpression';
import type {UnitRoute} from '../src/engine/unitPlay';

function at(rate:number,route:UnitRoute,hand:number,speed:number){
  const rig=new UnitPosture();
  for(let i=0;i<rate;i++)rig.advance(true,{unitRoute:route,x:14,z:11,puckX:16,puckZ:10,pressure:1.75},0,hand,speed,1/rate);
  return rig;
}
test('the approach mirrors across handedness, settles on the edges and pauses with the match',()=>{
  const left=at(30,'hunt',-1,7),right=at(144,'hunt',1,7);
  assert.ok(Math.abs(left.turn+right.turn)<1e-6);
  assert.ok(left.lean>.77 && left.brace>.3 && left.reach>.22);
  const old=left.turn, idle={x:1,z:0,puckX:6,puckZ:-1};
  left.advance(false,idle,0,1,7,0);
  assert.equal(left.turn,old);
  for(let i=0;i<100;i++)left.advance(false,idle,0,1,7,.016);
  assert.equal(left.turn,0);
  assert.equal(left.lean,0);
  const winger=at(60,'left',1,1);
  assert.ok(winger.edges>.4 && winger.show>.7 && winger.lean===0);
  winger.reset();assert.equal(winger.show,0);
});
test('a puck switch lifts the brow briefly, a held call ends and the next skater starts neutral',()=>{
  const f=new RinkExpression();
  const action={drive:0,call:1,read:1,pressureSide:0};
  f.reset(0);
  for(let i=0;i<9;i++)f.advance(1/60,.1,0,0,.9,action);
  assert.ok(f.track>.4 && f.shout>.16 && f.browLead>.2);
  for(let i=0;i<60;i++)f.advance(1/60,.1,0,0,.9,action);
  assert.ok(f.track<.01 && f.shout<.01 && f.browLead<.01 && f.focus>.55);
  f.reset(1);assert.equal(f.focus,0);
});


test('third player glances into the lane before planting and presents the stick',()=>{
  const rig=new UnitPosture();
  const track={unitRoute:'slip' as const,x:19,z:-6,puckX:24,puckZ:1};
  for(let i=0;i<9;i++)rig.advance(true,track,0,1,6,1/60);
  assert.ok(rig.check>.25 && rig.set<.25);
  for(let i=0;i<28;i++)rig.advance(true,{...track,expectingPass:true},0,1,1,1/60);
  assert.ok(rig.check<.01 && rig.set>.93 && rig.show>.94);
  for(let i=0;i<75;i++)rig.advance(false,track,0,1,1,1/60);
  assert.ok(rig.set<.001 && rig.show<.001);
});
test('a puck going behind the shoulder cannot snap the head through both sides',()=>{
  for(const rate of [24,60,144]){
    const s=new Sightline();
    for(let i=0;i<rate;i++)s.advance(3.12,.96,false,1,1/rate);
    const held=s.turn;
    assert.ok(held>.94 && s.dip>.95);
    s.advance(-3.13,.96,false,0,0);
    assert.equal(s.turn,held);
    for(let i=0;i<rate;i++)assert.ok(s.advance(-3,.96,false,0,1/rate)>.94);
    for(let i=0;i<rate;i++){
      const before=s.turn;
      s.advance(-.89,.96,true,0,1/rate);
      assert.ok(Math.abs(s.turn-before)<5.86/rate);
    }
    assert.ok(s.turn<-.87 && s.dip<.001);
    s.reset();
    assert.equal(s.rate,0);
  }
});
test('eyelid tension and exhalation respond separately and reset on line change',()=>{
  const r=new RinkExpression();
  r.reset(.2);
  for(let i=0;i<14;i++)r.advance(1/60,.97,0,.7,1,{read:1,drive:.92,call:0,pressureSide:1});
  assert.ok(r.lidFollow>.42 && r.browSet>.6);
  for(let i=0;i<24;i++)r.advance(1/60,.18,0,0,0);
  assert.ok(r.jawRelease>.35);
  r.reset(0);
  assert.deepEqual([r.browSet,r.lidFollow,r.jawRelease],[0,0,0]);
});
