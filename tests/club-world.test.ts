import test from "node:test";
import assert from "node:assert/strict";
import {newGame} from "../src/engine/database";
import {ensureManagementState} from "../src/engine/management";
import {clubSeasons,archiveFinal,validClubYear} from "../src/engine/honours";
import {leagueOutlook} from "../src/engine/leagueOutlook";
import {stageLabel} from "../src/ui/bannerWords";
import {personalRoute,roundTable,validDiscussion,repeatsMessage} from "../src/engine/interviews/branching";
import {followUps} from "../src/engine/interviews/followUps";
import {LOCALES} from "../src/i18n/locales";
import {loadLocalizer} from "../src/i18n/catalog";

test("finalists plan another run only if still competitive in the same league",()=>{
  const g=ensureManagementState(newGame("KOM",44377,"en"));
  for (const [i,t] of g.teams.entries()){
    t.record.gp=40;
    t.record.pts=106-i*5;
    t.record.form=["L","L","L","L","L"];
  }
  const club=g.teams[8];
  delete club.aiProfile;
  const plan=()=>leagueOutlook(g).get(club.id)?.direction;
  assert.equal(plan(),"hold");
  const winner=g.teams[0].id;
  g.history=[{year:g.year-1,champion:winner,points:80,league:"ELH",final:[4,winner,4,3,club.id]}];
  assert.equal(plan(),"buy");
  g.history[0].league="NHL";
  assert.equal(plan(),"hold");
  g.history[0].league="ELH";
  club.record.pts=8;
  assert.equal(plan(),"survival");
});

test("series persist in chronological order, also for a losing team or a club with a bye",()=>{
  const g=ensureManagementState(newGame("KOM",44377,"en"));
  const [a,b,c]=g.teams;
  const first={a:a.id,b:b.id,winner:b.id,games:[],wins:[1,3]};
  const final={a:c.id,b:b.id,winner:c.id,games:[],wins:[4,2]};
  g.playoffRound=1;g.bracket=[[first],[final]];
  const h=archiveFinal(g,final);
  g.history=[h];
  g.bracket=[];
  assert.ok(validClubYear(h));
  assert.deepEqual(clubSeasons(g,b,[])[0].run.map(s=>[s.wins,s.losses]),[[3,1],[2,4]]);
  assert.equal(clubSeasons(g,c,[])[0].run.length,1);
  assert.equal(clubSeasons(g,a,[])[0].series,undefined);
  assert.ok(!validClubYear({...h,series:[[1,a.id,2,2,b.id]]}));
  assert.ok(validClubYear({...h,series:undefined}));
  assert.equal(stageLabel("en",2,4),"Quarterfinal");
  assert.equal(stageLabel("en",1,2),"Semifinal");
});

test("a known answer is remembered by wording rather than by button positions",()=>{
  const prior={scene:0,probe:4,pivot:2,choices:[1,1,1] as [number,number,number]};
  for(const room of ["press","locker"] as const){
    const first=roundTable(room,prior,prior.choices);
    assert.ok(repeatsMessage(room,first.lines,prior));
    const another=roundTable(room,{...prior,scene:19,pivot:3},prior.choices);
    assert.ok(!repeatsMessage(room,another.lines,prior));
    assert.ok(validDiscussion({...prior,probe:7}));
    assert.ok(!validDiscussion({...prior,probe:8}));
  }
});

test("a goalie never asks for a skater's last shift",()=>{
  const g=ensureManagementState(newGame("TOR",44211,"en"));
  const keeper=g.teams.find(t=>t.id===g.user)!.players.find(p=>p.pos==="G")!;
  for(let i=0;i<80;i++){
    g.marketSeed=i;
    assert.ok(personalRoute(g,keeper,"ice-time").probe<4);
  }
});

test("every locale has 16 complete, distinct sets of hockey follow-ups",async()=>{
  assert.equal(followUps.length,16);
  for(const l of LOCALES){
    const render=await loadLocalizer(l),all=new Set<string>();
    for(const beat of followUps){
      assert.equal(beat.length,7);
      beat.forEach((v,i)=>{
        const output=render(l==="ru"?v.ru:v.en);
        assert.equal(/[?？]$/.test(output),i<4,l+" "+output);
        assert.ok(!/[<>]|&\w+;|\uFFFD/.test(output));
        all.add(output);
      });
    }
    assert.equal(all.size,112,l);
  }
});
