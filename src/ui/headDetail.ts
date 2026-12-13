import * as THREE from 'three';

// A shared split-edge table for the scanned landmarks. Keep the two lip
// contours and eyelids separate even where a closed mouth has coincident UVs.
const layouts=new WeakMap<Uint16Array,{pairs:number[];faces:Uint16Array}>();
export function surfaceLayout(tri:Uint16Array,n:number){
  const cached=layouts.get(tri);if(cached)return cached;
  const pairs:number[]=[],faces:number[]=[],seen=new Map<number,number>();
  const mid=(a:number,b:number)=>{
    const key=Math.min(a,b)*n+Math.max(a,b);
    let id=seen.get(key);
    if(id===undefined){id=n+pairs.length/2;seen.set(key,id);pairs.push(a,b)}
    return id;
  };
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i],b=tri[i+1],c=tri[i+2],x=mid(a,b),y=mid(b,c),z=mid(c,a);
    faces.push(a,x,z,x,b,y,z,y,c,x,y,z);
  }
  const layout={pairs,faces:new Uint16Array(faces)};layouts.set(tri,layout);return layout;
}

// Project each midpoint onto its two tangent planes. Limit curvature at
// the nostril and lid margins so the edge cannot fold over a moving lip.
export function refineHead(g:THREE.BufferGeometry,tri:Uint16Array,n:number,moving:Set<number>){
  const {pairs}=surfaceLayout(tri,n),{position:p,uv,faceGloss:f,normal:norm}=g.attributes;
  const changes:number[]=[];
  const pa=new THREE.Vector3(),pb=new THREE.Vector3(),na=new THREE.Vector3(),nb=new THREE.Vector3(),d=new THREE.Vector3();
  for(let k=0;k<pairs.length;k+=2){
    const a=pairs[k],b=pairs[k+1],j=n+k/2;
    pa.fromBufferAttribute(p,a);pb.fromBufferAttribute(p,b);
    na.fromBufferAttribute(norm,a);nb.fromBufferAttribute(norm,b);
    d.subVectors(pb,pa);
    const s=Math.min(.115,.0016/Math.max(.0001,d.length()));
    const m=pa.lerp(pb,.5).addScaledVector(na,-s*d.dot(na)).addScaledVector(nb,s*d.dot(nb));
    p.setXYZ(j,m.x,m.y,m.z);
    const smooth=na.add(nb).normalize();
    norm.setXYZ(j,smooth.x,smooth.y,smooth.z);
    uv.setXY(j,(uv.getX(a)+uv.getX(b))*.5,(uv.getY(a)+uv.getY(b))*.5);
    f.setX(j,(f.getX(a)+f.getX(b))*.5);
    if(moving.has(a)||moving.has(b)){
      changes.push(3*a,3*b,3*j,m.x-(p.getX(a)+p.getX(b))*.5,m.y-(p.getY(a)+p.getY(b))*.5,m.z-(p.getZ(a)+p.getZ(b))*.5);
    }
  }
  return new Float32Array(changes);
}

export function animateEdges(p:Float32Array,e:Float32Array){
  for(let k=0;k<e.length;k+=6){
    const a=e[k],b=e[k+1],j=e[k+2];
    for(let i=0;i<3;i++)p[j+i]=.5*(p[a+i]+p[b+i])+e[k+3+i];
  }
}

export function skinDetail(shader:THREE.WebGLProgramParametersWithUniforms,eyes:THREE.Vector4,gaze:THREE.Vector2,traits:THREE.Vector4,lip:THREE.Vector3,strain:THREE.Vector2,brows:THREE.Vector4,tension:THREE.Vector4){
  Object.assign(shader.uniforms,{eyesXY:{value:eyes},gazeShift:{value:gaze},complexion:{value:traits},lipAxis:{value:lip},strain:{value:strain},browXY:{value:brows},expressionState:{value:tension}});
  const vary="varying vec3 restPoint; varying float aperture;\n";
  shader.vertexShader="attribute vec3 restSkin; attribute float openingId;\n"+vary+shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nrestPoint=restSkin;aperture=openingId;');
  shader.fragmentShader=vary+`
    uniform vec4 eyesXY, complexion, browXY, expressionState;
    uniform vec2 gazeShift;
    uniform vec3 lipAxis,jawTone;
    uniform vec2 strain;
    float pore(vec2 v){
      vec3 a=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
      a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
    }
    float skinNoise(vec2 p){
      vec2 b=floor(p),v=fract(p);v=v*v*(3.-2.*v);
      return mix(mix(pore(b),pore(b+vec2(1.,0.)),v.x),
        mix(pore(b+vec2(0.,1.)),pore(b+vec2(1.)),v.x),v.y);
    }
    // Analytic short tapered hairs. Coordinates live on the neutral skin,
    // so jaw travel or head rotation never slides the grain over the cheek.
    float strand(vec2 q,float aa){
      vec2 cell=floor(q);float r=pore(cell);
      vec2 f=fract(q)-.5;
      float tilt=.44*(pore(cell+23.)-.5);
      float x=f.x+.44*(r-.5)+tilt*f.y;
      float w=(.065-.055*f.y)*(.74+.54*r);
      return (1.-smoothstep(w-aa,w+aa,abs(x)))*
        (1.-smoothstep(.19,.5,abs(f.y)))*(.42+.58*r);
    }
  `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    bool leftEye=faceBind.x < (eyesXY.x+eyesXY.z)*.5;
    vec2 eye=leftEye ? eyesXY.xy:eyesXY.zw;
    vec2 brow=leftEye ? browXY.xy:browXY.zw;
    vec2 offset=faceBind.xy-eye;
    vec2 local=restPoint.xy-lipAxis.xy;
    vec2 skinUV=local+vec2(-.61*sign(local.x),-.22)*(restPoint.z-.407)
         *vec2(smoothstep(.02,.076,abs(local.x)),1.);
    float pixel=max(.00001,length(fwidth(restPoint.xy)));
    float resolve=1.-smoothstep(.0012,.0046,pixel);
    float fine=1.-smoothstep(.00052,.00165,pixel);
    float widthAA=clamp(pixel*222.,.042,.35);
    vec2 mouthOffset=faceBind.xy-lipAxis.xy;
    float flush=exp(-dot(offset-vec2(0.,-.032),offset-vec2(0.,-.032))*1650.)*(.62+.87*strain.x);
    float hinge=abs(local.x)/max(.016,lipAxis.z);
    float lip=(1.-smoothstep(.69,1.05,hinge))*
      (1.-smoothstep(.001,.008,abs(local.y+.0007)));
    float cheek=smoothstep(.018,.055,abs(local.x)-local.y*.86)*
      (1.-smoothstep(.002,.026,local.y-.58*max(.0,abs(local.x)-.048)));
    float moustache=(1.-smoothstep(.015,.028,abs(local.x)))*
      smoothstep(.003,.008,local.y)*(1.-smoothstep(.011,.018,local.y));
    float beard=max(cheek,moustache)*(1.-lip)*smoothstep(1.576,1.605,restPoint.y);
    float opening=smoothstep(.044,.27,fwidth(aperture)*.39+aperture)*step(.0001,aperture);
    float mouth=smoothstep(.002,max(.018,.54*fwidth(aperture)),-aperture);
    vec2 hollow=offset*vec2(37.,73.);
    float socket=exp(-dot(hollow,hollow));
    float lid=socket*exp(-abs(offset.y+.0067)*490.);
    float fold=abs(mouthOffset.x)-.026+.39*mouthOffset.y;
    float cheekCrease=exp(-abs(fold)*460.)*smoothstep(-.006,.01,mouthOffset.y)*
      (1.-smoothstep(.013,.029,mouthOffset.y));
    float lowerJaw=1.-smoothstep(-.034,-.006,mouthOffset.y);
    float grain=.5,seb=.5,bristles=0.,browHair=0.;
    // Tension ripples and the crease where the moving upper lid meets
    // the brow. Work in bind measurements so markers stay on the face.
    float eyeSide=leftEye?-1.:1.;
    float outer=offset.x*eyeSide;
    float tail=smoothstep(.009,.016,outer)*(1.-smoothstep(.018,.034,outer));
    float strainLines=tail*(exp(-abs(offset.y+.003+.25*outer)*1430.)+
      .7*exp(-abs(offset.y-.001+.23*outer)*1710.));
    float upperFold=(1.-smoothstep(.006,.016,abs(offset.x)))*
      exp(-abs(offset.y-.0065+offset.x*offset.x*15.+expressionState.x*.003)*1200.);
    float centre=abs(local.x)-.003-.09*abs(offset.y-.013);
    float browTension=exp(-abs(centre)*800.)*smoothstep(.003,.012,offset.y)*
      (1.-smoothstep(.017,.032,offset.y));
    float furrows=resolve*(.21*upperFold+(.045+.085*strain.x+.09*strain.y)*strainLines+
       (.11*strain.x+.15*strain.y)*browTension);
    float dew=0.;
    vec2 mapX=dFdx(vMapUv),mapY=dFdy(vMapUv);
    if(resolve>.005){
      vec2 uv=skinUV+complexion.xy;
      grain=skinNoise(uv*1320.);
      seb=skinNoise(uv*415.);
      vec2 uvGrain=uv*vec2(355.,214.);
      // Sweat is concentrated along the bridge and at the temples.
      float scatter=pore(floor(uvGrain));
      vec2 filmPt=fract(uvGrain)-vec2(.21+.53*scatter,.55);
      dew=(1.-smoothstep(.027,.155,length(filmPt)))*
        smoothstep(.87,.982,scatter)*(1.-lip)*(.18+.82*strain.x);
      vec2 q=vec2(uv.x+.31*sign(local.x)*uv.y,uv.y);
      bristles=strand(q*vec2(660.,342.),widthAA)+.74*strand((q+vec2(-.21*uv.y,.013))*vec2(800.,443.),widthAA);
      float outwards=leftEye?-1.:1.;
      vec2 arch=restPoint.xy-brow;
      arch.x*=outwards;
      arch.y+=.0023+arch.x*(arch.x*8.6-.133);
      float eyebrow=(1.-smoothstep(.014,.028,abs(arch.x)))*(1.-smoothstep(.0017,.0053,abs(arch.y)));
      vec2 strandDir=vec2(arch.y-.44*arch.x,arch.x);
      browHair=eyebrow*(.48+.92*strand(strandDir*vec2(914.,221.),widthAA));
      // Retain broad chroma and reconstruct fine contrast across soft
      // portrait tiles. All lookups stay well within the padded face.
      vec2 uvStep=1.36/vec2(textureSize(map,0));
      vec3 avg=.25*(textureGrad(map,vMapUv+uvStep,mapX,mapY).rgb+textureGrad(map,vMapUv-uvStep,mapX,mapY).rgb+
        textureGrad(map,vMapUv+vec2(uvStep.x,-uvStep.y),mapX,mapY).rgb+
        textureGrad(map,vMapUv+vec2(-uvStep.x,uvStep.y),mapX,mapY).rgb);
      vec3 high=clamp(diffuseColor.rgb-avg,vec3(-.052),vec3(.052));
      diffuseColor.rgb=max(vec3(.004),diffuseColor.rgb+high*.25*resolve);
    }
    // Continue the complexion under the mandible without stretching
    // the last row of the portrait all the way across the neck.
    // The ear in a front-on portrait lies on the outermost cheek UVs.
    // Fade it into the sideburn before the real ear behind the strap.
    float wing=smoothstep(.048,.072,abs(restPoint.x+.037))*
      (1.-smoothstep(.335,.39,restPoint.z))*(1.-smoothstep(1.678,1.72,restPoint.y));
    float bridge=max(wing,smoothstep(.002,.17,-skinGloss));
    float under=1.-smoothstep(1.566,1.655,restPoint.y);
    vec3 sideTone=jawTone*(1.-.28*under);
    if(bridge>.001 && resolve>.005){
      // Low-frequency edge colour carries a beard or sideburn under
      // the jaw. Break up streaks where the portrait UV ends.
      vec3 hairEdge=textureLod(map,vMapUv,3.35).rgb;
      float ratio=dot(hairEdge,vec3(.27,.58,.15))/max(.05,dot(jawTone,vec3(.27,.58,.15)));
      float stubble=1.-smoothstep(.2,.87,ratio);
      float sideDepth=max(0.,-skinGloss)+.86*(restPoint.y-1.62);
      float fade=1.-smoothstep(.13,.74,sideDepth);
      float grainJaw=skinNoise(restPoint.zy*vec2(870.,416.)+complexion.xy);
      vec3 hairTone=mix(vec3(.028,.017,.014),hairEdge,.23)*(.8+.38*grainJaw);
      sideTone=mix(sideTone,hairTone,stubble*fade*(.78+.22*resolve));
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,sideTone,bridge);
    float darkHair=1.-smoothstep(.025,.25,dot(diffuseColor.rgb,vec3(.26,.65,.09)));
    float hairLoad=beard*clamp(.19+complexion.a*.96+.6*darkHair,.17,.98);
    float t=.081*flush+.069*resolve*(seb-.5);
    float pigment=skinNoise((skinUV+complexion.xy)*125.);
    float freckle=pow(max(0.,2.1*pigment-1.09),4.)*.29;
    diffuseColor.rgb*=1.-(freckle+furrows)*resolve;
    diffuseColor.rgb*=vec3(1.+t,1.-.73*t,1.-.6*t);
    diffuseColor.rgb*=1.+fine*(grain-.5)*.167;
    diffuseColor.rgb*=1.-.059*socket-.111*lid*resolve-.143*lowerJaw
       -(.074+.127*strain.y)*cheekCrease-.148*hairLoad-.31*browHair*resolve;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.016,.013),
      clamp(bristles*hairLoad*fine*.92,0.,.78));
    // Even when the lip meshes meet the source albedo can still show
    // white teeth. Rebuild the closed seam in the player's bind space.
    // The breathing aperture and mouthguard are drawn separately below.
    float cupidsBow=.00049*cos(local.x*432.)*exp(-hinge*5.);
    float seamY=local.y+.0056*hinge*hinge+cupidsBow;
    float lipWidth=1.-smoothstep(.72,1.04,hinge);
    float vermilion=(1.-smoothstep(.0022,.0061,abs(seamY+.0006)))*lipWidth;
    float tooth=smoothstep(.22,.51,dot(diffuseColor.rgb,vec3(.27,.59,.14)));
    vec3 tint=mix(vec3(.79,.52,.52),vec3(.46,.22,.21),tooth);
    float lipLight=.14*exp(-abs(seamY+.0031)*1620.)-.13*smoothstep(-.001,.002,seamY);
    diffuseColor.rgb*=mix(vec3(1.),tint+lipLight,vermilion);
    float lineAA=max(.00031,.45*fwidth(seamY));
    float seam=1.-smoothstep(.00024,.00058+lineAA,abs(seamY));
    diffuseColor.rgb*=1.-.49*seam*resolve*lipWidth;
    float shine=exp(-pow(abs(local.x)*48.,2.))*smoothstep(.019,.04,local.y);
    roughnessFactor=clamp(roughnessFactor+.097*hairLoad-.162*flush-.116*lip-.118*shine-.34*dew*fine
      +(grain-.5)*fine*.153,.345,.9);
    vec2 pupil=offset-gazeShift;
    float radius=length(pupil);
    float aa=max(.00021,.62*fwidth(radius));
    float iris=1.-smoothstep(.00596-aa,.00596+aa,radius);
    float theta=atan(pupil.y,pupil.x+.0000001);
    float fibre=.18*sin(theta*29.+radius*980.)+.26*cos(theta*53.-radius*735.);
    vec3 irisCol=mix(vec3(.003,.004,.006),complexion.rgb*.99*(1.+fibre*fine),
      smoothstep(.0025,.0035,radius)*(1.-smoothstep(.0046,.0059,radius)));
    float cornerShade=smoothstep(.006,.013,abs(offset.x));
    vec3 sclera=mix(vec3(.48,.456,.416),vec3(.19,.109,.089),cornerShade);
    vec3 globe=mix(sclera,irisCol,iris);
    float glint=1.-smoothstep(.00027,.00064+aa,length(pupil-vec2(-.00175,.0015)));
    float fill=1.-smoothstep(.00014,.00038+aa,length(pupil-vec2(.0013,.00195)));
    float lidShade=(.65+.35*smoothstep(-.001,.003,-offset.y))*(.59+.41*smoothstep(.07,.55,aperture));
    float waterline=(1.-smoothstep(.02,.19,aperture))*float(offset.y<-.0002);
    diffuseColor.rgb=mix(diffuseColor.rgb,globe*lidShade+vec3(.037,.022,.021)*waterline,
       opening*resolve*.965);
    roughnessFactor=mix(roughnessFactor,.34,opening);
    // A shadowed upper mouthguard is visible only on a wide exhale.
    // Make it follow the upper lip; a closed mouth stays a fine seam.
    float breath=expressionState.y;
    float guard=smoothstep(.0054,.009,breath)*(1.-smoothstep(.41,.78,hinge))*
      smoothstep(-.0038,-.0012,mouthOffset.y-.0022*expressionState.z*hinge);
    float enamel=1.-.47*pow(.5+.5*cos((mouthOffset.x+.0029)*918.),6.);
    vec3 insideMouth=mix(vec3(.021,.0029,.005),vec3(.29,.259,.215)*enamel,guard);
    diffuseColor.rgb=mix(diffuseColor.rgb,insideMouth,mouth);
    roughnessFactor=mix(roughnessFactor,.66,mouth);
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Relief in the two surface tangents. Use screen derivatives of the
    // displaced surface so the specular response follows the clenched jaw.
    vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
    vec3 tx=cross(sy,normal),ty=cross(normal,sx);
    float det=dot(sx,tx);
    float relief=fine*((grain-.5)*.000062+(seb-.5)*.000039-
      bristles*hairLoad*.000075-browHair*.00010-.00031*furrows+.00019*dew)*(1.-max(opening,mouth));
    vec3 grad=tx*dFdx(relief)+ty*dFdy(relief);
    normal=normalize(normal-sign(det)*grad/max(abs(det),1.e-10));
  `).replace('#include <opaque_fragment>',`
    // Small neutral arena reflections remain visible in helmet shadow.
    outgoingLight+=opening*resolve*(1.-expressionState.x)*vec3(.93,1.,1.04)*
      (.46*glint+.124*fill+.034*waterline);
    // Soften the hard projected visor shadow over the eye sockets.
    // Use the player's own albedo to keep the bounce skin-toned.
    float softSkin=(1.-max(opening,mouth))*(1.-.7*hairLoad);
    float cheekWrap=(.036+.126*socket+.048*flush)*softSkin;
    outgoingLight+=diffuseColor.rgb*vec3(1.,.91,.84)*cheekWrap;
    // Warm surface scatter around the jaw, a cooler edge from the rink
    // and a specular bead on raised pores. No separate face draw.
    float rimSkin=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
    outgoingLight+=diffuseColor.rgb*vec3(.166,.072,.036)*resolve*(.26+rimSkin);
    outgoingLight+=vec3(.37,.45,.53)*fine*dew*max(.17,rimSkin)*(1.-max(opening,mouth));
    #include <opaque_fragment>
  `);
}
