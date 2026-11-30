import * as THREE from "three";
import { RINK } from "../engine/rink";
import type { Team } from "../engine/types";

/** Two uninterrupted end-zone fascia runs; leave the hinged doors clear. */
export function installClubBoards(group:THREE.Group, home:Team, away:Team, own:<T extends {dispose():void}>(item:T)=>T) {
  const canvas=document.createElement("canvas");
  canvas.width=2048;
  canvas.height=128;
  const ctx=canvas.getContext("2d");
  const texture=own(new THREE.CanvasTexture(canvas));
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=THREE.RepeatWrapping;
  texture.anisotropy=8;
  const material=own(new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  const vertices:number[]=[], uvs:number[]=[], indices:number[]=[];
  const cx=RINK.boardsX-RINK.cornerRadius, cz=RINK.boardsZ-RINK.cornerRadius;
  // Offset the panels from the boards by their thickness plus mounting clips.
  const r=RINK.cornerRadius-.16;
  for(const side of [-1,1]){
    const points:number[][]=[[17,-cz-r]];
    for(let i=0;i<=32;i++){
      const a=-Math.PI/2+i*Math.PI/64;
      points.push([cx+r*Math.cos(a),-cz+r*Math.sin(a)]);
    }
    for(let i=0;i<=32;i++){
      const a=i*Math.PI/64;
      points.push([cx+r*Math.cos(a),cz+r*Math.sin(a)]);
    }
    points.push([8,cz+r]);
    let distance=0;
    points.forEach(([x,z],i)=>{
      if(i) distance+=Math.hypot(x-points[i-1][0],z-points[i-1][1]);
      const v=vertices.length/3;
      vertices.push(side*x,.25,z,side*x,1.015,z);
      const u=side*distance/12;
      uvs.push(u,0,u,1);
      if(i) indices.push(v-2,v-1,v,v,v-1,v+1);
    });
  }
  const geometry=own(new THREE.BufferGeometry());
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  group.add(new THREE.Mesh(geometry,material));
  let previous="";
  return (goal:boolean, homeScored:boolean)=>{
    const club=goal && !homeScored ? away : home;
    const key=club.id+goal;
    if(key===previous || !ctx) return;
    previous=key;
    const c=ctx;
    c.fillStyle=goal ? club.color : "#f2f2eb";
    c.fillRect(0,0,2048,128);
    c.fillStyle=club.color;
    c.fillRect(0,0,610,128);
    c.fillStyle="#fafafa";
    c.textBaseline="middle";
    c.font="900 94px Arial,sans-serif";
    c.fillText(club.id,52,70,425);
    c.fillStyle=goal ? "#fafafa" : "#152e41";
    c.font="bold 70px Arial,sans-serif";
    c.fillText(goal ? "G O A L" : club.name.toUpperCase(),710,68,1070);
    for(let i=0;i<4;i++){
      const x=1770+i*52;
      c.beginPath(); c.moveTo(x,118); c.lineTo(x+58,10);
      c.lineWidth=16; c.strokeStyle=i%2 ? (goal?"#e8f4fa":"#a1aeb4") : club.color; c.stroke();
    }
    texture.needsUpdate=true;
  };
}
