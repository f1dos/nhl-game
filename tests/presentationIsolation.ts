import {strict as assert} from "node:assert";
import {createHash} from "node:crypto";
import {newGame} from "../src/engine/database";
import {createClubMatch} from "../src/engine/careerMatch";
import {KeyPlays, type Frequency} from "../src/engine/keyPlays";

let digest:string|undefined, visible=0;
for(const level of [1,2,3,4] as Frequency[]){
  const game=newGame("TOR",260027);
  const team=(id:string)=>game.teams.find(t=>t.id===id)!;
  const source=new KeyPlays(createClubMatch(team("TOR"),team("MTL"),game.seed,false,false));
  source.setFrequency(level);
  const hash=createHash("sha256");
  let lane:number|undefined;
  for(;;){
    const sample=source.next(),frame=sample.frame;
    assert(sample.seq<60000);
    hash.update(JSON.stringify([frame.tick,frame.carrierId,frame.puck,frame.cues,sample.shots,frame.bodies.map(p=>[p.id,p.x,p.z])]));
    if(!sample.show)lane=undefined;
    if(sample.show){
      assert.notEqual(frame.stoppage?.phase,"lineup","the camera jumped to the next face-off during the previous play");
      if(frame.stoppage?.phase==="drop"){
        assert.ok(frame.laneView);
        if(lane!==undefined)assert.equal(frame.laneView.rail,lane);
        lane=frame.laneView.rail;
      }
      if(frame.postContact || frame.railContact)assert.ok(!frame.catchPath);
    }
    if(sample.show&&!frame.stoppage){
      const look=frame.laneView!;
      assert(look&&Number.isFinite(look.leadX+look.leadZ+look.traffic+look.rake+look.rail));
      assert(look.traffic>=0&&look.traffic<=1);
      if(lane!==undefined)assert.equal(look.rail,lane);
      lane=look.rail;
    }
    if(sample.final)break;
  }
  const current=hash.digest("hex");
  if(digest)assert.equal(current,digest,"presentation frequency changed the match");
  digest=current;
  assert(source.totals.ice>=visible);
  visible=source.totals.ice;
  console.log(level,source.totals,current.slice(0,12));
}
