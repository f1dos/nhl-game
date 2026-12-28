import React from "react";
import {LockKeyhole, ShieldCheck} from "lucide-react";
import {agentProtection,meetsProtection,protectionFor,protectionYear,vetoes,type ProtectionView,type TradeProtection} from "../engine/tradeProtection";
import type {Game,Player} from "../engine/types";

const labels={
  en:"Trade protection|None|Full veto|Specific teams|Player requires|Accept terms|Blocked teams|Allowed teams only|Clubs simulated for this save|From|No AHL assignment|Next contract|Trade blocked|List and size simulated",
  ru:"Запрет на обмен|Без запрета|Полный запрет|Отдельные клубы|Требование игрока|Принять условия|Обмен запрещён|Обмен только в эти клубы|Клубы смоделированы для этой карьеры|С сезона|Нельзя отправить в АХЛ|Следующий контракт|Обмен запрещён|Состав и размер списка смоделированы",
  cs:"Zákaz výměny|Bez omezení|Úplný zákaz|Vybrané kluby|Požadavek hráče|Přijmout podmínky|Zakázané kluby|Pouze povolené kluby|Kluby byly vygenerovány pro tuto kariéru|Od sezóny|Bez přeřazení do AHL|Příští smlouva|Výměna zakázána|Seznam i počet klubů jsou simulované",
  sk:"Zákaz výmeny|Bez obmedzenia|Úplný zákaz|Vybrané kluby|Požiadavka hráča|Prijať podmienky|Zakázané kluby|Len povolené kluby|Kluby sú vygenerované pre túto kariéru|Od sezóny|Bez preradenia do AHL|Ďalšia zmluva|Výmena zakázaná|Zoznam aj počet klubov sú simulované",
  sv:"Trejdskydd|Inget|Fullt skydd|Utvalda klubbar|Spelarens krav|Godta villkoren|Spärrade klubbar|Endast dessa klubbar|Klubbar simulerade i denna karriär|Från|Ingen nedflyttning till AHL|Nästa kontrakt|Trejd blockerad|Lista och antal simulerade",
  fi:"Siirtokielto|Ei rajoituksia|Täysi kielto|Valitut seurat|Pelaajan vaatimus|Hyväksy ehdot|Kielletyt seurat|Vain nämä seurat|Seurat arvottu tätä uraa varten|Alkaen|Ei siirtoa AHL:ään|Seuraava sopimus|Siirto estetty|Lista ja seurojen määrä simuloitu",
  da:"Beskyttelse mod bytte|Ingen|Fuldt veto|Udvalgte klubber|Spillerens krav|Acceptér vilkår|Blokerede klubber|Kun tilladte klubber|Klubber simuleret i denne karriere|Fra|Ingen flytning til AHL|Næste kontrakt|Bytte blokeret|Liste og antal simuleret",
  no:"Byttevern|Ingen|Fullt veto|Utvalgte klubber|Spillerens krav|Godta vilkår|Blokkerte klubber|Kun disse klubbene|Klubber simulert i denne karrieren|Fra|Ingen flytting til AHL|Neste kontrakt|Bytte blokkert|Liste og antall simulert",
  de:"Tradeschutz|Keiner|Volles Veto|Bestimmte Clubs|Spielerforderung|Bedingungen annehmen|Gesperrte Clubs|Nur diese Clubs|Clubs für diese Karriere simuliert|Ab|Keine Versetzung in die AHL|Nächster Vertrag|Trade gesperrt|Liste und Anzahl simuliert",
  fr:"Protection contre les échanges|Aucune|Veto total|Clubs précis|Exigence du joueur|Accepter les conditions|Clubs refusés|Clubs autorisés uniquement|Clubs simulés pour cette carrière|Dès|Aucune affectation en AHL|Prochain contrat|Échange bloqué|Liste et nombre simulés",
  it:"Blocco degli scambi|Nessuno|Veto totale|Club specifici|Richiesta del giocatore|Accetta condizioni|Club esclusi|Solo questi club|Club simulati per questa carriera|Da|Nessun trasferimento in AHL|Prossimo contratto|Scambio bloccato|Elenco e numero simulati",
  es:"Protección contra traspasos|Ninguna|Veto total|Clubes concretos|Exigencia del jugador|Aceptar condiciones|Clubes vetados|Solo estos clubes|Clubes simulados para esta carrera|Desde|Sin traslado a la AHL|Próximo contrato|Traspaso bloqueado|Lista y cantidad simuladas",
  pt:"Proteção contra trocas|Nenhuma|Veto total|Clubes específicos|Exigência do jogador|Aceitar condições|Clubes vetados|Apenas estes clubes|Clubes simulados nesta carreira|A partir de|Sem transferência para a AHL|Próximo contrato|Troca bloqueada|Lista e número simulados",
  lv:"Maiņas aizliegums|Nav|Pilnīgs aizliegums|Noteikti klubi|Spēlētāja prasība|Pieņemt nosacījumus|Aizliegtie klubi|Tikai šie klubi|Klubi simulēti šai karjerai|No|Nevar nosūtīt uz AHL|Nākamais līgums|Maiņa aizliegta|Saraksts un skaits simulēti",
  zh:"交易保护|无限制|完全禁止交易|指定球队|球员要求|接受条件|禁止交易至|仅可交易至|球队名单为本存档模拟生成|生效赛季|不可下放至 AHL|下一份合同|禁止交易|名单及数量均为模拟生成",
};
const words=(g:Game)=>(labels[g.language]??labels.en).split("|");
const season=(year:number)=>year+"/"+String(year+1).slice(-2);
const name=(g:Game,id:string)=>{const t=g.teams.find(x=>x.id===id);return t?t.city+" "+t.name:id};
const type=(v:ProtectionView)=>v.kind+(v.noMinors&&v.kind!=="NMC"?" + NMC":"");

export function ProtectionNote({g,p,terms,next=false}:{g:Game;p?:Player;terms?:TradeProtection;next?:boolean}){
  if(g.competition)return null;
  let v=p?protectionFor(g,p):undefined;
  const clause=terms??p?.tradeProtection;
  let starts=clause?.starts;
  if(clause&&!v)v={...clause,allowed:false,noMinors:clause.kind==="NMC",simulated:false};
  if(!v&&p&&p.contractSource==="capwages"){
    for(let i=1;i<p.years;i++){
      const year=g.year+i;
      v=protectionFor({...g,year},p,year+"-09-01");
      if(v){starts=year;break}
    }
  }
  if(!v)return null;
  const w=words(g);
  return <div className="nt-note">
    <strong><ShieldCheck size={14}/>{type(v)} · {v.kind==="M-NTC"?(v.allowed?w[7]:w[6])+" ("+v.teams.length+")":w[2]}</strong>
    {(next||starts&&starts>g.year)&&<small>{next?w[11]+" · ":""}{starts?w[9]+" "+season(starts):""}</small>}
    {v.teams.length>0&&<div>{v.teams.map(id=><abbr key={id} title={name(g,id)}>{id}</abbr>)}</div>}
    {v.noMinors&&<small>{w[10]}</small>}
    {v.simulated&&<small>{v.unknownCount?w[13]:w[8]}</small>}
  </div>;
}

export function ProtectionBadge({g,v,to}:{g:Game;v:ProtectionView;to:string}){
  const w=words(g),denied=vetoes(v,to);
  const title=[denied?w[12]+" · "+to:"",v.teams.length?(v.allowed?w[7]:w[6])+" · "+v.teams.join(", "):w[2],
    v.noMinors?w[10]:"",v.simulated?w[v.unknownCount?13:8]:""].filter(Boolean).join("\n");
  return <span className={"nt-badge"+(denied?" veto":"")} title={title}>
    {denied&&<LockKeyhole size={10}/>}{type(v)}{v.teams.length?" · "+v.teams.length:""}
  </span>;
}

export function ProtectionField({g,p,years,firstYear,value,onChange,disabled=false}:{
  g:Game;p:Player;years:number;firstYear:number;value?:TradeProtection;
  onChange:(v?:TradeProtection)=>void;disabled?:boolean
}){
  if(g.competition)return null;
  if(disabled)return <ProtectionNote g={g} terms={value} next/>;
  const starts=protectionYear(g,p,firstYear);
  if(starts>=firstYear+years)return null;
  const wanted=agentProtection(g,p,g.user,years,firstYear);
  const w=words(g),accepted=meetsProtection(wanted,value);
  return <div className="nt-editor">
    <div className="nt-line"><strong><ShieldCheck size={16}/> {w[0]}</strong>
      <select aria-label={w[0]} value={value?.kind??""} onChange={e=>{
        const kind=e.target.value as TradeProtection["kind"]|"";
        onChange(kind?{kind,starts,teams:kind==="M-NTC"&&wanted?.kind==="M-NTC"?[...wanted.teams]:[]}:undefined);
      }}>
        <option value="">{w[1]}</option><option value="NTC">{w[2]} · NTC</option>
        <option value="M-NTC">{w[3]} · M-NTC</option><option value="NMC">{w[2]} + AHL · NMC</option>
      </select>
    </div>
    {wanted&&<div className={"nt-ask"+(accepted?" met":"")}>
      <span>{w[4]} · {wanted.kind==="NTC"?w[2]:w[6]+" · "+wanted.teams.join(", ")}</span>
      {!accepted&&<button type="button" onClick={()=>onChange(wanted)}>{w[5]}</button>}
    </div>}
    {value?.kind==="M-NTC"&&<div className="nt-clubs">{g.teams.filter(t=>t.id!==g.user).sort((a,b)=>a.id.localeCompare(b.id)).map(t=>{
      const chosen=value.teams.includes(t.id);
      return <button type="button" key={t.id} title={name(g,t.id)} aria-pressed={chosen}
        onClick={()=>onChange({...value,teams:chosen?value.teams.filter(id=>id!==t.id):[...value.teams,t.id]})}>{t.id}</button>
    })}</div>}
    {(value||wanted)&&<small>{w[9]} {season(starts)}{value?.kind==="NMC"?" · "+w[10]:""}{value?.kind==="M-NTC"?" · "+w[6]+" ("+value.teams.length+")":""}</small>}
  </div>;
}
