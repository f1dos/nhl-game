const text:Record<string,[string,string,string,string]>={
  en:["Compressed save","File too large","Cannot read this save","Compression failed. Export JSON instead."],
  ru:["Скачать архив","Слишком большой файл","Не удалось прочитать сохранение","Не удалось сжать файл. Выберите экспорт JSON."],
  sk:["Stiahnuť archív","Súbor je príliš veľký","Uloženú hru sa nepodarilo načítať","Kompresia zlyhala. Exportujte súbor JSON."],
  sv:["Hämta arkiv","Filen är för stor","Det går inte att läsa sparfilen","Komprimeringen misslyckades. Exportera som JSON."],
  zh:["下载压缩存档","文件过大","无法读取存档","压缩失败，请导出 JSON 文件。"],
  de:["Archiv herunterladen","Datei zu groß","Spielstand kann nicht gelesen werden","Komprimierung fehlgeschlagen. Als JSON exportieren."],
  fr:["Télécharger l’archive","Fichier trop volumineux","Impossible de lire la sauvegarde","Échec de la compression. Exportez au format JSON."],
  fi:["Lataa pakattu tallennus","Tiedosto on liian suuri","Tallennusta ei voi lukea","Pakkaus epäonnistui. Vie JSON-muodossa."],
  cs:["Stáhnout archiv","Soubor je příliš velký","Uloženou hru nelze načíst","Komprese se nezdařila. Exportujte soubor JSON."],
  lv:["Lejupielādēt arhīvu","Fails ir pārāk liels","Nevar ielādēt saglabāto spēli","Saspiešana neizdevās. Eksportējiet JSON formātā."],
  da:["Hent arkiv","Filen er for stor","Det gemte spil kan ikke læses","Komprimering mislykkedes. Eksportér som JSON."],
  no:["Last ned arkiv","Filen er for stor","Kan ikke lese lagringen","Komprimering mislyktes. Eksporter som JSON."],
  es:["Descargar archivo comprimido","Archivo demasiado grande","No se puede leer la partida","No se pudo comprimir. Exporta en formato JSON."],
  pt:["Baixar arquivo compactado","Arquivo muito grande","Não foi possível ler o jogo salvo","Falha na compactação. Exporte em JSON."],
  it:["Scarica archivio","File troppo grande","Impossibile leggere il salvataggio","Compressione non riuscita. Esporta in JSON."],
};
export function fileTerms(locale:string){
  const [archive,size,invalid,failed]=text[locale]??text.en;
  return {archive,limit:size+" · max 256 MiB",invalid,failed};
}
