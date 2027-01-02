// See docs/special-teams.md. Compare runs with identical opponents, tactics
// and seeds. A fighting pair contributes two majors, not two power plays.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const modes = ['quick', 'full', 'career'];
const fields = ['minors','majors','holds','ppo','ppg','sog','goals'];
const header = ['id','home','away',...modes.flatMap(mode=>fields.map(k=>mode+'_'+k))];
const rows = [];
const args = process.argv.slice(2);
const lines = path => readFileSync(path,'utf8').trim().split(/\r?\n/).map(line=>line.split(','));

function combine(full, career) {
  assert.equal(full.length,33,'Set HM27_SPECIAL=1 for both runs');
  assert.equal(career.length,33);
  for (const [start,end] of [[0,3],[13,23],[30,33]]) {
    assert.deepEqual(full.slice(start,end), career.slice(start,end),'Match or quick baseline mismatch at '+full[0]);
  }
  function stats(row, offense, penalties) {
    const both = i => Number(row[i])+Number(row[i+1]);
    return [...row.slice(penalties,penalties+3).map(Number), both(offense+8),
      both(offense+6), both(offense+2), both(offense)];
  }
  return [...full.slice(0,3),...stats(full,13,30),...stats(full,3,27),...stats(career,3,27)];
}

let output;
if(args[0]==='--write'){
  args.shift();
  output=args.shift();
  assert.ok(output && args.length>=2);
}
if(args.length){
  assert.equal(args.length%2,0,'Pass a full-clock and a career-clock file for each cohort');
  for(let i=0;i<args.length;i+=2){
    const full=lines(args[i]), career=lines(args[i+1]);
    assert.equal(full.length,career.length,'Inconsistent sample sizes');
    full.forEach((f,j)=>rows.push(combine(f,career[j])));
  }
} else {
  const [first,...recorded]=lines('docs/special-teams-2026-27.csv');
  assert.deepEqual(first,header);
  rows.push(...recorded);
}
const ids = new Set();
const cohorts = new Map();
const totals = modes.map(()=>Object.fromEntries(fields.map(k=>[k,0])));
for (const row of rows) {
  const id = Number(row[0]), pair = row[1]+'-'+row[2], seed = Math.floor(id/5);
  assert.ok(Number.isInteger(id) && id>=0 && row[1] && row[2] && row[1]!==row[2]);
  assert.ok(!ids.has(id),'Duplicate game '+id);
  ids.add(id);
  assert.ok(!cohorts.has(seed) || cohorts.get(seed)===pair, 'Team change within seed '+seed);
  cohorts.set(seed,pair);
  assert.equal(row.length,header.length);
  for (const [m,tot] of totals.entries()) {
    const stats = {};
    fields.forEach((k,i)=>{
      const value = row[3+fields.length*m+i];
      assert.ok(value!=='' && Number.isSafeInteger(+value) && +value>=0,'Invalid count '+k);
      stats[k]=+value;
      tot[k]+=+value;
    });
    assert.ok(stats.holds<=stats.minors && stats.majors%2===0);
    assert.ok(stats.ppg<=stats.goals && stats.ppg<=stats.ppo,'PP ledger inconsistent at '+id);
  }
}
assert.equal(ids.size,cohorts.size*5,'Expected five tactical variants per matchup');
const n = rows.length;
assert.ok(n>=200,'At least 40 complete cohorts required');
for(const [i,t] of totals.entries()){
  assert.ok(t.ppo>0);
  const mean=k=>(t[k]/n).toFixed(3);
  console.log(modes[i],n,'games',mean('minors'),'minors',mean('majors'),'majors',
    mean('ppo'),'opportunities',t.ppg+'/'+t.ppo,(100*t.ppg/t.ppo).toFixed(2)+'%',
    mean('sog'),'SOG',mean('goals'),'goals incl. SO',mean('holds'),'holding');
}
const [quick,...others]=totals;
for(const t of others){
  for(const [key,limit] of Object.entries({minors:.35,ppo:.35,majors:.15,sog:2})) {
    assert.ok(Math.abs(t[key]-quick[key])/n<=limit,key+' difference too large');
  }
  assert.ok(Math.abs(t.ppg/t.ppo-quick.ppg/quick.ppo)<=.04,'PP conversion differs by more than four points');
}
if(output) writeFileSync(output,[header,...rows].map(row=>row.join(',')).join('\n')+'\n');
