import * as THREE from "three";

// The landmark surface stops on the cheek, in front of the ear. Build
// the missing sidewall from its actual oriented edges, including each
// subdivided midpoint. The connection must survive both handednesses.
const rings=[.085,.25,.49,.78,1];
const cache=new WeakMap<Uint16Array,ReturnType<typeof stitch>>();
function stitch(faces:Uint16Array,start:number){
  const outer=new Map<number,[number,number]>();
  for(let f=0;f<faces.length;f+=3)for(let k=0;k<3;k++){
    const a=faces[f+k],b=faces[f+(k+1)%3];
    if(!outer.delete(b*start+a))outer.set(a*start+b,[a,b]);
  }
  const link=new Map(outer.values());
  const rim:number[]=[];
  let next=link.keys().next().value;
  while(next!==undefined && rim.length<link.size){
    rim.push(next);
    next=link.get(next);
    if(next===rim[0])break;
  }
  if(!rim.length || next!==rim[0] || rim.length!==link.size)
    return {start,rim:[] as number[],size:start,faces};
  const width=rim.length;
  const centre=start+width*rings.length;
  const index=Array.from(faces);
  for(let i=0;i<width;i++){
    const j=(i+1)%width;
    let a=rim[i],b=rim[j];
    for(let k=0;k<rings.length;k++){
      const c=start+k*width+i,d=start+k*width+j;
      index.push(b,a,c,b,c,d);
      a=c;b=d;
    }
    index.push(b,a,centre);
  }
  return {start,rim,size:centre+1,faces:new Uint16Array(index)};
}

export function jawLayout(faces:Uint16Array,start:number){
  let layout=cache.get(faces);
  if(!layout){layout=stitch(faces,start);cache.set(faces,layout);}
  return layout;
}

type Layout=ReturnType<typeof jawLayout>;
export function formJaw(g:THREE.BufferGeometry,layout:Layout,staff=false){
  const {start,rim,size}=layout;
  if(!rim.length)return;
  const {position:p,normal,uv,faceGloss}=g.attributes;
  // Chin underside returns towards the throat before tapering. Keep
  // temple and cranium inside the helmet and behind the ear hardware.
  for(let j=0;j<rim.length;j++){
    const a=rim[j],x=p.getX(a),y=p.getY(a),z=p.getZ(a);
    const jaw=1-THREE.MathUtils.smoothstep(y,1.601,1.67);
    const temple=THREE.MathUtils.smoothstep(y,1.69,1.752);
    for(let k=0;k<rings.length;k++){
      const t=rings[k],i=start+k*rim.length+j;
      const round=Math.sin(t*Math.PI);
      const width=1-.49*t*t+.013*round-(staff?.015:.42)*temple*t
        +(staff?0:.052*jaw*round);
      const height=staff?1-.56*t*t+.32*temple*round:1-.56*t*t-.39*temple*t;
      p.setXYZ(i,-.037+(x+.037)*width,
        1.666+(y-1.666)*height+(staff?-.002:.0065)*jaw*round,
        z+((staff?.251:.211)-z)*t);
      uv.setXY(i,uv.getX(a),uv.getY(a));
      faceGloss.setX(i,-t);
    }
  }
  p.setXYZ(size-1,-.037,1.66,staff?.25:.209);
  uv.setXY(size-1,uv.getX(rim[0]),uv.getY(rim[0]));
  faceGloss.setX(size-1,-1);
  // Preserve the scanned normals on the face. Only the bridge and its
  // shared silhouette need normals from the closed topology.
  const scan=normal.array.slice(0,3*start);
  g.computeVertexNormals();
  for(const a of rim){
    const n=new THREE.Vector3().fromBufferAttribute(normal,a)
      .lerp(new THREE.Vector3().fromArray(scan,3*a),.45).normalize();
    n.toArray(scan,a*3);
  }
  normal.array.set(scan);
}

export function moveJaw(p:Float32Array,rest:Float32Array,layout:Layout,landmarkCount=Infinity){
  const {start,rim}=layout;
  // A breath moves the mental protuberance and the underside together.
  // The rear anchor stays inside the head, underneath the neck shell.
  for(let j=0;j<rim.length;j++){
    if(rim[j]>=landmarkCount)continue;
    const a=3*rim[j];
    const x=p[a]-rest[a],y=p[a+1]-rest[a+1],z=p[a+2]-rest[a+2];
    for(let k=0;k<rings.length-1;k++){
      const i=3*(start+j+k*rim.length),w=1-rings[k];
      p[i]=rest[i]+x*w;
      p[i+1]=rest[i+1]+y*w;
      p[i+2]=rest[i+2]+z*w;
    }
  }
}
