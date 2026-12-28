import * as THREE from "three";
import type {TeamKit} from "./hockeyRig";

import {patternFor} from "./sweaterCharts";
export {clubDesigns,leadershipPatch,patternFor} from "./sweaterCharts";

// The Rangers' road sweater uses blue varsity letters with a red edge.
// Trace the twill as a single filled outline per glyph so counters keep
// their cutouts at a distance and the lettering needs no installed font.
export function roadScript(ctx:CanvasRenderingContext2D,blue:string,red:string){
  const blocks:Record<string,string>={
    R:"M0 0H43L54 11V43L44 53L55 84H37L26 55H17V84H0Z M17 15V40H36L38 38V17L36 15Z",
    A:"M-3 84L13 0H42L58 84H40L37 67H18L15 84Z M20 52H35L28 15H27Z",
    N:"M0 84V0H17L38 47V0H54V84H38L16 37V84Z",
    G:"M0 11L11 0H44L55 11V27H38V18L35 15H20L17 18V66L20 69H35L38 66V52H27V37H55V73L44 84H11L0 73Z",
    E:"M0 0H51V15H17V34H45V49H17V69H51V84H0Z",
    S:"M0 11L11 0H42L53 11V26H36V18L33 15H20L17 18V31L20 34H43L54 45V73L43 84H11L0 73V58H17V66L20 69H34L37 66V52L34 49H11L0 38Z"
  };
  ctx.save();
  ctx.lineJoin="round";
  ctx.lineWidth=7;
  ctx.strokeStyle=red;
  ctx.fillStyle=blue;
  for(const [i,letter] of [..."RANGERS"].entries()){
    const shape=new Path2D(blocks[letter]);
    ctx.save();
    ctx.translate(23+68*i,38+58*i);
    ctx.transform(1,0,-.116,1,6,0);
    ctx.stroke(shape);
    ctx.fill(shape,"evenodd");
    ctx.restore();
  }
  ctx.restore();
}

// A single, shared two-row dye map per team. Coordinates are physical
// measurements of the unposed garment, so a bent elbow can't slide a stripe.
export function makeBands(kit:TeamKit,stocking=false){
  const p=patternFor(kit);
  const width=stocking?256:768;
  const bytes=new Uint8Array(width*(stocking?1:2)*4);
  const band=(colors:string[],offset:number,below:string,above:string)=>{
    const i=Math.floor(offset+colors.length*.5);
    return i<0?below:colors[i]??above;
  };
  const put=(index:number,hex:string)=>{
    const dye=parseInt(hex.slice(1),16);
    bytes[index*4]=dye>>16;bytes[index*4+1]=dye>>8;bytes[index*4+2]=dye;bytes[index*4+3]=255;
  };
  for(let i=0;i<width;i++){
    if(stocking){
      const h=1-(i+.5)/width;
      put(i,band(p.sock,(h-.262)*48,kit.socks,kit.socks));
    }else{
      const mm=i+.5;
      const waist=band(p.hem,(mm-90)/10,p.edge,kit.jersey);
      put(i,band(p.hoop,(mm-458)/10,waist,kit.jersey));
      put(i+width,band(p.sleeve,(mm-203)/11,p.cuff,kit.abbr==="DET"&&p.road?kit.trim:kit.jersey));
    }
  }
  const tex=new THREE.DataTexture(bytes,stocking?1:width,stocking?width:2);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=stocking?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
  tex.generateMipmaps=stocking;
  tex.needsUpdate=true;
  return tex;
}
