import {bannerWords} from "./bannerWords";
import {useEffect,useReducer,useState} from "react";
import {Boxes,Check,LockKeyhole,FileCheck2,ChevronDown,TriangleAlert} from "lucide-react";
import type {Locale} from "../i18n/locales";
import {mounted,togglePack,type OptionalPack} from "./contentLibrary";

const labels:Record<Locale,string>={
 en:"Content packs|Equipment & skin|Movement|Arena sound|Arenas & locker rooms|League archive|Archive portraits|Offline photos & crests|Game files",
 ru:"Пакеты ресурсов|Экипировка и кожа|Движения|Звуки арены|Арены и раздевалки|Архив лиги|Портреты из архива|Фото и эмблемы офлайн|Основные файлы",
 de:"Inhaltspakete|Ausrüstung und Haut|Bewegungen|Arenasound|Arenen und Kabinen|Ligaarchiv|Archivporträts|Offline-Fotos und Logos|Spieldateien",
 fr:"Packs de contenu|Équipement et peau|Mouvements|Sons de la patinoire|Patinoires et vestiaires|Archives de la ligue|Portraits d’archives|Photos et logos hors ligne|Fichiers du jeu",
 es:"Paquetes de contenido|Equipación y piel|Movimientos|Sonido del estadio|Estadios y vestuarios|Archivo de la liga|Retratos del archivo|Fotos y escudos sin conexión|Archivos del juego",
 it:"Pacchetti di contenuti|Equipaggiamento e pelle|Movimenti|Audio dell’arena|Arene e spogliatoi|Archivio della lega|Ritratti d’archivio|Foto e stemmi offline|File del gioco",
 pt:"Pacotes de conteúdo|Equipamento e pele|Movimentos|Som da arena|Arenas e vestiários|Arquivo da liga|Retratos do arquivo|Fotos e emblemas offline|Ficheiros do jogo",
 cs:"Balíčky obsahu|Výstroj a pleť|Pohyby|Zvuky arény|Arény a šatny|Archiv ligy|Archivní portréty|Fotografie a znaky offline|Herní soubory",
 sk:"Balíky obsahu|Výstroj a pokožka|Pohyby|Zvuky arény|Arény a šatne|Archív ligy|Archívne portréty|Fotky a znaky offline|Súbory hry",
 sv:"Innehållspaket|Utrustning och hud|Rörelser|Arenaljud|Arenor och omklädningsrum|Ligaarkiv|Arkivporträtt|Foton och märken offline|Spelfiler",
 no:"Innholdspakker|Utstyr og hud|Bevegelser|Arenalyder|Arenaer og garderober|Ligaarkiv|Arkivportretter|Bilder og logoer uten nett|Spillfiler",
 da:"Indholdspakker|Udstyr og hud|Bevægelser|Arenalyde|Arenaer og omklædningsrum|Ligaarkiv|Arkivportrætter|Billeder og logoer offline|Spilfiler",
 fi:"Sisältöpaketit|Varusteet ja iho|Liikkeet|Areenan äänet|Areenat ja pukuhuoneet|Liiga-arkisto|Arkistokuvat|Kuvat ja logot offline|Pelitiedostot",
 lv:"Satura pakotnes|Ekipējums un āda|Kustības|Arēnas skaņas|Arēnas un ģērbtuves|Līgas arhīvs|Arhīva portreti|Foto un logotipi bezsaistē|Spēles faili",
 zh:"资源包|装备和皮肤|动作|球馆声音|球馆和更衣室|联赛档案|历史球员照片|离线照片与队徽|游戏文件"
};

const ice:Record<Locale,string>={
 en:"Ice surface",ru:"Рельеф льда",de:"Eisfläche",fr:"Surface de glace",es:"Superficie del hielo",it:"Superficie del ghiaccio",pt:"Superfície do gelo",
 cs:"Povrch ledu",sk:"Povrch ľadu",sv:"Isyta",no:"Isflate",da:"Isflade",fi:"Jään pinta",lv:"Ledus virsma",zh:"冰面细节"
};
const options:OptionalPack[]=["Gear","Motion","Sound","Rinks","History","Alumni","Media","Ice","Banners"];
const integrity:Record<Locale,string>={
 en:"Verify files|Stop|All files verified|Restore from the ZIP and restart the game|Could not verify files",
 ru:"Проверить файлы|Остановить|Все файлы в порядке|Восстановите из ZIP и перезапустите игру|Не удалось проверить файлы",
 de:"Dateien prüfen|Stoppen|Alle Dateien in Ordnung|Aus dem ZIP wiederherstellen und Spiel neu starten|Prüfung fehlgeschlagen",
 fr:"Vérifier les fichiers|Arrêter|Fichiers vérifiés|Restaurez ces fichiers depuis le ZIP et relancez le jeu|Échec de la vérification",
 es:"Verificar archivos|Detener|Archivos verificados|Recupera estos archivos del ZIP y reinicia el juego|Error de verificación",
 it:"Verifica file|Interrompi|File verificati|Ripristina dallo ZIP e riavvia il gioco|Verifica non riuscita",
 pt:"Verificar ficheiros|Parar|Ficheiros verificados|Restaura a partir do ZIP e reinicia o jogo|Não foi possível verificar",
 cs:"Ověřit soubory|Zastavit|Soubory jsou v pořádku|Obnovte ze ZIP a restartujte hru|Kontrola se nezdařila",
 sk:"Overiť súbory|Zastaviť|Súbory sú v poriadku|Obnovte zo ZIP a reštartujte hru|Kontrola zlyhala",
 sv:"Verifiera filer|Stoppa|Alla filer har verifierats|Återställ från ZIP-filen och starta om spelet|Verifieringen misslyckades",
 no:"Sjekk filer|Stopp|Alle filene er i orden|Gjenopprett fra ZIP-filen og start spillet på nytt|Kontrollen mislyktes",
 da:"Kontrollér filer|Stop|Alle filer er i orden|Gendan fra ZIP-filen, og genstart spillet|Kontrollen mislykkedes",
 fi:"Tarkista tiedostot|Pysäytä|Tiedostot ovat kunnossa|Palauta ZIP-tiedostosta ja käynnistä peli uudelleen|Tarkistus epäonnistui",
 lv:"Pārbaudīt failus|Apturēt|Visi faili pārbaudīti|Atjaunojiet no ZIP faila un pārstartējiet spēli|Neizdevās pārbaudīt failus",
 zh:"验证文件|停止|全部文件正常|从 ZIP 恢复以下文件并重新启动游戏|文件验证失败"
};
type PackScan={percent:number; pack?:string; errors?:string[];unavailable?:boolean};
type DesktopHost=EventTarget & {postMessage:(command:"check-packs"|"stop-check")=>void};
function IntegrityCheck({language}:{language:Locale}){
  const [scan,setScan]=useState<PackScan>();
  const desktop=window as Window & {chrome?:{webview?:DesktopHost};hmPackIssues?:string[]};
  const host=desktop.chrome?.webview;
  const status=(integrity[language]??integrity.en).split("|");
  useEffect(()=>{
    if(!host)return;
    const accept=(event:Event)=>{
      const {data}=event as MessageEvent;
      if(data?.kind==="packs")setScan(active=>active?data:undefined);
    };
    host.addEventListener("message",accept);
    return ()=>{host.removeEventListener("message",accept);host.postMessage("stop-check")};
  },[host]);
  if(!host)return null;
  const running=scan&&scan.percent<100;
  const missing=[...new Set([...(desktop.hmPackIssues??[]),...(scan?.errors??[])])];
  return <div className="pack-check">
    <button type="button" onClick={()=>{
      setScan(running?undefined:{percent:0});
      host.postMessage(running?"stop-check":"check-packs");
    }}><FileCheck2 size={16}/>{status[running?1:0]}</button>
    {running?<><progress max="100" value={scan.percent} aria-label={status[0]}/><span>{scan.pack} {scan.percent}%</span></>:
      <span role="status" className={missing.length||scan?.unavailable?"damaged":""}>
        {missing.length?<>{status[3]} · {missing.map(name=>name+".hmp").join(", ")}</>:scan?status[scan.unavailable?4:2]:null}
      </span>}
  </div>;
}
export function ResourceSettings({language,compact=false}:{language:Locale;compact?:boolean}){
  const [,refresh]=useReducer(v=>v+1,0);
  const [expanded,setExpanded]=useState(false);
  const bytes=typeof window!=="undefined"&&window.hmPackSizes;
  if(!bytes)return null;
  const total=Object.values(bytes).reduce((a,b)=>a+b,0);
  const core=total-options.reduce((v,k)=>v+(bytes[k]??0),0);
  const t=(labels[language]??labels.en).split("|");
  const size=(n:number)=>n>=1e9?(n/1e9).toFixed(2)+" GB":(n/1e6).toFixed(1)+" MB";
  const issues=(window as Window & {hmPackIssues?:string[]}).hmPackIssues;
  const heading=<>{issues?.length?<TriangleAlert size={19} aria-label={issues.join(", ")}/>:<Boxes size={20}/>}<strong>{t[0]}</strong><span>{size(total)}</span></>;
  return <section className="resource-catalog" data-no-translate lang={language}>
    {compact?<button type="button" className="pack-expander" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {heading}<ChevronDown size={16}/></button>:<header>{heading}</header>}
    {(!compact||expanded)&&<>
    <div className="pack-list">
      {options.map((key,i)=>{
        if(!bytes[key])return null;
        const enabled=mounted(key),related=key==="Alumni"&&!mounted("History");
        const label=<><span>{key==="Banners"?bannerWords(language)[0]:key==="Ice"?ice[language]+" · 4K":t[i+1]}<small>{key}.hmp</small></span><b>{size(bytes[key])}</b></>;
        return key==="Media"?<div key={key}>{label}<LockKeyhole size={15}/></div>:
          <button key={key} role="switch" aria-checked={enabled&&!related} disabled={related}
            onClick={()=>{togglePack(key);refresh()}}>
            {label}<i>{enabled&&!related&&<Check size={14}/>}</i>
          </button>
      })}
      <div><span>{t[8]}</span><b>{size(core)}</b><LockKeyhole size={15}/></div>
    </div>
    <IntegrityCheck language={language}/>
    </>}
  </section>;
}

