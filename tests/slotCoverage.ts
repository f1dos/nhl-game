import {strict as assert} from "node:assert";
import {screenRoute,timeScreen,deflectionLane,readSpill,SlotCoverage,type SlotRead} from "../src/engine/slotCoverage";
import type {SkaterBody as Body} from "../src/engine/spatialMatch";

const body=(id:string,x:number,z:number,side=0,vx=0,vz=0):Body=>({id,x,z,vx,vz,side,goalie:false});
for(const d of [1,-1])for(const wing of [1,-1]){
  const puck={x:d*15,z:wing*5.2};
  const goalie={...body("G",d*24.6,wing*.39,1),goalie:true};
  const route=screenRoute(puck,goalie,d,wing);
  const sight=goalie.z+(puck.z-goalie.z)*(goalie.x-route.x)/(goalie.x-puck.x);
  assert(Math.abs(route.z-sight)<.21 && (goalie.x-route.x)*d>1.1);
  const cycle=screenRoute({x:d*27,z:wing*7},goalie,d,wing);
  const drive=screenRoute({x:d*24,z:wing*1.6},goalie,d,wing);
  assert(cycle.z*wing<0 && (cycle.x-drive.x)*d>1.6);
  let prev=route;
  for(let i=1;i<=1100;i++){
    const current=screenRoute({x:d*(15+i*.01),z:wing*5.2},goalie,d,wing);
    assert(Math.hypot(current.x-prev.x,current.z-prev.z)<.03,"screen jumped across the crease");
    prev=current;
  }
  const shooter=body("Q",d*12,wing*2.7),runner=body("F",d*14,wing*.7,0,d*5);
  const guard=body("D",d*19,wing,1);
  const wait=timeScreen(shooter,[shooter,runner,guard],d);
  assert(wait>=.24 && wait<=.43);
  assert.equal(timeScreen(shooter,[shooter,runner],d),0,"delayed a breakaway");
  assert.equal(timeScreen(shooter,[shooter,runner,guard,body("close",d*15.1,wing*2.7,1,-d*6)],d),0);
  const blade={x:d*22.4,z:wing*.55};
  const touch=deflectionLane(puck,runner,blade);
  assert((touch.x-blade.x)*d>0 && touch.z===blade.z);

  const loose={x:24*d,z:0};
  const early=body("E",d*23,wing*1.6,0,d*1.1,wing*1.3);
  const late=body("L",d*24,-wing,0,d*3,-wing*2);
  const vector={vx:-d*4,vz:wing*7};
  for(const players of [[late,early],[early,late]]){
    const read=readSpill(players,loose,vector,b=>b);
    assert(read?.player===early && d*read.spot.x<24 && read.spot.z*wing>1,"nearest skater chased a puck moving away");
  }

  const coverage=new SlotCoverage();
  const players=[shooter,goalie,body("screen",d*22.35,wing),
    body("weak",d*20,-wing*3.4),body("point",d*14,-wing*6),
    body("guard",d*23.2,wing*1.2,1),body("weakD",d*21,-wing*3.5,1),
    body("pressure",d*17,wing*4.3,1),body("high",d*14,wing*6,1)];
  const stations=()=>new Map(players.map(b=>[b.id,{x:b.x,z:b.z}]));
  const c:SlotRead={players,mode:"carry",attack:0,puck,dir:d,side:wing,owner:"Q",
    spots:stations(),pressers:["pressure"],allowScreen:true,blade:b=>b,
    isScreen:id=>id==="screen",isDefender:id=>["point","guard","weakD"].includes(id),unavailable:()=>false};
  coverage.plan(c);
  assert.deepEqual(c.spots.get("screen"),route);
  assert(c.spots.get("guard")!.x*d>22.35 && c.spots.get("weakD")!.x*d>20);
  for(const id of ["Q","pressure","point"])assert.deepEqual(c.spots.get(id),stations().get(id));
  const receive=stations();
  const target={x:d*20.8,z:-wing*3.1};
  receive.set("weak",target);
  coverage.plan({...c,spots:receive,mode:"pass",owner:undefined,receiver:"weak"});
  assert.equal(receive.get("weak"),target,"receiver pulled off his pass");
  const support=stations();
  support.set("screen",target);
  coverage.plan({...c,spots:support,wallOutlet:"screen"});
  assert.equal(support.get("screen"),target,"lost the close outlet to a pinned teammate");
  const orders=stations();
  coverage.plan({...c,spots:orders,allowScreen:false,markPlayer:"weak"});
  assert.deepEqual(orders,stations(),"overrode a custom assignment");
  const rebound=stations();
  const unavailable=(p:Body)=>p.id==="guard";
  coverage.plan({...c,spots:rebound,mode:"rebound",puck:loose,owner:undefined,pressers:[],
    flight:{...vector,shooter:"G"},unavailable});
  assert.equal(players.filter(p=>coverage.pursuing(p.id)).length,2);
  assert(!coverage.pursuing("guard") && !coverage.pursuing("G"));
  coverage.reset();
  assert(!players.some(p=>coverage.pursuing(p.id)));
}
console.log("Screen, return lane, passing window, defender handoff and recovery races passed at both ends.");
