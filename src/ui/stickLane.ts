// All dimensions in the unmirrored skater frame. Minimise collisions with
// every pad and the kick plate at once, not in roster iteration order.
export type LaneBody={x:number;z:number;r:number};
export function clearLane(aim:number,previous:number,reach:number,bodies:LaneBody[],wall?:LaneBody){
  if(!bodies.length&&!wall)return aim;
  function cost(a:number){
    const x=Math.sin(a),z=Math.cos(a);
    let loss=.38*(a-aim)**2+.22*(a-previous)**2;
    if(wall)loss+=95*Math.max(0,reach*(x*wall.x+z*wall.z)-wall.r)**2;
    for(const b of bodies){
      const t=Math.max(0,Math.min(reach,x*b.x+z*b.z));
      const d=Math.hypot(b.x-x*t,b.z-z*t);
      loss+=90*Math.max(0,b.r-d)**2;
      // Do not change sides by sweeping the stick through a nearby leg.
      const across=b.x*z-b.z*x;
      if(t>0 && t<reach && across*(b.x*Math.cos(previous)-b.z*Math.sin(previous))<0)
        loss+=.46*Math.min(1,Math.abs(a-previous)*2);
    }
    return loss;
  }
  let angle=aim,best=cost(aim);
  if(best<.0005)return aim;
  const consider=(a:number)=>{
    if(a< -1.32||a>2.05)return;
    const c=cost(a);
    if(c<best){best=c;angle=a}
  };
  consider(previous);
  for(let i=-13;i<=20;i++)consider(i*.1);
  const mid=angle;
  for(let i=-4;i<=4;i++)consider(mid+i*.02);
  return angle;
}
