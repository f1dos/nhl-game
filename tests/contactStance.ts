import {strict as assert} from "node:assert";
import {checkResponse,battleBase,ContactGuard,padShift} from "../src/ui/contactStance";

let responses=0;
for(const hz of [30,60,120])for(const load of [.4,.8,1.1,1.3])for(const boards of [false,true]){
  const duration=boards?.69:.55+.23*load;
  for(const angle of [0,.5,1.25,2.4,Math.PI]){
    const across=Math.sin(angle), fore=Math.cos(angle);
    let largestStep=0;
    for(let i=0;i<=Math.ceil(hz*duration);i++){
      const age=i/hz;
      const hit=checkResponse(age,boards?.69:.39+load*.147,load,false,boards,across,fore,1);
      const a=checkResponse(age,duration,load,true,boards,across,fore,1);
      const b=checkResponse(age,duration,load,true,boards,-across,fore,-1);
      assert(Math.abs(a.pad-hit.pad)<1e-8,"shared impact clock");
      assert(Math.abs(a.turn+b.turn)<1e-8 && Math.abs(a.roll+b.roll)<1e-8,"mirror check");
      assert(a.depth>=0 && a.depth<=.15 && a.depth===b.depth,"one depth envelope");
      assert(a.base.set<=1 && Math.abs(a.base.bank)<=1);
      largestStep=Math.max(largestStep,a.base.step);
      if(!i||age>=duration)assert(!a.pad&&!a.turn&&!a.roll&&!a.depth&&!a.base.step,"return to skating");
    }
    assert(boards?largestStep<.011:largestStep>.02);
    responses++;
  }
}
for(const shift of [-1,-.33,0,.33,1]){
  const distance=.84,hitter=.36,receiver=.43;
  const a=padShift(distance,hitter,true,1,true,shift);
  const b=padShift(distance,receiver,false,1,true,shift);
  assert(Math.abs(a+b+receiver+hitter-distance-.008)<1e-8,"contact plane translates once");
  assert.equal(padShift(1.3,.29,true,1,false,shift),0);
}
const box=battleBase(.9,1,.6,0,.8,true,0);
const screen=battleBase(.9,1,.6,0,.8,false,0);
const wall=battleBase(.9,1,.6,0,.8,false,1);
assert(box.widen>screen.widen && wall.step<screen.step);
const light=checkResponse(.52,.8,.42,true,false,.8,.6,1);
const hard=checkResponse(.52,.8,1.30,true,false,.8,.6,1);
const pin=checkResponse(.52,.8,1.30,true,true,.8,.6,1);
assert(hard.land>.95 && !light.land && !pin.land,"recover a lost edge in open ice only");
for(const hz of [30,60,120]){
  const left=new ContactGuard(),right=new ContactGuard(),chasing=new ContactGuard();
  const dt=1/hz;
  for(let i=0;i<hz*.3;i++){
    const gap=Math.max(.84,2.4-i*dt*7);
    left.advance(0,gap,1,1,dt,7);
    right.advance(0,gap,-1,1,dt,7);
    chasing.advance(0,gap,1,1,dt,0);
    assert(Math.abs(left.turn+right.turn)<1e-8,"mirrored upper-body clearance");
    if(gap>1.46)assert(!chasing.weight,"do not check a skater moving in parallel");
    if(gap>1.46 && gap<1.78)assert(left.weight>.36,"read a closing opponent before touch");
  }
  assert(left.lane(.5)<-.9 && right.lane(-.5)>.9,"keep sticks outside the two shoulders");
  const before=left.turn,first=left.side;
  for(const x of [.02,-.018,.04,-.015]){
    left.advance(x,.85,1,1,dt);
    assert(left.side===first && Math.abs(left.turn-before)<.15,"stable side near a head-on tie");
  }
  assert(left.transfer(1,dt)>0);
  assert(left.transfer(-1,dt)>-.76,"absorb a return shove");
  let last=0;
  for(let i=0;i<hz*.18;i++){
    const heel={x:0,y:-1,z:.91},toe={x:0,y:-1,z:1.16};
    const a=left.avoidSkates(heel,toe,[{x:.047,y:-.74,z:.67}],false,dt);
    const b=right.avoidSkates(heel,toe,[{x:-.047,y:-.74,z:.67}],false,dt);
    assert(a<0 && Math.abs(a+b)<1e-8,"stick steers away from shin in either grip");
    assert(Math.abs(a-last)<=6.8*dt+1e-8,"limit wrist motion per displayed frame");
    last=a;
  }
  assert(last<-.17,"leave room for the shin guard");
  left.reset();
  assert(!left.weight&&!left.turn&&!left.side&&!left.impulse,"no stale contact after camera cut");
}
console.log(responses,"mirrored load and footing trajectories passed");
