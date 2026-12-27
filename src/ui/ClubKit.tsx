import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Shirt,LoaderCircle,X,Rotate3D,Search} from "lucide-react";
import {clubTitle} from "../engine/worldRules";
import type {Team} from "../engine/types";
import type {Locale} from "../i18n/locales";
import type {kitScene,TryOn} from "./kitScene";
import {mounted} from "./contentLibrary";

const terms:Record<Locale,string>={
 en:"3D uniforms|Home|Away|Skater|Goalie|Name|Number|Try on|Front|Back|Details|Close|3D preview unavailable",
 ru:"Форма 3D|Домашняя|Гостевая|Полевой|Вратарь|Фамилия|Номер|Примерить|Спереди|Сзади|Детали|Закрыть|Просмотр 3D недоступен",
 fr:"Maillots 3D|Domicile|Extérieur|Joueur|Gardien|Nom|Numéro|Essayer|Face|Dos|Détails|Fermer|Aperçu 3D indisponible",
 de:"Trikots in 3D|Heim|Auswärts|Feldspieler|Torwart|Name|Nummer|Anprobieren|Vorne|Hinten|Details|Schließen|3D-Ansicht nicht verfügbar",
 es:"Uniformes 3D|Local|Visitante|Jugador|Portero|Apellido|Dorsal|Probar|Frente|Espalda|Detalles|Cerrar|Vista 3D no disponible",
 it:"Divise 3D|Casa|Trasferta|Giocatore|Portiere|Cognome|Numero|Prova|Fronte|Retro|Dettagli|Chiudi|Vista 3D non disponibile",
 pt:"Equipamentos 3D|Casa|Fora|Jogador|Guarda-redes|Nome|Número|Experimentar|Frente|Costas|Detalhes|Fechar|Pré-visualização 3D indisponível",
 cs:"Dresy 3D|Domácí|Venkovní|Hráč|Brankář|Jméno|Číslo|Vyzkoušet|Zepředu|Zezadu|Detaily|Zavřít|Náhled 3D není k dispozici",
 sk:"Dresy 3D|Domáci|Vonkajší|Hráč|Brankár|Meno|Číslo|Vyskúšať|Spredu|Zozadu|Detaily|Zavrieť|Náhľad 3D nie je dostupný",
 sv:"Matchställ i 3D|Hemma|Borta|Utespelare|Målvakt|Namn|Nummer|Prova|Framifrån|Bakifrån|Detaljer|Stäng|3D-vyn saknas",
 no:"Drakter i 3D|Hjemme|Borte|Utespiller|Målvakt|Navn|Nummer|Prøv|Foran|Bak|Detaljer|Lukk|3D-visning er utilgjengelig",
 da:"Dragter i 3D|Hjemme|Ude|Markspiller|Målmand|Navn|Nummer|Prøv|Forfra|Bagfra|Detaljer|Luk|3D-visning er ikke tilgængelig",
 fi:"Peliasut 3D|Koti|Vieras|Kenttäpelaaja|Maalivahti|Nimi|Numero|Sovita|Edestä|Takaa|Tiedot|Sulje|3D-esikatselu ei ole käytettävissä",
 lv:"3D formas|Mājās|Viesos|Spēlētājs|Vārtsargs|Uzvārds|Numurs|Pielaikot|Priekšpuse|Aizmugure|Detaļas|Aizvērt|3D priekšskatījums nav pieejams",
 zh:"3D 球衣|主场|客场|球员|守门员|姓名|号码|试穿|正面|背面|细节|关闭|无法显示 3D 预览"
};

export function ClubKit({team,language}:{team:Team;language:Locale}){
  const [open,setOpen]=useState(false);
  if(!mounted("Gear"))return null;
  const t=(terms[language]??terms.en).split("|");
  return <>
    <button className="cc-kit-open" onClick={()=>setOpen(true)} aria-haspopup="dialog">
      <Shirt size={15}/>{t[0]}
    </button>
    {open&&createPortal(<Studio team={team} t={t} close={()=>setOpen(false)}/>,document.body)}
  </>;
}

function Studio({team,t,close}:{team:Team;t:string[];close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  const viewport=useRef<HTMLDivElement>(null);
  const engine=useRef<ReturnType<typeof kitScene>|undefined>(undefined);
  const [failed,fail]=useState(false);
  const [ready,loaded]=useState(false);
  const [kit,setKit]=useState<TryOn>({name:"Manager",number:27,road:false,goalie:false});
  const current=useRef(kit);
  useEffect(()=>{
    const dialog=modal.current!;
    dialog.showModal();
    let closed=false;
    void import("./kitScene").then(({kitScene})=>{
      if(closed)return;
      engine.current=kitScene(viewport.current!,team,()=>loaded(true),()=>fail(true));
      engine.current.dress(current.current);
    }).catch(()=>{if(!closed)fail(true)});
    return ()=>{closed=true;engine.current?.dispose();engine.current=undefined};
  },[team]);
  function choose(changes:Partial<TryOn>){
    const value={...current.current,...changes};
    setKit(value);
    loaded(false);
    current.current=value;
    engine.current?.dress(value);
  }
  return <dialog className="kit-studio" ref={modal} onClose={close} aria-label={t[0]} data-no-translate>
    <div className="kit-preview">
      <div className="kit-viewport" ref={viewport} aria-busy={!ready&&!failed} />
      {failed?<span role="alert">{t[12]}</span>:!ready?<LoaderCircle className="kit-spinner" size={26}/>:null}
      <div className="kit-angles">
        {[8,9,10].map(i=><button key={i} disabled={!ready} onClick={()=>engine.current?.cameraPosition(i===9,i===10)}>
          {i===10?<Search size={15}/>:i===8?<Rotate3D size={16}/>:null}{t[i]}
        </button>)}
      </div>
    </div>
    <aside>
      <button className="kit-close" aria-label={t[11]} onClick={()=>modal.current?.close()}><X size={18}/></button>
      <header><small>{t[0]}</small><h2>{clubTitle(team)}</h2></header>
      {(["road","goalie"] as const).map((field,i)=>
        <div className="kit-choice" key={field}>
          {[false,true].map((value,k)=>
            <button key={k} aria-pressed={kit[field]===value} onClick={()=>choose({[field]:value})}>{t[1+i*2+k]}</button>
          )}
        </div>)}
      <form onSubmit={e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        const name=String(data.get("name")).replace(/[^\p{L}\p{M} '-]/gu,"").trim()||"Manager";
        choose({name,number:Number(data.get("number"))});
        engine.current?.cameraPosition(true);
      }}>
        <label>{t[5]}<input name="name" autoComplete="off" maxLength={14} defaultValue={kit.name}/></label>
        <label>{t[6]}<input name="number" type="number" min={1} max={99} defaultValue={kit.number} required/></label>
        <button type="submit" disabled={!ready}>{t[7]}</button>
      </form>
    </aside>
  </dialog>
}
