import {test} from "node:test";
import {strict as assert} from "node:assert";
import {SpatialMatch} from "../src/engine/spatialMatch";
import {newGame} from "../src/engine/database";
import {createClubMatch} from "../src/engine/careerMatch";
import {KeyPlays} from "../src/engine/keyPlays";
import type {StickWear} from "../src/engine/stickWear";

test("a draw clears broken equipment even with presentation disabled",()=>{
  const game=newGame();
  const match=new SpatialMatch(game.teams[0],game.teams[1],17);
  const skater=match.frame.bodies.find(b=>!b.goalie)!;
  const draw=match as unknown as {faceoff():void};
  skater.missingStick=true;
  match.frame.brokenShaft={id:skater.id,tick:match.frame.tick,mode:"battle",
    x:skater.x,z:skater.z,vx:0,vz:0,spin:5,split:.55};
  draw.faceoff();
  assert.equal(match.frame.brokenShaft,undefined);
  assert.equal(skater.missingStick,undefined);
});

// Only force the equipment roll. Both the stroke/duel and puck contact
// must be earned in the normal simulation.
for(const reason of ["slap","battle"] as const){
  test("Stick fracture on "+reason+" releases possession until a replacement is received",()=>{
    const game=newGame("NJD",275865);
    const club=(id:string)=>game.teams.find(t=>t.id===id)!;
    const match=createClubMatch(club("NJD"),club("NYR"),172,false,false);
    const stream=new KeyPlays(match);
    stream.setFrequency(3);
    const wear=(match as unknown as {equipment:StickWear}).equipment;
    let fired=false;
    wear.stress=(tick,id,mode,x,z,vx,vz)=>{
      if(fired||mode!==reason)return;
      fired=true;
      return {id,tick,mode,x,z,vx,vz,spin:5,split:.61};
    };
    let event=0,id="",duration=0,restored=false;
    for(let i=0;i<28000;i++){
      const s=stream.next();
      if(s.final)break;
      const frame=s.frame;
      const cue=frame.cues.find(c=>c.kind==="stick-break");
      if(cue){
        event++;
        id=cue.id;
        assert.equal(frame.brokenShaft?.id,id);
        assert.equal(frame.brokenShaft?.mode,reason);
        assert.equal(s.show,true);
        assert.equal(s.event,"stick-break");
        assert.ok(!frame.cues.some(c=>c.kind==="shot"||c.kind==="goal"));
        assert.ok(frame.bodies.find(b=>b.id===id)?.missingStick);
      }
      if(!id)continue;
      if(frame.bodies.find(b=>b.id===id)?.missingStick){
        duration++;
        assert.notEqual(frame.carrierId,id);
        assert.ok(!frame.cues.some(c=>c.id===id&&(c.kind==="receive"||c.kind==="pass"||c.kind==="shot")),JSON.stringify([duration,frame.cues.map(c=>[c.id,c.kind,c.seq,c.reception?.contact])]));
      }else if(duration){restored=true;break}
    }
    assert.equal(event,1);
    assert.ok(restored && duration>0 && duration<120);
  });
}
