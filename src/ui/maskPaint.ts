import type { Texture, WebGLProgramParametersWithUniforms } from "three";

/** Paint the hard shell in the original head coordinates, before animation.
 * Use the same jersey ink and club patch that are already resident on the GPU.
 * The wire cage has its own swatch: it must never pick up the paint. */
export function paintMask(shader:WebGLProgramParametersWithUniforms,number:{value:Texture|null},patch?:Texture,graphics?:Texture) {
  shader.uniforms.maskNumber=number;
  shader.uniforms.maskPatch={value:patch??null};
  if(graphics){
    shader.uniforms.keeperFilm={value:graphics};
    shader.fragmentShader="uniform sampler2D keeperFilm;\n"+shader.fragmentShader
      .replace("/* keeper-panel */",`
        // The leg, blocker and catcher have independent bind-space charts.
        // Stamp underneath the top seam. A shared film also paints the mask.
        vec2 uvGuard=pad?vec2(.5+u/.245,.5-(v+.108)/.82):
          blocker?vec2(.5+u/.216,.5-v/.36):vec2(.5+(u-.048)/.255,.5-(v-.071)/.255);
        vec2 sheetSize=pad?vec2(.25,1.):vec2(.25,.5);
        vec2 sheetAt=pad?vec2(.50,0.):vec2(.75,blocker?.5:0.);
        vec3 dyes=texture2D(keeperFilm,sheetAt+sheetSize*clamp(uvGuard,.011,.989)).rgb;
        vec3 contrast=mix(guardAccent,edgeDye,step(.70,dot(guardAccent,vec3(.21,.72,.07)))*.57);
        // Avoid washing saturated colours out with white leather in linear light.
        // The unprinted margin stays available to the black binding and bevel.
        float inkSum=dyes.r+dyes.g+dyes.b;
        vec3 dyeInk=(dyes.r*padTrim+dyes.g*contrast+dyes.b*vec3(.89,.90,.94))/max(inkSum,.001);
        float fill=smoothstep(.02,.87,inkSum)*face*(1.-max(binding,darkEdge));
        diffuseColor.rgb=mix(diffuseColor.rgb,dyeInk,fill);
      `);
  }
  shader.fragmentShader=`
    uniform sampler2D maskNumber;
    uniform sampler2D maskPatch;
    uniform vec3 maskStripe;
  `+shader.fragmentShader.replace("#include <color_fragment>",`
    #include <color_fragment>
    float liner=0.;
    if(shellSurface.x>.86){
      vec3 p=bindPoint-vec3(-.0395,1.694,.272);
      // The shell is double-sided. In bind space the screen derivatives
      // point toward the viewer, including through the cage and vents.
      vec3 front=cross(dFdx(bindPoint),dFdy(bindPoint));
      liner=1.-step(0.,dot(front,p));
      vec3 pearl=vec3(.785,.825,.852);
      float x=abs(p.x);
      float v=p.y+.33*p.z;
      float aa=clamp(fwidth(v)+.58*fwidth(p.x),.0004,.018);
      // A pearlescent brow and paired swept-back rails, cut by the
      // physical vents. Keep the two outlines distinct at half distance.
      float line=x-.058-.41*(p.y-.09)+.20*(p.z-.096);
      float rim=abs(line-.011);
      float wedge=1.-smoothstep(.006,.007+aa,rim);
      float pin=1.-smoothstep(.0012,.0016+aa,abs(rim-.012));
      float side=smoothstep(.04,.10,x);
      float sweep=p.y-.66*p.z+.016;
      float rail=1.-smoothstep(.015,.016+aa,abs(sweep));
      float piping=1.-smoothstep(.002,.003+aa,abs(abs(sweep)-.023));
      vec3 ink=mix(padTrim,vec3(.005,.009,.021),.31);
      vec3 coat=mix(maskStripe*.81,maskStripe*1.14+.006,smoothstep(.021,.164,v));
      float fan=smoothstep(.028,.080,p.y);
      vec3 base=mix(ink,coat,fan);
      base=mix(base,pearl,mix(rail,wedge,fan));
      base=mix(base,maskAccent,mix(piping,pin,fan));
      ${graphics?`
        vec2 wrap=clamp(vec2(.5-p.z/.315,.5-(p.y-.014)/.318),.012,.988);
        vec3 glaze=texture2D(keeperFilm,wrap*vec2(.5,1.)).rgb;
        float paint=.96*smoothstep(.011,.072,x)*(1.-.6*max(piping,pin));
        base=base*(1.-paint*min(1.,glaze.r+glaze.g+glaze.b))+
             paint*(glaze.r*ink+glaze.g*maskAccent+glaze.b*pearl);
      `:""}
      float chin=1.-smoothstep(-.097,-.074,p.y);
      float chinLine=abs(x+.40*p.y+.024);
      base=mix(base,mix(maskStripe,maskAccent,1.-smoothstep(.004,.006+aa,chinLine)),chin);
      // Reinforced vent edges on the cheeks and small highlights on the
      // fasteners. Mirror only paint, leaving the lettering readable.
      vec2 hole=vec2(mod(p.z+.009,.016)-.008,p.y+.043+.24*p.z);
      float vent=length(hole);
      float trim=step(-.046,p.z)*step(p.z,.057)*side;
      base=mix(base,pearl,trim*(1.-smoothstep(.003,.004+aa,vent)));
      base=mix(base,vec3(.006,.009,.015),trim*(1.-smoothstep(.002,.003+aa,vent)));
      vec2 uv=vec2(.5+sign(p.x)*(.006-p.z)/.103,.5+(p.y-.033)/.103);
      if(side>.52 && max(abs(uv.x-.5),abs(uv.y-.5))<.5){
        vec4 logo=texture2D(maskPatch,uv);
        float highlight=texture2D(maskPatch,uv+vec2(.012,.017)).a;
        base*=1.-.52*highlight*(1.-logo.a);
        base=mix(base,logo.rgb,logo.a);
      }
      vec2 id=vec2(.5+p.x/.071,.56-(p.y-.108+.2*(p.z-.125))/.052);
      if(p.z>.079 && id.x>0. && id.x<1. && id.y>.27 && id.y<.85){
        vec4 digits=texture2D(maskNumber,id);
        base=mix(base,digits.rgb,digits.a);
      }
      float grain=sin(850.*p.x+50.*p.z)*cos(631.*p.y);
      base=mix(base,vec3(.008,.010,.014),liner);
      diffuseColor.rgb=base*(.88+.12*gearMap.x+.024*grain*(1.-smoothstep(.001,.003,aa)));
    }
    if(shellSurface.y>.7)diffuseColor.rgb=mix(vec3(.092,.115,.14),vec3(.54,.62,.68),gearMap.x);
  `);
}
