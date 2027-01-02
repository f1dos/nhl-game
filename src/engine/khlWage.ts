import type {Player} from "./types";

type Cohort=Pick<Player,"age"|"birthDate"|"birthYear">;
export function khlAge(p:Cohort,year:number){
  const born=Number(p.birthDate?.slice(0,4))||p.birthYear;
  return born&&born<=year?year-born:p.age;
}

// First-team rate, not the lower affiliate salary. The roster database stores
// annual main-team rates even when the player starts on the reserve squad.
export const khlMinimum=(p:Cohort,year:number)=>
  Math.ceil((khlAge(p,year)<=21?750000:3000000)/90)/1e6;

export function protectKhlWage(p:Player,year:number){
  const floor=khlMinimum(p,year);
  if(p.years<=0||p.salary<=0||p.salary>=floor)return;
  p.salary=floor;
  p.contractRemainingValue=Math.round(p.years*floor*1e6)/1e6;
  delete p.euroOpening;
}
