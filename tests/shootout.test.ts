import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {RNG} from "../src/engine/random";
import {breakawayChance,contenders,resolveShootout} from "../src/engine/shootout";
import {validateSave} from "../src/engine/saves";
import {ensureManagementState} from "../src/engine/management";

function setup(){
  const game=newGame("COL",27319);
  ensureManagementState(game);
  const teams=["COL","CAR"].map(id=>game.teams.find(t=>t.id===id)!);
  const goalies=teams.map(t=>t.players.find(p=>p.id===t.goalie)!);
  return {game,teams,goalies};
}
test("a shootout honours the submitted order, skips ineligible players and credits the decisive shooter",()=>{
  const {teams,goalies}=setup();
  const home=contenders(teams[0]);
  const order=[home[6].id,home[9].id,home[7].id];
  const stats=structuredClone(teams.map(t=>t.players.map(p=>p.stats)));
  const play=(draws:number[])=>{
    const random=new RNG(0);
    random.next=()=>{assert(draws.length>0);return draws.shift()!};
    return resolveShootout(teams,goalies,random,[order]);
  };
  const clean=play([.1,0,.99,0,.99]);
  assert.deepEqual(clean.attempts.map(t=>t.side),[0,1,0,1]);
  assert.deepEqual(clean.tally,[2,0]);
  assert.equal(clean.attempts[clean.deciding].player,order[0]);
  const tie=play([.95,0,0,.99,.99,.99,.99,0,.99]);
  assert.equal(tie.deciding,6);
  assert.deepEqual(tie.tally,[1,2]);
  assert.deepEqual(tie.attempts.filter(a=>a.side===0).map(a=>a.player).slice(0,3),order);
  assert.deepEqual(teams.map(t=>t.players.map(p=>p.stats)),stats);
  home[6].injury=3;
  const eligible=contenders(teams[0],order,[home[9].id]);
  assert.equal(eligible[0].id,order[2]);
  assert(!eligible.some(p=>order.slice(0,2).includes(p.id)));
});
test("shootout stops as soon as the score is out of reach, can run past three rounds, and does not repeat early",()=>{
  const {teams,goalies}=setup(),rng=new RNG(38572);
  const sizes=teams.map(t=>contenders(t).length);
  let long=0,early=0;
  for(let n=0;n<2000;n++){
    const run=resolveShootout(teams,goalies,rng);
    const count=[0,0],goals=[0,0],used=[new Set<string>(),new Set<string>()];
    for(const [i,a] of run.attempts.entries()){
      const side=a.side;
      if(count[side]===sizes[side])used[side].clear();
      assert(!used[side].has(a.player));used[side].add(a.player);
      count[side]++;
      goals[side]+=Number(a.scored);
      const rounds=Math.max(3,Math.ceil((i+1)/2));
      const clinched=goals.some((g,j)=>g>goals[1-j]+rounds-count[1-j]);
      assert.equal(clinched,i===run.attempts.length-1);
    }
    assert.deepEqual(goals,run.tally);
    assert(run.attempts[run.deciding].scored);
    assert.equal(run.attempts[run.deciding].side,goals[0]>goals[1]?0:1);
    if(run.attempts.length>6)long++;
    if(run.attempts.length<6)early++;
  }
  assert(long>0&&early>0);
  const best=contenders(teams[0])[0],last=contenders(teams[0]).at(-1)!;
  assert(breakawayChance(best,goalies[1])>breakawayChance(last,goalies[1]));
  assert(breakawayChance(best,{...goalies[1],ovr:90})<breakawayChance(best,{...goalies[1],ovr:60}));
});
test("archived shootout survives save and load, including the shooter's name at the time",()=>{
  const {game,teams,goalies}=setup();
  const shootout=resolveShootout(teams,goalies,new RNG(188));
  const home=shootout.tally[0]>shootout.tally[1];
  game.clubMatchHistory=[{date:"2026-10-25",home:"COL",away:"CAR",ot:true,so:true,goals:home?[4,3]:[3,4],shootout}];
  const load=()=>validateSave(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(load().clubMatchHistory![0].shootout,shootout);
  shootout.deciding=999;
  assert.throws(load);
  delete game.clubMatchHistory[0].shootout;
  assert.equal(load().clubMatchHistory![0].shootout,undefined);
});