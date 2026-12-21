import * as THREE from "three";

// A single event for every section. The net end is latched at the goal,
// so a puck moving after the whistle cannot reverse the front of the cheer.
export class CrowdGoal {
  readonly value=new THREE.Vector4(0,0,0,0);
  private last=-1;
  private since=0;
  private off=0;
  private active=0;

  update(clock:number,team:0|1|-1,puckX:number){
    const v=this.value;
    if(clock<this.last){
      this.active=0;
      v.set(0,0,0,0);
    }
    if(team!==this.active){
      if(team){
        this.since=clock;
        v.set(0,Math.sign(puckX),team,1);
      }else this.off=clock;
      this.active=team;
    }
    if(v.w>0){
      v.x=clock-this.since;
      if(!team){
        v.w=1-THREE.MathUtils.smoothstep(clock-this.off,0,.91);
        if(!v.w)v.set(0,0,0,0);
      }
    }
    this.last=clock;
  }
}

// Zero when sitting, positive for a goal by the supported side, negative
// for the opponents. Both the portrait cards and the jointed front rows
// use the same event time. No CPU loop over spectators during playback.
export const goalMotionShader=`
  uniform vec4 crowdGoal;
  float goalMotion(vec3 seatPos,float variation,bool visiting){
    if(crowdGoal.w==0.)return 0.;
    float farEnd=clamp(.5-seatPos.x*crowdGoal.y*.016,0.,1.);
    float delay=.052+.146*variation+.207*farEnd+min(.19,seatPos.y*.014);
    float wave=smoothstep(delay,delay+.27+.13*variation,crowdGoal.x);
    return wave*crowdGoal.w*crowdGoal.z*(visiting?-1.:1.);
  }
`;

// Preserve the existing eight identities on the upper decks. Bake the
// transitional and extended gestures at load time in the same texture.
export function crowdPoses(base:Uint8Array){
  const atlas=new Uint8Array(base.length*4);
  for(let i=0;i<4;i++)atlas.set(base,i*base.length);
  for(let tile=0;tile<8;tile++){
    const pixel=(x:number,y:number)=>4*(tile*64+x+512*y);
    const wrist=pixel(32,101);
    const chest=pixel(27,65);
    const shirt=[base[chest],base[chest+1],base[chest+2]];
    const skin=[base[wrist],base[wrist+1],base[wrist+2]];
    // Remove the already raised sleeve of the first sprite while seated.
    for(let frame=0;frame<4;frame++){
      const offset=frame*base.length;
      const at=(x:number,y:number)=>offset+pixel(x,y);
      const capsule=(a:number,b:number,x:number,y:number,r:number,c:number[])=>{
        const dx=x-a,dy=y-b,sq=dx*dx+dy*dy||1;
        const top=Math.min(127,Math.ceil(Math.max(y,b)+r));
        const right=Math.min(63,Math.ceil(Math.max(x,a)+r));
        for(let j=Math.floor(Math.min(y,b)-r);j<=top;j++){
          for(let i=Math.max(0,Math.floor(Math.min(x,a)-r));i<=right;i++){
            const t=THREE.MathUtils.clamp(((i-a)*dx+(j-b)*dy)/sq,0,1);
            const sx=i-a-t*dx,sy=j-b-t*dy;
            const coverage=(sx*sx+sy*sy)/(r*r);
            if(coverage>1)continue;
            const k=at(i,j);
            const shade=1.13-coverage*.31+t*.12;
            for(let channel=0;channel<3;channel++)atlas[k+channel]=Math.min(255,c[channel]*shade);
            atlas[k+3]=255;
          }
        }
      };
      if(!frame){
        if(!tile){
          for(let y=59;y<128;y++)for(let x=39;x<62;x++)atlas[at(x,y)+3]=0;
          capsule(42,80,46,60,5,shirt);
          capsule(46,60,43,52,4,shirt);
          capsule(43,51,43,49,3,skin);
        }
        continue;
      }
      // Clear the former arm silhouettes, leaving the face and the torso.
      for(let y=48;y<128;y++){
        const w=y>89?8:y>54?11:12;
        for(let x=0;x<64;x++)if(Math.abs(x-32)>w)atlas[at(x,y)+3]=0;
        if(y<84)for(let x=22;x<43;x++){
          const k=at(x,y);
          const shade=.77+.28*(y-48)/36+.06*Math.cos((x-32)*.62);
          for(let c=0;c<3;c++)atlas[k+c]=shirt[c]*shade;
          atlas[k+3]=255;
        }
      }
      for(const side of [-1,1]){
        const solo=tile%3===0 && side<0;
        const high=frame!==1&&!solo;
        const bent=frame===3||solo;
        const x=32+side*(high?(bent?17:15):19);
        const y=high?(bent?96:99):77;
        const u=32+side*(high?(bent?12:19):14);
        const v=high?(bent?109:118):93;
        capsule(32+side*9,82,x,y,5,shirt);
        capsule(x,y,u,v,4,shirt);
        capsule(u,v+1,u,v+4,3.2,skin);
      }
    }
  }
  return atlas;
}
