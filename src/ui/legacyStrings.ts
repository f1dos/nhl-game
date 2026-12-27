import type { Locale } from "../i18n/locales";

const titles:Record<Locale,string>={
 en:"League archive|Standings|Playoffs|Club records|Coaches|Season|Champion|Find a club|Player|Name|No results|Unavailable|Hall of Fame|Select a player|Team|League history|Career|Locker room|Club|All seasons|Regular season",
 ru:"Архив лиги|Таблица|Плей-офф|Рекорды клуба|Тренеры|Сезон|Чемпион|Найти клуб|Игрок|Имя|Нет результатов|Нет данных|Зал славы|Выберите игрока|Команда|История лиги|Карьера|Раздевалка|Клуб|Все сезоны|Регулярный чемпионат",
 de:"Ligaarchiv|Tabelle|Playoffs|Vereinsrekorde|Trainer|Saison|Meister|Verein suchen|Spieler|Name|Keine Treffer|Keine Daten|Ruhmeshalle|Spieler auswählen|Team|Ligageschichte|Karriere|Kabine|Verein|Alle Spielzeiten|Hauptrunde",
 fr:"Archives de la ligue|Classement|Séries|Records du club|Entraîneurs|Saison|Champion|Chercher un club|Joueur|Nom|Aucun résultat|Indisponible|Temple de la renommée|Choisir un joueur|Équipe|Histoire de la ligue|Carrière|Vestiaire|Club|Toutes les saisons|Saison régulière",
 es:"Archivo de la liga|Clasificación|Eliminatorias|Récords del club|Entrenadores|Temporada|Campeón|Buscar club|Jugador|Nombre|Sin resultados|Sin datos|Salón de la Fama|Elegir jugador|Equipo|Historia de la liga|Carrera|Vestuario|Club|Todas las temporadas|Temporada regular",
 it:"Archivio della lega|Classifica|Playoff|Record del club|Allenatori|Stagione|Campione|Cerca club|Giocatore|Nome|Nessun risultato|Dati assenti|Hall of Fame|Scegli giocatore|Squadra|Storia della lega|Carriera|Spogliatoio|Club|Tutte le stagioni|Stagione regolare",
 pt:"Arquivo da liga|Classificação|Playoffs|Recordes do clube|Treinadores|Época|Campeão|Procurar clube|Jogador|Nome|Sem resultados|Sem dados|Galeria da fama|Escolher jogador|Equipa|História da liga|Carreira|Balneário|Clube|Todas as épocas|Época regular",
 cs:"Archiv ligy|Tabulka|Play-off|Klubové rekordy|Trenéři|Sezona|Mistr|Najít klub|Hráč|Jméno|Bez výsledků|Bez údajů|Síň slávy|Vyberte hráče|Tým|Historie ligy|Kariéra|Šatna|Klub|Všechny sezony|Základní část",
 sk:"Archív ligy|Tabuľka|Play-off|Klubové rekordy|Tréneri|Sezóna|Majster|Nájsť klub|Hráč|Meno|Žiadne výsledky|Bez údajov|Sieň slávy|Vyberte hráča|Tím|História ligy|Kariéra|Šatňa|Klub|Všetky sezóny|Základná časť",
 sv:"Ligaarkiv|Tabell|Slutspel|Klubbrekord|Tränare|Säsong|Mästare|Sök klubb|Spelare|Namn|Inga träffar|Saknas|Hall of Fame|Välj spelare|Lag|Ligahistoria|Karriär|Omklädningsrum|Klubb|Alla säsonger|Grundserie",
 no:"Ligaarkiv|Tabell|Sluttspill|Klubbrekorder|Trenere|Sesong|Mester|Finn klubb|Spiller|Navn|Ingen treff|Mangler|Æresgalleri|Velg spiller|Lag|Ligahistorie|Karriere|Garderobe|Klubb|Alle sesonger|Grunnserie",
 da:"Ligaarkiv|Tabel|Slutspil|Klubrekorder|Trænere|Sæson|Mester|Find klub|Spiller|Navn|Ingen resultater|Ikke tilgængelig|Hall of Fame|Vælg spiller|Hold|Ligahistorie|Karriere|Omklædningsrum|Klub|Alle sæsoner|Grundspil",
 fi:"Liigan arkisto|Sarjataulukko|Pudotuspelit|Seuraennätykset|Valmentajat|Kausi|Mestari|Hae seuraa|Pelaaja|Nimi|Ei tuloksia|Ei tietoja|Kunniagalleria|Valitse pelaaja|Joukkue|Liigan historia|Ura|Pukuhuone|Seura|Kaikki kaudet|Runkosarja",
 lv:"Līgas arhīvs|Tabula|Izslēgšanas spēles|Kluba rekordi|Treneri|Sezona|Čempions|Meklēt klubu|Spēlētājs|Vārds|Nav rezultātu|Nav datu|Slavas zāle|Izvēlies spēlētāju|Komanda|Līgas vēsture|Karjera|Ģērbtuve|Klubs|Visas sezonas|Regulārā sezona",
 zh:"联赛档案|积分榜|季后赛|俱乐部纪录|教练|赛季|冠军|搜索俱乐部|球员|姓名|没有结果|暂无数据|名人堂|选择球员|球队|联赛历史|职业生涯|更衣室|俱乐部|全部赛季|常规赛"
};
export const legacyLabels=(l:Locale)=>(titles[l]??titles.en).split("|");
