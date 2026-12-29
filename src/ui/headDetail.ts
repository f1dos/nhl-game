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
export function refineHead(g:THREE.BufferGeometry,tri:Uint16Array,n:number,moving:Set<number>,partition=surfaceLayout(tri,n)){
  const {pairs}=partition,{position:p,uv,faceGloss:f,normal:norm}=g.attributes;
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
    const a=e[k]|0,b=e[k+1]|0,j=e[k+2]|0;
    p[j]=.5*(p[a]+p[b])+e[k+3];
    p[j+1]=.5*(p[a+1]+p[b+1])+e[k+4];
    p[j+2]=.5*(p[a+2]+p[b+2])+e[k+5];
  }
}

export function skinDetail(shader:THREE.WebGLProgramParametersWithUniforms,eyes:THREE.Vector4,gaze:THREE.Vector2,traits:THREE.Vector4,lip:THREE.Vector3,strain:THREE.Vector2,brows:THREE.Vector4,tension:THREE.Vector4){
  Object.assign(shader.uniforms,{eyesXY:{value:eyes},gazeShift:{value:gaze},complexion:{value:traits},lipAxis:{value:lip},strain:{value:strain},browXY:{value:brows},expressionState:{value:tension}});
  const vary="varying vec3 restPoint; varying float aperture;\n";
  shader.vertexShader="attribute vec3 restSkin; attribute float openingId;\n"+vary+shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nrestPoint=restSkin;aperture=openingId;');
  shader.fragmentShader=vary+`
    uniform vec4 eyesXY, complexion, browXY, expressionState, faceLoad;
    uniform vec2 gazeShift;
    uniform vec4 orbitSize,eyeSamples,pageTransform;
    uniform float eyeOffset;
    uniform vec3 lipAxis,jawTone;
    uniform float maturity;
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
    vec2 span=leftEye?orbitSize.xy:orbitSize.zw;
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
    float jawPatch=smoothstep(.007,.023,-local.y)*(1.-smoothstep(.043,.062,abs(local.x)));
    float goatee=smoothstep(.016,.022,abs(local.x))*(1.-smoothstep(.023,.036,abs(local.x)))*
      (1.-smoothstep(.004,.012,local.y));
    float beard=max(max(cheek,moustache),max(jawPatch,goatee))*(1.-lip)*smoothstep(1.576,1.605,restPoint.y);
    float opening=smoothstep(.044,.27,fwidth(aperture)*.39+aperture)*step(.0001,aperture);
    float mouth=smoothstep(.009,max(.098,.78*fwidth(aperture)),-aperture)
        *(1.-smoothstep(.72,1.012,hinge));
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
    // The compressed nose-to-mouth fold starts beside the nostril
    // and ends at the moving corner of the mouth. The brow furrow
    // follows the live bridge, so it eases away after the check.
    float foldCurve=abs(mouthOffset.x)-.030+.49*mouthOffset.y-.0028*faceLoad.w;
    float foldGate=smoothstep(-.009,.002,mouthOffset.y)*(1.-smoothstep(.021,.036,mouthOffset.y));
    float cheekFold=foldGate*exp(-abs(foldCurve)*550.)*faceLoad.z;
    float cheekRoll=foldGate*exp(-abs(foldCurve-.005)*230.)*faceLoad.z;
    float gather=exp(-abs(centre-.0011)*940.)*smoothstep(.007,.013,offset.y)*
      (1.-smoothstep(.02,.036,offset.y))*faceLoad.x;
    furrows+=resolve*(.24*cheekFold-.072*cheekRoll+.21*gather+.095*strainLines*faceLoad.z);
    // The thin skin around a moving eyelid and the pores along the
    // cheek have different frequencies. Fade below pixel resolution.
    float dew=0., pits=0.,bead=0.;
    float tissue=resolve*(1.-opening)*(1.-mouth)*(1.-lip);
    float cheekMass=smoothstep(.011,.029,abs(local.x))*
      (1.-smoothstep(.032,.051,abs(offset.y+.026)));
    float bridgeHeat=exp(-dot(local-vec2(0.,.031),local-vec2(0.,.031))*1780.);
    float sweatMask=tissue*(.20+.80*strain.x)*clamp(.17+.71*bridgeHeat+.53*cheekMass,0.,1.);
    vec2 mapX=dFdx(vMapUv),mapY=dFdy(vMapUv);
    if(resolve>.005){
      vec2 uv=skinUV+complexion.xy;
      // Pore walls, sparse sweat and a softer foundation. All layers
      // use the unposed face, not the frame number or view direction.
      vec2 pitCell=uv*vec2(848.,942.);
      vec2 grid=floor(pitCell),seedPt=vec2(pore(grid),pore(grid+17.));
      vec2 pitXY=fract(pitCell)-(.21+.58*seedPt);
      float pitRadius=length(pitXY);
      pits=(1.-smoothstep(.03,.24,pitRadius))*(.36+.64*seedPt.y)*
        (1.-smoothstep(.00024,.00086,pixel))*(.48+.52*cheekMass);
      vec2 filmCell=uv*vec2(123.,89.);
      float spark=pore(floor(filmCell)+31.);
      vec2 droplet=(fract(filmCell)-vec2(.52,.47))*vec2(1.32,1.);
      bead=smoothstep(.79,.995,spark)*(1.-smoothstep(.012,.139,length(droplet)))*sweatMask;
      grain=skinNoise(uv*1320.);
      seb=skinNoise(uv*415.);
      vec2 uvGrain=uv*vec2(355.,214.);
      // Sweat is concentrated along the bridge and at the temples.
      float scatter=pore(floor(uvGrain));
      vec2 filmPt=fract(uvGrain)-vec2(.21+.53*scatter,.55);
      dew=(1.-smoothstep(.027,.155,length(filmPt)))*
        smoothstep(.87,.982,scatter)*(1.-lip)*(.18+.82*strain.x);
      // Follow the grain from sideburn to chin; the direction reverses
      // at the philtrum. Break up otherwise regular rows of whiskers.
      float sweep=sign(local.x)*(.27-.79*moustache+.16*seb);
      vec2 q=vec2(uv.x+sweep*local.y,uv.y)+.001*vec2(seb,grain);
      bristles=strand(q*vec2(660.,342.),widthAA)+.74*strand((q+vec2(-.21*uv.y,.013))*vec2(800.,443.),widthAA);
      float outwards=leftEye?-1.:1.;
      vec2 arch=restPoint.xy-brow;
      arch.x*=outwards;
      arch.y+=.0026+arch.x*(arch.x*9.1+.043);
      float eyebrow=(1.-smoothstep(.013,.025,abs(arch.x+.009)))*
        (1.-smoothstep(.0014,.0057,abs(arch.y)+.057*max(arch.x,0.)));
      vec2 strandDir=vec2(arch.y-.44*arch.x,arch.x);
      // Edge hairs taper towards the temple. The lower boundary of the
      // eyebrow uses the moving orbital rim to follow a frown.
      float sweepB=outer+.003;
      float riseB=offset.y-.014+.0026*faceLoad.x-.21*sweepB+12.*sweepB*sweepB;
      float innerB=smoothstep(-.026,-.016,outer)*(1.-smoothstep(.013,.029,outer));
      float browFine=strand(vec2(riseB-.29*sweepB,sweepB)*vec2(876.,179.),widthAA);
      float bankB=innerB*(1.-smoothstep(.001,.0052,abs(riseB)+.074*max(outer,0.)));
      browHair=max(.62*eyebrow,bankB)*(.74+.43*browFine+.48*strand(strandDir*vec2(914.,221.),widthAA));
      // Retain broad chroma and reconstruct fine contrast across soft
      // portrait tiles. All lookups stay well within the padded face.
      vec2 uvStep=1.36/vec2(textureSize(map,0));
      vec3 avg=.25*(textureGrad(map,vMapUv+uvStep,mapX,mapY).rgb+textureGrad(map,vMapUv-uvStep,mapX,mapY).rgb+
        textureGrad(map,vMapUv+vec2(uvStep.x,-uvStep.y),mapX,mapY).rgb+
        textureGrad(map,vMapUv+vec2(-uvStep.x,uvStep.y),mapX,mapY).rgb);
      vec3 high=clamp(diffuseColor.rgb-avg,vec3(-.052),vec3(.052));
      // Recover luminance, not chroma blocks in the compressed albedo.
      float bandDetail=dot(high,vec3(.27,.58,.15));
      diffuseColor.rgb=max(vec3(.005),mix(diffuseColor.rgb,avg,.32)+bandDetail*.61*resolve);
    }
    // Continue the complexion under the mandible without stretching
    // the last row of the portrait all the way across the neck.
    // The ear in a front-on portrait lies on the outermost cheek UVs.
    // Fade it into the sideburn before the real ear behind the strap.
    float wing=smoothstep(.048,.072,abs(restPoint.x+.037))*
      (1.-smoothstep(.335,.39,restPoint.z))*(1.-smoothstep(1.678,1.72,restPoint.y));
    float hairline=smoothstep(1.726,1.753,restPoint.y)*maturity;
    float bridge=max(wing,smoothstep(.002,.36,-skinGloss));
    float under=1.-smoothstep(1.566,1.655,restPoint.y);
    // A soft edge from the cheek to the shaded underside of the
    // mandible, in head space so the falloff follows a turn.
    float chinLine=1.579+abs(restPoint.x+.037)*.28+.28*max(0.,.32-restPoint.z);
    float underJaw=1.-smoothstep(chinLine-.013,chinLine+.012,restPoint.y);
    vec3 sideTone=jawTone*vec3(1.036,.984,.956)*(1.-.105*under-.156*underJaw);
    if(bridge>.001 && resolve>.005){
      // Low-frequency edge colour carries a beard or sideburn under
      // the jaw. Break up streaks where the portrait UV ends.
      vec3 hairEdge=textureLod(map,vMapUv,3.35).rgb;
      float ratio=dot(hairEdge,vec3(.27,.58,.15))/max(.05,dot(jawTone,vec3(.27,.58,.15)));
      float stubble=1.-smoothstep(.2,.87,ratio);
      float sideDepth=max(0.,-skinGloss)+.86*(restPoint.y-1.62);
      float fade=1.-smoothstep(.008,.66,sideDepth);
      float grainJaw=skinNoise(restPoint.zy*vec2(870.,416.)+complexion.xy);
      // Blend individual beard density into the skin under the chin
      // instead of carrying the dark silhouette to the neck seam.
      vec3 hairTone=mix(vec3(.044,.026,.019),hairEdge,.31)*(.81+.36*grainJaw);
      float beardEdge=fade*(.75+.19*grainJaw);
      sideTone=mix(sideTone,hairTone,stubble*beardEdge*(.78+.22*resolve));
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,sideTone,bridge);
    diffuseColor.rgb=mix(diffuseColor.rgb,jawTone*.88,hairline);
    // Dark skin is not a beard. Measure local hair against the
    // individual complexion and the lower-frequency portrait colour.
    vec3 lum=vec3(.27,.58,.15);
    float baseSkin=max(.044,dot(jawTone,lum));
    float darkHair=1.-smoothstep(.18,.79,dot(diffuseColor.rgb,lum)/baseSkin);
    // Follow the beard around the jaw into the shadow above the strap.
    // A broad low-frequency sample avoids the stamp-like dark border of
    // short beards on a high-contrast media portrait.
    float density=smoothstep(.35,.91,complexion.a);
    float beardFade=1.-smoothstep(.31,.74,-skinGloss);
    float beardBase=1.-smoothstep(-.017,.008,local.y+.19*abs(local.x));
    float jawHair=beardBase*beardFade*density*(1.-lip);
    float hairLoad=max(beard*clamp(.012+.23*complexion.a+.89*darkHair,.012,.99),.9*jawHair);
    float barber=resolve*jawHair*(1.-mouth);
    vec3 chinHair=vec3(.039,.021,.015)*(.56+.84*seb);
    diffuseColor.rgb=mix(diffuseColor.rgb,chinHair,.32*barber*(1.-.59*darkHair));
    float beardResolve=hairLoad*fine;
    vec3 hairInk=mix(vec3(.018,.012,.01),diffuseColor.rgb*.25,.45);
    float highlights=0.;
    if(beardResolve>.01){
      vec2 rootUV=skinUV+complexion.xy;
      rootUV.x+=local.y*eyeSide*(.19-.53*moustache)+.00074*seb;
      highlights=strand(rootUV*vec2(525.,218.),widthAA);
    }
    vec3 hairTint=mix(vec3(.095,.065,.044),vec3(.22,.193,.165),maturity);
    diffuseColor.rgb=mix(diffuseColor.rgb,hairInk,.27*beardResolve);
    diffuseColor.rgb+=hairTint*beardResolve*highlights*(.71+.28*darkHair);
    float cheekHeat=flush*resolve*(.033*strain.x+.045*strain.y+.049*faceLoad.y);
    float t=.028*flush+.066*resolve*(seb-.5)+cheekHeat+
      .031*bridgeHeat*tissue*(.52+strain.x)+.014*cheekMass*tissue;
    // Keep beard and lip pigmentation, remove the blue-grey cast in
    // shadow. Warmer capillary colour is strongest over the cheekbones.
    vec3 subdermal=jawTone*vec3(1.04,.89,.82);
    float saturation=dot(diffuseColor.rgb,vec3(.23,.66,.11));
    diffuseColor.rgb=mix(diffuseColor.rgb,subdermal*(.44+saturation*1.1),
       .104*tissue*(1.-hairLoad)*(.55+cheekMass));
    // Soften the baked-in red shadows under the nose and cheeks.
    // Keep fine pressure flush around the nostrils, lips and eyelids.
    float skinLift=tissue*(1.-.8*hairLoad);
    vec3 skinMix=diffuseColor.rgb;
    skinMix.r=mix(skinMix.r,saturation,.24);
    skinMix.gb=mix(skinMix.gb,vec2(saturation),vec2(.07,.09));
    diffuseColor.rgb=mix(diffuseColor.rgb,skinMix,skinLift);
    diffuseColor.rgb*=1.-.163*pits*tissue;
    float pigment=skinNoise((skinUV+complexion.xy)*125.);
    float freckle=pow(max(0.,2.1*pigment-1.09),4.)*.29;
    diffuseColor.rgb*=1.-(freckle+furrows)*resolve;
    diffuseColor.rgb*=vec3(1.+t,1.-.73*t,1.-.6*t);
    diffuseColor.rgb*=1.+fine*(grain-.5)*.107;
    diffuseColor.rgb*=1.-.059*socket-.111*lid*resolve-.143*lowerJaw
       -(.074+.127*strain.y)*cheekCrease-.054*hairLoad-.48*browHair*resolve;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.022,.015),.22*browHair*resolve);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.016,.013),
      clamp(bristles*hairLoad*fine*1.04,0.,.86));
    // A soft lower orbital pad, the trough against the nose and the
    // shadow below the ridge are attached to the eye, not the pupil.
    float creaseY=offset.y+.011-.34*outer-16.*outer*outer;
    float bag=exp(-abs(creaseY)*610.)*exp(-outer*outer*3120.);
    float padLight=exp(-abs(creaseY-.0024)*465.)*exp(-outer*outer*4660.);
    float plane=offset.y-.021+10.*outer*outer-.11*outer;
    float browPad=exp(-abs(plane)*270.)*exp(-outer*outer*1320.);
    float noseSide=exp(-abs(abs(local.x)-.014+.25*(local.y-.023))*480.)*
       smoothstep(.015,.023,local.y)*(1.-smoothstep(.028,.044,local.y));
    float cheekPlane=exp(-abs(offset.y+.026-.57*outer)*143.)*smoothstep(.018,.04,abs(local.x));
    float jawShade=smoothstep(.047,.075,abs(local.x))*smoothstep(.013,.05,-local.y+.042);
    float browRipple=offset.y-.031+.003*cos(109.*local.x);
    float worry=exp(-abs(browRipple)*850.)+.73*exp(-abs(browRipple-.006)*790.);
    float jowl=.83*abs(local.x)-.025+.32*local.y;
    float groove=exp(-abs(jowl)*690.)*exp(-local.y*local.y*1100.);
    float age=maturity*(.46*worry+.32*strainLines+.31*cheekCrease+.21*browTension+.29*groove);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.27,.58,.15))),
        maturity*resolve*(.114+.13*lip));
    float planes=(.12+.22*maturity)*bag-.10*padLight-.086*browPad+.22*noseSide
      -.065*cheekPlane+.085*jawShade+age;
    float follicles=resolve*(1.-opening)*(1.-mouth);
    diffuseColor.rgb*=1.-clamp(planes,-.23,.51)*follicles;
    // A second pass of short follicles fills gaps between the longer
    // hairs, tapering from the sideburn into the cheek and under the lip.
    float whisker=0.;
    if(resolve>.005 && hairLoad>.025){
      vec2 roots=vec2(skinUV.x+.22*skinUV.y*eyeSide,skinUV.y);
      float scatter=skinNoise(roots*vec2(104.,203.));
      float sideburn=smoothstep(.044,.075,abs(local.x))*smoothstep(-.012,.013,local.y);
      whisker=hairLoad*(.22+.78*scatter)*(.47+.77*strand(roots*vec2(556.,292.),widthAA))
             +sideburn*.26*hairLoad;
      vec3 whiskerTint=mix(vec3(.021,.013,.012),vec3(.115,.099,.085),maturity);
      diffuseColor.rgb=mix(diffuseColor.rgb,whiskerTint,whisker*follicles*.42);
    }
    // Slightly darken the wet lower lash line and lighten the ridge
    // underneath. Preserve a narrow transition as the lids close.
    float lashCurve=abs(offset.y-.0044+offset.x*offset.x*18.+.0037*expressionState.x);
    float lashes=exp(-lashCurve*1470.)*(1.-smoothstep(.008,.015,abs(offset.x)));
    diffuseColor.rgb*=1.-.44*lashes*follicles;
    // Even when the lip meshes meet the source albedo can still show
    // white teeth. Rebuild the closed seam in the player's bind space.
    // The breathing aperture and mouthguard are drawn separately below.
    float cupidsBow=.00049*cos(local.x*432.)*exp(-hinge*5.);
    float seamY=local.y+(.00275-.0024*faceLoad.w)*hinge*hinge+cupidsBow;
    // The corner pigment in a headshot can stay several millimetres
    // above the relaxed lip. Blend only that crescent into adjacent skin.
    float crescent=resolve*smoothstep(.57,.98,hinge)*(1.-smoothstep(1.05,1.37,hinge))*
      smoothstep(.00045,.0031,seamY)*(1.-smoothstep(.0045,.012,seamY));
    diffuseColor.rgb=mix(diffuseColor.rgb,jawTone*vec3(.69,.53,.49),
      .37*crescent*(1.-faceLoad.w)*(1.-.55*hairLoad));
    float lipWidth=1.-smoothstep(.59,1.04,hinge);
    float vermilion=(1.-smoothstep(.0022,.0061,abs(seamY+.0006)))*lipWidth;
    float tooth=smoothstep(.22,.51,dot(diffuseColor.rgb,vec3(.27,.59,.14)));
    vec3 tint=mix(vec3(.88,.74,.73),vec3(.53,.32,.30),tooth);
    float lipLight=.08*exp(-abs(seamY+.0031)*1620.)-.13*smoothstep(-.001,.002,seamY);
    diffuseColor.rgb*=mix(vec3(1.),tint+lipLight,vermilion);
    float lipBody=lipWidth*(1.-mouth)*resolve*(1.-smoothstep(.0012,.0052*(1.-.51*min(1.,hinge)),abs(seamY+.0003)));
    diffuseColor.rgb=mix(diffuseColor.rgb,jawTone*vec3(.56,.30,.34)*(.85+lipLight),
      lipBody*(.12+.37*tooth));
    float lineAA=max(.00031,.45*fwidth(seamY));
    float seam=1.-smoothstep(.00024,.00058+lineAA,abs(seamY));
    diffuseColor.rgb*=1.-.49*seam*resolve*lipWidth;
    float shine=exp(-pow(abs(local.x)*48.,2.))*smoothstep(.019,.04,local.y);
    roughnessFactor=clamp(roughnessFactor+.097*hairLoad-.162*flush-.116*lip-.118*shine-.34*dew*fine
      +(grain-.5)*fine*.12-.17*sweatMask-.29*bead+.18*pits,.264,.9);
    vec2 pupil=offset-gazeShift;
    // Scale each iris to the exposed globe. It rotates independently
    // of the folding eyelid and stays centred through a downward look.
    pupil*=.031/span.x;
    pupil.y+=.00008+.00036*expressionState.x;
    pupil.x+=eyeSide*.00046*faceLoad.x;
    float radius=length(pupil);
    // A compact ice reflection underneath the iris. Unlike a light baked
    // into the portrait it is occluded by both moving eyelids.
    float irisRimLight=(1.-smoothstep(.00035,.0016,abs(radius-.00453)))*
      smoothstep(.0012,.0045,-pupil.y)*opening;
    float pupilShade=1.-smoothstep(.00179,.0025,radius);
    float aa=max(.00021,.62*fwidth(radius));
    float iris=1.-smoothstep(.00605-aa,.00605+aa,radius);
    float theta=atan(pupil.y,pupil.x+.0000001);
    float fibre=.18*sin(theta*29.+radius*980.)+.21*cos(theta*53.-radius*735.);
    vec3 pigmentEye=complexion.rgb;
    if(opening>.001 && resolve>.005){
      // A paired sample either side of the pupil avoids the dark centre
      // and the upper catchlight; use the other eye for white balance.
      vec4 centres=eyeSamples*pageTransform.xyxy+pageTransform.zwzw;
      vec2 stepEye=vec2(eyeOffset*pageTransform.x,0.);
      vec3 paired=.25*(textureLod(map,centres.xy+stepEye,0.).rgb+textureLod(map,centres.xy-stepEye,0.).rgb+
        textureLod(map,centres.zw+stepEye,0.).rgb+textureLod(map,centres.zw-stepEye,0.).rgb);
      float warmth=smoothstep(-.008,.029,paired.r-paired.b);
      vec3 irisDye=mix(vec3(.062,.127,.148),vec3(.117,.062,.032),warmth);
      pigmentEye=mix(pigmentEye,irisDye,.48);
    }
    float borderIris=smoothstep(.00463,.00585,radius);
    float streaks=opening>.001?skinNoise(vec2(theta*20.,radius*642.)):.5;
    vec3 irisCol=mix(vec3(.004,.005,.006),pigmentEye*(1.08+(.63*fibre+.44*streaks)*fine),
      smoothstep(.0021,.00255,radius)*(1.-.89*borderIris));
    float cornerShade=smoothstep(.005,.013,abs(offset.x));
    float limbus=exp(-abs(radius-.0051)*3620.);
    irisCol*=1.-.28*limbus*resolve;
    // Wrap the whites into the wet corners instead of a flat eye
    // opening. Upper lid shadows follow the expression, not the iris.
    float falloff=smoothstep(.003,.014,length(offset*vec2(.87,1.66)));
    float tear=exp(-abs(offset.y+.0039)*2050.)*(1.-falloff);
    vec3 sclera=mix(vec3(.415,.405,.385),vec3(.149,.079,.062),cornerShade)*(1.-.24*falloff);
    // The compressed lid casts a curved contact shadow. Leave a thin
    // illuminated wet edge below it instead of a uniform white opening.
    float lidArcY=offset.y-.45*span.y+14.*offset.x*offset.x+.003*expressionState.x;
    float lidOcclusion=smoothstep(-.004,.0003,lidArcY);
    sclera*=1.-.49*lidOcclusion;
    sclera+=vec3(.039,.017,.016)*cornerShade;
    float ring=smoothstep(.0037,.0053,radius);
    float caustic=(1.-smoothstep(.0022,.0052,abs(radius-.0037)))*
       smoothstep(-.003,.004,-pupil.y)*smoothstep(.0024,.0032,radius);
    irisCol+=pigmentEye*caustic*.67*(1.-ring);
    vec3 globe=mix(sclera,irisCol,iris);
    globe*=1.-.27*lidOcclusion;
    float rimWet=exp(-abs(offset.y+.0038-12.*offset.x*offset.x)*2090.)*(1.-cornerShade);
    globe+=vec3(.047,.031,.023)*rimWet;
    float lidEdge=exp(-abs(lidArcY-.0004)*690.)*exp(-offset.x*offset.x*4320.);
    float hoodEdge=exp(-abs(lidArcY-.0035+.0013*faceLoad.x)*850.)*
      (1.-smoothstep(.007,.017,abs(offset.x)));
    diffuseColor.rgb*=1.-(lidEdge*.52+hoodEdge*(.14+.15*faceLoad.x))*resolve;
    vec2 cornea=normalize(vViewPosition).xy*.0018;
    float glint=1.-smoothstep(.00018,.00049+aa,length(pupil-vec2(-.00135,.00137)-cornea));
    float fill=1.-smoothstep(.00014,.00038+aa,length(pupil-vec2(.0013,.00195)));
    float lidShade=(.57+.43*smoothstep(-.0017,.003,-offset.y-.002*expressionState.x))*(.59+.41*smoothstep(.07,.55,aperture));
    float waterline=(1.-smoothstep(.02,.19,aperture))*float(offset.y<-.0002);
    diffuseColor.rgb=mix(diffuseColor.rgb,globe*lidShade+vec3(.037,.022,.021)*waterline,
       opening*resolve*.965);
    roughnessFactor=mix(roughnessFactor,.45,opening);
    // A shadowed upper mouthguard is visible only on a wide exhale.
    // Make it follow the upper lip; a closed mouth stays a fine seam.
    float breath=expressionState.y;
    float guard=smoothstep(.0037,.008,breath)*(1.-smoothstep(.34,.79,hinge))*
      smoothstep(-.0038,-.0012,mouthOffset.y-.0022*expressionState.z*hinge);
    float enamel=1.-.24*pow(.5+.5*cos((mouthOffset.x+.0029)*918.),8.);
    float lipBounce=1.-smoothstep(.001,.004,abs(mouthOffset.y+breath*.72));
    vec3 insideMouth=mix(vec3(.028,.006,.008)+vec3(.054,.012,.014)*lipBounce,
       vec3(.287,.257,.231)*enamel*(1.-.33*hinge),guard);
    float lining=smoothstep(.005,.014,breath)*(1.-smoothstep(.43,.88,hinge));
    float tongue=exp(-abs(mouthOffset.y+.72*breath)*496.);
    insideMouth+=vec3(.113,.023,.023)*tongue*lining*(1.-guard);
    float ridge=exp(-abs(mouthOffset.y+.0024)*1280.);
    insideMouth+=vec3(.15,.16,.17)*ridge*guard*lining;
    diffuseColor.rgb=mix(diffuseColor.rgb,insideMouth,mouth);
    roughnessFactor=mix(roughnessFactor,.66,mouth);
    /* registered surface */
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Relief in the two surface tangents. Use screen derivatives of the
    // displaced surface so the specular response follows the clenched jaw.
    vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
    vec3 tx=cross(sy,normal),ty=cross(normal,sx);
    float det=dot(sx,tx);
    float relief=fine*((grain-.5)*.000062+(seb-.5)*.000039-
      bristles*hairLoad*.000075-browHair*.00010-.00035*furrows+.00019*dew-.00027*planes-.00015*whisker-.0001*lashes)*(1.-max(opening,mouth));
    relief+=tissue*(.00036*bead-.00015*pits-.00012*upperFold-.00021*cheekFold);
    // A soft ridge above the orbit, a tear trough and the cheek bulge
    // under it all follow the same aperture as the articulated eyelid.
    float eyeAxis=offset.y-outer*.112+outer*outer*6.4;
    float eyeField=exp(-offset.x*offset.x*3280.);
    float tearLine=exp(-abs(eyeAxis+.008+faceLoad.z*.0022)*530.)*eyeField;
    float cheekTop=exp(-abs(eyeAxis+.015+.002*faceLoad.x)*184.)*eyeField;
    float underBrow=exp(-abs(eyeAxis-.010+.002*faceLoad.x)*316.)*eyeField;
    float cheekFlank=abs(local.x)-.048-.42*(local.y-.022);
    float cheekFlat=exp(-abs(cheekFlank)*129.)*exp(-abs(local.y-.021)*62.);
    float newTone=resolve*(1.-max(opening,mouth))*(1.-.7*hairLoad);
    float pinch=clamp(.19+.61*faceLoad.z+.44*faceLoad.x,0.,1.);
    float featureDepth=cheekTop*.00064+cheekFlat*.00135-tearLine*.00036
      -underBrow*.00049-cheekFold*.00032*pinch;
    float jawBand=exp(-abs(abs(local.x)-.055+.24*local.y)*151.)*
       exp(-abs(local.y-.001)*48.)*newTone;
    relief+=featureDepth*newTone+jawBand*(.00036+.00152*strain.y);
    float lidRim=exp(-abs(eyeAxis+.0056)*806.)*eyeField;
    float lidCrease=exp(-abs(eyeAxis-.0067)*490.)*eyeField;
    diffuseColor.rgb*=1.+newTone*(.078*cheekTop-.127*tearLine-.114*underBrow+.092*lidRim-.17*lidCrease);
    diffuseColor.rgb+=newTone*vec3(.028,.004,.003)*tearLine;
    diffuseColor.rgb+=vec3(.034,.009,.006)*jawBand*strain.y;
    float lipPad=exp(-abs(seamY+.0037)*474.)*lipWidth;
    relief+=resolve*(.00038*lipPad-.00022*seam*lipWidth-.00018*lidEdge+
      .00014*browHair-.00011*highlights*hairLoad+.00043*opening*(1.-smoothstep(.002,.012,radius)));
    vec3 grad=tx*dFdx(relief)+ty*dFdy(relief);
    /* registered normal */
    // Smooth normals from the neutral portrait otherwise leave a
    // rigid patch over the mouth even with a fully articulated jaw.
    vec3 surfaceN=normalize(cross(sx,sy)+vec3(1.e-12));
    float liveN=clamp(.17*faceLoad.x*socket+.19*faceLoad.z*flush+
       .39*lip*smoothstep(.002,.012,breath),0.,.42);
    normal=normalize(mix(normal,surfaceN,liveN*resolve*smoothstep(.25,.87,dot(normal,surfaceN)))-
      sign(det)*grad/max(abs(det),1.e-10));
  `).replace('#include <opaque_fragment>',`
    // Small neutral arena reflections remain visible in helmet shadow.
    outgoingLight+=resolve*mouth*(guard*.041+vec3(.031,.006,.007)*tongue);
    outgoingLight+=opening*resolve*(1.-expressionState.x)*vec3(.93,1.,1.04)*
      (.68*glint+.13*fill+.054*waterline+.069*tear);
    // Soften the hard projected visor shadow over the eye sockets.
    // Use the player's own albedo to keep the bounce skin-toned.
    float softSkin=(1.-max(opening,mouth))*(1.-.7*hairLoad);
    float cheekWrap=(.034+.096*socket+.079*flush+.092*bridge*under)*softSkin;
    outgoingLight+=diffuseColor.rgb*vec3(1.,.91,.84)*cheekWrap;
    outgoingLight*=vec3(1.)+newTone*(
      vec3(.12,.106,.091)*cheekFlat+vec3(.11,.12,.14)*cheekTop
      -vec3(.14,.20,.21)*tearLine-vec3(.16,.18,.2)*underBrow
      -vec3(.17,.21,.23)*cheekFold*pinch);
    // Warm surface scatter around the jaw, a cooler edge from the rink
    // and a specular bead on raised pores. No separate face draw.
    float rimSkin=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
    outgoingLight+=diffuseColor.rgb*vec3(.166,.072,.036)*resolve*(.26+rimSkin);
    outgoingLight+=vec3(.37,.45,.53)*fine*dew*max(.17,rimSkin)*(1.-max(opening,mouth));
    vec3 viewSkin=normalize(vViewPosition);
    float overhead=max(.0,dot(normal,normalize(viewSkin+vec3(-.32,.82,.22))));
    float wetLobe=pow(overhead,59.)*.21+pow(overhead,13.)*.083;
    // Large, broken rink lights reflected off the moist cornea.
    vec2 stripUV=(pupil-vec2(.00033,.00181))*vec2(303.,2430.);
    float strip=exp(-dot(stripUV,stripUV))*(.63+.37*cos(4960.*pupil.x));
    outgoingLight+=opening*resolve*(1.-expressionState.x)*vec3(.53,.69,.79)*(.23*strip+.083*rimWet);
    float grazingSkin=smoothstep(.16,.89,overhead)*(1.-hairLoad)*tissue;
    float capillary=cheekFold*.28+.058*upperFold+.12*lidEdge+.095*noseSide;
    outgoingLight*=vec3(1.,1.-capillary*.73,1.-capillary*.61);
    outgoingLight+=vec3(.85,.89,1.)*(sweatMask*wetLobe+bead*.19+.036*grazingSkin*pow(overhead,14.));
    outgoingLight+=subdermal*vec3(.14,.062,.025)*rimSkin*tissue*(1.-hairLoad);
    outgoingLight+=vec3(.069,.067,.062)*opening*caustic*iris*resolve*(1.-ring);
    float visorShade=smoothstep(.005,.028,offset.y);
    float ridgeShade=exp(-dot(offset*vec2(40.,68.),offset*vec2(40.,68.)));
    outgoingLight*=1.-resolve*(.145*visorShade+.082*ridgeShade+.11*lidEdge);
    // Cold bounce off the ice under the supraorbital ridge. Keep the
    // pupil and lashes dark and the compressed corners of the eye warm.
    outgoingLight+=vec3(.035,.024,.020)*ridgeShade*resolve*(1.-opening)*(1.-lashes)
      *(.58+.42*falloff);
    outgoingLight+=vec3(.07,.055,.05)*lipPad*resolve*(1.-mouth);
    // Subsurface bounce in the cheek and temple, with cool fill from
    // the ice under the lower face. Preserve the silhouette in shadow.
    outgoingLight+=subdermal*(.021+.025*lowerJaw)*skinLift*(1.-visorShade);
    // Keep the eye socket and underside of the nose modelled under the
    // bright, nearly horizontal fill of the ice. Work in head space.
    vec2 nasal=vec2((abs(local.x)-.010)*197.,(offset.y+.046)*263.);
    float alar=exp(-dot(nasal,nasal))*skinLift;
    float templeSide=smoothstep(.031,.075,abs(local.x));
    float jawPlane=smoothstep(.008,.04,-local.y+.008*templeSide);
    float browRoot=exp(-abs(offset.y-.008)*139.)*eyeField;
    float chinHollow=exp(-abs(local.y+.013)*297.)*exp(-local.x*local.x*1640.);
    outgoingLight*=1.-resolve*(.185*alar+.14*templeSide+.185*jawPlane+
      .115*browRoot+.094*chinHollow+.13*noseSide)*softSkin;
    outgoingLight+=vec3(.021,.022,.026)*beardResolve*(.27+.79*bristles);
    outgoingLight*=1.-.21*hairLoad*fine*bristles;
    if(resolve>.005){
      // Low-frequency light around a curved cheek flows under the
      // zygoma. Anchor the nasal sill, philtrum and lip to the mobile
      // landmarks. Keep hairs, eye whites and the enamel out of the tint.
      vec2 cheekCoord=vec2((outer-.009)*38.,(offset.y+.023-.24*outer)*72.);
      float roll=exp(-dot(cheekCoord,cheekCoord));
      float cheekBase=exp(-abs(offset.y+.039-.41*outer)*93.)*smoothstep(.024,.056,abs(local.x));
      vec2 noseUV=vec2((abs(local.x)-.0095)*263.,(local.y-.0226-.22*abs(local.x))*583.);
      float nares=exp(-dot(noseUV,noseUV));
      float columna=exp(-abs(local.x)*232.)*exp(-abs(local.y-.026)*215.);
      float alarShade=exp(-abs(local.y-.021-.22*abs(local.x))*335.)*(1.-smoothstep(.012,.019,abs(local.x)));
      float gutter=exp(-abs(local.x)*295.)*exp(-abs(local.y-.012)*143.);
      float ciliary=exp(-abs(offset.y+.0062-.29*outer)*327.)*exp(-outer*outer*2980.);
      float edgeMouth=exp(-abs(hinge-.92)*11.)*exp(-abs(seamY)*393.);
      float malarTint=resolve*softSkin;
      outgoingLight*=1.+malarTint*(.089*roll-.19*cheekBase+.11*columna-.29*nares-.17*alarShade
          -.14*gutter-.155*ciliary-.13*edgeMouth-.29*clamp(browHair,0.,1.));
      // The reference photo supplies pigmentation. Occlusion and the
      // split eyebrow ridge belong to the moving, deformed face instead.
      float toneFilm=resolve*(1.-opening)*(1.-mouth);
      float archY=offset.y-.0128+.0022*faceLoad.x-.147*outer+15.*outer*outer;
      float browBand=exp(-archY*archY*58400.)*smoothstep(-.022,-.012,outer)*(1.-smoothstep(.012,.026,outer));
      float browFibres=strand(vec2(archY*606.,(outer+.45*archY)*198.),widthAA);
      float browShadow=exp(-abs(archY+.005)*228.)*eyeField;
      float socketCrease=exp(-abs(eyeAxis-.0061+.002*expressionState.x)*1260.)*eyeField;
      float padRim=exp(-abs(eyeAxis+.0067+.0016*faceLoad.z)*978.)*eyeField;
      float lidTrough=exp(-abs(eyeAxis+.0091+.002*faceLoad.z)*650.)*eyeField;
      float upperLash=exp(-abs(eyeAxis-.0039+.0029*expressionState.x)*1470.)*
        (1.-smoothstep(.012,.017,abs(offset.x)));
      float shadingB=toneFilm*clamp(.19*browShadow+.28*socketCrease+.18*lidTrough+.59*upperLash,0.,.67);
      outgoingLight*=vec3(1.)-vec3(.88,1.,1.02)*shadingB;
      outgoingLight*=1.-toneFilm*browBand*(.39+.32*browFibres);
      outgoingLight+=vec3(.075,.049,.036)*padRim*toneFilm;
      outgoingLight*=1.-.47*resolve*opening*pupilShade;
      outgoingLight+=vec3(.047,.065,.076)*irisRimLight*resolve*(1.-expressionState.x);
      float iceBox=exp(-abs(pupil.x+.0016)*1100.-abs(pupil.y-.0011)*1980.);
      outgoingLight+=vec3(.64,.77,.89)*opening*iceBox*fine*(1.-expressionState.x);
      // Break up uniform skin with a cooler shaved jaw, directional stubble
      // under the chin and warm flushed skin high on the cheek.
      float follicle=strand(vec2(skinUV.x*1140.+skinUV.y*185.,skinUV.y*500.),widthAA);
      float whiskers=toneFilm*beard*(.17+.59*hairLoad)*(.55+.45*fine);
      outgoingLight*=vec3(1.)-vec3(.57,.48,.42)*whiskers*(.54+1.26*follicle);
      float lipGrain=sin(mouthOffset.x*1690.+.43*sin(seamY*711.));
      outgoingLight*=1.-lip*toneFilm*fine*(.036+.048*lipGrain);
      float flushRoll=exp(-abs(eyeAxis+.028)*93.)*smoothstep(.016,.054,abs(local.x));
      outgoingLight*=vec3(1.)+vec3(.12,-.054,-.065)*flushRoll*skinLift*(.64+.47*strain.x);
      float cheekBlood=roll*(.42+.45*strain.x)+.24*bridgeHeat+.25*ciliary;
      outgoingLight*=vec3(1.)+vec3(.093,-.056,-.055)*cheekBlood*malarTint;
      // Preserve jaw stubble while reducing the coarse speckle of the
      // source under the strip lights. Wet skin picks up a broad highlight.
      float sheen=skinLift*(.13*roll+.062*columna+.075*bridgeHeat);
      outgoingLight+=vec3(.97,.942,.92)*sheen*pow(overhead,17.)*(.46+.47*seb);
      float halo=exp(-abs(local.y-.028)*230.);
      outgoingLight+=vec3(.052,.031,.023)*halo*skinLift*columna;
      outgoingLight*=1.-toneFilm*(.195*lipPad+.19*vermilion+.085*cheekFold);
      // A broken specular streak on the lower lip and corneal meniscus.
      float filmLine=exp(-abs(seamY+.0029)*1950.)*(1.-smoothstep(.14,.81,hinge));
      outgoingLight+=vec3(.11,.072,.062)*filmLine*toneFilm*(.43+.64*seb);
      outgoingLight+=vec3(.28,.335,.39)*opening*resolve*(1.-expressionState.x)*(.75*glint+.20*rimWet);
    }
    #include <opaque_fragment>
  `);
}
