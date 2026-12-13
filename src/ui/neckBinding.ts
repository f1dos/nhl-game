import * as THREE from 'three';
import guards from '../assets/match-night/flexGuard.json';

// Parametric rib knit. The throat, piping and the inset share a continuous
// perimeter, pinned to the chest with a little neck travel at the top.
export function neckBinding(mesh:THREE.SkinnedMesh,keeper:boolean){
  const g=mesh.geometry;
  if(g.userData.tailored)return;
  g.userData.tailored=true;
  const chest=mesh.skeleton.bones.findIndex(b=>b.name==='Chest');
  if(chest<0)return;
  const neck=mesh.skeleton.bones.findIndex(b=>b.name==='Neck');
  const smooth=THREE.MathUtils.smoothstep;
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
    // A jersey does not end at a flat cutout. The knit stands up over
    // the nape, but must fall away at the chin when looking down.
    const back=1-smooth(f,-.74,.51);
    for(const [k,[radius,depth,y,drop,ink]] of bands.entries()){
      const roll=smooth(y,1.493,1.543);
      const widen=1+(.09+.045*back)*roll;
      const x=-.041+s*radius*widen;
      const shift=(keeper?.015:.007)-.004*v+roll*(.003+.0125*back)*(1-v);
      p.push(x,y-v*drop+.001*s*s+shift-.008*Math.min(f,0),
        .246-.14*(x+.041)+f*depth*(1+.092*roll)+.003*v+(keeper?.009:0));
      const follow=neck<0?0:roll*(.11+.13*back);
      c.push(ink,ink,ink);uv.push(s*radius,f*depth);j.push(chest,Math.max(0,neck),0,0);w.push(1-follow,follow,0,0);
      if(!k)continue;
      const a=i*bands.length+k,b=((i+1)%n)*bands.length+k;
      idx.push(a-1,a,b-1,a,b,b-1);
    }
  }
  // The throat insert follows the neck at the top and the bib at the bottom.
  const guard=keeper?guards.goalie:guards.skater;
  const first=p.length/3;
  const head=mesh.skeleton.bones.findIndex(b=>b.name==='Head');
  for(let i=0;i<guard.p.length;i+=3){
    const [x,y,z]=[guard.p[i],guard.p[i+1],guard.p[i+2]];
    // The top binding sits against moving skin. Follow its blend into
    // the skull joint at the nape, but pin the bib to the shoulder pads.
    const wrap=smooth(y,1.519,1.563);
    // Use the rest-space contour, including the slight neck pitch.
    const f=z-.252+.14*(x+.041);
    const angle=f/Math.hypot(f,x+.041);
    const rear=1-smooth(angle,-.84,.49);
    const lift=smooth(y,1.513,1.561)*(.026*rear+.005*(1-angle));
    const free=neck<0?0:smooth(y,1.509,1.557);
    const top=head<0?0:free*.46*smooth(y,1.540,1.597);
    // Each exported section has 13 rows from the inside of the bib,
    // over the binding, to the outer hem. Tuck the inner rows against
    // the jaw so no bright sweater material peeks through a head turn.
    const row=(i/3)%13;
    const inset=row===1?.32:row===2?.18:0;
    p.push(x+(x+.037)*(.105*wrap-inset),y+lift,
      z-.016*rear*wrap+.004*wrap-(z-.257)*inset);uv.push(x+.041,z-.25);
    c.push(-1,0,0);j.push(chest,Math.max(0,neck),Math.max(0,head),0);
    w.push(1-free,free-top,top,0);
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
