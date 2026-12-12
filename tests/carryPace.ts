import {strict as assert} from 'node:assert';
import {newGame} from '../src/engine/database';
import {createClubMatch} from '../src/engine/careerMatch';
import {KeyPlays} from '../src/engine/keyPlays';

for(const [home,away] of [['TOR','MTL'],['EDM','COL']]){
  const game=newGame(home,260027);
  const match=createClubMatch(game.teams.find(t=>t.id===home)!,game.teams.find(t=>t.id===away)!,game.seed,false,false);
  const stream=new KeyPlays(match);
  let live=0,attempt=0,glide=0,receptions=0;
  let previous='',shown=false;
  let loading:number|undefined,windups=0;
  const speed:number[]=[],gap:number[]=[],separation:number[]=[];
  for(;;){
    const s=stream.next();
    assert(s.seq<60000);
    const f=s.frame;
    if(s.final)break;
    if(f.stoppage){previous='';loading=undefined;continue}
    if(f.windupAge!==undefined){
      assert(f.carrierId);
      assert(f.windupAge>=0 && f.windupAge<=.5);
      if(loading!==undefined && previous===f.carrierId)assert(f.windupAge>=loading && f.windupAge-loading<=.10001);
      windups++;
    }
    loading=f.windupAge;
    assert(Number.isFinite(f.puck.x+f.puck.z+f.puck.y));
    for(const b of f.bodies)if(!b.goalie)speed.push(3.6*Math.hypot(b.vx,b.vz));
    const a=f.stickPlay;
    if(f.receiveLead){
      assert(s.show);
      if(f.carrierId){
        const owner=f.bodies.find(b=>b.id===f.carrierId);
        const rival=f.bodies.find(b=>b.id===f.receiveLead!.id);
        assert(owner&&rival&&owner.side!==rival.side);
        assert(Math.hypot(f.puck.x-rival.x,f.puck.z-rival.z)<=2.35);
      }
      assert(f.receiveLead.ticks>=1&&f.receiveLead.ticks<=3);
      receptions++;
    }
    if(a){
      const owner=f.bodies.find(b=>b.id===f.carrierId);
      assert(owner);
      if(previous)assert.equal(previous,owner.id,'stale blade path after a steal');
      assert.equal(a.path.length,65);
      const n=a.path.length-5;
      assert(Math.hypot(a.path[n]-f.puck.x,a.path[n+1]-f.puck.z)<1e-6);
      gap.push(Math.hypot(a.dx,a.dz));
      separation.push(Math.hypot(f.puck.x-owner.x,f.puck.z-owner.z));
      if(a.contact)attempt++;else glide++;
      if(s.show&&shown)live++;
    }
    previous=f.carrierId||'';shown=s.show;
  }
  const percentile=(xs:number[])=>xs.sort((a,b)=>a-b)[Math.floor(.95*xs.length)];
  assert(live>0&&receptions>0&&attempt>0&&glide>0&&windups>0);
  assert(percentile(gap)<.135&&Math.max(...separation)<1.50);
  assert(percentile(speed)>32&&percentile(speed)<40);
  console.log(home,away,{attempt,glide,live,receptions,speed95:percentile(speed),distance95:percentile(gap),maxRange:Math.max(...separation)});
}
