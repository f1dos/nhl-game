import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { IceAperture } from "./iceAperture";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { Team } from "../engine/types";

/**
 * Picture quality layer of the 3D match: arena light presets, soft shadows,
 * the ice (blurred planar reflections, skate scratches that build up during
 * a period and are cleaned at intermission) and post-processing (light bloom
 * on the rig, ACES output, depth of field only for replays and cut-scenes).
 */

export type ArenaTier = "premium" | "classic" | "modest";
export interface LightPreset {
  tier: ArenaTier;
  /** Overall exposure of the building. */
  exposure: number;
  hemi: number;
  key: number;
  /** Brightness of the stands relative to the ice. */
  stands: number;
  bloom: number;
  /** Rows in the lower and upper bowl. */
  lowerRows: number;
  upperRows: number;
  suites: boolean;
}

const BIG_MARKETS = ["TOR", "MTL", "NYR", "CHI", "BOS", "PHI", "LAK", "DET", "EDM", "VAN", "TBL", "VGK"];

/** Arena size and light rig by club: bigger, brighter, darker bowls for big clubs. */
export function arenaPreset(team: Team): LightPreset {
  const rank = team.strengthRank ?? 16;
  const big = BIG_MARKETS.includes(team.id);
  const tier: ArenaTier = big || rank <= 6 ? "premium" : rank <= 22 ? "classic" : "modest";
  if (tier === "premium") return { tier, exposure: 1.08, hemi: 1.05, key: 2.9, stands: 0.55, bloom: 0.42, lowerRows: 14, upperRows: 12, suites: true };
  if (tier === "classic") return { tier, exposure: 1.04, hemi: 1.25, key: 2.5, stands: 0.7, bloom: 0.34, lowerRows: 12, upperRows: 10, suites: true };
  return { tier, exposure: 1.0, hemi: 1.45, key: 2.2, stands: 0.85, bloom: 0.26, lowerRows: 11, upperRows: 7, suites: false };
}

/** Soft shadows from the main overhead light onto the ice. */
export function enableShadows(renderer: THREE.WebGLRenderer, scene: THREE.Scene, resolution=2048) {
  renderer.shadowMap.enabled = true;
  // Three converts the deprecated PCFSoft mode to PCF at the first shadow
  // pass. Set its effective mode now so precompiled shaders match that pass.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Shadows are refreshed every other frame by the caller (see tickShadows).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  let key: THREE.DirectionalLight | undefined;
  scene.traverse((o) => {
    if (!key && (o as THREE.DirectionalLight).isDirectionalLight) key = o as THREE.DirectionalLight;
  });
  if (key) {
    key.castShadow = true;
    if(key.shadow.map && key.shadow.mapSize.x!==resolution){
      key.shadow.map.dispose();
      key.shadow.map=null;
    }
    key.shadow.mapSize.set(resolution, resolution);
    const cam = key.shadow.camera;
    // Fit the ice in light space. With a diagonal key the end-zone corners
    // project onto both axes of the map.
    const light=key.position.clone().normalize();
    const horizontal=Math.hypot(light.x,light.z) || 1;
    const spanX=(31*Math.abs(light.z)+14*Math.abs(light.x))/horizontal+1;
    const spanY=(31*Math.abs(light.x)+14*Math.abs(light.z))*light.y/horizontal+3;
    cam.left = -spanX;
    cam.right = spanX;
    cam.top = spanY;
    cam.bottom = -spanY;
    cam.near = 5;
    cam.far = 90;
    key.shadow.bias = -0.00026;
    key.shadow.normalBias = 0.014;
    key.shadow.radius = resolution>=4096?4.1:2.9;
    key.target.position.set(0, 0, 0);
    cam.updateProjectionMatrix();
  }
  return key;
}

export interface IceFx {
  setReflectionScale(scale:number):void;
  reflect(renderer:THREE.WebGLRenderer,camera:THREE.Camera,frame?:number):void;
  /** Record skates on the ice (scratch marks) for this frame. */
  skate(points: { id: string; x: number; z: number; speed: number; stopping: boolean }[], dt: number): void;
  cut():void;
  /** Fresh sheet: called at intermission. */
  resurface(): void;
  dispose(): void;
}

const HALF_X = 30.5, HALF_Z = 13.2;

/**
 * Ice surface effects. `ice` is the painted ice mesh: it becomes slightly
 * translucent over a low-resolution planar reflector, which gives soft,
 * blurred reflections of players, boards and lights. A scratch layer on top
 * accumulates skate marks.
 */
export function buildIceFx(scene: THREE.Scene, ice: THREE.Mesh | undefined, reflectionScale:number): IceFx {
  const disposables: { dispose(): void }[] = [];
  let reflector: Reflector | undefined;
  const aperture=new IceAperture();
  // Reflector consumes only the first three parameters of the object hook.
  type MirrorPass=(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.Camera)=>void;
  let mirror: MirrorPass | undefined;
  let tick=0,lastX=Infinity,lastZ=Infinity,lastPitch=Infinity,lastYaw=Infinity,lastProjection=0;
  let scaleNow=reflectionScale;
  let lastHeight=Infinity,lastRoll=0,lastAspect=0;
  if (ice && reflectionScale>0) {
    const size = new THREE.Vector2();
    const w = Math.max(256, Math.round(window.innerWidth * reflectionScale));
    const h = Math.max(144, Math.round(window.innerHeight * reflectionScale));
    size.set(w, h);
    reflector = new Reflector(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), {
      textureWidth: size.x,
      textureHeight: size.y,
      color: 0x8a96a0,
      clipBias: 0.003,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = -0.012;
    reflector.renderOrder = -1;
    // A held reflection reads as a second, sliding set of skates on low
    // tracking shots. Reproject when the lens or camera has moved.
    // Draw the same planar pass at stack depth zero. Nested renders keep
    // separate light caches in Three and invalidate the programs for every
    // lit material twice per frame even though both eyes share the lights.
    mirror=reflector.onBeforeRender.bind(reflector) as MirrorPass;
    reflector.onBeforeRender=()=>{};
    scene.add(reflector);
    disposables.push(reflector.geometry, reflector.getRenderTarget());
    const mat = ice.material as THREE.MeshStandardMaterial;
    mat.transparent = true;
    mat.opacity = 0.965;
    mat.depthWrite = true;
    mat.needsUpdate = true;
    ice.receiveShadow = true;
  } else if (ice) ice.receiveShadow = true;

  // Scratch layer: a canvas the skates draw into, multiplied onto the ice.
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 896;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  const layer = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.6, color: "#dfe8ee" }),
  );
  layer.rotation.x = -Math.PI / 2;
  layer.position.y = 0.004;
  layer.renderOrder = 1;
  layer.receiveShadow = true;
  scene.add(layer);
  disposables.push(layer.geometry, layer.material as THREE.Material);
  // In high quality the abrasion map is sampled by the ice itself.
  if(ice)ice.userData.bladeWear=tex;
  layer.visible=scaleNow<=.38;
  const last = new Map<string, [number, number]>();
  let dirty = 0;
  let marked=false;
  const toCanvas = (x: number, z: number): [number, number] => [((x + HALF_X) / (HALF_X * 2)) * canvas.width, ((z + HALF_Z) / (HALF_Z * 2)) * canvas.height];
  return {
    cut(){last.clear();tick=0;lastX=Infinity;},
    reflect(renderer,cam,frame){
      if(!reflector || !mirror || !reflector.visible)return;
      const pos=cam.position;
      const moved=Math.abs(pos.x-lastX)+Math.abs(pos.z-lastZ)+Math.abs(pos.y-lastHeight)>.32 ||
        Math.abs(cam.quaternion.z-lastRoll)>.021 || Math.abs(cam.projectionMatrix.elements[0]-lastAspect)>.12 ||
        Math.abs(cam.quaternion.x-lastPitch)+Math.abs(cam.quaternion.y-lastYaw)>.021 ||
        Math.abs(cam.projectionMatrix.elements[5]-lastProjection)>.12;
      // Shadow maps update on even arena frames. A cut resets the lens
      // but must not put every subsequent mirror pass on that same frame.
      // Keep all camera-triggered refreshes, including the first after a cut.
      const refresh=frame===undefined ? tick++%2===0 : frame%2===1;
      if(refresh || moved || (scaleNow>.38 && pos.y<2.1)){
        lastX=pos.x;lastZ=pos.z;lastPitch=cam.quaternion.x;lastYaw=cam.quaternion.y;
        lastProjection=cam.projectionMatrix.elements[5];
        lastHeight=pos.y;lastRoll=cam.quaternion.z;lastAspect=cam.projectionMatrix.elements[0];
        aperture.set(cam,reflector.getRenderTarget(),reflector.position.y);
        mirror(renderer,scene,cam);
      }
    },
    setReflectionScale(scale){
      scaleNow=scale;layer.visible=scale<=.38;tick=0;
      reflector?.getRenderTarget().setSize(Math.max(256,Math.round(window.innerWidth*scale)),Math.max(144,Math.round(window.innerHeight*scale)));
    },
    skate(points, dt) {
      if (!ctx) return;
      for(const id of last.keys())if(!points.some(p=>p.id===id))last.delete(id);
      points.forEach((p) => {
        const at = toCanvas(p.x, p.z);
        const prev = last.get(p.id);
        last.set(p.id, at);
        if (!prev || p.speed < 1.2) return;
        const jump = Math.hypot(at[0] - prev[0], at[1] - prev[1]);
        if (jump > 60) return;
        if(jump<.15)return;
        ctx.lineCap="round";
        if(p.stopping){
          ctx.strokeStyle="rgba(215,232,247,.08)";ctx.lineWidth=3.4;
          ctx.beginPath();ctx.moveTo(prev[0],prev[1]);ctx.lineTo(at[0],at[1]);ctx.stroke();
        }
        // A hard stop leaves a shaving of frost. Repeated passes can build
        // it up, but a single edge must not paint a white stripe on the ice.
        ctx.strokeStyle=p.stopping ? "rgba(229,238,244,.19)" : "rgba(117,153,172,.13)";
        ctx.lineWidth=p.stopping?1.35:.65;
        ctx.beginPath();
        ctx.moveTo(prev[0],prev[1]);
        ctx.lineTo(at[0],at[1]);
        ctx.stroke();
        marked=true;
      });
      dirty += dt;
      // Uploading a 2K canvas is costly: refresh a few times per second.
      if (marked && dirty > 0.25) {
        dirty = 0;
        marked=false;
        tex.needsUpdate = true;
      }
    },
    resurface() {
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      last.clear();
      tex.needsUpdate = true;
    },
    dispose() {
      if(ice)delete ice.userData.bladeWear;
      if (reflector){scene.remove(reflector);(reflector.material as THREE.Material).dispose();}
      scene.remove(layer);
      disposables.forEach((d) => d.dispose());
    },
  };
}

// Give the browser a paint between expensive, synchronous WebGL steps.
export function paintArenaProgress(){
  return new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
}

export interface Post {
  prepare(goalie:THREE.Object3D,report:(percent:number)=>void):Promise<void>;
  render(): void;
  setSize(w: number, h: number): void;
  /** Depth of field for replays and cut-scenes; focus distance in metres. */
  setCinematic(on: boolean, focus?: number): void;
  dispose(): void;
}

/** Bloom on the light rig, ACES output, optional depth of field. */
export function buildPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, bloom: number): Post {
  const composer = new EffectComposer(renderer);
  const stage=new RenderPass(scene, camera);
  composer.addPass(stage);
  // High threshold: only emissive light panels, goal lights and the video
  // board glow — never the (bright, white) ice itself.
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom * .48, .26, 3.5);
  // Keep the five original HDR mip levels. The final additive blend can
  // happen while reading scene colour in the lens pass. Writing it into
  // the MSAA scene first resolved full-size colour AND depth a second time.
  const quad=new FullScreenQuad();
  const across=new THREE.Vector2(1,0),down=new THREE.Vector2(0,1);
  const {renderTargetsHorizontal:horizontal,renderTargetsVertical:vertical,renderTargetBright:bright}=bloomPass;
  for(const rt of [bright,...horizontal,...vertical])rt.depthBuffer=false;
  bloomPass.render=(driver,_to,source)=>{
    const auto=driver.autoClear;
    driver.autoClear=false;
    try{
      const gate=bloomPass.materialHighPassFilter;
      gate.uniforms.tDiffuse.value=source.texture;
      gate.uniforms.luminosityThreshold.value=bloomPass.threshold;
      quad.material=gate;
      driver.setRenderTarget(bright);
      quad.render(driver);
      let light=bright;
      for(let i=0;i<bloomPass.nMips;i++){
        const filter=bloomPass.separableBlurMaterials[i];
        quad.material=filter;
        filter.uniforms.colorTexture.value=light.texture;
        filter.uniforms.direction.value=across;
        driver.setRenderTarget(horizontal[i]);
        quad.render(driver);
        filter.uniforms.colorTexture.value=horizontal[i].texture;
        filter.uniforms.direction.value=down;
        light=vertical[i];
        driver.setRenderTarget(light);
        quad.render(driver);
      }
      const combined=bloomPass.compositeMaterial;
      combined.uniforms.bloomStrength.value=bloomPass.strength;
      combined.uniforms.bloomRadius.value=bloomPass.radius;
      combined.uniforms.bloomTintColors.value=bloomPass.bloomTintColors;
      quad.material=combined;
      driver.setRenderTarget(horizontal[0]);
      quad.render(driver);
    }finally{driver.autoClear=auto}
  };
  composer.addPass(bloomPass);
  // Use the opaque pass depth once. Never submit the entire stadium again for
  // a depth-only draw. Both ping-pong targets can become the source.
  const pixel={value:new THREE.Vector2(1,1)};
  const optics={value:new THREE.Vector4(camera.near,camera.far,9,0)};
  const sampleCount=()=>renderer.toneMapping===THREE.AgXToneMapping && renderer.getPixelRatio()<=1.35 ? Math.min(4,renderer.capabilities.maxSamples):0;
  for(const buffer of [composer.readBuffer,composer.writeBuffer]){
    buffer.samples=sampleCount();
    buffer.depthTexture=new THREE.DepthTexture(buffer.width,buffer.height,THREE.UnsignedIntType);
  }
  const output=new OutputPass();
  const depth={value:composer.readBuffer.depthTexture};
  const focalPixels={value:0};
  Object.assign(output.material.uniforms,{rinkDepth:depth,invPixels:pixel,optics,focalPixels,arenaGlow:{value:horizontal[0].texture}});
  output.material.fragmentShader=output.material.fragmentShader
    .replace("uniform sampler2D tDiffuse;",`
      uniform sampler2D tDiffuse;
      uniform highp sampler2D rinkDepth;
      uniform vec2 invPixels;
      uniform vec4 optics;
      uniform float focalPixels;
      uniform sampler2D arenaGlow;
      vec3 hdrAt(vec2 uv){
        return texture2D(tDiffuse,uv).rgb+texture2D(arenaGlow,uv).rgb;
      }
      float metres(vec2 pt){
        float z=texture2D(rinkDepth,pt).r;
        return optics.x*optics.y/(optics.y-z*(optics.y-optics.x));
      }
      vec3 broadcast(vec2 uv){
        vec3 base=hdrAt(uv);
        if(focalPixels<=0.)return base;
        float z=metres(uv);
        // Opposed horizon samples cancel on sloping jerseys and flat ice.
        // A depth discontinuity larger than a pad is a silhouette, not a
        // contact. Work in metres so a tracking zoom doesn't pump shadows.
        if(z<23. && (optics.w<=0. || z<optics.z*1.52)){
          float mpp=z/focalPixels;
          float shade=0.;
          vec2 dir=vec2(1.,0.);
          for(int i=0;i<5;i++){
            float r=clamp((.033+.021*float(i))/mpp,1.3,15.);
            vec2 off=invPixels*dir*r;
            float a=z-metres(uv+off),b=z-metres(uv-off);
            float horizon=.65*mpp*r;
            float weight=1.-smoothstep(.085,.35,max(abs(a),abs(b)));
            shade+=weight*max(0.,a*inversesqrt(a*a+horizon*horizon)+b*inversesqrt(b*b+horizon*horizon)-.075);
            dir=mat2(-.309,.951,-.951,-.309)*dir;
          }
          // Resolve seams and numbers in focus. Reject taps across silhouettes
          // so a white sweater against a dark seat never creates a bright halo.
          float nearWeight=1.-smoothstep(15.,23.,z);
          vec3 detail=vec3(0.);
          vec2 offset=vec2(1.25,0.);
          for(int i=0;i<4;i++){
            vec2 tap=uv+offset*invPixels;
            float surface=1.-smoothstep(.021,.11,abs(metres(tap)-z));
            detail+=(base-hdrAt(tap))*surface;
            offset=vec2(offset.y,-offset.x);
          }
          vec3 safeLimit=.012+.056*base;
          base=max(vec3(0.),base+nearWeight*clamp(.092*detail,-safeLimit,safeLimit));
          base*=1.-min(.46,.104*shade)*nearWeight;
        }
        // A rink-side lens keeps white ice neutral but lets the stands
        // fall a stop below the action. Fade by depth only on tight views.
        if(optics.w<=0.)return base;
        float back=smoothstep(optics.z+3.2,optics.z+16.,z);
        float fill=smoothstep(.15,.83,uv.y);
        float veil=back*(.42+.58*fill);
        base*=mix(vec3(1.),vec3(.69,.754,.835),veil);
        base+=vec3(.008,.010,.016)*veil;
        // Circle of confusion in screen pixels. Leave a deep field around
        // the play, with a gentler falloff in the first few rows of seats.
        float blur=smoothstep(.195,.78,1.-optics.z/max(.1,z))*optics.w;
        // Hold both players and the puck on close shots. A second depth
        // gate prevents the far shoulder from blurring in a tight two-shot.
        blur*=smoothstep(optics.z+.64,optics.z+2.9,z);
        // Reject samples in front of the focal plane so arena lamps cannot
        // spread helmet colours into the crowd. All ice action stays sharp.
        if(blur>.025){
          vec2 dir=vec2(1.,0.);
          vec3 sum=base;float total=1.;
          for(int i=0;i<12;i++){
            dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
            vec2 tap=uv+invPixels*dir*blur*sqrt((float(i)+.5)/12.);
            float keep=smoothstep(optics.z,1.3*optics.z,metres(tap));
            vec3 c=hdrAt(tap)*mix(vec3(1.),vec3(.69,.754,.835),veil)+vec3(.008,.010,.016)*veil;
            sum+=c*keep;
            total+=keep;
          }
          base=sum/total;
        }
        vec2 d=uv-.5;
        return base*(1.-.147*dot(d,d));
      }`)
    .replace("gl_FragColor = texture2D( tDiffuse, vUv );","gl_FragColor = vec4(broadcast(vUv),1.);");
  output.material.fragmentShader=output.material.fragmentShader.replace(
    "gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );",`
      vec3 film=AgXToneMapping(gl_FragColor.rgb);
      float luminance=dot(film,vec3(.2126,.7152,.0722));
      // Shoulder-roll preserves helmet highlights and colour in deep shade.
      film=mix(vec3(luminance),film,1.29-.22*smoothstep(.54,.97,luminance));
      // Keep highlight detail on white helmets and in the ice grain.
      float toe=smoothstep(.012,.205,luminance);
      film*=mix(.96,1.022,toe);
      film-=.028*smoothstep(.63,.94,luminance);
      film+=.016*smoothstep(.34,.64,luminance)*(1.-smoothstep(.64,.85,luminance));
      film*=mix(vec3(.944,.964,.983),vec3(1.012,1.005,.993),smoothstep(.11,.68,luminance));
      film=mix(film,film*vec3(.977,1.,1.031),.65*(1.-smoothstep(.035,.23,luminance)));
      // Roll the toe off before it clips. Preserve the folds of dark
      // uniforms and seats without washing out neutral blacks.
      vec3 graded=film+.105*(film-.248);
      gl_FragColor.rgb=clamp(max(film*vec3(.55,.58,.63),graded),.001,1.);
    `);
  composer.addPass(output);
  let focus = 0, disposed=false;
  let poll:number|undefined;
  return {
    async prepare(goalie,report){
      // Compile off-camera uniforms, skaters and goalies with the same
      // linear HDR target as RenderPass. Compiling against the screen
      // would create a different set of tone-mapping programs.
      const target=renderer.getRenderTarget();
      let compiling;
      try{
        renderer.setRenderTarget(composer.readBuffer);
        compiling=renderer.compileAsync(scene,camera);
      }finally{
        renderer.setRenderTarget(target);
      }
      // Read completion status only. Querying the link status would block
      // the main thread while the driver compiles the remaining programs.
      const gl=renderer.getContext();
      const ext=gl.getExtension("KHR_parallel_shader_compile");
      const programs=renderer.info.programs?.slice()??[];
      poll=ext && programs.length ? window.setInterval(()=>{
        if(disposed || gl.isContextLost())return;
        let complete=0;
        for(const entry of programs){
          const program=entry.program as WebGLProgram;
          if(program && gl.getProgramParameter(program,ext.COMPLETION_STATUS_KHR))complete++;
        }
        report(40+44*complete/programs.length);
      },120):undefined;
      try{await compiling;}
      finally{window.clearInterval(poll);poll=undefined;}
      if(disposed || gl.isContextLost())return;
      report(85);
      await paintArenaProgress();
      if(disposed || gl.isContextLost())return;
      // ANGLE can still create the native pipeline on the first *draw*.
      // Exercise the netminder, shadows and reflection before the clock runs.
      // This scratch target is never presented or used for match frames.
      const probe=new THREE.PerspectiveCamera(42,1,.05,12);
      probe.position.set(0,1.3,3.8);
      const scratch=new THREE.WebGLRenderTarget(16,16,{type:THREE.HalfFloatType,samples:sampleCount()});
      const previous=renderer.getRenderTarget(),visible=goalie.visible;
      const bounds=new Map<THREE.SkinnedMesh,THREE.Sphere>();
      scene.traverse(node=>{if(node instanceof THREE.SkinnedMesh)bounds.set(node,node.boundingSphere);});
      try{
        goalie.visible=true;
        scene.updateMatrixWorld();
        renderer.setRenderTarget(scratch);
        renderer.render(scene,probe);
      }finally{
        goalie.visible=visible;
        // Sorting centres must come from the first animated pose, not bind pose.
        for(const [mesh,sphere] of bounds)mesh.boundingSphere=sphere;
        renderer.shadowMap.needsUpdate=true;
        renderer.setRenderTarget(previous);
        scratch.dispose();
      }
      report(90);
      await paintArenaProgress();
      if(disposed || gl.isContextLost())return;
      // Upload the real colour, MSAA, depth and five blur levels now.
      // compileAsync(scene) cannot see the full-screen pass materials.
      // No match tick, camera movement or screen output during priming.
      const screen=composer.renderToScreen;
      try{
        stage.enabled=false;
        composer.renderToScreen=false;
        renderer.setRenderTarget(composer.readBuffer);
        renderer.clear();
        depth.value=composer.readBuffer.depthTexture;
        pixel.value.set(1/composer.readBuffer.width,1/composer.readBuffer.height);
        composer.render(0);
      }finally{
        stage.enabled=true;
        composer.renderToScreen=screen;
        renderer.setRenderTarget(previous);
      }
    },
    render() {
      const samples=sampleCount();
      if(composer.readBuffer.samples!==samples)for(const buffer of [composer.readBuffer,composer.writeBuffer]){
        buffer.dispose();buffer.samples=samples;
      }
      depth.value=composer.readBuffer.depthTexture;
      focalPixels.value=renderer.toneMapping===THREE.AgXToneMapping ? composer.readBuffer.height*camera.projectionMatrix.elements[5]*.5:0;
      pixel.value.set(1/composer.readBuffer.width,1/composer.readBuffer.height);
      composer.render();
    },
    setSize(w, h) {
      composer.setSize(w, h);
      bloomPass.resolution.set(w / 2, h / 2);
    },
    setCinematic(on, f) {
      // Manual low angles lack a director target. Fall back to the
      // foreground distance only at ice level and keep high views crisp.
      if(!on||!f){
        focus=0;
        const low=1-THREE.MathUtils.smoothstep(camera.position.y,2.4,4.4);
        const tight=renderer.toneMapping===THREE.AgXToneMapping && low>0;
        optics.value.set(camera.near,camera.far,4.8,tight?low*6.7*THREE.MathUtils.clamp(composer.readBuffer.height/890,.82,1.4):0);
        return;
      }
      focus=focus && Math.abs(f-focus)<2.4 ? focus+(f-focus)*.18:f;
      optics.value.set(camera.near,camera.far,focus,
        renderer.toneMapping===THREE.AgXToneMapping ? THREE.MathUtils.lerp(6.6,3.8,THREE.MathUtils.smoothstep(focus,4.8,11.4))*THREE.MathUtils.clamp(composer.readBuffer.height/890,.82,1.35) : 0);
    },
    dispose() {
      disposed=true;
      window.clearInterval(poll);
      composer.dispose();
      bloomPass.dispose();
      quad.dispose();

      output.dispose();
    },
  };
}

/** Refreshes the shadow map every other frame (moving players, half the cost). */
export function tickShadows(renderer: THREE.WebGLRenderer, frame: number) {
  if (renderer.shadowMap.enabled && frame % 2 === 0) renderer.shadowMap.needsUpdate = true;
}
