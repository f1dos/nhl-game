import test from "node:test";
import {strict as assert} from "node:assert";
import {Group,Mesh,MeshBasicMaterial,Vector3} from "three";
import {leagueIds} from "../src/engine/worldRules";
import {leagueTeams,worldClubs} from "../src/engine/worldDatabase";
import {newGame} from "../src/engine/database";
import {homeRinks,homeRink,housePoint} from "../src/ui/homeRinks";
import {installHomeInterior} from "../src/ui/homeInterior";
import {BroadcastDirector} from "../src/ui/broadcastDirector";

const clubs=newGame("SEA",260027).teams;

test("Each league host has a unique house, with the bench and ice fixed",()=>{
  assert.equal(clubs.length,32);
  assert.deepEqual(Object.keys(homeRinks).sort(),clubs.map(t=>t.id).sort());
  assert.equal(new Set(clubs.map(c=>homeRink(c.id).name)).size,32);
  assert.equal(new Set(clubs.map(c=>housePoint(homeRink(c.id),51,17,28).join())).size,32);
  for(const {id} of clubs){
    const v=homeRink(id);
    for(const [x,y,z] of [[30.5,0,13.2],[15,2.1,-17],[-12,1.8,14]]){
      assert.deepEqual(housePoint(v,x,y,z),[x,y,z]);
    }
    const rows=[.46,.88,1.30,1.72,2.14,2.56,4.12,4.63,5.14,5.65,6.16,6.67,7.18,
      ...Array.from({length:22},(_,i)=>9.1+i*.47)];
    for(let i=1;i<rows.length;i++){
      const p=housePoint(v,0,rows[i],17+i*.81);
      const q=housePoint(v,0,rows[i-1],17+(i-1)*.81);
      assert.ok(p[1]>q[1] && p[2]>q[2],id);
    }
  }
});

test("Every arena has valid, disposable geometry and synchronized goal displays",()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,"document");
  const ctx=new Proxy({}, {get:()=>()=>ctx});
  Object.defineProperty(globalThis,"document",{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}});
  try{
    const all=[...clubs,...leagueIds.flatMap(leagueTeams)];
    const expected=[...clubs,...worldClubs].map(t=>t.id).sort();
    assert.deepEqual(all.map(t=>t.id).sort(),expected);
    assert.equal(new Set(expected).size,expected.length);
    assert.deepEqual(homeRink("ILV").screen,homeRink("TAP").screen);
    assert.equal(homeRink("HCD").trusses,"timber");
    assert.equal(homeRink("KOS").doubleHalo,true);
    for(const team of all){
      const hall=new Group(),roof=new Group(),v=homeRink(team.id);
      assert.notEqual(v.name,"Ice Arena",team.id+" has no home rink");
      const materials:{dispose():void}[]=[];
      const own=<T extends {dispose():void}>(x:T)=>{materials.push(x);return x};
      const {paint}=installHomeInterior(v,team,own,hall,roof,own(new MeshBasicMaterial()));
      const screens=roof.getObjectByName("Live screens • "+v.name) as Mesh;
      const monitors=["twins","deck","canopy","gondola","organ"].includes(v.rig);
      const n=(v.rig==="twins"?2:1)*(monitors?8:4);
      assert.equal(screens.geometry.attributes.position.count,4*n);
      assert.equal(screens.geometry.attributes.uv.count,4*n);
      const ribbon=hall.getObjectByName("Home ribbon • "+v.name) as Mesh;
      const map=(ribbon.material as MeshBasicMaterial).map!;
      const version=map.version;
      paint(true);paint(true);paint(false);
      assert.equal(map.version,version+2);
      for(const group of [hall,roof])group.traverse(o=>{
        if(!(o instanceof Mesh))return;
        o.geometry.computeBoundingSphere();
        assert.ok(Number.isFinite(o.geometry.boundingSphere!.radius));
        assert.ok(o.geometry.boundingSphere!.radius>0);
      });
      materials.forEach(m=>m.dispose());
    }
  }finally{
    if(old)Object.defineProperty(globalThis,"document",old);
    else Reflect.deleteProperty(globalThis,"document");
  }
});

test("Arena camera cuts immediately on pause and the lower bowl follows play",()=>{
  const director=new BroadcastDirector(),puck=new Vector3(24,.02,3);
  const a=director.update(0,"venue",undefined,puck,2,()=>undefined);
  assert.ok(a.cut && a.pos.y>16 && a.look.y>4);
  const b=director.update(0,"stands",undefined,puck,2,()=>undefined);
  assert.ok(b.cut && b.pos.y<5 && b.look.x>0);
});
