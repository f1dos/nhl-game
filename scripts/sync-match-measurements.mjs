// NHL bios report height in inches and weight in pounds. Keep only the identities used in the game.
import {readFile, writeFile} from "node:fs/promises";

const assets=new URL("../src/assets/match-night/",import.meta.url);
const {profiles}=JSON.parse(await readFile(new URL("player-faces.json",assets),"utf8"));
const measurements={};
for(const season of [20262027,20252026,20242025]){
  for(const role of ["skater","goalie"]){
    const url=new URL("https://api.nhle.com/stats/rest/en/"+role+"/bios");
    let start=0;
    for(;;){
      url.search=new URLSearchParams({start:String(start),limit:"100",sort:"playerId",cayenneExp:"seasonId="+season+" and gameTypeId=2"});
      const response=await fetch(url);
      if(!response.ok)throw Error(response.status+" "+url);
      const {data,total}=await response.json();
      if(!Array.isArray(data))throw Error("Missing NHL bios");
      for(const {playerId,height,weight} of data){
        if(profiles[playerId] && !measurements[playerId] && height>=60 && height<=88 && weight>=125 && weight<=310)
          measurements[playerId]=[height,weight];
      }
      start+=data.length;
      if(!data.length || start>=total)break;
    }
  }
}
if(Object.keys(measurements).length<600)throw Error("Incomplete player coverage");
// Prospects without NHL ice time have a landing page but no statistical row.
for(const id of Object.keys(profiles).filter(id=>/^\d+$/.test(id) && !measurements[id])){
  const response=await fetch("https://api-web.nhle.com/v1/player/"+id+"/landing");
  if(response.status===404)continue;
  if(!response.ok)throw Error("Could not read player "+id+": "+response.status);
  const {heightInInches:height,weightInPounds:weight}=await response.json();
  if(height>=60 && height<=88 && weight>=125 && weight<=310)measurements[id]=[height,weight];
}
await writeFile(new URL("player-measurements.json",assets),JSON.stringify(measurements)+"\n");
console.log("Players with recorded height and weight:",Object.keys(measurements).length);
