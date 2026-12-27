import * as THREE from "three";
import { mounted, picture } from "./contentLibrary";
import { clubTitle } from "../engine/worldRules";
import {housePoint,type HomeRink} from "./homeRinks";
import type {Team} from "../engine/types";

type Own=<T extends {dispose():void}>(x:T)=>T;
type Point=THREE.Vector3;
const point=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const TAU=Math.PI*2;

// One indexed batch for all painted steel, inset lamps and suite glass.
// Build during arena loading only. No per-seat materials or per-frame loops.
class Structure {
  private positions:number[]=[];
  private colors:number[]=[];
  private indices:number[]=[];
  private palette=new Map<string,THREE.Color>();
  face(a:Point,b:Point,c:Point,d:Point,rgb:string,shade=1){
    const n=this.positions.length/3;
    let col=this.palette.get(rgb);
    if(!col){col=new THREE.Color(rgb);this.palette.set(rgb,col)}
    for(const p of [a,b,c,d]){
      this.positions.push(p.x,p.y,p.z);
      this.colors.push(col.r*shade,col.g*shade,col.b*shade);
    }
    this.indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  bar(a:Point,b:Point,w:number,h:number,rgb:string,power=1){
    const line=b.clone().sub(a).normalize();
    const out=point(-line.z,0,line.x);
    if(out.lengthSq()<1e-6)out.set(1,0,0);
    out.setLength(w*.5);
    const up=out.clone().cross(line).setLength(h*.5);
    const ends=(v:Point)=>[v.clone().sub(out).sub(up),v.clone().add(out).sub(up),
      v.clone().add(out).add(up),v.clone().sub(out).add(up)];
    const u=ends(a),v=ends(b);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      this.face(u[i],v[i],v[j],u[j],rgb,power*[.58,.85,1,.74][i]);
    }
    this.face(u[0],u[1],u[2],u[3],rgb,.65*power);
    this.face(v[3],v[2],v[1],v[0],rgb,.8*power);
  }
  bake(own:Own,name:string,group:THREE.Group){
    const g=own(new THREE.BufferGeometry());
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    const mesh=new THREE.Mesh(g,own(new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true})));
    mesh.name=name;group.add(mesh);
  }
}

// Arc-length parameterisation keeps the lettering the same width around
// the bends. The stand generator uses corner centres at (21.5, 4.5).
function rail(t:number,z:number,y:number,v:HomeRink){
  const r=z-4.5,h=21.5,k=4.5,arc=r*Math.PI*.5;
  let d=t*(4*h+4*k+4*arc);
  const a=Math.floor(d/(2*h+2*k+2*arc)),sign=a%2===0?1:-1;
  d-=a*(2*h+2*k+2*arc);
  let u:number,w:number;
  if(d<2*h){u=d-h;w=z}
  else if((d-=2*h)<arc){u=h+r*Math.sin(d/r);w=k+r*Math.cos(d/r)}
  else if((d-=arc)<2*k){u=h+r;w=k-d}
  else {d-=2*k;u=h+r*Math.cos(d/r);w=-k-r*Math.sin(d/r)}
  return point(...housePoint(v,sign*u,y,sign*w));
}

function gallery(v:HomeRink,home:Team,own:Own,group:THREE.Group){
  const canvas=document.createElement("canvas");
  const pixelScale=mounted("Rinks")?2:1;
  canvas.width=2048*pixelScale;canvas.height=96*pixelScale;
  const c=canvas.getContext("2d");
  c?.scale(pixelScale,pixelScale);
  let marquee:HTMLImageElement|null=null;
  const map=own(new THREE.CanvasTexture(canvas));
  map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;map.anisotropy=8;
  const paint=(goal:boolean)=>{
    if(!c)return;
    if(marquee&&!goal){
      c.drawImage(marquee,0,0,2048,96);map.needsUpdate=true;return;
    }
    const bg=c.createLinearGradient(0,0,2048,0);
    const color=goal?v.trim:home.color;
    bg.addColorStop(0,"#080f1c");bg.addColorStop(.24,color);bg.addColorStop(.48,"#0a1422");
    bg.addColorStop(.82,color);bg.addColorStop(1,"#080f1c");
    c.fillStyle=bg;c.fillRect(0,0,2048,96);
    c.fillStyle=v.trim;c.fillRect(0,0,2048,4);c.fillRect(0,92,2048,4);
    for(const x of [6,936,1910])for(let i=0;i<4;i++){
      const a=x+i*28;
      c.beginPath();c.moveTo(a,87);c.lineTo(a+31,9);c.lineTo(a+48,9);c.lineTo(a+17,87);
      c.fillStyle=i%2?v.trim:"#f0f8ff";c.fill();
    }
    c.textAlign="center";c.textBaseline="middle";
    c.fillStyle="#ffffff";c.font="900 italic 69px Arial, sans-serif";
    c.fillText(goal?"GOAL!":clubTitle(home).toUpperCase(),523,51,735);
    c.font="700 60px Arial, sans-serif";
    c.fillText(goal?home.name.toUpperCase():v.name.toUpperCase(),1480,51,765);
    c.fillStyle="rgba(0,0,0,.16)";
    for(let j=0;j<96;j+=4)c.fillRect(0,j,2048,1);
    map.needsUpdate=true;
  };
  paint(false);
  const deck=new Structure(),positions:number[]=[],indices:number[]=[],uv:number[]=[];
  const bands=[[31.65,7.99,.89,12]];
  if(v.fascia>=2)bands.push([22.78,3.54,.44,18]);
  if(v.fascia>=3)bands.push([48.72,19.12,.64,20]);
  for(const [z,y,height,copies] of bands){
    const start=positions.length/3,n=192;
    for(let i=0;i<=n;i++){
      const t=i/n;
      for(let edge=0;edge<=1;edge++){
        const p=rail(t,z,y+height*edge,v);positions.push(p.x,p.y,p.z);
        uv.push(-copies*t,edge);
      }
      if(!i)continue;
      const a=start+2*i;
      indices.push(a-2,a-1,a,a,a-1,a+1);
      const prev=(i-1)/n;
      for(const row of [y-.075,y+height+.075])
        deck.bar(rail(prev,z,row,v),rail(t,z,row,v),.23,.145,"#182333");
    }
  }
  const geo=own(new THREE.BufferGeometry());
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  const leds=new THREE.Mesh(geo,own(new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,toneMapped:false})));
  leds.name="Home ribbon • "+v.name;group.add(leds);
  // Individual club suites and window mullions above the upper deck.
  const bays=v.bays*2;
  for(let i=0;i<bays;i++){
    const at=(u:number,y:number,r=48.95)=>rail((i+u)/bays,r,y,v);
    deck.bar(at(0,21.21),at(1,21.21),.55,.29,"#283345");
    deck.bar(at(0,19.66),at(0,21.2),.2,.18,"#0b111c");
    for(let j=0;j<4;j++){
      const l=.04+j*.24,r=l+.224;
      const warm=Math.sin(i*37.31+j*.648);
      deck.face(at(l,19.68),at(l,21.06),at(r,21.06),at(r,19.68),warm<-.26?"#102134":"#b29673",.27+.21*warm);
      deck.face(at(l,20.86,48.85),at(l,20.94,48.85),at(r,20.94,48.85),at(r,20.86,48.85),"#ffe6bc",.67+.4*warm);
    }
    deck.bar(at(.14,9.12,31.69),at(.91,9.12,31.69),.095,.055,v.trim);
  }
  deck.bake(own,"Club boxes • "+v.name,group);
  let celebration=false;
  const ready=picture("Rinks",home.id+"-led.png").then(img=>{
    marquee=img;if(img&&!celebration)paint(false)
  });
  return {ready,update:(goal:boolean)=>{
    if(goal!==celebration){celebration=goal;paint(goal)}
  }};
}

function rafters(v:HomeRink,steel:Structure){
  const ring=v.rig==="bridge",saddle=v.rig==="saddle";
  const height=(x:number,z:number)=>saddle?24.6+3.1*(x/39)**2-2.7*(z/27)**2:
    Math.min(28.02,v.roof-1)-(ring?3:2.1)*Math.hypot(x/53,z/37);
  const rad=(t:number,s:number)=>{
    const x=Math.cos(t)*s*53,z=Math.sin(t)*s*37;
    return point(x,height(x,z),z);
  };
  if(v.trusses==="timber"){
    // Four intersecting timber roof slopes. The diagonal trusses are built
    // into the same opaque batch as the rafters, with no additional draw call.
    const rib=(x:number,z:number)=>point(x,29.3-7.9*Math.min(Math.abs(x)/43,Math.abs(z)/32),z);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const corner=rib(43*sx,32*sz);
      steel.bar(corner,rib(0,0),1.22,1.14,"#d69d63",.92);
      for(let j=0;j<20;j++){
        const a=j/20,b=(j+1)/20;
        for(const cross of [false,true]){
          const line=(u:number)=>cross?rib(43*sx,32*sz*u):rib(43*sx*u,32*sz);
          const joint=(u:number)=>rib(43*sx*u,32*sz*u);
          steel.face(line(a),line(b),joint(b),joint(a),j%2?"#67432f":"#744c35");
          steel.bar(line(a),joint(a),.28,.6,"#d8a76a",.8);
        }
      }
      steel.bar(corner,point(corner.x,13.4,corner.z),1.25,1.1,"#8c6140");
    }
  }else if(v.trusses==="steel-arch"){
    for(const s of [-1,1]){
      const arch=(u:number,offset:number)=>point(49*u,28.6-6.2*u*u+offset,s*4.8);
      for(let j=-16;j<16;j++){
        const a=j/16,b=(j+1)/16;
        for(const h of [0,-1.55])steel.bar(arch(a,h),arch(b,h),.46,.34,"#8999a7");
        steel.bar(arch(a,j%2?0:-1.55),arch(b,j%2?-1.55:0),.14,.18,"#c1d6e0");
        if(j%2===0)steel.bar(arch(a,0),point(a*49,21.7,33*s),.16,.22,"#556778");
      }
    }
  }else if(ring || saddle){
    // A ribbed circular suspension roof in NY and opposing curvatures
    // of the saddle over the ice in Calgary.
    for(let n=0;n<v.bays;n++){
      const a=n*TAU/v.bays,b=(n+1)*TAU/v.bays;
      for(let j=1;j<=6;j++){
        const s=j/6,u=s-.166;
        const p=rad(a,s),q=rad(a,u);
        steel.face(p,q,rad(b,u),rad(b,s),ring?"#453d35":"#242a3b",.58+.32*s);
        steel.bar(p,q,.18,.21,ring?"#988a6b":"#64748b");
      }
    }
  }else{
    const n=v.rig==="canopy"?8:6;
    for(let i=-n;i<=n;i++){
      const x=i*39/n;
      for(const sign of [-1,1]){
        const end=point(x,height(x,29),sign*29);
        const mid=point(x,height(x,0),0);
        const bottom=point(x,height(x,0)-1.21,0);
        steel.bar(mid,end,.22,.21,"#45505e");
        steel.bar(bottom,end,.20,.23,"#303a47");
        for(let q=1;q<=8;q++)
          steel.bar((q%2?mid:bottom).clone().lerp(end,(q-1)/8),(q%2?bottom:mid).clone().lerp(end,q/8),.098,.097,"#6e7c89");
      }
    }
  }
  // Outer lighting gantries follow the bowl. Over the ice, distinguish
  // radial fan roofs, transverse banks and box trusses with long rails.
  const {grid,trim}=v;
  const power=(x:number,p:number)=>Math.sign(x)*Math.abs(x)**p;
  const belt=(angle:number,scale:number)=>{
    const exponent=grid==="dome"?1:grid==="arch"?.76:.46;
    const x=power(Math.cos(angle),exponent)*scale*50;
    const z=power(Math.sin(angle),exponent)*scale*35;
    return point(x,height(x,z)-1.5,z);
  };
  const bank=(a:Point,b:Point,tint:string,accent:boolean)=>{
    const delta=b.clone().sub(a);
    const step=point(delta.z,0,-delta.x).setLength(.31);
    steel.bar(a,b,.80,.38,"#1a2636");
    for(const s of [-1,1]){
      const rim=step.clone().multiplyScalar(s);
      rim.y=accent?-.08:-.21;
      steel.bar(a.clone().add(rim),b.clone().add(rim),.13,.14,accent?trim:"#636e7b",1.3);
    }
    const n=Math.max(1,Math.round(a.distanceTo(b)/1.56));
    for(let i=0;i<n;i++){
      const c=a.clone().lerp(b,(i+.5)/n);
      const half=delta.clone().multiplyScalar(.29/n);
      c.y-=.24;
      steel.bar(c.clone().sub(half),c.clone().add(half),.42,.12,tint,3);
    }
  };
  const cool=v.bays>32?"#e1f4ff":"#fff7e2";
  const round=grid==="dome"||grid==="arch";
  const pieces=v.bays*2;
  for(let i=0;i<pieces;i++){
    const a=TAU*i/pieces,b=TAU*(i+1)/pieces;
    const p=belt(a,.87),q=belt(b,.87);
    if(i%3===0)steel.bar(p,p.clone().add(point(0,1.58,0)),.11,.12,"#4d5967");
    if(grid!=="banks" || i%3!==0)bank(p,q,cool,false);
    if(round){
      const u=belt(a,.49),w=belt(b,.49);
      bank(u,w,cool,grid==="arch");
      if(i%2===0){
        steel.bar(u,p,.28,.54,"#384859");
        if(grid==="dome")steel.bar(u,point(0,v.roof-1.6,0),.16,.19,"#867e72");
      }
    }
  }
  for(const s of [-1,1]){
    if(grid==="banks"||grid==="ribs"){
      const ribs=grid==="ribs",n=ribs?5:3;
      for(let j=-n;j<=n;j++){
        const x=32*j/n;
        const a=point(x,height(x,8)-2.15,s*(ribs?7.2:12)),b=point(x,height(x,24)-2.2,s*25);
        bank(a,b,cool,j%2===0);
        if(!ribs){
          const dx=point(1.23,0,0);
          bank(a.clone().add(dx),b.clone().add(dx),cool,false);
        }
        for(const p of [a,b])steel.bar(p,p.clone().add(point(0,2.4,0)),.13,.15,"#5c6872");
      }
    }
    if(grid==="rails"||grid==="length"){
      const full=grid==="length";
      const L=full?36:29,W=full?12:17;
      for(let j=-5;j<5;j++){
        const at=(i:number)=>point(i*L/5,height(i*L/5,W)-2.15,W*s);
        const a=at(j),b=at(j+1);
        bank(a,b,cool,true);
        const c=a.clone().add(point(0,1.4,0));
        steel.bar(c,a,.14,.12,"#657487");steel.bar(c,b,.14,.12,"#516071");
        if(full)bank(a.clone().add(point(0,.35,s*7)),b.clone().add(point(0,.35,s*7)),cool,false);
      }
      if(!full)bank(point(s*29,height(29,W)-2.15,-W),point(s*29,height(29,W)-2.15,W),cool,true);
    }
    // Suspended loudspeaker arrays straddle the blue lines.
    for(const side of [-1,1]){
      const x=side*(v.screen[0]*.5+8),z=s*(grid==="length"?10:14);
      for(let i=0;i<6;i++){
        const cur=point(x,22.17-i*.43,z+s*.023*i*i);
        steel.bar(cur.clone().add(point(-.62,0,0)),cur.clone().add(point(.62,0,0)),.86,.41,"#0e1219");
        const grille=cur.clone().add(point(0,0,-s*.44));
        steel.bar(grille.clone().add(point(-.5,0,0)),grille.clone().add(point(.5,0,0)),.06,.31,"#323947");
      }
      steel.bar(point(x,22.3,z),point(x,height(x,z),z),.07,.08,"#141d2a");
    }
  }
}

function landmark(v:HomeRink,house:Structure,front:Structure){
  const {rig,trim}=v;
  const post=(x:number,y:number,z:number,dx:number,dy:number,dz:number,color:string,power=1)=>
    house.bar(point(x,y-dy*.5,z),point(x,y+dy*.5,z),dx,dz,color,power);
  if(rig==="bridge" || rig==="gondola"){
    const span=rig==="bridge"?35:24;
    for(const s of [-1,1]){
      const z=s*(rig==="bridge"?22.8:25.7);
      const bridge=s>0?front:house;
      for(const y of [15.9,18.55]){
        bridge.bar(point(-span,y,z),point(span,y,z),4,.42,"#192536");
        bridge.bar(point(-span,y-.2,z-s*1.98),point(span,y-.2,z-s*1.98),.16,.13,trim);
      }
      for(let x=-span;x<=span;x+=2){
        bridge.bar(point(x,16.1,z),point(x,18.3,z),1.93,3.8,"#314155",.48+.31*Math.cos(x*7));
        bridge.bar(point(x-.85,17.8,z-s*1.93),point(x+.85,17.8,z-s*1.93),.11,.115,"#efcc8e");
        if((x+span)%10===0)bridge.bar(point(x,18.7,z),point(x,24,z),.15,.22,"#556377");
      }
    }
  }else if(rig==="castle"){
    for(const s of [-1,1]){
      post(-50,13.3,s*7,4.2,9,4.2,"#615644");
      for(let i=0;i<4;i++)post(-48,18,s*7+i-1.5,.4,1.3,.6,trim);
      for(const h of [11,14,17])post(-47.86,h,s*7,.25,1.85,.56,trim,1.5);
    }
    post(-50,11.6,0,3.6,5.3,12,"#3d3d40");
    post(-48.11,10.38,0,.24,2.85,4,"#12131c");
    for(let i=0;i<15;i++){
      const arc=(a:number)=>point(-47.9,11.69+2*Math.sin(a),2*Math.cos(a));
      const a=i*Math.PI/15,b=(i+1)*Math.PI/15;
      house.face(arc(a),arc(b),point(-47.9,11.65,2*Math.cos(b)),point(-47.9,11.65,2*Math.cos(a)),"#12131c");
      house.bar(arc(a),arc(b),.18,.17,trim,1.25);
    }
    for(let i=-5;i<=5;i++)post(-47.85,10.28,i*.33,.064,2.66,.08,"#71674b");
    for(const s of [-1,1]){
      post(-47.75,10.36,2*s,.23,2.78,.23,trim);
      for(const h of [9.25,12.76,16.28])
        post(-47.75,h,7*s,.4,.18,4.6,"#c6a566");
    }
    for(let i=-4;i<=4;i++)post(-48.3,14.55,i*1.2,.65,.95,.8,trim);
  }else if(rig==="tower"){
    for(const s of [-1,1])for(const t of [-1,1]){
      const x=s*46.5,z=t*24.5;
      post(x,14,z,3.8,10,3.8,"#263543");
      for(const y of [10.1,14.3,18.4])post(x,y,z,4.24,.32,4.24,trim);
      post(x,17.6,z,3.93,1.1,3.93,"#f4cf90");
      post(x,19.1,z,3.4,1,3.4,"#34404d");
    }
  }else if(rig==="organ"){
    for(let j=-15;j<=15;j++){
      const h=3+Math.abs(j)*.34+Math.cos(j*.8);
      post(-48,10+h/2,j*.43,.5,h,.32,j%2?"#ab9567":"#cab786");
    }
  }else if(rig==="gallery" || rig==="deck"){
    for(const s of [-1,1]){
      const n=rig==="gallery"?4:3;
      for(let i=-n;i<=n;i++){
        const x=i*4.65,z=s*39;
        post(x,14.85,z,4.58,2.2,2.4,"#192434");
        post(x,14,z,4.59,.18,2.6,trim);
        for(let q=-2;q<=2;q++)post(x+.86*q,15,z-1.21*s,.78,1.32,.08,"#b29572",.3+.24*Math.sin(x*5+q));
        post(x,15.77,z-1.3*s,4.46,.096,.18,"#ffd9a1");
      }
    }
  }
}

// Panel, rails and suspension use a shared screen. Seattle has two
// independent four-sided structures mounted either side of centre ice.
export function installHomeInterior(v:HomeRink,home:Team,own:Own,galleryGroup:THREE.Group,
  overhead:THREE.Group,screen:THREE.MeshBasicMaterial,
  landings:readonly {x:number; z:number; dx:number; dz:number}[]=[]){
  const steel=new Structure(),decks=new Structure();
  const paint=gallery(v,home,own,galleryGroup);
  const front=new Structure();
  landmark(v,decks,front);rafters(v,steel);
  // Suspended acoustic fins, lights and club pennants are in the existing
  // overhead draw batch. They clear the live screens and both camera bridges.
  if(mounted("Rinks")){
    const height=Math.min(23.8,v.roof-3.1);
    const count=Math.floor(v.bays/3);
    const sweep=v.grid==="dome"||v.grid==="arch";
    for(const side of [-1,1]){
      for(let j=0;j<count;j++){
        const x=(j-(count-1)*.5)*53/count;
        const fall=sweep?1.65*(x/27)**2:0;
        const edge=(u:number,z:number,dy:number)=>point(x+u,height+dy-fall,side*z);
        const hw=19.3/count;
        const rise=(j%3)*.10;
        steel.face(edge(-hw,22,0),edge(hw,22,0),edge(hw,32,rise+.9),edge(-hw,32,rise+.9),j%2?"#212b38":"#333f4e");
        steel.bar(edge(-hw,22,0),edge(hw,22,0),.21,.28,"#485464");
        steel.face(edge(-hw,22,-.1),edge(-hw,22,.04),edge(hw,22,.04),edge(hw,22,-.1),j%2?v.trim:"#ecf6ff",1.56);
        steel.face(edge(-hw,22,-.15),edge(-hw,32,rise+.75),edge(-hw+.16,32,rise+.75),edge(-hw+.16,22,-.15),"#afcfe2");
        if(j%2===0){
          const x0=37.6+.34*rise;
          const z0=(j-(count-1)*.5)*2.12;
          const flag=(k:number,t:number,p=.013)=>point(side*(x0+.2*t-p),height+1.24-t,z0+k);
          const hem=3.1+rise;
          const upper=home.color, stripe=v.trim;
          steel.bar(flag(-1,0),flag(1,0),.1,.1,"#e3eaed");
          steel.face(flag(-.93,0,0),flag(.93,0,0),flag(.93,hem,0),flag(-.93,hem,0),upper);
          for(const row of [.22,hem-.34]){
            steel.face(flag(-.94,row),flag(.94,row),flag(.94,row+.145),flag(-.94,row+.145),stripe,1.24);
          }
          for(const p of [-1,1]){
            // A V pointing down, independent of the flag's viewing side.
            const tip=flag(0,hem+.62);
            steel.face(flag(.93*p,hem),flag(0,hem),tip,tip,upper);
            steel.face(flag(.93*p,1.16),flag(0,1.88),flag(0,2.1),flag(.93*p,1.38),"#f9ffff");
          }
        }
      }
    }
  }
  const bridge=new THREE.Group();
  if(v.rig==="bridge"||v.rig==="gondola"){
    front.bake(own,"Near catwalk",bridge);overhead.add(bridge);
  }
  const [w,d,h]=v.screen,y=v.rig==="saddle"?15.4:16.55;
  const screens:number[]=[],uv:number[]=[],indices:number[]=[];
  const pane=(a:Point,b:Point,c:Point,d:Point,short:boolean)=>{
    const start=screens.length/3;
    for(const p of [a,b,c,d])screens.push(p.x,p.y,p.z);
    const x=(short?1026:2)/1536,u=(short?1534:1022)/1536;
    uv.push(x,0,u,0,u,1,x,1);
    indices.push(start,start+1,start+2,start,start+2,start+3);
  };
  for(const cx of v.rig==="twins"?[-11.6,11.6]:[0]){
    const bottom=y-h/2,top=y+h/2;
    if(v.doubleHalo){
      for(const [level,r] of [[bottom-.77,3.21],[top+.78,4.74]]){
        const edge=(angle:number,dy:number)=>point(cx+r*Math.cos(angle),level+dy,r*Math.sin(angle));
        for(let i=0;i<48;i++){
          const a=i*TAU/48,b=(i+1)*TAU/48;
          steel.face(edge(a,-.32),edge(b,-.32),edge(b,.32),edge(a,.32),i%8<2?home.color:v.trim,1.18);
          steel.bar(edge(a,.33),edge(b,.33),.14,.09,"#1b2431");
          if(i%6===0)steel.bar(edge(a,0),point(r*.58*Math.cos(a),level+(level>y?-1:1),r*.58*Math.sin(a)),.12,.12,"#4b5459");
        }
      }
    }
    const bevel=v.doubleHalo?.72:v.rig==="ring"?.94:v.rig==="canopy"?.71:v.rig==="twins"?.53:.23;
    const inset=bevel*2-.08;
    steel.bar(point(cx,bottom-.35,0),point(cx,top+.35,0),w-inset,d,"#121c27");
    steel.bar(point(cx,bottom-.35,0),point(cx,top+.35,0),w,d-inset,"#101724");
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const corner=(u:number,y:number,r:number)=>point(cx+sx*(w/2+r-u*bevel),y,sz*(d/2+r-(1-u)*bevel));
      steel.face(corner(0,bottom-.36,.07),corner(1,bottom-.36,.07),
        corner(1,top+.34,.07),corner(0,top+.34,.07),"#182333");
      for(const b of [bottom-.19,top+.18])
        steel.bar(corner(0,b,.095),corner(1,b,.095),.18,.14,v.trim,1.45);
      if(bevel>.5){
        for(let i=0;i<10;i++){
          const level=bottom+.4+(h-.68)*i/10;
          steel.face(corner(.18,level,.10),corner(.85,level+.25,.10),
            corner(.85,level+.43,.10),corner(.18,level+.18,.10),i%4?v.trim:home.color);
        }
      }
    }
    for(const s of [-1,1]){
      for(const cross of [false,true]){
        const u=(cross?d:w)*.5-bevel;
        const at=(a:number,b:number,r=.09)=>cross?
          point(cx+s*(w/2+r),b,-a*s):point(cx+a*s,b,s*(d/2+r));
        pane(at(-u,bottom),at(u,bottom),at(u,top),at(-u,top),cross);
        for(const z of [bottom-.17,top+.17]){
          steel.bar(at(-u-.23,z,0),at(u+.23,z,0),.37,.32,"#151d29");
          steel.bar(at(-u-.19,z,.21),at(u+.19,z,.21),.08,.129,v.trim,1.55);
        }
        for(const t of [-1,1]){
          steel.bar(at(t*u,bottom-.25,.02),at(t*u,top+.25,.02),.3,.21,"#101724");
          steel.bar(at(t*u*.76,top+.32,-.6),at(t*u*.8,24.8,-1.2),.07,.07,"#677483");
        }
      }
    }
    // Underbelly monitors face low seats that can't see the big screens.
    // Other housings have a stepped skirt or a circular double halo.
    const insetScreens=v.rig==="twins"||v.rig==="deck"||v.rig==="canopy"||v.rig==="gondola"||v.rig==="organ";
    if(v.doubleHalo)continue;
    if(insetScreens){
      const pan=(a:number,s:number,t:number)=>point(cx+a*s,bottom-1.42+.98*t,s*(d*.19+.88*t));
      for(const s of [-1,1]){
        steel.face(pan(-w*.39,s,0),pan(w*.39,s,0),pan(w*.39,s,1),pan(-w*.39,s,1),"#0d1620");
        for(const dir of [-1,1]){
          const x=dir*w*.19;
          const panel=(a:number,t:number)=>pan(x+a,s,t).add(point(0,-.05,s*.065));
          pane(panel(-1.26,0),panel(1.26,0),panel(1.26,1),panel(-1.26,1),false);
        }
        steel.bar(pan(-w*.39,s,0),pan(w*.39,s,0),.19,.13,v.trim,1.4);
        steel.bar(pan(-w*.39,s,0),pan(w*.39,-s,0),.19,.13,v.trim,1.4);
        const edge=(t:number,a:number)=>pan(-w*.39*t,t*s,a);
        steel.face(edge(1,0),edge(-1,0),edge(-1,1),edge(1,1),"#121c27");
      }
      steel.face(pan(-w*.39,1,0),pan(w*.39,1,0),pan(-w*.39,-1,0),pan(w*.39,-1,0),"#0c131d");
    }else if(v.rig==="tower"||v.rig==="wall"||v.rig==="castle"){
      for(let j=0;j<3;j++){
        const a=w*.43-.55*j,b=d*.435-.45*j,t=bottom-.52-.27*j;
        steel.bar(point(cx-a,t,0),point(cx+a,t,0),2*b,.28,"#0c141f");
        for(const sign of [-1,1]){
          steel.bar(point(cx-a,t,sign*b),point(cx+a,t,sign*b),.14,.135,j===1?home.color:v.trim,1.6);
          steel.bar(point(cx+sign*a,t,-b),point(cx+sign*a,t,b),.14,.135,j===1?home.color:v.trim,1.6);
        }
      }
    }else{
      const rings=v.rig==="ring"?3:v.grid==="dome"?2:1;
      for(let j=0;j<rings;j++)for(let i=0;i<56;i++){
        const q=(a:number)=>point(cx+Math.cos(a)*(w*.471-.43*j),bottom-.55-j*.285,Math.sin(a)*(d*.468-.36*j));
        steel.bar(q(i*TAU/56),q((i+1)*TAU/56),.23,.21,j%2?v.trim:home.color,1.9);
      }
    }
  }
  const geo=own(new THREE.BufferGeometry());
  geo.setAttribute("position",new THREE.Float32BufferAttribute(screens,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  const faces=new THREE.Mesh(geo,screen);faces.name="Live screens • "+v.name;overhead.add(faces);
  // A single atlas for the end-wall signs and numbered entrances. Portals
  // follow the actual empty landings; they must never occupy a seated row.
  const sign=document.createElement("canvas");sign.width=1536;sign.height=512;
  const c=sign.getContext("2d");
  if(c){
    c.fillStyle="#101821";c.fillRect(0,0,1536,512);
    c.fillStyle=v.trim;c.fillRect(0,4,1536,7);c.fillRect(0,149,1536,7);
    c.fillStyle="#fafafa";c.textAlign="center";c.textBaseline="middle";
    c.font="900 96px Arial,sans-serif";
    c.fillText((v.rig==="wall"?clubTitle(home):v.name).toUpperCase(),768,84,1430);
  }
  const pos:number[]=[],texCoords:number[]=[],facesIdx:number[]=[];
  function label(lb:Point,rb:Point,rt:Point,lt:Point,x:number,y:number,w:number,h:number){
    const first=pos.length/3;
    for(const p of [lb,rb,rt,lt])pos.push(p.x,p.y,p.z);
    const u=(x+1)/1536,l=(x+w-1)/1536,t=1-(y+1)/512,b=1-(y+h-1)/512;
    texCoords.push(u,b,l,b,l,t,u,t);
    facesIdx.push(first,first+1,first+2,first,first+2,first+3);
  }
  for(const s of [-1,1]){
    const y=v.rig==="castle"&&s<0?19.9:16.8;
    const edge=(u:number,h:number)=>point(s*53,y+h,s*u);
    label(edge(-11,-1.15),edge(11,-1.15),edge(11,1.15),edge(-11,1.15),0,0,1536,160);
    decks.bar(point(s*53.18,y,-11.2),point(s*53.18,y,11.2),.28,2.5,"#222c38");
    for(const z of [-8,8])decks.bar(point(s*53,y+1.1,z),point(s*53,22.7,z),.14,.14,"#435264");
  }
  for(const [i,{x,z,dx,dz}] of landings.entries()){
    const at=(u:number,h:number,d:number)=>point(...housePoint(v,x+u*dx+d*dz,h,z+u*dz-d*dx));
    const top=11.36,front=-.54;
    const u=i%6*256,k=164+Math.floor(i/6)*112;
    if(c){
      c.fillStyle=v.trim;c.fillRect(u,k+4,256,7);
      c.fillStyle="#edf6ff";c.font="900 78px Arial, sans-serif";
      c.fillText(String((v.fascia===3?301:201)+i),u+128,k+62,206);
    }
    label(at(-.97,top,front-.26),at(.97,top,front-.26),at(.97,top+.78,front-.26),at(-.97,top+.78,front-.26),u,k,256,108);
    decks.face(at(-1.39,top,front-.22),at(1.39,top,front-.22),
      at(1.39,top+.8,front-.22),at(-1.39,top+.8,front-.22),"#172336");
    decks.bar(at(-1.39,top+.39,.77),at(1.39,top+.39,.77),2.48,.78,"#1b2431");
    decks.bar(at(-1.27,top-.05,.14),at(1.27,top-.05,.14),.12,.09,"#ffe7c2",2);
    // Recesses with illuminated steps, side kick plates and a backlit exit.
    decks.face(at(-1.36,9.12,1.32),at(1.36,9.12,1.32),at(1.36,top,1.32),at(-1.36,top,1.32),"#070b13");
    for(let n=0;n<5;n++){
      const depth=front+n*.342,height=9.11+n*.102;
      decks.face(at(-1.23,height,depth),at(1.23,height,depth),at(1.23,height+.102,depth),at(-1.23,height+.102,depth),"#202835");
      decks.face(at(-1.23,height+.102,depth),at(1.23,height+.102,depth),at(1.23,height+.102,depth+.344),at(-1.23,height+.102,depth+.344),"#667380",1-.15*n);
      for(const s of [-1,1])decks.face(at(.82*s,height+.045,depth-.01),at(1.21*s,height+.045,depth-.01),at(1.21*s,height+.089,depth-.01),at(.82*s,height+.089,depth-.01),"#ffda8b",1.4);
    }
    decks.face(at(-.29,11.02,1.29),at(.29,11.02,1.29),at(.29,11.22,1.29),at(-.29,11.22,1.29),"#40e4a6");
    for(const s of [-1,1]){
      const wall=(h:number,q:number)=>at(1.26*s,h,q);
      decks.face(wall(9.12,front),wall(9.12,1.3),wall(top,1.3),wall(top,front),"#324458");
      decks.bar(wall(9.12,front),wall(top+.72,front),.13,.14,"#46515b");
      decks.bar(wall(9.16,front-.09),wall(top-.08,front-.09),.06,.07,v.trim);
      decks.bar(at(1.14*s,9.91,front),at(1.14*s,10.43,1.3),.084,.07,"#99a5b1");
      decks.bar(at(1.14*s,9.17,front),at(1.14*s,9.91,front),.078,.078,"#778c9c");
    }
  }
  const tex=own(new THREE.CanvasTexture(sign));tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  const material=own(new THREE.MeshBasicMaterial({map:tex,toneMapped:false,side:THREE.DoubleSide}));
  const labels=own(new THREE.BufferGeometry());
  labels.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  labels.setAttribute("uv",new THREE.Float32BufferAttribute(texCoords,2));labels.setIndex(facesIdx);
  const markers=new THREE.Mesh(labels,material);
  markers.name="Sections • "+home.id;galleryGroup.add(markers);
  steel.bake(own,"Suspension • "+v.name,overhead);
  decks.bake(own,"Home gallery • "+home.id,galleryGroup);
  return {paint:paint.update,ready:paint.ready,bridge};
}
