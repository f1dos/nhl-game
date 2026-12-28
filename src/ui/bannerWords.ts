import type {Locale} from "../i18n/locales";

const copy:Record<Locale,string>={
  ru:"Клубные вымпелы|История клуба|Все сезоны|Титулы|Финал|Чемпион|Архив лиги|Моя карьера|Текущий сезон|Нет титулов за этот период|Закрыть|Обмены для разгрузки ведомости|Место под потолком|Архив недоступен|Загрузка архива…",
  en:"Club pennants|Club history|All seasons|Titles|Final|Champion|League archive|My career|Current season|No titles in this period|Close|Cap relief trades|Cap space freed|Archive unavailable|Loading archive…",
  de:"Vereinswimpel|Vereinsgeschichte|Alle Spielzeiten|Titel|Finale|Meister|Ligaarchiv|Meine Karriere|Aktuelle Saison|Keine Titel in diesem Zeitraum|Schließen|Trades zur Gehaltsentlastung|Freigewordener Spielraum|Archiv nicht verfügbar|Archiv wird geladen…",
  fr:"Fanions du club|Histoire du club|Toutes les saisons|Titres|Finale|Champion|Archives de la ligue|Ma carrière|Saison en cours|Aucun titre sur cette période|Fermer|Échanges pour alléger la masse salariale|Marge dégagée|Archives indisponibles|Chargement des archives…",
  sv:"Klubbvimplar|Klubbhistoria|Alla säsonger|Titlar|Final|Mästare|Ligaarkiv|Min karriär|Pågående säsong|Inga titlar under perioden|Stäng|Byten för att frigöra löneutrymme|Frigjort löneutrymme|Arkivet är inte tillgängligt|Hämtar arkivet…",
  no:"Klubbvimpler|Klubbhistorie|Alle sesonger|Titler|Finale|Mester|Ligaarkiv|Min karriere|Pågående sesong|Ingen titler i perioden|Lukk|Bytter for å frigjøre lønnsmidler|Frigjort lønnsrom|Arkivet er utilgjengelig|Laster arkivet…",
  da:"Klubvimpler|Klubhistorie|Alle sæsoner|Titler|Finale|Mester|Ligaarkiv|Min karriere|Aktuel sæson|Ingen titler i perioden|Luk|Byttehandler under lønloftet|Frigjort lønrum|Arkivet er ikke tilgængeligt|Henter arkiv…",
  fi:"Seuraviirit|Seuran historia|Kaikki kaudet|Mestaruudet|Loppuottelu|Mestari|Liigan arkisto|Oma ura|Kuluva kausi|Ei mestaruuksia tällä jaksolla|Sulje|Palkkatilaa vapauttavat pelaajakaupat|Vapautunut palkkatila|Arkisto ei ole käytettävissä|Ladataan arkistoa…",
  cs:"Klubové vlajky|Historie klubu|Všechny sezóny|Tituly|Finále|Mistr|Archiv ligy|Moje kariéra|Aktuální sezóna|V tomto období bez titulu|Zavřít|Výměny kvůli platovému stropu|Uvolněný prostor|Archiv není k dispozici|Načítání archivu…",
  sk:"Klubové vlajky|História klubu|Všetky sezóny|Tituly|Finále|Majster|Archív ligy|Moja kariéra|Aktuálna sezóna|V tomto období bez titulu|Zavrieť|Výmeny pre platový strop|Uvoľnený priestor|Archív nie je dostupný|Načítava sa archív…",
  lv:"Kluba vimpeļi|Kluba vēsture|Visas sezonas|Tituli|Fināls|Čempions|Līgas arhīvs|Mana karjera|Pašreizējā sezona|Šajā periodā titulu nav|Aizvērt|Maiņas algu sloga mazināšanai|Atbrīvotie līdzekļi|Arhīvs nav pieejams|Ielādē arhīvu…",
  es:"Banderines del club|Historia del club|Todas las temporadas|Títulos|Final|Campeón|Archivo de la liga|Mi carrera|Temporada actual|Sin títulos en este periodo|Cerrar|Traspasos para reducir la masa salarial|Margen liberado|Archivo no disponible|Cargando archivo…",
  it:"Gagliardetti|Storia del club|Tutte le stagioni|Titoli|Finale|Campione|Archivio della lega|La mia carriera|Stagione attuale|Nessun titolo in questo periodo|Chiudi|Scambi per ridurre il monte ingaggi|Spazio liberato|Archivio non disponibile|Caricamento archivio…",
  pt:"Galhardetes|História do clube|Todas as épocas|Títulos|Final|Campeão|Arquivo da liga|A minha carreira|Época atual|Sem títulos neste período|Fechar|Trocas para reduzir a massa salarial|Margem libertada|Arquivo indisponível|A carregar arquivo…",
  zh:"俱乐部锦旗|俱乐部历史|所有赛季|冠军次数|决赛|冠军|联赛档案|我的生涯|当前赛季|这段时间未夺冠|关闭|腾出薪资空间的交易|腾出的薪资空间|档案不可用|正在加载档案…"
};
export const bannerWords=(lang:Locale)=>(copy[lang]??copy.en).split("|");

// These stages apply only when the last series really was the cup final.
const stages:Record<Locale,[string,string]>={
  en:["Semifinal","Quarterfinal"],ru:["Полуфинал","Четвертьфинал"],
  de:["Halbfinale","Viertelfinale"],fr:["Demi-finale","Quart de finale"],
  cs:["Semifinále","Čtvrtfinále"],sk:["Semifinále","Štvrťfinále"],
  sv:["Semifinal","Kvartsfinal"],da:["Semifinale","Kvartfinale"],
  no:["Semifinale","Kvartfinale"],fi:["Välierä","Puolivälierä"],lv:["Pusfināls","Ceturtdaļfināls"],
  es:["Semifinal","Cuartos"],it:["Semifinale","Quarti"],pt:["Meia-final","Quartos"],zh:["半决赛","四分之一决赛"],
};
export function stageLabel(lang:Locale,round:number,finalRound?:number){
  const gap=finalRound===undefined?-1:finalRound-round;
  if(gap===0)return bannerWords(lang)[4];
  if(gap===1||gap===2)return (stages[lang]??stages.en)[gap-1];
  return (lang==="ru"?"Р":"R")+round;
}

export const archiveLabels:Record<Locale,[string,string]>={
  en:["No verified seasons on file before this career.","Goals for and against"],
  ru:["До начала карьеры подтверждённых сезонов в архиве нет.","Заброшенные и пропущенные шайбы"],
  cs:["Před začátkem kariéry nemáme žádné ověřené sezony.","Vstřelené a obdržené góly"],
  sk:["Pred začiatkom kariéry nemáme žiadne overené sezóny.","Strelené a inkasované góly"],
  fi:["Uraa edeltäviltä kausilta ei ole vahvistettuja tietoja.","Tehdyt ja päästetyt maalit"],
  sv:["Det finns inga bekräftade säsonger före karriärstarten.","Gjorda och insläppta mål"],
  de:["Für die Zeit vor Karrierebeginn sind keine Spielzeiten belegt.","Erzielte Tore und Gegentore"],
  fr:["Aucune saison antérieure au début de la carrière n'a pu être vérifiée.","Buts marqués et encaissés"],
  da:["Der er ingen bekræftede sæsoner fra før karrierestart.","Scorede og indkasserede mål"],
  no:["Ingen sesonger er bekreftet fra før karrierestart.","Scorede og innslupne mål"],
  lv:["Pirms karjeras sākuma nav nevienas apstiprinātas sezonas.","Gūtie un zaudētie vārti"],
  es:["No hay temporadas verificadas anteriores al inicio de la carrera.","Goles a favor y en contra"],
  pt:["Não há temporadas confirmadas antes do início da carreira.","Gols marcados e sofridos"],
  it:["Non ci sono stagioni verificate prima dell'inizio della carriera.","Gol fatti e subiti"],
  zh:["暂无本次生涯开始前经核实的赛季记录。","进球与失球"],
};
