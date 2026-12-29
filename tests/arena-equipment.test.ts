import {test} from "node:test";
import {strict as assert} from "node:assert";
import {Box3,PerspectiveCamera,Vector3} from "three";
import {CAMERA_MODES} from "../src/ui/cameraModes";
import {MatchView} from "../src/ui/matchView";
import {BrokenStick} from "../src/ui/brokenStick";
import {StickWear,type BrokenShaft} from "../src/engine/stickWear";
import type {SpatialFrame} from "../src/engine/spatialMatch";
import type {RigLike} from "../src/ui/skinnedRig";
import {fightBeat} from "../src/engine/afterWhistle";
import {RINK} from "../src/engine/rink";

test("Three match lenses, stable focal lengths through goals, saves, penalties and fights",()=>{
  assert.deepEqual(CAMERA_MODES.map(c=>c.value),["broadcast","overhead","stands"]);
  const view=new MatchView(),camera=new PerspectiveCamera(38,16/9,.06,110);
  const puck={x:22,z:5};
  for(const {value} of CAMERA_MODES){
    const frame={bodies:[]} as unknown as SpatialFrame;
    const lens=view.update(camera,value,0,frame,puck)!;
    const focal=lens.fov;
    const pos=lens.pos.clone();
    assert.ok(lens.cut);
    for(const kind of ["goal","save","penalty","fight"]){
      frame.stoppage={phase:"whistle",kind,fight:kind==="fight"?puck:undefined} as SpatialFrame["stoppage"];
      const out=view.update(camera,value,1/40,frame,puck)!;
      assert.equal(out.fov,focal);
      assert.equal(out.cut,false);
      assert.equal(out.dof,undefined);
      assert.equal(out.shot,"main");
      if(value!=="broadcast")assert.ok(out.pos.distanceTo(pos)<1e-6);
    }
    assert.ok(view.visible.containsPoint(new Vector3(22,0,5)));
    if(value==="broadcast"){
      assert.equal(view.visible.containsPoint(new Vector3(-26,1,7)),false);
    }
    if(value==="overhead")for(const x of [-RINK.boardsX,RINK.boardsX])for(const z of [-RINK.boardsZ,RINK.boardsZ]){
      assert.ok(view.visible.containsPoint(new Vector3(x,0,z)));
    }
  }
});

test("Shot failures favour slap shots, with an independent, reproducible wear stream",()=>{
  const counts:number[]=[];
  for(const mode of ["slap","snap","wrist","battle"] as const){
    const wear=new StickWear(7437);
    let n=0;
    for(let i=0;i<5000;i++){
      const load=wear.stress(i*1000,"a",mode,0,0,1,0);
      if(!load)continue;
      n++;
      assert.ok(load.split>.54 && load.split<.77);
      assert.equal(wear.stress(i*1000+120,"b",mode,0,0,1,0),undefined);
    }
    counts.push(n);
  }
  assert.ok(counts[0]>counts[1]*6 && counts[0]>counts[2]*8 && counts[3]>0);
});

test("Two independent fragments settle on ice, freeze on pause and clear on reset",()=>{
  const event:BrokenShaft={mode:"slap",id:"a",x:4,z:1,tick:60,vx:3,vz:.2,spin:6,split:.64};
  const rig={
    contactJoint(_:string,v:Vector3){v.set(3.21,1.15,.88);return true},
    bladeEnds(a:Vector3,b:Vector3){a.set(4,.05,1);b.set(4.18,.05,1.19);return true},
  } as RigLike;
  for(const hz of [30,60,120]){
    const pieces=new BrokenStick();
    pieces.update(event,-.1,rig);
    assert.ok(!pieces.root.visible);
    for(let i=0;i<=hz*3;i++){
      pieces.update(event,i/hz,rig);
      assert.equal(pieces.root.children.length,2);
      pieces.root.updateMatrixWorld(true);
      const bounds=new Box3().setFromObject(pieces.root);
      assert.ok(bounds.min.y>=-.008,"a fragment went below the ice at "+i/hz);
    }
    const [handle,blade]=pieces.root.children;
    assert.ok(handle.position.distanceTo(blade.position)>1);
    const hold=blade.position.clone();
    pieces.update(event,3,rig);
    assert.deepEqual(blade.position,hold);
    pieces.update(undefined,0);
    assert.ok(!pieces.root.visible);
  }
});

test("A covered exchange absorbs less impulse while the striker changes height and angle",()=>{
  let guarded=0,free=0,hook=0,cross=0;
  for(let i=0;i<=830;i++){
    const a=fightBeat(i/100,0,1),b=fightBeat(i/100,1,1);
    hook=Math.max(hook,a.hook,b.hook);
    cross=Math.max(cross,a.cross,b.cross);
    for(const v of [a,b]){
      if(v.cover>.45)guarded=Math.max(guarded,v.recoil);
      else free=Math.max(free,v.recoil);
    }
  }
  assert.ok(guarded>0 && guarded<free*.55);
  assert.ok(hook>.9 && cross>.9);
});
