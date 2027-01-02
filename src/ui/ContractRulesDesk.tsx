import {useState} from "react";
import {ArrowRight, CalendarClock, ShieldCheck, Timer} from "lucide-react";
import {Crest} from "./components";
import {PlayerPortrait} from "./PlayerCard";
import {amountProps} from "./PaySource";
import {funds} from "../engine/europePay";
import {transferAccount} from "../engine/leagueMarket";
import {answerSheet,liveBid,nextMarketDay,qualifyingOffer,sheetQuote,submitSheet,summerDate,summerRoom} from "../engine/offerSheets";
import {claimBlock,claimWaiver,waiverPlayer,closeBuyoutDay} from "../engine/waivers";
import {textFor} from "../engine/text";
import type {Game,Player} from "../engine/types";
import type {Extras} from "../engine/contractExtras";
import {checkedExtras} from "../engine/contractExtras";

type Props={game:Game;edit:(fn:(g:Game)=>void)=>void};

export function OptionalTerms({g,p,salary,extras,onChange,disabled,renewal}:{
  g:Game;p:Player;salary:number;extras?:Extras;onChange:(v:Extras)=>void;disabled:boolean;renewal:boolean
}){
  const l=textFor(g), t=g.teams.find(t=>t.id===g.user)!;
  const bonus=extras?.bonus??0,fee=extras?.playerExit??0;
  let issue="";
  try{checkedExtras(g,t,p,salary,extras,renewal)}catch(e){issue=(e as Error).message}
  return <details className="cr-extra" key={p.id} open={disabled&&(bonus>0||fee>0)||undefined}>
    <summary>{l("Дополнительные условия","Additional terms")} <strong>{bonus>0?funds(bonus,g):""}{fee>0?" · "+funds(fee,g):""}</strong></summary>
    <div className="neg-terms">
      <label><small>{g.competition?l("Подъёмные · €","Signing fee · €"):l("Бонус за сезон · млн $","Annual signing bonus · $M")}</small>
        <input aria-label="Signing bonus" disabled={disabled} {...amountProps(g,bonus,v=>onChange({...extras,bonus:v}),0,.01,salary)}/></label>
      {g.competition?<label><small>{l("Выкуп игроком · €","Player exit fee · €")}</small>
        <input aria-label="Player exit fee" disabled={disabled} {...amountProps(g,fee,v=>onChange({...extras,playerExit:v}),0,.01,salary*4)}/></label>:
      <label><small>{l("Базовый оклад","Base salary")}</small><strong>{funds(salary-bonus,g)}</strong></label>}
    </div>
    <p>{g.competition?l("Клуб выплачивает подъёмные один раз. Выкуп оплачивает сам игрок при согласованном уходе. Остаток трансферного бюджета","The club pays the signing fee once. The player pays the exit fee on agreed termination. Transfer funds left")+" · "+funds(transferAccount(g,t).available-bonus,g):
    l("Бонус входит в AAV и сохраняется при выкупе клубом.","The bonus is included in AAV and remains payable after a club buyout.")}</p>
    {issue&&<p role="alert">{issue}</p>}
  </details>;
}

export function Wire({game:g,edit}:Props){
  const l=textFor(g),entries=g.waivers??[];
  return <section className="cr-panel">
    <header><Timer/><div><h2>{l("Драфт отказов","Waiver wire")}</h2><p>{l("Сутки на заявку. Победитель принимает контракт целиком. Без заявок игрок уходит в АХЛ или, при безусловных отказах, получает выкуп.","Claims close after one day. The winning club takes the whole contract. Unclaimed players go to the AHL or receive a buyout on unconditional waivers.")}</p></div></header>
    {entries.some(w=>w.buyout)&&<button onClick={()=>edit(closeBuyoutDay)}>{l("Подождать сутки","Advance one day")}</button>}
    <label className="cr-watch">{l("Останавливать симуляцию","Pause simulation")}
      <select value={g.waiverWatch??"off"} onChange={e=>{const value=e.currentTarget.value as Game["waiverWatch"];edit(d=>{d.waiverWatch=value})}}>
        <option value="off">{l("Не останавливать","Never")}</option>
        <option value="fit">{l("Если игрок усилит состав и есть место под потолком","For affordable upgrades")}</option>
        <option value="all">{l("При каждом новом игроке","For every new listing")}</option>
      </select>
    </label>
    {!entries.length&&<p className="cr-empty">{l("Сейчас на драфте отказов нет игроков.","No players are on waivers today.")}</p>}
    {entries.map(w=>{
      const p=waiverPlayer(g,w);
      if(!p)return null;
      const mine=w.owner===g.user,claimed=w.claims.includes(g.user),issue=claimBlock(g,w,g.user);
      return <article key={p.id} className="cr-line"><PlayerPortrait player={p} size={56}/>
        <div><b>{p.name}</b><small>{w.owner} · {p.pos} · {p.ovr} OVR</small></div>
        <div><b>{funds(p.salary,g)} × {p.years-Number(!!w.buyout)}</b><small>{w.buyout?l("Выкуп","Buyout")+" · ":""}{l("До","Closes")} {w.deadline}</small></div>
        {!mine&&<div><b>#{w.order.filter(id=>id!==w.owner).indexOf(g.user)+1}</b><small>{l("Ваш приоритет","Your priority")}</small></div>}
        {mine?<span>{l("Ждём решения","Awaiting decision")}</span>:<button className="primary" disabled={claimed||!!issue}
          onClick={()=>edit(d=>claimWaiver(d,p.id))}>{claimed?l("Заявка подана","Claim submitted"):issue||l("Забрать контракт","Submit claim")}</button>}
      </article>
    })}
  </section>;
}
export function SheetDesk({game:g,edit}:Props){
  const l=textFor(g),m=g.summerMarket,t=g.teams.find(q=>q.id===g.user)!;
  const [id,setId]=useState(""),[years,setYears]=useState(3),[value,setValue]=useState<number>(),[confirm,setConfirm]=useState(false);
  const [bonus,setBonus]=useState(0);
  const list=g.teams.flatMap(owner=>[...owner.players,...owner.farm??[]]
    .filter(p=>m?.qualified.includes(p.id)&&!p.extension&&!liveBid(g,p.id)).map(p=>({p,owner}))).sort((a,b)=>b.p.ovr-a.p.ovr);
  const choices=list.filter(x=>x.owner!==t),own=list.filter(x=>x.owner===t);
  const row=choices.find(x=>x.p.id===id)??choices[0];
  const salary=value??(row?sheetQuote(g,row.owner,row.p,0,years).ask:0);
  const q=row&&sheetQuote(g,row.owner,row.p,salary,years,g.user,bonus);
  const price=(p:Player)=>funds(qualifyingOffer(g,p),g);
  return <section className="cr-panel">
    <header><ShieldCheck/><div><h2>{l("Оффер-шиты","Offer sheets")}</h2><p>{l("После драфта можно подписать предложение с ограниченно свободным агентом. У его клуба семь дней на повтор условий. Иначе он получает ваши пики.","After the draft, a qualified restricted free agent can sign an offer sheet. His club has seven days to match or take your picks.")}</p></div></header>
    {!m?<p className="cr-empty">{l("Рынок откроется после завершения драфта НХЛ.","The market opens after the NHL draft.")}</p>:<>
      <div className="cr-line"><CalendarClock/><strong>{summerDate(g)}</strong>
        <span>{l("Доступно","Cap room")} · {funds(summerRoom(g,t),g)}</span>
        {m.sheets.some(s=>!s.result)&&<button disabled={m.sheets.some(s=>s.owner===t.id&&!s.result&&s.due===m.day+1)} onClick={()=>edit(nextMarketDay)}>{l("Следующий день","Next day")} <ArrowRight size={14}/></button>}
      </div>
      {m.sheets.map(s=><article key={s.player} className="cr-line">
        <div><b>{s.name}</b><small>{s.owner} → {s.bidder} · {funds(s.salary,g)} × {s.years}</small>
          {!!s.bonus&&<small>{l("Включая бонус за год","Includes annual bonus")} · {funds(s.bonus,g)}</small>}</div>
        <div>{s.picks.join(" · ")||l("Без пиков","No picks")}<small>{l("Срок ответа","Match by")} {summerDate(g,s.due)}</small></div>
        {s.result?<strong>{s.result==="matched"?l("Условия повторены","Matched"):s.result==="released"?l("Игрок переходит","Player transferred"):l("Аннулировано","Void")}</strong>:
          s.owner===t.id?<><button disabled={summerRoom(g,t)<s.salary} className="primary" onClick={()=>edit(d=>answerSheet(d,s.player,true))}>{l("Повторить условия","Match terms")}</button>
          <button onClick={()=>edit(d=>answerSheet(d,s.player,false))}>{l("Отпустить игрока","Let player go")}</button></>:<span>{l("Осталось дней","Days left")} · {s.due-m.day}</span>}
      </article>)}
      {row&&q?<div className="cr-offer">
        <div className="cr-line"><Crest team={row.owner} size={58}/><PlayerPortrait player={row.p} size={60}/>
         <label><small>{l("Доступные игроки","Eligible RFAs")} · {choices.length}</small><select aria-label="Restricted free agent" value={row.p.id} onChange={e=>{setConfirm(false);setId(e.target.value);setValue(undefined);setBonus(0)}}>
           {choices.map(({p,owner})=><option key={p.id} value={p.id}>{owner.id} · {p.name} · {p.pos} · {p.ovr} OVR</option>)}
         </select></label></div>
        <div className="cr-line">
          <label><small>{l("Зарплата с бонусом","Total AAV")} · $M</small><input type="number" aria-label="Offer sheet salary" min={q.ask} step=".001" value={salary} onChange={e=>{setValue(+e.target.value);setConfirm(false)}}/></label>
          <label><small>{l("Из неё бонус за год","Of which annual bonus")} · $M</small><input type="number" aria-label="Offer sheet annual bonus" min={0} step=".001" value={bonus} onChange={e=>{setBonus(+e.target.value);setConfirm(false)}}/></label>
          <label><small>{l("Срок, лет","Years")}</small><select aria-label="Offer sheet years" value={years} onChange={e=>{setYears(+e.target.value);setConfirm(false)}}>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label>
          <div><small>{l("Запрос агента","Agent asks")}</small><b>{funds(q.ask,g)}</b></div>
          <div><small>{l("Для компенсации","Compensation AAV")}</small><b>{funds(q.value,g)}</b></div>
        </div>
        <div className="cr-line"><div><small>{l("Пики в случае перехода","Picks on transfer")}</small><b>{q.rounds.length?q.rounds.map((r,i)=>{
          const pick=q.picks.filter(p=>p.round===r)[q.rounds.slice(0,i).filter(n=>n===r).length];
          return (pick?.year??l("Не хватает","Missing"))+" · R"+r;
        }).join(" / "):l("Без компенсации","No compensation")}</b></div>
          {q.issue?<span role="alert">{q.issue}</span>:<button className="primary" onClick={()=>{
            if(!confirm)return setConfirm(true);
            edit(d=>submitSheet(d,row.p.id,salary,years,d.user,bonus));setValue(undefined);setBonus(0);setConfirm(false);setId("");
          }}>{confirm?l("Подтвердить без права отзыва","Confirm binding offer"):l("Предложить контракт","Send offer sheet")}</button>}
        </div>
      </div>:<p>{l("Нет доступных игроков.","No eligible players.")}</p>}
      <details className="cr-extra"><summary>{l("Квалификационные предложения клуба","Your qualifying offers")} · {own.length}</summary>
        <p>{l("Без продления или оффер-шита игрок примет годовое предложение, если позволяет бюджет.","Without an extension or offer sheet, players accept a one-year tender if cap space permits.")}</p>
        {own.map(({p})=><div key={p.id} className="cr-line"><b>{p.name}</b><span>{p.pos} · {p.ovr} OVR</span><strong>{price(p)}</strong></div>)}
      </details>
    </>}
  </section>;
}
