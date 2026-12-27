import {asset,mounted,readPack} from "./contentLibrary";

interface Metadata {samples:number;channels:number;profiles:number;actions:string[]}
export type MotionBank={
  offsets:Map<string,number>; samples:number;profiles:number; tracks:Int16Array;
  audit?:Record<string,number>
};
export function unpackMotion(info:Metadata,bytes:ArrayBuffer):MotionBank{
  const {channels,samples,profiles,actions}=info;
  if(channels!==12||!Number.isInteger(samples)||samples<2||!Number.isInteger(profiles)||profiles<1||
    bytes.byteLength!==channels*samples*profiles*actions.length*2)throw new Error("Motion pack index");
  return {samples,profiles,tracks:new Int16Array(bytes),offsets:new Map(actions.map((a,i)=>[a,i*profiles*samples*channels]))};
}
export async function loadMotionLibrary(){
  if(!mounted("Motion"))return;
  try {
    const [meta,data]=await Promise.all([
      readPack<Metadata>("Motion","clips.json"),
      fetch(asset("Motion","movements.bin")).then(r=>r.arrayBuffer())
    ]);
    const bank=unpackMotion(meta,data);
    const probe=(window as Window & {__hmMotionProbe?:Record<string,number>}).__hmMotionProbe;
    if(probe)bank.audit=probe;
    return bank;
  }catch{return undefined}
}

type Pose=(bone:string,x:number,y:number,z:number)=>void;
const slots=["Pelvis","Spine","Chest","Neck"];
/** Residual rotations in the skater's local frame, before the live grip,
 * contact and skate solves. Never move a hand target or scale the stick. */
export class MotionLayer {
  bank?:MotionBank;
  private variant=0;
  private values=new Float32Array(12);
  private rates=new Float32Array(12);
  private previous="";
  private time=0;
  private cadence=1;
  get tempo(){return this.bank?this.cadence:1}
  setPlayer(id:string,height=184,weight=89){
    let h=0;
    for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619)>>>0;
    this.variant=h;
    this.cadence=Math.max(.944,Math.min(1.062,1+(184-height)*.0019+(89-weight)*.0009+((h>>>11)%11-5)*.006));
    this.reset();
  }
  reset(){
    this.values.fill(0);
    this.rates.fill(0);
    this.previous="";
    this.time=0;
  }
  blend(pose:Pose,dt:number,name:string,phase:number,weight=1,side=1){
    const bank=this.bank;
    if(!bank)return;
    const {samples,profiles,offsets,tracks}=bank;
    if(!Number.isFinite(phase+dt+weight+side)||dt<0)return;
    if(this.previous!==name){this.previous=name;this.time=0}
    this.time+=dt;
    const index=offsets.get(name);
    if(name==="brake")phase=this.time/.54;
    const frame=Math.min(1,Math.max(0,phase))*(samples-1);
    const lo=Math.min(samples-2,Math.floor(frame)),fraction=frame-lo;
    const first=(index??0)+((this.variant%profiles)*samples+lo)*12;
    // Closed form critically damped spring. A new clip inherits the angular
    // velocity of the old one. Drive the hips first, absorb in the spine
    // and let the neck recover separately, including on low frame rates.
    const short=name==="hit"||name==="check"||name==="pass"||name==="cushion"||name==="wrist"||name==="backhand";
    const frequency=short?87:name==="glide"||name==="bench"?33:52;
    const h=Math.min(.12,dt);
    const scale=index===undefined?0:Math.min(1,Math.max(0,weight))*.0001;
    if(bank.audit&&scale>0&&dt>0)bank.audit[name]=(bank.audit[name]??0)+1;
    const v=this.values,rates=this.rates;
    for(let j=0;j<12;j+=3){
      const omega=frequency*(j===0?1.09:j===3?1:j===6?.92:.82);
      const decay=Math.exp(-omega*h);
      for(let i=j;i<j+3;i++){
        const target=(tracks[first+i]+(tracks[first+i+12]-tracks[first+i])*fraction)*scale*(i===j?1:side);
        const delta=v[i]-target;
        const impulse=(rates[i]+omega*delta)*h;
        v[i]=target+(delta+impulse)*decay;
        rates[i]=(rates[i]-omega*impulse)*decay;
      }
    }
    for(let i=0;i<4;i++){
      const j=i*3;
      if(Math.abs(v[j])+Math.abs(v[j+1])+Math.abs(v[j+2])>.0001)
        pose(slots[i],v[j],v[j+1],v[j+2]);
    }
  }
}

