import test from "node:test";
import assert from "node:assert/strict";
import {clubArchive,clubForm,recentMatchup,scoringLead,seasonOf} from "../src/engine/clubForm";
import type {ClubMatch,Result} from "../src/engine/types";

const first={home:"COL",away:"CAR",date:"2026-10-11",goals:[3,2],shots:[36,27],xg:[3.8,1.9],
  pp:[1,0],ppo:[4,3],ot:false,so:false,events:[],duration:3600} satisfies Result;
const second={...first,date:"2026-12-21",home:"CAR",away:"COL",goals:[5,4],ot:true,shots:[39,25],
  xg:[3.4,2.1],pp:[2,1],ppo:[5,1]};
const legacy:ClubMatch={home:"CAR",away:"COL",date:second.date,ot:true,so:false,goals:second.goals};

test("club totals follow the club on the road, weight opportunities and distinguish incomplete archives",()=>{
  const result=clubForm([first,second,{...legacy,date:"2026-12-29"},{...second,club:"CAR"}],"COL");
  assert.deepEqual([result.wins,result.losses,result.extra,result.closeLosses],[1,0,2,2]);
  assert.deepEqual([result.gf,result.ga,result.shotsFor,result.shotsAgainst,result.tracked],[11,12,61,66,2]);
  assert.deepEqual([result.pp,result.ppo,result.conceded,result.pko],[2,5,2,8]);
  assert.equal(seasonOf("2027-06-11"),2026);
  assert.equal(seasonOf("2027-09-10"),2027);
});

test("scoring lead follows the selected club, excludes shootout winners and requires complete scoring sheets",()=>{
  const goal={player:"Forward",playerId:"f1",type:"goal" as const,team:"COL",score:[1,0],time:40,x:0,y:0,text:""};
  const match={...first,goals:[2,1],so:true,ot:true,events:[goal,{...goal,type:"shootout" as const}]};
  assert.deepEqual(scoringLead([match],"COL"),[{name:"Forward",id:"f1",goals:1}]);
  const tied={...match,so:false,events:[goal,{...goal,player:"Second",playerId:"f2"}]};
  assert.deepEqual(scoringLead([tied],"COL")?.map(s=>s.name),["Forward","Second"]);
  assert.equal(scoringLead([match,legacy],"COL"),undefined);
  assert.equal(scoringLead([match],"CAR"),undefined);
});

test("old archive joins an exact result only and hides the previous employer after a move",()=>{
  const game={user:"COL",schedule:[{...second,round:40,id:"r",result:second}],bracket:[],
    clubMatchHistory:[{...first,club:"CAR"},legacy,{...legacy,goals:[2,1]},{...legacy,date:"2026-12-22"},{...legacy,away:"MIN"}]};
  const matches=clubArchive(game);
  assert.deepEqual(matches.map(m=>m.shots),[undefined,undefined,[39,25]]);
  assert.equal(matches[2].kind,"regular");
  assert.equal(legacy.shots,undefined);
  assert.deepEqual(clubArchive({...game,user:"MIN"}).map(m=>m.away),["MIN"]);
});

test("matchday form uses each side's five latest completed league matches, even if they have not met recently",()=>{
  const schedule=[first,second,...Array.from({length:6},(_,i)=>({...second,away:"SJS",date:"2027-01-0"+(i+1)}))]
    .map((result,round)=>({id:String(round),round,home:result.home,away:result.away,result})).reverse();
  const data=recentMatchup({user:"COL",schedule},"CAR");
  assert.deepEqual(data.home.map(m=>m.date),[second.date,first.date]);
  assert.equal(data.away.length,5);
  assert.equal(data.away[0].date,"2027-01-06");
  assert.equal(data.meetings[0].date,second.date);
});
