import {clamp} from "./random";

export const FIGHT_LENGTH=10.6;
export const CELEBRATION_LENGTH=12.4;
export const LINE_START=3.65;
export const BOUTS_PER_GAME=.23;

export interface Fight {
  a:string;
  b:string;
  x:number;
  z:number;
  angle:number;
  style:number;
}

// One independent opportunity per period. Wait for an opposed shoulder
// challenge; never interrupt a shot, a power play, or an empty-net rush.
export function fightSchedule(seed:number){
  const times:number[]=[];
  function roll(){
    seed=(seed+0x6d2b79f5)|0;
    let n=Math.imul(seed^(seed>>>15),1|seed);
    n^=n+Math.imul(n^(n>>>7),61|n);
    return ((n^(n>>>14))>>>0)/4294967296;
  }
  for(let i=0;i<3;i++){
    if(roll()<BOUTS_PER_GAME/3)times.push(i*1200+25+roll()*870);
  }
  return times;
}

export function ramp(v:number){
  const t=clamp(v,0,1);
  return t*t*(3-2*t);
}

// Animation and skate paths use the same release and recoil clock.
const exchanges=[
  [2.28,3.04,3.55,4.87,6.12],
  [2.02,2.64,3.93,5.17,5.88,6.55],
  [2.64,3.33,4.61,5.26,6.38],
];
export function fightBeat(t:number,index:number,style:number){
  let load=0,extend=0,recoil=0,hook=0,cover=0,dodge=0,cross=0,drive=0;
  const beats=exchanges[style%3];
  for(let n=0;n<beats.length;n++){
    const d=t-beats[n];
    const puncher=(n+Number(n>=2 && style%3===0)+(style>>1))%2;
    // Mix a short straight, a looping outside hand and a body shot.
    // The defender sees the shoulder load first. A guarded punch moves
    // his forearm, while a clean one transfers through the skates.
    const type=(n*2+style+Math.floor(n/3))%4;
    const guarded=type===1;
    const changeLevel=type===3;
    const turn=ramp((d+.33)/.29)*(1-ramp((d-.04)/.32));
    if(index===puncher){
      load+=ramp((d+.41)/.22)*(1-ramp((d+.19)/.16));
      extend+=ramp((d+.18)/.18)*(1-ramp(d/.29));
      drive+=turn;
      if(type===2)hook+=ramp((d+.29)/.22)*(1-ramp((d+.065)/.26));
      if(changeLevel)cross+=turn;
    }else{
      const answer=ramp((d+.22)/.17)*(1-ramp((d-.04)/.35));
      if(guarded)cover+=answer;
      dodge+=answer*(guarded?.87:changeLevel?-.39:.29);
      recoil+=(guarded?.34:changeLevel?.64:1)*ramp((d+.04)/.16)*(1-ramp((d-.12)/.37));
    }
  }
  const lock=ramp((t-.97)/.84)*(1-ramp((t-7)/.88));
  const guard=ramp((t-.24)/.68)*(1-ramp((t-7.35)/.97));
  const tie=lock*(1-Math.max(extend,load,recoil,cover,drive));
  const fatigue=ramp((t-3.1)/3.9)*guard;
  return {guard,lock,load,extend,recoil,hook,cross,cover,dodge,drive,tie,fatigue,
    pull:lock*Math.sin(t*5.13+style+index*Math.PI),
    split:ramp((t-7.05)/1.31)};
}

export function fightAxis(f:Fight,t:number){
  return f.angle+((f.style&1)?1:-1)*(.64*ramp(t/2.5)+.46*Math.sin(t*1.72)*ramp(t/2)+.78*ramp((t-3.2)/3.7));
}
