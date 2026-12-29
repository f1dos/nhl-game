import { displayText } from "../i18n/runtime";
import { picture } from "./contentLibrary";
import {installHomeInterior} from "./homeInterior";
import {homeRink} from "./homeRinks";
import { localMarks, clubTexture } from "../engine/worldMarks";
import clubCrests from "../assets/scoreboard-crests.json";
import { dressBenchBoards, installClubBoards } from "./clubBoards";
import { installGoals } from "./goalCage";
import * as THREE from "three";
import { buildMatchNight } from "./matchArt";
import { arenaPreset } from "./arenaFx";
import type { Team } from "../engine/types";
import { RINK, insideRink } from "../engine/rink";

/**
 * The arena around the rink: rounded boards with sponsor panels (fictional
 * brands), glass and stanchions, painted ice, nets, benches and penalty boxes,
 * a two-tier bowl with a crowd, a centre-hung scoreboard with the live score,
 * rafters, banners and lighting. Static parts are merged into a handful of
 * meshes so the whole bowl costs only a few draw calls.
 */
export interface ArenaReactions {
  /** Play is live (waves only happen during play). */
  playing?: boolean;
  puckX?: number;
  puckZ?: number;
  /** A dangerous chance: the crowd rises. */
  danger?: boolean;
  /** +1 / -1: goal light of that end is on; 0: off. */
  goalSide: number;
  /** The home crowd is on its feet. */
  homeScored: boolean;
  /** Live scoreboard text. */
  score?: { home: number; away: number; clock: string; period: string };
}

const HALF_X = RINK.boardsX,
  HALF_Z = RINK.boardsZ,
  CORNER = RINK.cornerRadius;
function roundedRectShape(hx: number, hz: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-hx + r, -hz);
  s.lineTo(hx - r, -hz);
  s.absarc(hx - r, -hz + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hx, hz - r);
  s.absarc(hx - r, hz - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hx + r, hz);
  s.absarc(-hx + r, hz - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hx, -hz + r);
  s.absarc(-hx + r, -hz + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Keeps a rendered position inside the rounded boards (visual only). */
export function insideBoards(x: number, z: number, margin = 0.7) {
  return insideRink(x, z, margin);
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, canvas, ctx };
}

/**
 * Loads a club emblem for canvas drawing. Resolves null if it cannot be
 * loaded or would taint the canvas (no CORS), so callers keep their fallback.
 */
const logoCache = new Map<string, Promise<HTMLImageElement | null>>();
export function loadLogo(url?: string): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  if (!logoCache.has(url))
    logoCache.set(
      url,
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          try {
            const probe = document.createElement("canvas");
            probe.width = probe.height = 4;
            const c = probe.getContext("2d");
            c?.drawImage(img, 0, 0, 4, 4);
            c?.getImageData(0, 0, 1, 1);
            resolve(img);
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      }),
    );
  return logoCache.get(url)!;
}
/** Draws an image centred in a box, keeping its aspect ratio. */
function drawContained(c: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, w: number, h: number) {
  const iw = img.naturalWidth || img.width || 1,
    ih = img.naturalHeight || img.height || 1;
  const k = Math.min(w / iw, h / ih);
  c.drawImage(img, cx - (iw * k) / 2, cy - (ih * k) / 2, iw * k, ih * k);
}

/** Painted ice: lines, circles, dots, creases, trapezoids and the centre logo. */
function iceTexture(home: Team, scale:number) {
  const W = Math.round(2440*scale),
    H = Math.round(1056*scale);
  const sx = W / (HALF_X * 2),
    sz = H / (HALF_Z * 2);
  const X = (x: number) => (x + HALF_X) * sx,
    Z = (z: number) => (z + HALF_Z) * sz;
  return canvasTexture(W, H, (c) => {
    c.fillStyle = "#eef6f8";
    c.fillRect(0, 0, W, H);
    // Subtle skate marks.
    c.strokeStyle = "rgba(160,190,205,0.10)";
    for (let i = 0; i < 260; i++) {
      c.lineWidth = 1 + (i % 3);
      c.beginPath();
      const x = (i * 97) % W,
        y = (i * 53) % H;
      c.moveTo(x, y);
      c.bezierCurveTo(x + 60, y + 20, x + 120, y - 30, x + 200, y + 10);
      c.stroke();
    }
    const line = (x: number, color: string, width: number, dashed = false) => {
      c.fillStyle = color;
      c.fillRect(X(x) - (width * sx) / 2, 0, width * sx, H);
      if (dashed) {
        c.fillStyle = "#eef6f8";
        for (let y = 0; y < H; y += 40) c.fillRect(X(x) - 2, y + 26, 4, 10);
      }
    };
    // The paint is under several layers of ice. Expose a distinct centre
    // stripe and its repeating cut-outs on the high broadcast camera.
    line(0, "#bf1633", 0.3);
    c.fillStyle="#eff5f8";
    for(let i=0;i<80;i++){
      const y=Z(-13.1+i*.335);
      c.fillRect(X(-.063),y,.126*sx,.179*sz);
    }
    line(-RINK.blueLine, "#1f5fbf", 0.3);
    line(RINK.blueLine, "#1f5fbf", 0.3);
    line(-RINK.goalLine, "#c8102e", 0.06);
    line(RINK.goalLine, "#c8102e", 0.06);
    const ring = (x: number, z: number, r: number, color: string, width = 0.06) => {
      c.strokeStyle = color;
      c.lineWidth = width * sx;
      c.beginPath();
      c.ellipse(X(x), Z(z), r * sx, r * sz, 0, 0, Math.PI * 2);
      c.stroke();
    };
    const dot = (x: number, z: number, r: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(X(x), Z(z), r * sx, r * sz, 0, 0, Math.PI * 2);
      c.fill();
    };
    ring(0, 0, 4.57, "#1f5fbf");
    // Club lettering painted under the ice, outside the emblem footprint.
    c.save();
    c.translate(X(0), Z(0));
    c.fillStyle=home.color;
    c.globalAlpha=.76;
    c.beginPath();
    c.arc(0,0,4.43*sx,0,2*Math.PI);
    c.arc(0,0,3.32*sx,0,2*Math.PI,true);
    c.fill();
    c.globalAlpha=1;
    c.fillStyle="#f5f8fa";
    c.font=`bold ${Math.round(.65*sx)}px Arial,sans-serif`;
    c.textAlign="center";
    c.textBaseline="middle";
    for(const [word,bottom] of [[home.city,false],[home.name,true]] as const){
      const letters=Array.from(word.toUpperCase());
      const step=Math.min(.20,2.58/Math.max(letters.length,1));
      letters.forEach((letter,index)=>{
        const angle=(index-(letters.length-1)/2)*step*(bottom?-1:1);
        c.save();
        c.rotate(angle+(bottom?Math.PI:0));
        c.translate(0,-3.88*sx);
        if(bottom)c.rotate(Math.PI);
        c.fillText(letter,0,0);
        c.restore();
      });
    }
    c.restore();
    // The building wordmarks stay legible from either side of centre.
    for(const sign of [-1,1]){
      c.save();c.translate(X(0),Z(sign*8.15));if(sign<0)c.rotate(Math.PI);
      c.fillStyle=home.color;c.globalAlpha=.73;c.textAlign="center";c.textBaseline="middle";
      c.font=`900 ${Math.round(.76*sx)}px Arial,sans-serif`;
      c.fillText(homeRink(home.id).name.toUpperCase(),0,0,sx*10.8);
      c.restore();
    }
    dot(0, 0, 0.16, "#1f5fbf");
    for (const x of [-20.5, 20.5])
      for (const z of [-6.7, 6.7]) {
        ring(x, z, 4.57, "#c8102e");
        dot(x, z, 0.3, "#c8102e");
        // Parallel white windows on the face-off spot.
        c.fillStyle="#eff5f8";
        for(const sign of [-1,1])c.fillRect(X(x-.19),Z(z+sign*.16-.017),.38*sx,.034*sz);
        c.fillStyle = "#c8102e";c.strokeStyle=c.fillStyle;
        // The four faceoff restraining marks frame the two centres.
        for(const end of [-1,1]) for(const flank of [-1,1]){
          c.beginPath();
          c.moveTo(X(x+end*1.81),Z(z+flank*.46));
          c.lineTo(X(x+end*.61),Z(z+flank*.46));
          c.lineTo(X(x+end*.61),Z(z+flank*1.36));
          c.lineWidth=.055*sx;
          c.stroke();
        }
        for (const side of [-1, 1])
          for (const dx of [-0.85, 0.85]) c.fillRect(X(x + dx) - 2, Z(z + side * 4.57) - (side > 0 ? 0 : 0.6 * sz), 4, 0.6 * sz);
      }
    for (const x of [1.5 - RINK.blueLine, RINK.blueLine - 1.5]) for (const z of [-6.7, 6.7]) dot(x, z, 0.3, "#c8102e");
    // A small officials' crease faces the scorer's table.
    c.strokeStyle="#c8102e";c.lineWidth=.05*sx;
    c.beginPath();c.arc(X(0),Z(-HALF_Z),3.05*sx,0,Math.PI);c.stroke();
    // Creases and trapezoids.
    for (const side of [-1, 1]) {
      // Flat sides, tangent arc and the small hashes just inside both posts.
      // Keep the white interior of the net distinct from the painted crease.
      c.fillStyle = "rgba(54,151,226,0.62)";
      const crease=(d:number,z:number)=>[X(side*(RINK.goalLine-d)),Z(z)] as const;
      c.beginPath();
      c.moveTo(...crease(0,-1.22));
      c.lineTo(...crease(1.37,-1.22));
      c.bezierCurveTo(...crease(1.99,-.57),...crease(1.99,.57),...crease(1.37,1.22));
      c.lineTo(...crease(0,1.22));
      c.closePath();
      c.fill();
      c.strokeStyle = "#c8102e";
      c.lineWidth = 0.05 * sx;
      c.stroke();
      c.beginPath();
      for(const wing of [-1,1]){
        c.moveTo(...crease(1.22,wing*1.22));c.lineTo(...crease(1.22,wing*1.06));
      }
      c.moveTo(X(side * RINK.goalLine), Z(-3.3));
      c.lineTo(X(side * HALF_X), Z(-4.4));
      c.moveTo(X(side * RINK.goalLine), Z(3.3));
      c.lineTo(X(side * HALF_X), Z(4.4));
      c.stroke();
    }
    // Frozen-in grooves are denser on the turn at the dots, and in
    // front of the posts where the goalie repeatedly sets an edge.
    let grain=14425;
    const rnd=()=>((grain=(Math.imul(grain,1664525)+1013904223)>>>0)/4294967296);
    c.save();
    for(let i=0;i<3200;i++){
      const stop=i%3===0,side=i%2?1:-1;
      const x=side*(stop?24.85+(rnd()-.5)*2:12+rnd()*16);
      const z=stop?(rnd()-.5)*3.2:(rnd()-.5)*22;
      const angle=stop?1.57+(rnd()-.5)*1.1:6.28*rnd();
      const len=stop?.15+rnd()*.9:.6+rnd()*4;
      const dx=len*Math.cos(angle)*sx,dz=len*Math.sin(angle)*sz;
      const u=X(x)-dx*.5,v=Z(z)-dz*.5;
      c.lineWidth=.48+1.6*rnd();
      const curve=.35*(rnd()-.5);
      c.strokeStyle=stop?"rgba(244,251,255,.19)":i%4?"rgba(255,255,255,.19)":"rgba(98,132,161,.127)";
      c.beginPath();c.moveTo(u,v);
      c.quadraticCurveTo(u+dx*.5+curve*dz,v+dz*.5-curve*dx,u+dx,v+dz);c.stroke();
    }
    c.restore();
    // Centre-ice logo in the home club's colours.
    const cx = X(0),
      cy = Z(0),
      r = 2.9 * sx;
    c.fillStyle = home.color;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#ffffff";
    c.lineWidth = 10;
    c.beginPath();
    c.arc(cx, cy, r - 14, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#ffffff";
    c.font = `900 ${Math.round(r * 0.75)}px system-ui, Arial, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(home.id, cx, cy + 4);
    c.font = `800 ${Math.round(r * 0.2)}px system-ui, Arial, sans-serif`;
    c.fillText(home.name.toUpperCase(), cx, cy + r * 0.62);
    // Home name in both neutral zones.
    c.fillStyle = "rgba(20,40,70,0.18)";
    c.font = `900 ${Math.round(1.6 * sx)}px system-ui, Arial, sans-serif`;
    for (const x of [-14.5, 14.5]) {
      c.save();
      c.translate(X(x), Z(0));
      c.rotate(x < 0 ? Math.PI / 2 : -Math.PI / 2);
      c.fillText(home.city.toUpperCase(), 0, 0);
      c.restore();
    }
  });
}

export function buildArena(scene: THREE.Scene, home: Team, away: Team, textureScale=1) {
  const preset = arenaPreset(home);
  const house=homeRink(home.id);
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  const group = new THREE.Group();
  group.matrixAutoUpdate=false; // Fixed venue origin; doors and lights still update independently.
  scene.add(group);
  scene.background = new THREE.Color("#0a1019");
  scene.fog = new THREE.Fog("#0a1019", 75, 150);
  // Lighting: cool fill plus the bright overhead rig of an NHL arena.
  group.add(new THREE.HemisphereLight(0xe3ecfd,0xadc2db,.76));
  const key=new THREE.DirectionalLight(0xf6f7ff,.85);
  key.position.set(2,32,1);
  group.add(key,key.target);
  for(const x of [-19,0,19]) for(const z of [-8,8]) {
    const bank=new THREE.SpotLight(0xfffcf8,231,48,.98,.69,1.6);
    bank.position.set(x,13,z); bank.target.position.set(x,0,z*.35);
    group.add(bank,bank.target);
  }
  const mat = (color: string, roughness = 0.6, metalness = 0) =>
    own(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  // --- ice
  const iceShape = roundedRectShape(HALF_X, HALF_Z, CORNER);
  const iceGeo = own(new THREE.ShapeGeometry(iceShape, 24));
  const pos = iceGeo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + HALF_X) / (HALF_X * 2);
    uv[i * 2 + 1] = (pos.getY(i) + HALF_Z) / (HALF_Z * 2);
  }
  iceGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  let icePaint = iceTexture(home,textureScale);
  const iceTex = icePaint.tex;
  let disposed = false;
  const markOf=(t:Team)=>localMarks[t.id]?clubTexture(t.id):loadLogo(clubCrests[t.id as keyof typeof clubCrests] ?? t.logoUrl);
  const logo = markOf(home);
  const ice = new THREE.Mesh(iceGeo, own(new THREE.MeshStandardMaterial({ map: iceTex, color: "#dce3e8", roughness: .84, metalness: 0 })));
  ice.rotation.x = -Math.PI / 2;
  group.add(ice);
  // Floor under everything.
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(220, 160)), mat("#1a222c", 0.9));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  group.add(floor);

  const paintBoards = installClubBoards(group, home, away, own);
  paintBoards(false, false);
  const goals = installGoals(group, own);
  const lights: THREE.MeshStandardMaterial[] = [];
  for (const side of [-1, 1]) {
    // Goal light behind the glass.
    const housing = new THREE.Mesh(own(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 14)), mat("#1d1f24", 0.5));
    housing.position.set(side * (HALF_X + 0.5), 3.62, 0);
    group.add(housing);
    const lamp = new THREE.Mesh(own(new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)), mat("#5a1414", 0.4));
    lamp.position.set(side * (HALF_X + 0.5), 3.7, 0);
    lights.push(lamp.material as THREE.MeshStandardMaterial);
    group.add(lamp);
  }

  const venue = buildMatchNight(own,home.color,away.color,textureScale>1.45,house);
  dressBenchBoards(group,venue.doors,home,away,own);
  group.add(venue.rink, venue.bowl, venue.ceiling, venue.gallery, venue.overhead);
  // --- rafters, catwalk lights, banners
  const ceiling: THREE.Object3D[] = [venue.ceiling,venue.overhead];
  for (let i = 0; i < 4; i++) {
    const banner = canvasTexture(256, 512, (c) => {
      c.fillStyle = i % 2 ? "#ffffff" : home.color;
      c.fillRect(0, 0, 256, 512);
      c.fillStyle = i % 2 ? home.color : "#ffffff";
      c.fillRect(14, 14, 228, 484);
      c.fillStyle = i % 2 ? "#ffffff" : home.color;
      c.fillRect(24, 24, 208, 464);
      c.fillStyle = i % 2 ? home.color : "#ffffff";
      c.textAlign = "center";
      c.font = "900 92px system-ui, Arial, sans-serif";
      c.fillText(home.id, 128, 210);
      c.font = "800 26px system-ui, Arial, sans-serif";
      c.fillText(home.city.toUpperCase(), 128, 280, 196);
    });
    own(banner.tex);
    void logo.then((img) => {
      if (!img || disposed || !banner.ctx) return;
      const c = banner.ctx;
      c.fillStyle = i % 2 ? home.color : "#ffffff";
      c.fillRect(24, 24, 208, 300);
      drawContained(c, img, 128, 175, 180, 180);
      banner.tex.needsUpdate = true;
    });
    const b = new THREE.Mesh(own(new THREE.PlaneGeometry(2.4, 4.8)), own(new THREE.MeshStandardMaterial({ map: banner.tex, side: THREE.DoubleSide, roughness: 0.9 })));
    b.position.set(-HALF_X - 6, 20.25, -19 + i * 4.1);
    b.rotation.y = Math.PI / 2;
    group.add(b);ceiling.push(b);
  }

  // League fixtures use the two clubs' pennants in place of NHL flags.
  for (const [i,flagX] of [-5.7,5.7].entries()) {
    const side=i?away:home;
    const flag = canvasTexture(256,384,c=>{
      if(home.competition){
        c.fillStyle=side.color;c.fillRect(0,0,256,384);
        c.fillStyle=side.accent??"#f5f2ee";
        for(const y of [10,23,348,361])c.fillRect(0,y,256,7);
        c.fillStyle="#101620";c.fillRect(0,252,256,79);
        c.fillStyle="#f5f4ed";c.textAlign="center";c.textBaseline="middle";
        c.font="900 48px Arial";c.fillText(side.id,128,292);
        c.beginPath();c.arc(128,140,96,0,Math.PI*2);c.fill();
        return;
      }
      c.fillStyle="#f6f4ed"; c.fillRect(0,0,256,384);
      if (i) {
        c.fillStyle="#ab2636";
        for(let j=0;j<13;j+=2)c.fillRect(j*256/13,0,256/13,384);
        c.fillStyle="#223657";c.fillRect(0,0,138,155);
        c.fillStyle="#fff";
        for(let row=0;row<9;row++)for(let col=0;col<(row%2?5:6);col++){
          c.beginPath();c.arc(12+col*22+(row%2)*11,9+row*17,3,0,2*Math.PI);c.fill();
        }
      } else {
        c.fillStyle="#b22a35";c.fillRect(0,0,256,86);c.fillRect(0,298,256,86);
        c.save();c.translate(128,190);c.rotate(Math.PI/2);
        const leaf=[[0,-76],[12,-48],[26,-57],[22,-16],[43,-32],[50,-23],[68,-26],[60,-4],[70,1],[32,36],[36,46],[4,42],[3,69],[-3,69],[-4,42],[-36,46],[-32,36],[-70,1],[-60,-4],[-68,-26],[-50,-23],[-43,-32],[-22,-16],[-26,-57],[-12,-48]];
        c.beginPath();leaf.forEach(([x,y],k)=>k?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();c.restore();
      }
    });
    own(flag.tex);
    if(home.competition)void markOf(side).then(img=>{
      if(img&&!disposed&&flag.ctx){
        drawContained(flag.ctx,img,128,140,171,171);
        flag.tex.needsUpdate=true;
      }
    });
    const cloth=own(new THREE.PlaneGeometry(2.2,3.5,16,4));
    const pos=cloth.attributes.position;
    for(let j=0;j<pos.count;j++)pos.setZ(j,.09*Math.sin(pos.getX(j)*12)*(1.2-pos.getY(j)*.18));
    cloth.computeVertexNormals();
    const banner=new THREE.Mesh(cloth,own(new THREE.MeshStandardMaterial({map:flag.tex,roughness:1,side:THREE.DoubleSide})));
    banner.position.set(flagX,20.2,-12.1);group.add(banner);ceiling.push(banner);
  }

  // --- centre-hung scoreboard with the live score
  const logos = new Map<string, HTMLImageElement>();
  // A GPU-backed canvas upload every time the game clock ticks forces
  // ANGLE to drain the render queue. Keep the score artwork CPU-resident
  // and transfer it as bytes, at the same resolution and anisotropy.
  const panel=document.createElement("canvas");
  panel.width=1536;panel.height=512;
  const pixels=new Uint8Array(panel.width*panel.height*4);
  const screen={ctx:panel.getContext("2d",{willReadFrequently:true}),
    tex:own(new THREE.DataTexture(pixels,panel.width,panel.height))};
  screen.tex.colorSpace=THREE.SRGBColorSpace;
  screen.tex.magFilter=THREE.LinearFilter;
  screen.tex.minFilter=THREE.LinearMipmapLinearFilter;
  screen.tex.generateMipmaps=true;
  screen.tex.anisotropy=8;
  screen.tex.flipY=true;
  const screenMat = own(new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false }));
  group.name=house.name;
  const interior=installHomeInterior(house,home,own,venue.gallery,venue.overhead,screenMat,venue.landings);
  for(const fixed of [venue.bowl,venue.ceiling,venue.gallery,venue.overhead]){
    fixed.traverse(node=>{node.updateMatrix();node.matrixAutoUpdate=false;});
  }
  let lastText = "";
  const drawScore = (s: NonNullable<ArenaReactions["score"]>, goal: boolean, clock: number) => {
    const text = `${s.home}:${s.away}:${s.clock}:${s.period}:${goal ? Math.floor(clock * 3) % 2 : "-"}`;
    if (text === lastText || !screen.ctx) return;
    lastText = text;
    const c = screen.ctx;
    c.fillStyle = "#05080d";
    c.fillRect(0, 0, 1024, 512);
    if (goal && Math.floor(clock * 3) % 2) {
      c.fillStyle = "#d11f2a";
      c.fillRect(0, 0, 1024, 512);
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "900 210px system-ui, Arial, sans-serif";
      c.fillText(displayText("GOAL!"), 512, 256, 960);
    } else {
      c.textAlign="center";c.textBaseline="middle";
      c.fillStyle="#f5b841";c.font="800 74px Arial,sans-serif";c.fillText(s.clock,512,63);
      c.font="800 33px Arial,sans-serif";c.fillText(s.period,512,130);
      for(const [team,x,goals] of [[away,220,s.away],[home,804,s.home]] as const) {
        c.fillStyle="#f7efde";c.font="900 48px Arial,sans-serif";c.fillText(team.id,x,40);
        c.fillStyle="#ffc251";c.font="900 88px Arial,sans-serif";c.fillText(String(goals),x,115);
        const left=x<512?0:512;
        const wash=c.createLinearGradient(0,168,0,512);
        wash.addColorStop(0,"#101924");wash.addColorStop(.4,team.color);wash.addColorStop(1,"#080f1c");
        c.fillStyle=wash;c.fillRect(left,174,512,338);
        c.fillStyle="#050a1877";c.fillRect(left,174,512,338);
        c.fillStyle=team.color;c.beginPath();c.moveTo(left,174);c.lineTo(left+96,174);
        c.lineTo(left+28,512);c.lineTo(left,512);c.fill();
        const emblem=logos.get(team.id);
        if(emblem)drawContained(c,emblem,left+266,338,320,256);
        else {c.fillStyle=team.color;c.font="900 108px Arial,sans-serif";c.fillText(team.id,left+266,338);}
      }
    }
    // Square end screens have their own layout so neither crest gets
    // squeezed into half its width on a long four-sided board.
    c.fillStyle="#09121d";c.fillRect(1024,0,512,512);
    c.textAlign="center";c.textBaseline="middle";
    c.fillStyle=house.trim;c.font="900 64px Arial,sans-serif";
    c.fillText(goal?"GOAL!":s.period+"   "+s.clock,1280,83,464);
    for(const [team,goals,y] of [[away,s.away,242],[home,s.home,415]] as const){
      c.fillStyle=team.color;c.fillRect(1024,y-81,12,162);
      const mark=logos.get(team.id);
      if(mark)drawContained(c,mark,1141,y,169,134);
      c.fillStyle="#f1f6fc";c.font="900 58px Arial,sans-serif";
      c.fillText(team.id,1300,y,129);
      c.font="900 108px Arial,sans-serif";c.fillText(String(goals),1445,y,116);
    }
    pixels.set(c.getImageData(0,0,panel.width,panel.height).data);
    screen.tex.needsUpdate = true;
  };
  // The TV lens can miss the whole overhead assembly. Draw the latest
  // value before the first eye that can see it, including a mirror view.
  let score:NonNullable<ArenaReactions["score"]>={home:0,away:0,clock:"20:00",period:"1ST"};
  let goalFlash=false,screenTime=0;
  screenMat.onBeforeRender=()=>drawScore(score,goalFlash,screenTime);
  for (const t of [home, away])
    void markOf(t).then((img) => {
      if (img && !disposed) {
        logos.set(t.id, img);
        venue.setFanCrest(t.id===away.id,img);
        lastText = "";
      }
    });
  // The real home emblem at centre ice, replacing the painted fallback.
  const paintCrest = (img:HTMLImageElement|null) => {
    const c = icePaint.ctx;
    if (!img || disposed || !c) return;
    const W = icePaint.canvas.width,
      H = icePaint.canvas.height;
    const r = 3.0 * (W / (HALF_X * 2));
    c.fillStyle = home.color;
    c.beginPath();
    c.arc(W / 2, H / 2, r * 1.06, 0, Math.PI * 2);
    c.fill();
    drawContained(c, img, W / 2, H / 2, r * 2, r * 2);
    icePaint.tex.needsUpdate = true;
  };
  // Composite once at the native resolution of each quality level. No extra
  // texture lookup in the live ice shader or its reflected pass.
  let grooves:HTMLImageElement|null=null;
  const finishSheet=()=>{
    const c=icePaint.ctx;
    if(!c||!grooves||disposed)return;
    c.save();
    c.globalCompositeOperation="multiply";c.globalAlpha=.72;
    c.drawImage(grooves,0,0,icePaint.canvas.width,icePaint.canvas.height);
    c.restore();icePaint.tex.needsUpdate=true;
  };
  const surfaces=Promise.all([
    picture("Rinks",home.id+"-ice.jpg").then(image=>{grooves=image;finishSheet()}),
    interior.ready
  ]);
  void logo.then(paintCrest);

  let clock = 0;
  return {
    group,
    surfaces,
    ice,
    setIceScale(scale:number){
      if(scale===textureScale)return;
      textureScale=scale;
      venue.setCrowdDetail(scale>1.45);
      const previous=icePaint.tex;
      icePaint=iceTexture(home,scale);ice.material.map=icePaint.tex;
      finishSheet();
      previous.dispose();
      void logo.then(paintCrest);
    },
    preset,
    doors: venue.doors,
    prepareSeats: venue.prepareSeats,
    panelsInPlay: venue.panelsInPlay,
    goals,
    update(dt: number, r: ArenaReactions) {
      clock += dt;
      paintBoards(r.goalSide!==0, r.homeScored);
      interior.paint(r.goalSide!==0 && !!r.homeScored);
      lights.forEach((m, i) => {
        const on = r.goalSide !== 0 && (i === 0 ? -1 : 1) === r.goalSide;
        m.emissive.set(on ? "#ff2a1f" : "#000000");
        m.emissiveIntensity = on ? 1.5 + 1.5 * Math.abs(Math.sin(clock * 6)) : 0;
        m.color.set(on ? "#ff4a3a" : "#5a1414");
      });
      if(r.score){score=r.score;goalFlash=r.goalSide!==0;screenTime=clock}
      venue.react(clock, !!r.homeScored, !!r.danger, !!r.playing, r.puckX??0, r.puckZ??0,r.goalSide!==0);
    },
    /** Hide the rafters and scoreboard for cameras that look down from above them. */
    setOverlook(camera:THREE.Vector3){
      // A television camera just behind the near suspended gallery
      // looks through its opening. Keep the opposite bridge in shot.
      interior.bridge.visible=camera.z<20 || camera.y<15.2;
    },
    setCeilingVisible(visible: boolean) {
      ceiling.forEach((o) => (o.visible = visible));
    },
    dispose() {
      disposed = true;
      grooves=null;
      icePaint.tex.dispose();
      disposables.forEach((d) => d.dispose());
      scene.remove(group);
    },
  };
}
