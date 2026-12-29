import * as THREE from "three";

// Draw each skate segment directly into a persistent rink-sized target.
// RGBA8 stores premultiplied sRGB bytes, just like the backing canvas.
// Decode after filtering so fine lines remain continuous in the distance.
export const readGrooves=`
vec4 rinkWear(vec4 mark){
  return sRGBTransferEOTF(vec4(mark.rgb/max(mark.a,.00001),mark.a));
}
`;

const width=2048,height=896;
export class BladeTrails {
  readonly target=new THREE.WebGLRenderTarget(width,height,{
    depthBuffer:false,stencilBuffer:false,generateMipmaps:true,
    minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter
  });
  private scene=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  private geometry=new THREE.InstancedBufferGeometry();
  private material=new THREE.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`
      attribute vec4 lineEnds;
      attribute vec4 stroke;
      attribute float radius;
      varying vec4 pigment;
      varying vec3 segment;
      varying float halfWidth;
      void main(){
        vec2 delta=lineEnds.zw-lineEnds.xy;
        float len=max(length(delta),.0001);
        vec2 tangent=delta/len;
        float pad=radius+1.;
        vec2 p=vec2(mix(-pad,len+pad,position.x),position.y*pad);
        vec2 pixel=lineEnds.xy+tangent*p.x+vec2(-tangent.y,tangent.x)*p.y;
        segment=vec3(p,len);
        halfWidth=radius;
        pigment=stroke;
        gl_Position=vec4(pixel*vec2(2./2048.,-2./896.)+vec2(-1.,1.),0.,1.);
      }
    `,
    fragmentShader:`
      varying vec4 pigment;
      varying vec3 segment;
      varying float halfWidth;
      void main(){
        float endDist=segment.x-clamp(segment.x,0.,segment.z);
        float d=length(vec2(endDist,segment.y));
        // Area of a subpixel strip with round ends. Both boundaries
        // contribute for the original 0.65 pixel skating edge.
        float coverage=clamp(halfWidth+.5-d,0.,min(1.,2.*halfWidth));
        gl_FragColor=vec4(pigment.rgb,pigment.a*coverage);
      }
    `
  });
  private capacity=512;
  private ends=new THREE.InstancedBufferAttribute(new Float32Array(4*this.capacity),4);
  private ink=new THREE.InstancedBufferAttribute(new Float32Array(4*this.capacity),4);
  private radius=new THREE.InstancedBufferAttribute(new Float32Array(this.capacity),1);
  private count=0;
  private clear=true;
  private elapsed=0;
  constructor(){
    const geo=this.geometry;
    geo.setIndex([0,1,2,2,1,3]);
    geo.setAttribute("position",new THREE.Float32BufferAttribute([0,-1,0,1,-1,0,0,1,0,1,1,0],3));
    this.bind();
    const mesh=new THREE.Mesh(geo,this.material);
    mesh.frustumCulled=false;
    this.scene.add(mesh);
  }
  private bind(){
    this.geometry.setAttribute("lineEnds",this.ends.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("stroke",this.ink.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("radius",this.radius.setUsage(THREE.DynamicDrawUsage));
  }
  stroke(from:readonly number[],to:readonly number[],hard:boolean){
    if(hard)this.line(from,to,1.7,215,232,247,.08);
    if(hard)this.line(from,to,.675,229,238,244,.19);
    else this.line(from,to,.325,117,153,172,.13);
  }
  private line(a:readonly number[],b:readonly number[],r:number,red:number,green:number,blue:number,alpha:number){
    if(this.count===this.capacity){
      // A very fast display can accumulate more segments before the
      // next publish. Retain the complete batch across buffer growth.
      this.geometry.dispose();
      this.capacity*=2;
      const grow=(old:THREE.InstancedBufferAttribute)=>{
        const next=new Float32Array(old.itemSize*this.capacity);
        next.set(old.array);
        return new THREE.InstancedBufferAttribute(next,old.itemSize);
      };
      this.ends=grow(this.ends);this.ink=grow(this.ink);this.radius=grow(this.radius);
      this.bind();
    }
    const i=this.count++;
    this.ends.setXYZW(i,a[0],a[1],b[0],b[1]);
    this.ink.setXYZW(i,red/255,green/255,blue/255,alpha);
    this.radius.setX(i,r);
  }
  advance(dt:number){this.elapsed+=dt}
  reset(){this.clear=true;this.count=0;this.elapsed=0}
  upload(renderer:THREE.WebGLRenderer){
    if(!this.clear && (!this.count || this.elapsed<=.25))return;
    const previous=renderer.getRenderTarget(),auto=renderer.autoClear;
    const shadow=renderer.shadowMap.needsUpdate;
    renderer.autoClear=false;
    try{
      renderer.setRenderTarget(this.target);
      if(this.clear){
        const colour=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha();
        renderer.setClearColor(0,0);renderer.clear(true,false,false);
        renderer.setClearColor(colour,alpha);
        this.clear=false;
      }
      // An empty first pass also initializes the transparent mip chain.
      for(const field of [this.ends,this.ink,this.radius]){
        if(!this.count)break;
        field.clearUpdateRanges();field.addUpdateRange(0,this.count*field.itemSize);field.needsUpdate=true;
      }
      this.geometry.instanceCount=this.count;
      renderer.render(this.scene,this.camera);
      this.count=0;this.elapsed=0;
    }finally{
      renderer.autoClear=auto;
      renderer.shadowMap.needsUpdate=shadow;
      renderer.setRenderTarget(previous);
    }
  }
  dispose(){this.geometry.dispose();this.material.dispose();this.target.dispose()}
}