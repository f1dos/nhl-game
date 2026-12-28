import type { Locale } from "../i18n/locales";

const labels: Record<Locale, string> = {
  en:"League watch|Buying|Listening|Selling|Fighting relegation|Clubs|Injury cover|Extensions|Returned|Covering for|Games in hand|Form|All|Your club|Priority|Active|No moves yet|Points|Position|season",
  ru:"Пульс лиги|Ищут усиление|Открыты к диалогу|Готовы продавать|Борьба за выживание|Клубы|Вызовы из резерва|Продления|Вернулся в резерв|Заменяет|Игры в запасе|Форма|Все|Ваш клуб|Приоритет|В основе|Пока нет сделок|Очки|Место|сезон",
  sv:"Ligakollen|Köper|Öppna för bud|Säljer|Kämpar för att hålla sig kvar|Klubbar|Inhopp vid skador|Förlängningar|Tillbaka|Ersätter|Matcher till godo|Form|Alla|Din klubb|Prioritet|Aktiv|Inga affärer än|Poäng|Plats|säsong",
  zh:"联赛动态|寻求补强|听取报价|出售球员|保级|俱乐部|伤病替补|续约|已返回|替代|少赛场次|近况|全部|你的俱乐部|优先位置|在队|暂无动态|积分|排名|赛季",
  de:"Liga im Blick|Verstärkung gesucht|Offen für Angebote|Verkaufsbereit|Abstiegskampf|Clubs|Verletzungsersatz|Verlängerungen|Zurück|Ersatz für|Spiele in der Hinterhand|Form|Alle|Dein Club|Priorität|Aktiv|Noch keine Wechsel|Punkte|Platz|Saison",
  fr:"Échos de la ligue|Acheteurs|À l’écoute|Vendeurs|Maintien|Clubs|Renforts sur blessure|Prolongations|De retour|Remplace|Matchs en main|Forme|Tous|Votre club|Priorité|Actif|Aucun mouvement|Points|Rang|saison",
  fi:"Liigakatsaus|Ostaa|Kuuntelee tarjouksia|Myy|Putoamistaistelu|Seurat|Loukkaantumisten paikkaajat|Jatkosopimukset|Palannut|Korvaa|Otteluita rästissä|Vire|Kaikki|Seurasi|Tarve|Aktiivinen|Ei tapahtumia|Pisteet|Sija|kausi",
  cs:"Dění v lize|Posilují|Zvažují nabídky|Prodávají|Boj o záchranu|Kluby|Záskoky za zraněné|Prodloužení|Návrat|Zastupuje|Zápasy k dobru|Forma|Vše|Váš klub|Priorita|V týmu|Zatím žádné změny|Body|Pozice|sezóna",
  lv:"Līgas apskats|Meklē papildinājumu|Uzklausa piedāvājumus|Pārdod|Cīņa par palikšanu|Klubi|Traumu aizvietotāji|Pagarinājumi|Atgriezies|Aizstāj|Spēles rezervē|Forma|Visi|Jūsu klubs|Prioritāte|Aktīvs|Vēl nav izmaiņu|Punkti|Vieta|sezona",
  da:"Ligaoverblik|Køber|Åben for bud|Sælger|Nedrykningskamp|Klubber|Skadesafløsere|Forlængelser|Tilbage|Erstatter|Kampe i hånden|Form|Alle|Din klub|Prioritet|Aktiv|Ingen skift endnu|Point|Placering|sæson",
  no:"Liganytt|Kjøper|Åpen for bud|Selger|Nedrykkskamp|Klubber|Skadevikarer|Forlengelser|Tilbake|Erstatter|Kamper til gode|Form|Alle|Din klubb|Prioritet|Aktiv|Ingen overganger ennå|Poeng|Plass|sesong",
  es:"Pulso de la liga|Compradores|Escuchan ofertas|Vendedores|Permanencia|Clubes|Sustituciones por lesión|Renovaciones|De vuelta|Sustituye a|Partidos pendientes|Forma|Todos|Tu club|Prioridad|Activo|Sin movimientos|Puntos|Posición|temporada",
  pt:"Giro da liga|Compradores|Ouvem propostas|Vendedores|Luta pela permanência|Clubes|Substituições por lesão|Renovações|De volta|Substitui|Jogos em atraso|Forma|Todos|Seu clube|Prioridade|Ativo|Sem movimentações|Pontos|Posição|temporada",
  it:"Notizie della lega|Acquisti|Ascoltano offerte|Vendite|Lotta salvezza|Club|Sostituzioni per infortunio|Rinnovi|Rientro|Sostituisce|Partite da recuperare|Forma|Tutti|Il tuo club|Priorità|Attivo|Nessun movimento|Punti|Posizione|stagione",
  sk:"Dianie v lige|Hľadajú posily|Zvažujú ponuky|Predávajú|Boj o záchranu|Kluby|Náhrady za zranených|Predĺženia|Návrat|Zastupuje|Zápasy k dobru|Forma|Všetky|Váš klub|Priorita|V tíme|Zatiaľ žiadne zmeny|Body|Poradie|sezóna",
};

export function leagueWords(language:Locale) {
  const [title,buy,hold,sell,survival,clubs,cover,deals,returned,forPlayer,games,form,all,own,need,active,empty,points,rank,season]=(labels[language]??labels.en).split("|");
  return {title,buy,hold,sell,survival,clubs,cover,deals,returned,forPlayer,games,form,all,own,need,active,empty,points,rank,season};
}
