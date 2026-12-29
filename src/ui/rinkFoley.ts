import {asset,mounted} from "./contentLibrary";
import {IceMicrophones} from "./iceMicrophones";

const builtIn=["seats","roar","chance","hit","pass","trap","shot","stride","drive","push","carve",
  "brake","stop","glide","horn","wall","glass","mitt","net","draw","pad","bench"] as const;
type Sound=typeof builtIn[number] | "gasp";
const bundled=(name:string)=>new URL(`../assets/rink/${name}.wav`,import.meta.url).href;

/** The close microphones are part of the base game. Keep the optional
 * club horn if installed, including its original roof response. */
export class RinkFoley {
  private bank=new Map<Sound,AudioBuffer>();
  private voices=new Set<AudioBufferSourceNode>();
  private cancel=new AbortController();
  private outlet:GainNode;
  private seats?:GainNode;
  private glide?:GainNode;
  private gliding=0;
  private live=false;
  private lastChance=-10;
  private chance?:GainNode;
  private lastGoal=-10;
  private hornPitch=1;
  readonly rink=new IceMicrophones();
  readonly ready:Promise<void>;

  constructor(private ctx:AudioContext, destination:GainNode, club:string) {
    this.outlet=ctx.createGain();
    this.outlet.connect(destination);
    const clubPack=mounted("Sound");
    const read=async(url:string)=>{
      const data=await fetch(url,{signal:this.cancel.signal});
      if(!data.ok || this.cancel.signal.aborted)throw Error("Rink audio unavailable");
      return ctx.decodeAudioData(await data.arrayBuffer());
    };
    const load=async(sound:Sound)=>{
      try{
        let clip:AudioBuffer | undefined;
        if(clubPack && (sound==="horn"||sound==="gasp")){
          try{clip=await read(asset("Sound",sound==="horn"?"horn-"+club+".wav":"gasp.wav"));}
          catch{ /* A new expansion team may not have a dedicated horn. */ }
        }
        if(!clip && !this.cancel.signal.aborted && sound!=="gasp"){
          clip=await read(bundled(sound));
          if(sound==="horn"){
            let seed=0;
            for(const ch of club)seed=(seed*31+ch.charCodeAt(0))%23;
            this.hornPitch=.89+seed*.01;
          }
        }
        if (!clip||this.cancel.signal.aborted)return;
        this.bank.set(sound,clip);
        if(sound==="seats"||sound==="glide"){
          const track=ctx.createBufferSource(),gain=ctx.createGain();
          track.buffer=clip;track.loop=true;gain.gain.value=0;
          track.connect(gain).connect(this.outlet);
          this.voices.add(track);
          track.start();
          if(sound==="seats"){this.seats=gain;this.running(this.live);}
          else this.glide=gain;
        }
      }catch{ /* The procedural arena remains available in compact builds. */ }
    };
    this.ready=Promise.all([...builtIn.map(load),clubPack?load("gasp"):undefined]).then(()=>{});
  }
  get hasCrowd(){return !!this.seats}
  running(on:boolean){
    this.live=on;
    this.seats?.gain.cancelScheduledValues(this.ctx.currentTime);
    if(!on){this.rink.reset();this.gliding=0;this.glide?.gain.setTargetAtTime(0,this.ctx.currentTime,.065);}
    this.seats?.gain.setTargetAtTime(on?.38:.20,this.ctx.currentTime,.51);
  }
  excitement(amount:number,attack:number,hold:number,release:number){
    const g=this.seats?.gain;
    if(!g||!this.live)return;
    const t=this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value,t);
    const peak=.38+.21*amount;
    g.linearRampToValueAtTime(peak,t+attack);
    g.setValueAtTime(peak,t+attack+hold);
    g.linearRampToValueAtTime(.38,t+attack+hold+release);
  }
  nearMiss(danger:number){
    const now=this.ctx.currentTime;
    if(now-this.lastChance<5||now-this.lastGoal<6)return;
    if(this.play("chance",.21+.29*danger,0,.98))this.lastChance=now;
  }
  goal(home:boolean){
    const t=this.ctx.currentTime;
    if(t-this.lastGoal<1.6)return;
    this.lastGoal=t;
    this.chance?.gain.setTargetAtTime(0,t,.08);
    if(home){
      this.play("roar",.91);
      return this.play("horn",.55,0,this.hornPitch,.28);
    }else if(!this.play("gasp",.38)){
      this.play("chance",.21,0,.83);
    }
  }
  play(name:Sound,level:number,pan=0,rate=1,delay=0) {
    const buffer=this.bank.get(name);
    // Reserve room for a sudden goal even during a crowded crease scramble.
    if(!buffer || this.cancel.signal.aborted || this.voices.size>=14 ||
        (this.voices.size>=12 && name!=="horn" && name!=="roar"))return false;
    const source=this.ctx.createBufferSource();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    const gain=this.ctx.createGain();
    gain.gain.value=level;
    if(name==="chance")this.chance=gain;
    source.connect(gain);
    const stereo=pan?this.ctx.createStereoPanner():undefined;
    if(stereo){stereo.pan.value=Math.min(.74,Math.max(-.74,pan));gain.connect(stereo).connect(this.outlet)}
    else gain.connect(this.outlet);
    source.onended=()=>{
      source.disconnect();stereo?.disconnect();gain.disconnect();
      this.voices.delete(source);
      if(this.chance===gain)this.chance=undefined;
    };
    this.voices.add(source);
    source.start(this.ctx.currentTime+delay);
    return true;
  }
  beginEdges(cut:boolean){
    if(cut)this.rink.reset();
    this.rink.begin(this.ctx.currentTime);
    return this.rink;
  }
  endEdges(){
    if(!this.live)return;
    const m=this.rink;
    const cut=m.finish();
    if(cut && this.voices.size<9)this.play(cut,m.level,m.pan,m.rate);
    if(Math.abs(this.gliding-m.glide)>.035 || (!m.glide && this.gliding)){
      this.gliding=m.glide;
      this.glide?.gain.setTargetAtTime(.079*m.glide,this.ctx.currentTime,.12);
    }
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
