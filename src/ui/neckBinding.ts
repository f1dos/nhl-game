import * as THREE from 'three';
import guards from '../assets/match-night/flexGuard.json';

// Parametric rib knit. The throat, piping and the inset share a continuous
// perimeter, bound to the chest so head rotation cannot pull the V apart.
export function neckBinding(mesh:THREE.SkinnedMesh,keeper:boolean){
  const g=mesh.geometry;
  if(g.userData.tailored)return;
  g.userData.tailored=true;
  const chest=mesh.skeleton.bones.findIndex(b=>b.name==='Chest');
  if(chest<0)return;
  const p:number[]=[],c:number[]=[],uv:number[]=[],idx:number[]=[],j:number[]=[],w:number[]=[];
  // cross-section: radius, front depth, height, drop at V, piping
  const bands=[
    [.065,.072,1.505,.003,0], [.073,.082,1.54,.009,0],
    [.075,.084,1.544,.01,.04], [.078,.086,1.545,.013,.04],
    [.080,.087,1.544,.015,.96], [.083,.089,1.543,.017,.96],
    [.084,.090,1.542,.018,.12], [.089,.094,1.54,.020,.11],
    [.092,.096,1.538,.022,.13], [.094,.097,1.537,.023,.82],
    [.097,.099,1.535,.025,.86], [.098,.10,1.534,.026,.13],
    [.102,.101,1.532,.027,.12], [.107,.102,1.527,.03,.15],
    [.110,.100,1.524,.031,.09], [.113,.092,1.517,.032,.05],
    [.114,.073,1.492,.033,.02]
  ];
  const n=96;
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,s=Math.sin(a),f=Math.cos(a);
    const v=Math.max(0,f)*(1.05-Math.sqrt(s*s+.0025));
    for(const [k,[radius,depth,y,drop,ink]] of bands.entries()){
      const x=-.041+s*radius;
      const shift=keeper?.016:.008;
      p.push(x,y-v*drop+.001*s*s+shift-.008*Math.min(f,0),
        .246-.14*(x+.041)+f*depth+.008*v+(keeper?.009:0));
      c.push(ink,ink,ink);uv.push(s*radius,f*depth);j.push(chest,0,0,0);w.push(1,0,0,0);
      if(!k)continue;
      const a=i*bands.length+k,b=((i+1)%n)*bands.length+k;
      idx.push(a-1,a,b-1,a,b,b-1);
    }
  }
  // The throat insert follows the neck at the top and the bib at the bottom.
  const guard=keeper?guards.goalie:guards.skater;
  const first=p.length/3,neck=mesh.skeleton.bones.findIndex(b=>b.name==='Neck');
  for(let i=0;i<guard.p.length;i+=3){
    const [x,y,z]=[guard.p[i],guard.p[i+1],guard.p[i+2]];
    const t=neck<0?0:THREE.MathUtils.smoothstep(y,1.521,1.575)*.76;
    p.push(x,y,z);uv.push(x+.041,z-.25);
    c.push(-1,0,0);j.push(chest,Math.max(0,neck),0,0);w.push(1-t,t,0,0);
  }
  for(const id of guard.idx)idx.push(id+first);
  g.setIndex(idx);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(j,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(w,4));
  g.deleteAttribute('normal');g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
}
