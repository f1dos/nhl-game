// Time is relative to the disc reaching the dot (negative before contact).
// Only the load varies between centres. Neither knows the winner early.
const ramp=(t:number,a:number,b:number)=>{
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
};
export function drawStance(t:number,seed:number,won=false){
  const lead=.095*Math.sin(seed*13.4);
  const settle=ramp(t,-1.62+lead,-.84+lead);
  const push=ramp(t,-.53+lead*.46,-.078);
  const low=ramp(t,-.24,-.01);
  const tap=ramp(t,-.94+lead,-.77+lead)*(1-ramp(t,-.75+lead,-.53+lead));
  const sweep=ramp(t,.008,.23);
  const recover=ramp(t,won?.22:.165,.44);
  const planted=1-recover;
  const torque=(won?1:.61)*sweep*planted;
  const coil=(.55*settle+.45*push)*(1-sweep)*planted;
  return {planted,coil,torque,tap,
    depth:(.042+.045*settle+.053*push+.014*low-.012*tap)*planted,
    dip:(.045*settle+.157*push+.044*low-.043*tap)*planted,
    wrist:(.46*push+.54*low)*(1-sweep),
    watch:ramp(t,-1.4,-.78)*(1-ramp(t,-.55,-.12)),
  };
}
