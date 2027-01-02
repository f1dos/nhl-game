// Compare paired runs of scripts/tactics-sample.ts. One row per seed and
// tactics plan. Feed a separate pair of files for the independent sample.
// node scripts/check-shot-balance.mjs full.csv career.csv [full2.csv career2.csv]
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const files = process.argv.slice(2);
assert.ok(files.length && files.length % 2 === 0, "Provide one pair of results per sample");
const games = new Set();
const total = [[], [], []];
function read(path) {
  return readFileSync(path, "utf8").trim().split(/\r?\n/).map((line) => {
    const row = line.split(",");
    assert.ok(row.length === 27 || row.length === 33, path + " malformed result " + line);
    const stats = (i) => ({
      goals: +row[i] + +row[i + 1],
      shots: +row[i + 2] + +row[i + 3],
      ppg: +row[i + 6] + +row[i + 7],
      opportunities: +row[i + 8] + +row[i + 9],
    });
    return { key: row.slice(0, 3).join("-"), played: stats(3), quick: stats(13) };
  });
}
function report(label, rows) {
  const aggregate = rows.reduce((acc,r) => {
    for(const key in r) {
      assert.ok(Number.isFinite(r[key]) && r[key]>=0, label+" invalid "+key);
      acc[key]=(acc[key]??0)+r[key];
    }
    return acc;
  },{});
  const mean = aggregate.shots / rows.length;
  console.log(label, "games", rows.length, "SOG", mean.toFixed(3),
    "goals incl. shootout", (aggregate.goals/rows.length).toFixed(3),
    "PP", aggregate.ppg+"/"+aggregate.opportunities);
  return mean;
}
for(let i=0;i<files.length;i+=2){
  const full=read(files[i]), career=read(files[i+1]);
  assert.ok(full.length && full.length===career.length, "Incomplete sample");
  full.forEach(({key,played,quick},j)=>{
    assert.equal(key,career[j].key);
    assert.deepEqual(quick,career[j].quick);
    assert.ok(!games.has(key),"Repeated matchup "+key);
    games.add(key);
    total[0].push(quick);
    total[1].push(played);
    total[2].push(career[j].played);
  });
}
assert.ok(games.size>=100, "Use at least 100 matched games before judging the shot rate");
const quick=report("Quick",total[0]);
for(const [i,name] of [[1,"Full clock"],[2,"Career clock"]]){
  const delta=report(name,total[i])-quick;
  assert.ok(Math.abs(delta)<2, name+" difference exceeds one shot per team: "+delta);
}
