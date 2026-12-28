import { useState, useRef, useEffect } from "react";
import { ArrowUpRight, MessagesSquare, Mic2, ChevronDown } from "lucide-react";
import { type Interview, roundTable, type Room, type Decisions } from "../engine/interviews/branching";
import { ui } from "../engine/interviews/shared";

export default function Discussion({room,path,lang,speaker,onFinish}:{
  room:Room; path:Interview; lang:"ru"|"en";speaker:string;onFinish:(answers:Decisions)=>void;
}){
  const [picked,choose]=useState<number[]>([]);
  const ref=useRef<HTMLDetailsElement>(null);
  const completed=useRef(false);
  const {lines,options}=roundTable(room,path,picked);
  const Icon=room==="press"?Mic2:MessagesSquare;
  const question=lines.at(-1)!;
  useEffect(()=>{
    if(!picked.length)return;
    const node=ref.current?.querySelector<HTMLElement>(".deep-choices button");
    node?.focus({preventScroll:true});
    ref.current?.scrollIntoView?.({block:"nearest"});
  },[picked]);
  return <details className="deep-talk" ref={ref}>
    <summary>
      <span className="deep-heading"><Icon size={17}/>{ui[room==="press"?1:0][lang]}
        <span translate="no">{speaker}</span><ChevronDown size={16}/></span>
      <strong>{lines[0][lang]}</strong>
    </summary>
    {picked.length>0&&<div className="deep-thread" aria-live="polite">
      {lines.slice(1).map((text,i)=><p key={i} className={i%2?"deep-question":"deep-answer"}>
        {i%2?<b translate="no">{speaker}</b>:<ArrowUpRight size={14}/>}{text[lang]}
      </p>)}
    </div>}
    <div className="deep-step">
      <span>{ui[picked.length===2?6:2][lang]}</span>
      <b>{picked.length+1} / 3</b>
    </div>
    <div className="deep-choices" role="group" aria-label={question[lang]}>
      {options.map((text,i)=><button type="button" key={text.en} onClick={()=>{
        if(completed.current)return;
        if(picked.length===2){
          completed.current=true;
          onFinish([picked[0],picked[1],i]);
        } else choose([...picked,i]);
      }}><small>0{i+1}</small><span>{text[lang]}</span></button>)}
    </div>
  </details>;
}
