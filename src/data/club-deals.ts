import releases from "./club-deals-khl.json";
import otherTerms from "./club-terms.json";
import book from "./league-terms.json";
import listings from "./league-placements.json";
import pages from "./league-term-pages.json";
const listedTerms=book as unknown as Record<string,[string,number,number,number]>;
const page=(id:number)=>"https://www.eliteprospects.com/team/"+(pages as Record<string,string>)[id];
type Assignment={parent:string;host:string;parentId:string;hostId:string;url:string;reported?:boolean};
const listedLoans=new Map<string,[string,Assignment]>();
for(const [id,[name,ref,link,registered]] of Object.entries(listings as unknown as Record<string,[string,number,string?,string?]>)){
  // A second registration is a safeguard against signing a duplicate.
  // It is not proof of legal ownership or a published date for recall.
  const placement={host:id.split("-")[2],parent:link?.split("-")[2]??"",parentId:link??id,hostId:id,url:page(ref),reported:true};
  listedLoans.set(id,[name,placement]);
  if(link&&registered)listedLoans.set(link,[registered,placement]);
}
import verifiedDates from "./club-birthdates.json";
// Public club announcements. A loan end and an employment end are distinct.
// For open-ended assignments, review at the end of the opening season.
export const clubDeals=[
  ["world-KHL-AVT-23","Дэниэл Спронг",2027,"https://www.hc-avto.ru/news/9989/"],
  ["world-KHL-TRA-1","Хенрик Хаукеланн",2028,"https://www.khl.ru/news/2026/06/23/563370.html"],
  ["world-KHL-MMG-24","Нэйтан Тодд",2028,"https://www.khl.ru/news/2026/06/15/563162.html"],
  ["world-KHL-SYU-29","Александр Жаровский",2027,"https://www.eliteprospects.com/player/690135/alexander-zharovsky"],
  ["world-KHL-AMR-15","Андрей Крутов",2028,"https://www.khl.ru/news/2026/06/19/563312.html"],
  ["world-KHL-DRG-1","Вячеслав Бутеец",2028,"https://www.khl.ru/news/2026/07/24/563835.html"],
  ["world-ELH-PAR-12","Roman Červenka",2028,"https://www.hcdynamo.cz/article/14973-Kral-pokracuje-na-vychode-Cech-Roman-Cervenka-podepsal-s-Dynamem-novou-smlouvu"],
  ["world-KHL-LOK-0","Алексей Мельничук",2027,"https://www.khl.ru/news/2026/01/09/556126.html"],
  ["world-KHL-LOK-9","Александр Радулов",2027,"https://www.khl.ru/news/2026/01/09/556126.html"],
  ["world-SHL-ORE-4","Axel Elofsson",2028,"https://www.orebrohockey.se/article/4b9atex-3afc1/view"],
  ["world-SHL-MIF-23","Felix Carell",2028,"https://www.malmoredhawks.com/article/eccat5i-33nad/view"],
] as const;
export const placements=[
  ["world-SHL-ORE-4","world-HA-IKO-2","Axel Elofsson","https://www.orebrohockey.se/article/4b9atex-3afc1/view"],
  ["world-SHL-BIF-13","world-HA-AIS-11","Leo Sundqvist","https://www.brynas.se/article/i71atlc-1ekad/view"],
  ["world-SHL-BIF-21","world-HA-AIS-8","Charlie Forslund","https://www.brynas.se/article/i71atlc-1ekad/view"],
  ["world-SHL-FBK-10","world-HA-MOR-4","Mikkel Eriksen","https://www.farjestadbk.se/article/bm2atlr-23h01/view"],
  ["world-SHL-LHC-15","world-HA-BIK-11","Oscar Holmertz","https://www.lhc.eu/article/q90atlc-30c01/view"],
  ["world-SHL-MIF-23","world-HA-SSK-24","Felix Carell","https://www.malmoredhawks.com/article/ejiatex-33nad/view"],
  ["world-SHL-LHF-26","world-HA-KHC-20","Jakob Ihs-Wozniak","https://www.luleahockey.se/article/7hbatle-30c4d/view"],
  ["world-SHL-FBK-25","world-HA-VIK-1","Måns Gudmundsson","https://www.farjestadbk.se/article/3nzatp0-23h01/view"],
] as const;
// Some loans have no second entry in the parent roster. Keep the athlete's
// original ID on return. A VHL registration can refer to the same player.
const domesticLoans=new Map<string,[string,string,string]>([
  ["world-KHL-SEV-28",["Никита Артамонов","AVT","2026/07/01/563538"]],
  ["world-VHL-TMB-2",["Никита Артамонов","AVT","2026/07/01/563538"]],
  ["world-KHL-AMR-15",["Андрей Крутов","NNT","2026/06/19/563312"]],
  ["world-KHL-AMR-25",["Максим Кровяков","SPM","2026/06/18/563206"]],
  ["world-KHL-ADM-14",["Александр Волков","LOK","2026/06/18/563206"]],
  ["world-KHL-DRG-1",["Вячеслав Бутеец","TRA","2026/07/24/563835"]],
]);
const terms=new Map<string,(typeof clubDeals)[number]>(clubDeals.map(row=>[row[0],row]));
// KHL news reference (date + article number), expiry, and one-/two-way
// status where the league actually says so. No implied minor-league wage.
const announced=new Map((releases as [string,string,number,string,number][]).map(r=>[r[0],r]));
const publishedTerms=new Map((otherTerms as [string,string,number,string,number][]).map(r=>[r[0],r]));
export function clubBirthday(id:string,name:string){
  const row=(verifiedDates as Record<string,string[]>)[id];
  if(row&&row[0]===name)return row[1];
}
const assignments=new Map<string,(typeof placements)[number]>();
for(const row of placements){assignments.set(row[0],row);assignments.set(row[1],row)}
export function publishedDeal(p:{name:string;id:string}):{through:number;url:string;way?:number;option?:number}|undefined{
  const term=publishedTerms.get(p.id);
  if(term&&term[1]===p.name)return {through:term[2],url:term[3],option:term[4]||undefined};
  const khl=announced.get(p.id);
  if(khl&&khl[1]===p.name)return {through:khl[2],url:"https://www.khl.ru/news/"+khl[3]+".html",way:khl[4]||undefined};
  const row=terms.get(p.id);
  if(row?.[1]===p.name)return {through:row[2],url:row[3],way:p.id==="world-KHL-DRG-1"?2:p.id==="world-KHL-AVT-23"?1:undefined};
  const indexed=listedTerms[p.id];
  if(indexed?.[0]===p.name)return {through:indexed[1],url:page(indexed[2]),option:indexed[3]||undefined};
}
export function clubPlacement(p:{name:string;id:string;firstPaidSeason?:number},year:number):Assignment|undefined{
  if(year!==2026||p.firstPaidSeason!==undefined)return;
  const id=p.id.replace(/^draft-\d{4}-/,"");
  const entry=domesticLoans.get(id);
  if(entry&&p.name===entry[0])return {parent:entry[1],host:id.split("-")[2],parentId:id,hostId:id,url:"https://www.khl.ru/news/"+entry[2]+".html"};
  const row=assignments.get(id);
  if(row&&row[2]===p.name)return {parent:row[0].split("-")[2],host:row[1].split("-")[2],parentId:row[0],hostId:row[1],url:row[3]};
  const listed=listedLoans.get(id);
  if(listed?.[0]===p.name)return listed[1];
}
