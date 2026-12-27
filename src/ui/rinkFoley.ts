import {asset,mounted} from "./contentLibrary";

const sounds=["seats","roar","hit","pass","trap","shot","stride","drive","carve","brake","horn","wall","glass","mitt","gasp","net","draw","pad","bench"] as const;
type Sound=typeof sounds[number];

/** One dry effects bank and one home horn. The continuous track and impacts
 * have independent gain stages so a whistle or replay won't pump the mix. */
export class RinkFoley {
  private bank=new Map<Sound,AudioBuffer>();
  private voices=new Set<AudioBufferSourceNode>();
  private cancel=new AbortController();
  private outlet:GainNode;
  private seats?:GainNode;
  private cutAt=0;
  private step=0;
  private live=false;
  readonly ready:Promise<void>;

  constructor(private ctx:AudioContext, destination:GainNode, club:string) {
    this.outlet=ctx.createGain();
    this.outlet.connect(destination);
    this.ready=mounted("Sound")?Promise.all(sounds.map(async sound=>{
      try{
        const file=sound==="horn"?"horn-"+club:sound;
        const data=await fetch(asset("Sound",file+".wav"),{signal:this.cancel.signal});
        if(!data.ok || this.cancel.signal.aborted)return;
        const clip=await ctx.decodeAudioData(await data.arrayBuffer());
        if (this.cancel.signal.aborted)return;
        this.bank.set(sound,clip);
        if(sound==="seats"){
          const track=ctx.createBufferSource();
          track.buffer=clip;
          track.loop=true;
          this.seats=ctx.createGain();
          this.seats.gain.value=0;
          track.connect(this.seats).connect(this.outlet);
          this.running(this.live);
          this.voices.add(track);
          track.start();
        }
      }catch{ /* The procedural arena remains available in compact builds. */ }
    })).then(()=>{}):Promise.resolve();
  }
  running(on:boolean){
    this.live=on;
    this.seats?.gain.setTargetAtTime(on?.38:.20,this.ctx.currentTime,.51);
  }
  play(name:Sound,level:number,pan=0,rate=1) {
    const buffer=this.bank.get(name);
    if(!buffer || this.voices.size>=12 || this.cancel.signal.aborted)return false;
    const source=this.ctx.createBufferSource();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    const gain=this.ctx.createGain();
    gain.gain.value=level;
    source.connect(gain);
    const stereo=pan?this.ctx.createStereoPanner():undefined;
    if(stereo){stereo.pan.value=Math.min(.74,Math.max(-.74,pan));gain.connect(stereo).connect(this.outlet)}
    else gain.connect(this.outlet);
    source.onended=()=>{
      source.disconnect();stereo?.disconnect();gain.disconnect();
      this.voices.delete(source);
    };
    this.voices.add(source);
    source.start();
    return true;
  }
  blades(load:number,speed:number,pan:number) {
    const now=this.ctx.currentTime;
    if(!this.live||now<this.cutAt||speed<1.6||!this.bank.has("stride"))return;
    const c=load>.47?"brake":load>.21?"carve":this.step++%2?"drive":"stride";
    this.cutAt=now+(c==="brake"?1.43:c==="carve"?.83:Math.max(.32,.68-.036*speed));
    this.play(c,Math.min(.122,.032+.006*speed+.08*load),pan,.93+Math.min(.22,speed*.017));
  }
  dispose(){
    this.cancel.abort();
    this.bank.clear();
    this.outlet.gain.setTargetAtTime(0,this.ctx.currentTime,.075);
    for(const node of this.voices)node.stop(this.ctx.currentTime+.36);
    this.voices.clear();
    window.setTimeout(()=>this.outlet.disconnect(),470);
  }
}

