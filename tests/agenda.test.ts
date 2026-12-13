import {strict as assert} from "node:assert";
import test from "node:test";
import {dailyAgenda,expiredNotice,needsDecision} from "../src/engine/agenda";
import {deadlineGroup} from "../src/engine/careerDesk";
import type {Game,ManagementEvent} from "../src/engine/types";

const today = "2027-09-15";
const message = (fields:Partial<ManagementEvent>):ManagementEvent => ({
  id:"1", title:"Trade offer", date:"2027-09-10", category:"trade",
  action:"trades", priority:"high", body:"", read:false, resolved:false,
  responseDue:today, requiresResponse:true, ...fields,
});

test("the reply deadline includes the entire day, old board warnings expire",()=>{
  const proposal=message({});
  assert(needsDecision(proposal,today));
  assert.equal(deadlineGroup(proposal,today),0);
  assert(!needsDecision(proposal,"2027-09-16"));
  const warning=message({action:"strategy",title:"Final warning",responseDue:"2026-12-10"});
  assert(expiredNotice(warning,today));
  assert.equal(deadlineGroup(warning,today),3);
  for(const title of ["Утвердите стратегию франшизы","Approve the franchise strategy"]){
    assert(needsDecision({...warning,title},today));
  }
  assert(needsDecision({...warning,action:"leadership"},today));
  const letter={...warning,replies:[{id:"a",label:"Reply"}]};
  assert(needsDecision(letter,today));
  assert(!needsDecision({...letter,replyId:"a"},today));
});

test("the home page counts actionable decisions before limiting the preview",()=>{
  const events=[
    message({id:"old",responseDue:"2027-09-14"}),
    message({id:"future",date:"2027-09-18"}),
    message({id:"done",resolved:true}),
    message({id:"urgent",priority:"critical",read:true}),
    message({id:"later",responseDue:"2027-09-17"}),
    message({id:"today"}),
    message({id:"tomorrow",responseDue:"2027-09-16"}),
  ];
  const {count,items}=dailyAgenda({calendar:{date:today},user:"TOR",events} as Game);
  assert.equal(count,4);
  assert.deepEqual(items.map(e=>e.id),["urgent","today","tomorrow"]);
  assert.equal(events[0].id,"old");
});
