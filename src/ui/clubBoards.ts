import * as THREE from "three";
import {homeRink} from "./homeRinks";
import { RINK } from "../engine/rink";
import type { Team } from "../engine/types";

/** The art is cut at the two gate pivots. A line change opens the
 * actual printed leaf instead of walking through a floating banner. */
export function dressBenchBoards(group:THREE.Group,doors:THREE.Group[],home:Team,away:Team,own:<T extends {dispose():void}>(item:T)=>T){
  for(const end of [-1,1]){
    const face=end<0;
    const half=face?17.01:8.01;
    const canvas=document.createElement("canvas");
    const width=canvas.width=face?4096:2048;
    canvas.height=128;
    const c=canvas.getContext("2d");if(!c)continue;
    const white="#f1f3f5",ink="#101c29";
    c.fillStyle=white;c.fillRect(0,0,width,128);
    c.textAlign="center";c.textBaseline="middle";
    function type(text:string,start:number,w:number,sz:number,color:string){
      if(!c)return;
      c.font="italic 1000 "+sz+"px Arial,sans-serif";
      c.fillStyle=color;c.fillText(text,start+w*.5,68,w*.91);
    }
    const sign=(x:number,w:number,brand:string,color:string)=>{
      c.save();c.translate(x,0);
      c.fillStyle=color;c.beginPath();c.moveTo(44,0);c.lineTo(w,0);c.lineTo(w-44,128);c.lineTo(0,128);c.fill();
      type(brand,42,w-84,87,white);
      c.restore();
    };
    if(face){
      for(const [j,club] of [home,away].entries()){
        const off=j*2048;
        type(club.city.toUpperCase(),off+18,575,78,ink);
        sign(off+600,840,j?"NORTH 27":"ICE LAB",club.color);
        type(j?"SUMMIT":"RINKSIDE",off+1440,564,86,j?ink:home.color);
      }
    }else{
      sign(30,670,"ICE LAB",ink);
      type(home.id+"  •  "+away.id,695,640,86,home.color);
      sign(1348,670,"FAST ICE","#be1833");
    }
    boardWear(c,width);
    const tex=own(new THREE.CanvasTexture(canvas));
    tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
    const finish=own(new THREE.MeshBasicMaterial({map:tex}));
    finish.color.multiplyScalar(1.63);
    const strip=(parent:THREE.Group,start:number,stop:number,offset:number,z:number)=>{
      const geo=own(new THREE.PlaneGeometry(stop-start,.842));
      const uv=geo.attributes.uv;
      const from=.5+(face?start:-stop)/(2*half);
      for(let j=0;j<uv.count;j++)uv.setX(j,from+uv.getX(j)*(stop-start)/(2*half));
      const rail=new THREE.Mesh(geo,finish);
      if(!face)rail.rotation.y=Math.PI;
      rail.position.set((start+stop)/2-offset,.63,z);
      parent.add(rail);
    };
    if(face){
      let from=-half;
      for(const door of doors){
        const x=door.position.x;
        strip(group,from,x-.006,0,-13.152);
        strip(door,x+.006,x+1.344,x,.048);
        from=x+1.356;
      }
      strip(group,from,half,0,-13.152);
    }else strip(group,-half,half,0,13.07);
  }
}

function boardWear(c:CanvasRenderingContext2D,width:number){
  const shade=c.createLinearGradient(0,0,0,128);
  shade.addColorStop(0,"rgba(4,17,26,.21)");shade.addColorStop(.14,"rgba(30,53,70,.01)");
  shade.addColorStop(.82,"rgba(0,0,0,0)");shade.addColorStop(1,"rgba(59,54,38,.103)");
  c.fillStyle=shade;c.fillRect(0,0,width,128);
  let seed=127;
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<width*.70;i++){
    const x=r()*width,y=128*(1-r()**2.5);
    c.strokeStyle="rgba(23,26,34,"+(.05+.19*r())+")";
    c.lineWidth=.21+r()**4*1.5;
    c.beginPath();c.moveTo(x,y);c.lineTo(x+r()**3*16,y+(r()-.5)*8);c.stroke();
  }
  for(let x=0;x<width;x+=320){
    c.fillStyle="rgba(18,30,39,.2)";c.fillRect(x,0,1.3,128);
    c.fillStyle="rgba(220,230,233,.3)";c.fillRect(x+1.3,0,.92,128);
    for(const y of [6,121])for(const dx of [-5,5]){
      c.fillStyle="rgba(2,9,24,.4)";c.beginPath();c.arc(x+dx,y,1.4,0,6.29);c.fill();
    }
  }
}

/** Two uninterrupted end-zone fascia runs; leave the hinged doors clear. */
export function installClubBoards(group:THREE.Group, home:Team, away:Team, own:<T extends {dispose():void}>(item:T)=>T) {
  const canvas=document.createElement("canvas");
  canvas.width=4096;
  canvas.height=128;
  const ctx=canvas.getContext("2d");
  const texture=own(new THREE.CanvasTexture(canvas));
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=THREE.RepeatWrapping;
  texture.anisotropy=8;
  const material=own(new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  material.color.multiplyScalar(1.66);
  const vertices:number[]=[], uvs:number[]=[], indices:number[]=[];
  const cx=RINK.boardsX-RINK.cornerRadius, cz=RINK.boardsZ-RINK.cornerRadius;
  // Offset the panels from the boards by their thickness plus mounting clips.
  const r=RINK.cornerRadius-.122;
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
      const u=side*distance/24;
      uvs.push(u,0,u,1);
      if(i) indices.push(v-2,v-1,v,v,v-1,v+1);
    });
  }
  const geometry=own(new THREE.BufferGeometry());
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  group.add(new THREE.Mesh(geometry,material));
  const house=homeRink(home.id);
  let previous="";
  return (goal:boolean, homeScored:boolean)=>{
    const club=goal && !homeScored ? away : home;
    const key=club.id+goal;
    if(key===previous || !ctx) return;
    previous=key;
    const c=ctx;
    const dark="#0b2035",white="#eff3f5";
    const band=(x:number,w:number,color:string)=>{
      c.fillStyle=color;c.fillRect(x,0,w,128);
    };
    const slash=(x:number,w:number,color:string)=>{
      c.fillStyle=color;c.beginPath();c.moveTo(x,128);c.lineTo(x+65,0);
      c.lineTo(x+w+65,0);c.lineTo(x+w,128);c.fill();
    };
    const word=(s:string,x:number,width:number,px:number,color:string)=>{
      c.font="italic 900 "+px+"px Arial, sans-serif";
      c.fillStyle=color;c.textAlign="center";c.textBaseline="middle";
      c.fillText(s,x,70,width);
    };
    band(0,4096,goal?club.color:white);
    if(goal){
      for(let x=0;x<4096;x+=1024){
        slash(x+24,44,white);slash(x+90,22,white);
        word(club.id,x+323,236,92,white);word("G O A L",x+725,506,105,white);
      }
    }else{
      // Four graphic identities on a single atlas and draw call.
      band(0,620,club.color);slash(601,24,club.color);slash(647,16,club.color);
      for(let i=0;i<3;i++)slash(41+i*58,33,white);
      word(club.id,409,290,111,white);
      c.fillStyle="#d41d36";c.beginPath();
      for(const [x,y] of [[748,109],[843,16],[916,109],[871,109],[840,69],[802,109]])
        c.lineTo(x,y);
      c.closePath();c.fill();
      word(club.city.toUpperCase(),1172,485,94,dark);
      word(house.name.toUpperCase(),1998,1005,84,club.color);
      band(2605,821,dark);slash(2541,66,dark);
      for(let i=0;i<3;i++)slash(2639+i*58,40,i===1?house.trim:white);
      word(club.name.toUpperCase(),3097,492,93,white);
      slash(3426,12,club.color);slash(3458,28,club.color);
      word("NORTH 27",3798,433,88,dark);
    }
    const edge=c.createLinearGradient(0,0,0,128);
    edge.addColorStop(0,"rgba(4,10,22,.20)");edge.addColorStop(.14,"rgba(0,0,0,0)");
    edge.addColorStop(.78,"rgba(0,0,0,0)");edge.addColorStop(1,"rgba(6,15,28,.12)");
    c.fillStyle=edge;c.fillRect(0,0,4096,128);
    for(let i=0;i<4096;i+=512){
      band(i,2,"rgba(0,0,0,.26)");
      for(const y of [10,118])c.fillRect(i+8,y,3,3);
    }
    boardWear(c,4096);
    texture.needsUpdate=true;
  };
}
