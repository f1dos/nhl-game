import * as THREE from "three";
import type {TeamKit} from "./hockeyRig";

import {patternFor} from "./sweaterCharts";
export {clubDesigns,leadershipPatch,patternFor} from "./sweaterCharts";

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
