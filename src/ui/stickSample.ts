import type {StickPlay} from "../engine/bladeCarry";

// Playback reads the same world-space substeps that decided possession.
// The puck track only supplies the small timebase correction at a late tick.
// This code knows nothing about the rendered player's skeleton or blade.
export function sampleCarry(play:StickPlay,u:number,track:{x:number;z:number}){
  const a=play.path;
  const last=a.length-5;
  const t=u*(last/5);
  const i=Math.min(Math.floor(t)*5,last-5);
  const f=t-i/5;
  const read=(k:number)=>a[i+k]+(a[i+5+k]-a[i+k])*f;
  const dx=track.x-(a[0]+u*(a[last]-a[0]));
  const dz=track.z-(a[1]+u*(a[last+1]-a[1]));
  return {x:read(0)+dx,z:read(1)+dz,y:.018,
    blade:{x:read(2)+dx,z:read(3)+dz,lift:read(4)}};
}
