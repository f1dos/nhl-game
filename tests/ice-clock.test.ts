import {test} from "node:test";
import {strict as assert} from "node:assert";
import {TrackSmoother} from "../src/ui/motionSmoothing";

test("the 92 ms highlight feed glides at a steady speed on the shared ice clock",()=>{
  for(const hz of [30,60,90,120,165]){
    const skater=new TrackSmoother(), puck=new TrackSmoother();
    const dt=1000/hz;
    let tick=-1,last=0;
    const steps:number[]=[];
    for(let i=0;i<13*hz;i++){
      const now=i*dt, k=Math.floor(now/92);
      if(k!==tick){
        tick=k;
        skater.push(k,.8*k,0,now,0,undefined,true,true);
        puck.push(k,.8*k+.68,0,now,.018,undefined,false,true);
      }
      skater.sample(now);
      puck.sample(now);
      assert.equal(skater.progress(now),puck.progress(now));
      assert(skater.x<=.8*k+1e-8 && puck.x<=.8*k+.68+1e-8,"do not extrapolate");
      if(i>2*hz){
        assert(Math.abs(puck.x-skater.x-.68)<.04,"carry and body must stay in sync");
        steps.push((skater.x-last)*92/(dt*.8));
      }
      last=skater.x;
    }
    const rms=Math.sqrt(steps.reduce((s,d)=>s+(d-1)**2,0)/steps.length);
    assert(rms<.055,`${hz} Hz, excessive travel jitter ${rms}`);
    assert(Math.min(...steps)>.7 && Math.max(...steps)<1.17);
  }
});

test("rate changes settle promptly and an impact still reaches the rail before returning",()=>{
  const puck=new TrackSmoother();
  let tick=0,now=0;
  puck.push(0,0,0,0);
  for(const rate of [100,50,100]){
    for(let n=0;n<10;n++){
      now+=rate;
      tick++;
      puck.push(tick,tick*.25,0,now,.018,undefined,false,true);
      if(n>2){
        assert.equal(puck.progress(now+rate),1);
        assert.equal(puck.progress(now+rate/2),.5);
      }
    }
  }
  now+=100;
  const x=tick*.25;
  puck.push(++tick,x+.23,0,now,.018,{x:x+.7,z:.08,t:.35},false,true);
  puck.sample(now+35);
  assert.equal(puck.x,x+.7);
  assert.equal(puck.z,.08);
  puck.sample(now+55);
  assert(puck.x<x+.7 && puck.x>x+.23);
  puck.sample(now+100);
  assert.equal(puck.x,x+.23);
  assert.equal(puck.z,0);
});
