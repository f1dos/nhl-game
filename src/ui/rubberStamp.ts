import * as THREE from 'three';
import { localMarks, clubTexture } from "../engine/worldMarks";
import clubCrests from '../assets/scoreboard-crests.json';
import { loadLogo } from './arenaScene';

// Rubber and the print have different grain. Bake once at puck scale and let
// the mip chain filter the cross-hatch before it shimmers at broadcast range.
export function vulcanizedDisc(club:string) {
  const size=256;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d')!;
  const ink=new THREE.CanvasTexture(canvas);
  ink.colorSpace=THREE.SRGBColorSpace;
  ink.anisotropy=4;
  let live=true;
  const draw=(img:HTMLImageElement|null)=>{
    if(!live)return;
    const c=ctx;
    c.fillStyle='#14161b';c.fillRect(0,0,size,size);
    c.save();c.translate(128,128);
    c.strokeStyle='#55575c';
    for(const [r,w] of [[81,2.1],[87,1.4],[116,1]]) {
      c.lineWidth=w;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
    }
    const arcText=(name:string,a:number)=>{
      c.font='900 14px Arial';c.fillStyle='#95979b';c.textAlign='center';
      for(let i=0;i<name.length;i++){
        c.save();c.rotate(a+.124*(i-(name.length-1)*.5));
        c.fillText(name[i],0,-96);c.restore();
      }
    };
    arcText('GAME PUCK',0);arcText(club,Math.PI);
    for(const x of [-101,101]){c.beginPath();c.arc(x,0,4,0,Math.PI*2);c.fill()}
    if(img){
      c.globalAlpha=.77;
      const s=132/Math.max(1,img.width,img.height);
      c.drawImage(img,-img.width*s*.5,-img.height*s*.5,img.width*s,img.height*s);
    }
    c.restore();
    // Fine rubbed-off specks. Stable across devices and replays.
    let seed=37;
    const rnd=()=>((seed=Math.imul(seed,48271)>>>0)/4294967296);
    for(let i=0;i<16500;i++){
      c.fillStyle=rnd()>.25?'rgba(5,6,9,0.28)':'rgba(250,250,255,0.06)';
      c.fillRect(rnd()*size,rnd()*size,.7+rnd()*1.6,.7+rnd());
    }
    ink.needsUpdate=true;
  };
  draw(null);
  void (localMarks[club]?clubTexture(club):loadLogo(clubCrests[club as keyof typeof clubCrests])).then(draw);
  const object=new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0,-.0127),new THREE.Vector2(.0361,-.0127),new THREE.Vector2(.0375,-.01215),
    new THREE.Vector2(.0381,-.0109),new THREE.Vector2(.0381,.0109),
    new THREE.Vector2(.0375,.01215),new THREE.Vector2(.0361,.0127),new THREE.Vector2(0,.0127),
  ],48),new THREE.MeshStandardMaterial({color:'#16181e',roughness:.78}));
  object.material.onBeforeCompile=shader=>{
    shader.uniforms.gameStamp={value:ink};
    shader.vertexShader="varying vec3 discPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ndiscPoint=position;");
    shader.fragmentShader="varying vec3 discPoint;uniform sampler2D gameStamp;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      vec2 coords = vec2(discPoint.x, -discPoint.z * sign(discPoint.y)) / .0762 + .5;
      float radius=length(discPoint.xz);
      float faceMask=1.-smoothstep(.0356,.0376,radius);
      float sidewall=1.-smoothstep(.010,.0125,abs(discPoint.y));
      float angle=atan(discPoint.z,discPoint.x+.000001);
      float cut=sin(angle*56.+discPoint.y*1700.)*sin(angle*56.-discPoint.y*1700.);
      float lod=1.-smoothstep(.0012,.006,fwidth(radius));
      float detail=1.-smoothstep(.00065,.0025,length(fwidth(discPoint)));
      vec3 printColour=texture2D(gameStamp,coords).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.+sidewall*detail*.52*cut),printColour,faceMask*lod);
    `);
  };
  return {object,dispose(){live=false;ink.dispose()}};
}
