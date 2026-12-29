import * as THREE from 'three';
import {goalMotionShader} from './crowdGoal';

// Eight cuts share one material. Even the compact mesh keeps the joints and
// the face chart so changing detail never snaps a supporter back into a T pose.
type V=[number,number,number];
type Ring=[number,number,number,number]; // height, centre z, width, depth
type SleeveRing=[number,number,string]; // along axis, radius, dye
const origin:V=[0,0,0];
export function rinksideFan(i:number,home:string,away:string,detail=true){
  const pos:number[]=[],tint:number[]=[],tri:number[]=[],rig:number[]=[],joint:number[]=[];
  const club=i===6?away:home;
  const shirt=[home,"#ece9e6",home,"#3d4752",home,"#e8eaf0",away,"#212536"][i];
  const trim=i===1||i===5?club:"#efece6";
  const skin=["#cf926c","#e5bba0","#995e40","#e5ae86","#dda989","#ae755a","#d6a286","#efbd9b"][i];
  const hair=["#302321","#734732","#241711","#362523","#ad8063","#201b18","#473125","#68422b"][i];
  const headY=1.233+((i*3)%5-2)*.021, headZ=.129+(i%3)*.033;
  const small=i===1||i===4||i===7;
  const width=small?.9:1;
  const hood=i===3||i===7;
  const cap=i===0||i===3||i===6;
  const beanie=i===5;
  const geometry=new THREE.BufferGeometry();
  const colors=new Map<string,THREE.Color>();
  function vertex(x:number,y:number,z:number,name:string,part:number,side:number,pivot:V,shade:number,seam=0){
    let c=colors.get(name);
    if(!c){c=new THREE.Color(name);colors.set(name,c)}
    pos.push(x,y,z);
    tint.push(c.r*shade,c.g*shade,c.b*shade);
    // Signed side for limbs, part code, outfit and sleeve coordinate.
    rig.push(side,part,i,seam);
    joint.push(...pivot);
  }
  function join(n:number,start:number){
    for(let k=0;k<n;k++){
      const a=start+k,b=start+(k+1)%n;
      tri.push(a,b,a+n,b,b+n,a+n);
    }
  }
  // 0 trousers/boots, 1 sweater, 2 face, 3 hair/cap, 4 hood/neck,
  // 5 upper arm, 6 forearm, 7 hand. Use one vertex for each closed tip.
  function section(rings:Ring[],color:string,n:number,part:number,pivot=origin,x=0){
    for(let r=0;r<rings.length;r++){
      const [y,z,w,d]=rings[r];
      const first=pos.length/3;
      if(w===0){
        vertex(x,y,z,color,part,0,pivot,1);
        for(let k=0;k<n;k++)tri.push(first-n+k,first-n+(k+1)%n,first);
        break;
      }
      for(let j=0;j<n;j++){
        const a=j*Math.PI*2/n;
        const front=Math.cos(a);
        // Keep the nose on the centre line, below the cap peak.
        const dy=y-headY;
        const nose=part===2 && x===0 && j===0 ? .022*Math.exp(-1350*(dy+.021)**2):0;
        const cheek=part===2 && x===0 && front>.45?.009*Math.exp(-1750*(dy+.035)**2)*Math.abs(Math.sin(a*2)):0;
        const under=part===2 && r===0?.73:part===1 && r===0?.67:1;
        vertex(x+w*Math.sin(a),y,z+d*front+nose+cheek,color,part,0,pivot,under*(.9+.1*front));
      }
      if(r)join(n,first-n);
    }
  }
  function tube(a:V,b:V,rings:SleeveRing[],part=0,side=0,pivot=origin){
    const from=new THREE.Vector3(...a),dir=new THREE.Vector3(...b).sub(from);
    const u=new THREE.Vector3().crossVectors(dir,new THREE.Vector3(1,0,0)).normalize();
    const v=new THREE.Vector3().crossVectors(dir,u).normalize(),p=new THREE.Vector3();
    const n=detail?(part===5 || part===6?8:part===7?7:5):4;
    for(const [k,[t,radius,dye]] of rings.entries()){
      const first=pos.length/3;
      if(!radius){
        p.copy(from).addScaledVector(dir,t);
        vertex(p.x,p.y,p.z,dye,part,side,pivot,1);
        for(let j=0;j<n;j++)tri.push(first-n+j,first-n+(j+1)%n,first);
        break;
      }
      for(let j=0;j<n;j++){
        const angle=Math.PI*2*j/n;
        // A clenched hand has an oval cross section, with the folded
        // thumb on top. Shape the existing rings at both detail levels.
        const palm=part===7;
        const thumb=palm && k===1 && j===0;
        const rx=palm?radius*.77:radius;
        p.copy(from).addScaledVector(dir,t)
          .addScaledVector(u,(radius+(thumb?.009:0))*Math.cos(angle))
          .addScaledVector(v,rx*Math.sin(angle)-(thumb?.018*side:0));
        vertex(p.x,p.y,p.z,dye,part,side,pivot,(.92+.08*Math.cos(angle))*(thumb?.84:1),t);
      }
      if(k)join(n,first-n);
      else if(part===5)for(let j=2;j<n;j++)tri.push(first,first+j,first+j-1);
    }
  }
  const neck=headY-.119,base:V=[0,headY,headZ];
  const torso:Ring[]=detail?
    [[.49,.008,.18,.143],[.541,.005,.195,.154],[.676,.032,.189,.154],[.817,.057,.167,.134],
     [neck-.125,.078,.217,.151],[neck-.042,.093,.198,.124],[neck,.11,.082,.080]]:
    [[.49,.008,.18,.143],[.559,.006,.193,.148],[.815,.053,.18,.146],
     [neck-.091,.088,.225,.15],[neck,.11,.082,.08]];
  section(torso.map(([y,z,w,d])=>[y,z,w*width,d] as Ring),shirt,detail?9:6,hood?4:1);
  section([[neck-.024,.107,.079,.077],[neck+.066,headZ,.065,.067]],skin,detail?7:5,4);
  if(hood)section([[neck-.092,.041,.163,.108],[neck-.019,.028,.156,.148],[neck+.012,.052,.120,.081]],shirt,detail?7:5,4);
  const brow=small?.092:.099;
  const jaw=small?.067:.075;
  // Taper the jaw towards the chin and seat the cheeks below the
  // temples. The cap and ears pivot about the same point as the face.
  const face:Ring[]=[
    [headY-.115,headZ+.056,.034,.045],[headY-.081,headZ+.027,jaw,.071],
    [headY-.023,headZ+.005,brow,.105],[headY+.043,headZ,brow,.109],
    [headY+.093,headZ-.01,.074,.081]];
  if(detail){
    face.splice(2,0,[headY-.054,headZ+.016,brow*.85,.087]);
    face.splice(4,0,[headY+.003,headZ+.004,brow*.98,.097]);
    for(const s of [-1,1])section([[headY-.055,headZ-.006,.008,.01],
      [headY-.02,headZ-.003,.016,.018],[headY+.01,headZ,.007,.012]],skin,5,2,base,s*brow*.94);
  }
  section(face,skin,detail?12:6,2,base);
  const crown:Ring[]=detail?
    [[headY+.046,headZ-.008,.101,.118],[headY+.087,headZ-.01,.097,.112],
     [headY+.124,headZ-.013,.066,.079],[headY+.143,headZ-.014,0,0]]:
    [[headY+.044,headZ-.008,.103,.119],[headY+.104,headZ-.01,.091,.105],[headY+.146,headZ-.01,0,0]];
  section(crown,cap||beanie?club:hair,detail?11:6,3,base);
  if(detail){
    if(!hood && i!==1 && i!==5 && i!==6)section([[neck-.04,.103,.119,.109],[neck-.022,.106,.114,.104],
      [neck+.008,.108,.089,.083]],trim,9,4);
    // Cloth caps need a band. The rear hairline falls well below the
    // temple, avoiding the flat equator of the original skull cap.
    if(cap||beanie)section([[headY+.038,headZ-.005,.104,.118],
      [headY+.061,headZ-.005,.106,.121]],cap?club:trim,9,3,base);
    else section([[headY-.062,headZ-.071,.067,.039],[headY+.019,headZ-.05,.098,.069],
      [headY+.085,headZ-.028,.09,.079]],hair,8,3,base);
  }
  if(cap)section([[headY+.049,headZ+.100,.091,.068],[headY+.062,headZ+.103,.095,.072],
    [headY+.064,headZ+.100,0,0]],club,detail?7:5,3,base);
  if(beanie)section([[headY+.031,headZ-.011,.104,.122],[headY+.063,headZ-.009,.109,.127]],trim,detail?8:6,3,base);
  if(small)section([[neck-.119,headZ-.096,.106,.057],[headY,headZ-.071,.104,.061],
    [headY+.079,headZ-.064,.09,.078]],hair,detail?7:5,3,base);
  // A knitted supporters' scarf. The two tails lie over the shoulders
  // with separate folds. Its material coordinates attach to the chest.
  if(i===1||i===5||i===3||i===6){
    section([[neck-.072,.116,.147,.110],[neck-.043,.123,.155,.119],
      [neck-.015,.119,.125,.11]],club,6,8);
    for(const s of [-1,1]){
      const u=pos.length/3, edge=.086*s;
      const end=(i===5?.772:.735)+s*.031;
      for(const [y,x,z] of [[end,edge*.83,.237],[.902,edge*1.22,.225],[neck-.035,edge,.22]]){
        vertex(x-.034,y,z,club,8,0,origin,.79);
        vertex(x+.034,y,z+.004*s,club,8,0,origin,.96);
      }
      for(const a of [u,u+2])tri.push(a,a+1,a+2,a+2,a+1,a+3);
    }
  }
  const pants=i%3?"#27384a":"#231f25";
  for(const s of [-1,1]){
    const x=s*(.129+(i%3)*.019);
    tube([.085*s,.547,0],[x,.51,.356],[[-.13,.119,pants],[1.09,.088,pants]],0,s,[x,.51,.356]);
    tube([x,.551,.35],[x,.084,.307],[[-.065,.087,pants],[1,.062,pants]]);
    section([[.032,.367,.066,.123],[.079,.367,.071,.129],[.14,.31,0,0]],"#242733",detail?6:4,0,origin,x);
    const shoulder:V=[s*.181*width,neck-.082,.088];
    const elbow:V=[shoulder[0]+s*.035,shoulder[1]-.236,.195];
    const palm:V=[s*.063,elbow[1]-.02,.407];
    const sleeve:SleeveRing[]=detail?
      [[-.282,.036,shirt],[-.131,.088,shirt],[.21,.096,shirt],[.93,.079,shirt],[1.13,.065,shirt]]:
      [[-.14,.091,shirt],[1.13,.073,shirt]];
    tube(shoulder,elbow,sleeve,5,s,shoulder);
    const forearm:SleeveRing[]=detail?
      [[-.19,.068,shirt],[.12,.085,shirt],[.58,.073,shirt],[.86,.066,shirt],[.94,.054,shirt]]:
      [[-.17,.078,shirt],[.98,.054,shirt]];
    tube(elbow,palm,forearm,6,s,shoulder);
    tube(elbow,palm,[[.876,.038,skin],[1.028,.051,skin],[1.168,.052,skin],[1.24,.037,skin],[1.261,0,skin]],7,s,shoulder);
  }
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(tint,3));
  geometry.setAttribute("fanRig",new THREE.Float32BufferAttribute(rig,4));
  geometry.setAttribute("fanJoint",new THREE.Float32BufferAttribute(joint,3));
  geometry.setIndex(tri);geometry.computeVertexNormals();
  return geometry;
}

// A small linear mask, built once on loading. RGB modulates the individual
// complexion, alpha is the open mouth. The chart follows the head, not the
// view, so a turned spectator has no eyes projected through the back of a hat.
export function crowdPortraits(){
  const cell=96,columns=8;
  const pixels=new Uint8Array(columns*cell*cell*4*4);
  const ramp=(x:number)=>{
    const t=Math.max(0,Math.min(1,x));
    return t*t*(3-2*t);
  };
  const oval=(x:number,y:number,rx:number,ry:number)=>{
    const a=x/rx,b=y/ry;
    return ramp(1-a*a-b*b);
  };
  const encode=(v:number)=>Math.round(Math.max(0,Math.min(1.45,v))*175);
  for(let style=0;style<32;style++){
    const spacing=.281+.017*(style%5);
    const eyeHeight=.022+.018*(style%3);
    const wide=style%2===0;
    const lens=style%7===2;
    const beard=[.12,0,.33,.06,0,.14,.29,0,.45,0,.25,.24,0,.36,.15,0,
      .42,.21,.03,.56,.05,0,.34,0,.08,0,.41,.13,0,.31,.05,.22][style];
    const thickness=.061+.011*(style%4);
    for(let j=0;j<cell;j++)for(let i=0;i<cell;i++){
      const x=Math.abs((i+.5)/cell*2-1),y=((j+.5)/cell-.5)*2.4;
      const dx=x-spacing;
      const dy=y-eyeHeight-.069*dx;
      const cheek=oval(x-.458,y+.249,.38,.236);
      const temple=ramp((x-.51)*2.1);
      const under=ramp((-y-.536)*1.84);
      const browY=dy-.156+.53*(dx+.007)*(dx+.007)+.17*dx;
      const brow=oval(dx,browY,.286,thickness);
      const eyes=oval(dx,dy,wide?.186:.159,.083);
      const crease=oval(dx,dy-.054,.24,.055);
      const iris=oval(dx+.009,dy,.074,.093);
      const socket=oval(dx,dy-.011,.30,.204);
      const nose=oval(x,y+.195,.115,.235);
      const nostril=oval(x-.091,y+.297,.061,.061);
      const alar=oval(x-.15,y+.223,.097,.182);
      const lips=y+.51-.43*x*x+.04*Math.sin(style*8.15);
      const mouth=oval(x,lips,wide?.259:.224,.081);
      const lowerLip=oval(x,lips+.058,.219,.062);
      const moustache=oval(x,lips-.084,.28,.072)*beard;
      const jaw=ramp((-y+.64*x-.36)*4.84)*beard;
      const stubble=jaw*(.84+.19*Math.sin(i*43.91+j*19.17));
      const glasses=lens?ramp((.21-Math.abs(dx*dx/.082+dy*dy/.029-1))*6.8)+
        oval(x,dy-.055,.093,.028):0;
      const hood=oval(dx,dy-.044+2*dx*dx,.20,.045);
      const highlight=oval(dx-.024,dy-.03,.021,.029);
      const laugh=oval(x-.28+.51*(y+.475),y+.475,.046,.183);
      const templeHair=ramp((x-.59-.15*Math.sin(style*1.7)+.39*y)*8)*ramp((y+.34)*5);
      const beardShade=stubble+beard*.52*oval(dx-.02,y+.51,.22,.52);
      const value=1.12-.29*temple-.27*under-.27*socket-.78*brow-.18*crease+
        .59*eyes-1.42*iris+.82*highlight-.43*hood+.14*nose-.58*nostril-.16*alar-.60*mouth+
        .15*lowerLip-1.04*moustache-beardShade-.69*glasses-.095*laugh-.42*templeHair;
      const k=4*((j+(style>>3)*cell)*cell*columns+(style%columns)*cell+i);
      pixels[k]=encode(value+.07*cheek);
      pixels[k+1]=encode(value-.056*cheek-.17*mouth);
      pixels[k+2]=encode(value-.037*cheek-.145*mouth+.065*stubble);
      pixels[k+3]=Math.round(255*oval(x,lips+.049,.209,.143));
    }
  }
  const tex=new THREE.DataTexture(pixels,columns*cell,4*cell);
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

// The upper tiers use the shipped portrait atlas. Tint only the saturated
// sweater fabric, preserving the original highlights, hands and faces.
export function crowdColours(bytes:Uint8Array,home:string,away:string){
  const local=new THREE.Color(home).convertLinearToSRGB();
  const visitors=new THREE.Color(away).convertLinearToSRGB();
  for(const tile of [0,5,7]){
    const road=tile===5;
    const c=road?visitors:local;
    for(let y=53;y<94;y++){
      const end=4*(y*512+64*(tile+1));
      for(let k=end-64*4;k<end;k+=4){
        const r=bytes[k],g=bytes[k+1],b=bytes[k+2];
        const chroma=road?r-Math.max(g,b):b-r;
        if(!bytes[k+3]||chroma<11)continue;
        const mix=Math.min((chroma-11)*.034,.85);
        const light=.94*Math.max(r,g,b);
        const base=light*.31;
        bytes[k]=r*(1-mix)+mix*(base+c.r*light);
        bytes[k+1]=g*(1-mix)+mix*(base+c.g*light);
        bytes[k+2]=b*(1-mix)+mix*(base+c.b*light);
      }
    }
  }
  return bytes;
}

export function crowdDetail(shader:THREE.WebGLProgramParametersWithUniforms){
  // Instance matrices stay in bowl space. Each joint rotates around its own
  // pivot. Rotating the normals too keeps the cap and sleeves in arena light.
  shader.vertexShader=goalMotionShader+`
    attribute vec4 fanRig;
    attribute vec3 fanJoint;
    uniform vec2 crowdFocus;
    uniform vec3 crowdWave;
    uniform float crowdClock,crowdRise,crowdVisitors;
    varying vec4 fanSurface,fanTraits;
    mat2 seatTurn(float angle){
      float c=cos(angle),s=sin(angle);
      return mat2(c,-s,s,c);
    }
  `+shader.vertexShader
    .replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
      vec3 fanVertex=position;
      vec2 seat=instanceMatrix[3].xz;
      float outfit=fanRig.z;
      float part=fanRig.y;
      // Break up evenly spaced rows; vary clothes and reactions by seat,
      // including two people wearing the same cut of jersey.
      vec3 ticket=fract(instanceMatrix[3].xyz*vec3(.1307,.1471,.1559));
      ticket+=dot(ticket,ticket.yzx+19.19);
      float seed=fract((ticket.x+ticket.y)*ticket.z);
      float mood=fract(seed*18.317+instanceMatrix[3].y*.187);
      float side=fanRig.x;
      float rhythm=seed*31.+crowdClock*(1.29+seed*.96);
      vec2 breath=vec2(sin(rhythm),cos(rhythm));
      vec2 gap=crowdFocus-seat;
      float nearPlay=1.-smoothstep(6.,31.,length(gap));
      float aim=clamp(dot(gap,instanceMatrix[0].xz)*inversesqrt(dot(gap,gap)+3.),-.94,.94);
      float support=outfit==6.?crowdVisitors:crowdRise;
      // Sitting forward, clapping and getting to one's feet are separate
      // responses. Neither a shot nor an away goal lifts the whole arena.
      float riseWave=smoothstep(.911,.998,dot(normalize(seat),crowdWave.xy))*crowdWave.z;
      float tension=smoothstep(.08+.18*seed,.46+.27*mood,support);
      float surge=goalMotion(instanceMatrix[3].xyz,seed,outfit==6.);
      float joy=max(0.,surge);
      float loss=max(0.,-surge);
      float cheer=max(max(joy,riseWave),smoothstep(.48+.19*mood,.84+.1*mood,support)*(1.-crowdGoal.w));
      float follower=smoothstep(.0,.48,seed);
      float stand=cheer*(.72+.28*follower)*smoothstep(.016,.20,seed);
      // A quick forward rock over the knees leads the hip rise. Near
      // the glass a few supporters stay against it to salute the scorer.
      float press=joy*step(instanceMatrix[3].y,.28)*step(.68,seed);
      float spring=joy*(1.-joy)*4.;
      // Some fans clap at chest level, some punch the air once before
      // turning to a neighbour. Adjacent seats never inherit one tempo.
      float handoff=smoothstep(.58,1.43,crowdGoal.x-.62*seed)*joy;
      float settle=handoff*step(.66,mood);
      float salute=cheer*step(.29,mood)*(1.-settle);
      float turnToNeighbor=joy*smoothstep(.65,1.31,crowdGoal.x)*step(.76,mood)*(seed-.5);
      float slump=loss*(.51+.49*seed);
      float recoil=joy*(1.-press)*smoothstep(.03,.24,seed)*(.5+.5*breath.y);
      float lift=stand-.084*recoil;
      fanSurface=vec4(position-fanJoint,part);
      if(part>=5.&&part<=7.)fanSurface.z=fanRig.w;
      float bowl=1.-.52*smoothstep(.3,4.7,instanceMatrix[3].y);
      float section=.83+.17*cos(1.38*seat.x+.77*seat.y);
      float shout=cheer*(.47+.37*breath.x+.16*seed)*(1.-.4*settle);
      fanTraits=vec4(outfit,seed,max(tension*.39,shout),bowl*section*(.43+.57*smoothstep(.43,1.20,position.y))*(1.+.38*joy));
      if(part>4.5 && part<7.5){
        vec3 elbow=fanJoint+vec3(.035*side,-.236,.107);
        float clap=smoothstep(.04,.94,.5+.5*cos(rhythm*6.7));
        float pump=.5+.5*sin(rhythm*3.42+side*seed*2.35+side*.61);
        float lead=step(0.,side*(seed-.5));
        float arms=salute*max(step(.60,mood),lead);
        float applause=max(settle,mix(tension*(.19+.78*step(.61,mood)),1.-step(.29,mood),cheer));
        float temples=loss*max(step(.86,mood),step(.56,mood)*lead);
        float chin=step(.713,seed)*step(0.,side*(mood-.5))*(.82+.18*breath.x);
        float upper=mix(.034+.23*mood+.054*breath.x+.12*chin,.36+.23*seed+.096*pump,applause);
        float lower=mix(-.31+.76*seed+.91*chin+.099*breath.y,1.02+.22*clap+.19*seed,applause);
        float spread=mix(.084+.37*mood-.11*chin,-.18+.84*clap,applause);
        // Chest clap, single arm pump and the open V. The first drive
        // launches from a bent elbow; the free hand stays near the chest.
        upper=mix(upper,.43+.17*pump,salute);
        lower=mix(lower,1.29+.21*breath.x,salute);
        spread=mix(spread,.39,salute);
        float hold=step(.73,mood);
        float extension=mix(.75*pump+.18*seed,.33+.23*pump,hold);
        upper=mix(upper,1.86+extension-.57*press,arms);
        lower=mix(lower,1.26+.54*pump-.71*press+.18*breath.y,arms);
        spread=mix(spread,.42+.14*mood,arms);
        // Visitors behind the goal celebrate on a road goal. Some of
        // the home supporters cover their temples, others drop a shoulder.
        upper=mix(upper,1.45,temples);
        lower=mix(lower,1.89,temples);
        spread=mix(spread,.083,temples);
        if(part>5.5){
          vec3 distal=fanVertex-elbow;
          mat2 sweep=seatTurn(spread*side);
          distal.xz=sweep*distal.xz;
          objectNormal.xz=sweep*objectNormal.xz;
          mat2 elbowMotion=seatTurn(lower-upper);
          distal.yz=elbowMotion*distal.yz;
          objectNormal.yz=elbowMotion*objectNormal.yz;
          fanVertex=distal+elbow;
        }
        mat2 shoulderMotion=seatTurn(upper);
        fanVertex.yz=fanJoint.yz+shoulderMotion*(fanVertex.yz-fanJoint.yz);
        objectNormal.yz=shoulderMotion*objectNormal.yz;
        if(arms>.001){
          mat2 openArm=seatTurn(side*arms*(.12+.34*hold+.14*breath.x+.12*lead));
          fanVertex.xy=fanJoint.xy+openArm*(fanVertex.xy-fanJoint.xy);
          objectNormal.xy=openArm*objectNormal.xy;
        }
      }else if(part==2.||part==3.){
        mat2 nod=seatTurn(-.044-.059*nearPlay+.082*breath.y+.12*cheer+.17*(mood-.5)-.23*slump);
        mat2 look=seatTurn(.77*aim*(1.-.7*loss)+(.096+.25*slump)*breath.x+.16*(seed-.5)+.99*turnToNeighbor);
        vec3 head=fanVertex-fanJoint;
        if(part==2.){
          float jaw=(1.-smoothstep(-.097,-.038,head.y))*smoothstep(.01,.08,head.z);
          head.y-=.013*jaw*shout;
          head.x*=.93+.125*fract(seed*7.9);
          head.z+=.006*jaw*(seed-.5);
        }
        head.yz=nod*head.yz;head.xz=look*head.xz;
        objectNormal.yz=nod*objectNormal.yz;
        objectNormal.xz=look*objectNormal.xz;
        fanVertex=head+fanJoint;
      }
      if(part>.5){
        mat2 lean=seatTurn((-.084*nearPlay-.115*tension-.094*(mood-.5))*(1.-stand)
          +.131*stand+.014*breath.y-.21*spring-.29*press-.21*slump-.10*recoil);
        mat2 turn=seatTurn(.18*aim+.054*breath.x+.53*turnToNeighbor);
        fanVertex.yz=lean*(fanVertex.yz-vec2(.528,.01))+vec2(.528,.01);
        fanVertex.xz=turn*fanVertex.xz;
        objectNormal.yz=lean*objectNormal.yz;
        objectNormal.xz=turn*objectNormal.xz;
        fanVertex.x+=.018*breath.x+.025*aim;
        fanVertex.yz+=vec2(.286,.194)*lift;
      }else if(abs(side)>.5){
        // The femur rotates around its knee instead of stretching the shins.
        mat2 thighMotion=seatTurn(-.998*lift);
        fanVertex.yz=fanJoint.yz+thighMotion*(fanVertex.yz-fanJoint.yz);
        objectNormal.yz=thighMotion*objectNormal.yz;
      }
    `)
    .replace("#include <begin_vertex>","#include <begin_vertex>\n transformed=fanVertex;");
  shader.fragmentShader=`
    varying vec4 fanSurface,fanTraits;
    uniform sampler2D crowdPrint,crowdEmblems;
    uniform vec3 crowdHome,crowdRoad;
  `+shader.fragmentShader
    .replace("#include <color_fragment>",`#include <color_fragment>
      vec3 p=fanSurface.xyz;
      float part=fanSurface.w;
      float outfit=floor(fanTraits.x+.5);
      float seed=fanTraits.y;
      if(part>1.5 && part<2.5){
        vec2 faceUV=clamp(vec2(.5+p.x/.218,.5+p.y/.240),.026,.974);
        vec2 tile=vec2(outfit,floor(fract(seed*13.4)*4.));
        vec4 portrait=texture2D(crowdPrint,(faceUV+tile)/vec2(8.,4.));
        vec3 tone=portrait.rgb*(255./175.)*(1.-.84*fanTraits.z*portrait.a);
        // Separate shaded hair and skin, and a narrow highlight along the
        // upper teeth. Only an open mouth exposes this edge.
        float cry=smoothstep(.35,.8,fanTraits.z);
        tone+=vec3(.69,.64,.59)*cry*smoothstep(.18,.50,portrait.a)*smoothstep(-.070,-.057,p.y);
        float front=smoothstep(.011,.069,p.z);
        float fringe=(1.-smoothstep(-.003,.016,p.y-.047+.031*smoothstep(.055,.105,abs(p.x))));
        tone*=.87+.13*fringe;
        float hair=smoothstep(-.068,.011,p.z-.026*max(0.,p.y));
        diffuseColor.rgb*=mix(vec3(.17+.86*hair),tone,front);
        // Soft bounce from the ice across the first rows. Shade the
        // temples instead of leaving a sharp bright vertical seam at an ear.
        float rim=smoothstep(.062,.100,abs(p.x));
        float bounce=smoothstep(-.123,-.051,p.y)*(1.-smoothstep(.015,.070,p.y));
        diffuseColor.rgb*=vec3(1.49,1.32,1.23)*(.96+.12*fract(seed*7.7))*
          (1.+.23*bounce*front-.20*rim);
        diffuseColor.rgb+=vec3(.023,.018,.018)*front*bounce;
      }else if(part>7.5){
        float rib=cos(p.y*(92.+34.*fract(seed*7.1))+.71*sin(43.*p.x)+seed*4.);
        float band=smoothstep(.11,.29,rib);
        if(fract(seed*5.7)<.48)band*=.72;
        vec3 yarn=mix(outfit==6.?crowdRoad:crowdHome,vec3(.83,.78,.70),band);
        float piping=.78*smoothstep(.67,.89,rib);
        diffuseColor.rgb=mix(yarn,yarn*.59,piping)*(.66+.066*sin(229.*p.x))*
          (1.-.33*smoothstep(1.,1.11,p.y));
      }else if(part>6.5){
        float fingers=smoothstep(.65,.97,cos(p.z*83.))*smoothstep(1.01,1.08,p.z);
        diffuseColor.rgb*=vec3(1.16,1.04,.98)*(1.-.34*fingers);
      }else if(part>5.5 && part<6.5 && outfit!=3. && outfit!=7.){
        // Dye both levels from the same material coordinates. Extra sleeve
        // rings would visibly disappear as a seat crossed the LOD boundary.
        vec3 club=outfit==6.?crowdRoad:crowdHome;
        vec3 tape=outfit==1.||outfit==5.?club:vec3(.76,.735,.709);
        float cuff=1.-smoothstep(.049,.091,abs(p.z-.637));
        diffuseColor.rgb=mix(diffuseColor.rgb,tape*.51,cuff*.94);
      }else if(part>.5 && part<1.5){
        vec3 club=outfit==6.?crowdRoad:crowdHome;
        vec3 trimColor=outfit==1.||outfit==5.?club:vec3(.76,.735,.709);
        float band=1.-smoothstep(.018,.026,abs(p.y-.626));
        float piping=1.-smoothstep(.004,.009,abs(p.y-.668));
        float chevron=1.-smoothstep(.014,.02,abs(p.y-.84-.54*abs(p.x)));
        chevron*=smoothstep(.14,.196,p.z)*(1.-smoothstep(.081,.102,abs(p.x)));
        float pipingWeight=step(.48,seed);
        float trim=max(band,max(chevron,piping*pipingWeight));
        float collar=1.-smoothstep(.007,.014,abs(p.y-1.026-.48*abs(p.x)));
        float panel=smoothstep(.979,1.008,p.y-.068*abs(p.x));
        float hem=.97+.06*cos(105.*p.x+18.*p.y+6.*sin(26.*p.y));
        diffuseColor.rgb*=hem*(1.-.33*panel);
        diffuseColor.rgb=mix(diffuseColor.rgb,trimColor*.55,max(collar,trim)*.91);
      }
      float wardrobe=fract(seed*21.73+.173);
      bool clothes=abs(part-1.)<.1 || abs(part-5.5)<.59;
      if(clothes){
        // Worn sweaters amongst the saturated new ones, winter coats,
        // hoodies and neutral layers. Keep arms and chest a single outfit.
        float l=dot(diffuseColor.rgb,vec3(.29,.57,.14));
        vec3 fleece=mix(vec3(.021,.026,.036),vec3(.094,.085,.078),fract(seed*5.61));
        if(wardrobe<.215)diffuseColor.rgb=fleece*(.82+.6*l);
        else diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l),.08+.31*fract(seed*12.23));
      }
      bool visitor=outfit==6.;
      if(abs(part-3.)<.1)diffuseColor.rgb*=.61+.62*wardrobe;
      if(abs(part-5.)<.1 && outfit!=3. && outfit!=7. && wardrobe>.215){
        float stripe=1.-smoothstep(.048,.075,abs(p.z-.47));
        float roll=1.-smoothstep(.018,.035,abs(p.z-.61));
        vec3 sleeveTape=outfit==1.||outfit==5.?crowdHome:vec3(.76,.735,.709);
        diffuseColor.rgb=mix(diffuseColor.rgb,sleeveTape*.49,max(stripe,roll*.72));
      }
      bool cap=abs(part-3.)<.1 && (outfit==0.||outfit==3.||visitor);
      bool sweater=abs(part-1.)<.1 && wardrobe>.215;
      if((cap && p.z>.067) || (sweater && p.z>.1)){
        vec2 uvMark=cap?vec2(p.x/.074,(p.y-.093)/.066):vec2(p.x/.252,(p.y-.866)/.252);
        vec2 safe=clamp(uvMark+.5,.003,.997);
        vec4 mark=texture2D(crowdEmblems,vec2((safe.x+float(visitor))*.5,safe.y));
        float edgeFade=1.-smoothstep(.44,.49,max(abs(uvMark.x),abs(uvMark.y)));
        diffuseColor.rgb=mix(diffuseColor.rgb,.47*mark.rgb,mark.a*edgeFade);
      }
      diffuseColor.rgb*=(.77+.53*seed)*fanTraits.w;
    `);
}
