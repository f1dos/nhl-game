"""Merge official postseason brackets (Cup contested solely by NHL clubs from 1927)."""
import json,sys,requests,time
from pathlib import Path
root=Path(sys.argv[1])
raw=root/'nhl'
path=root/'History'/'seasons.json'
archive=json.loads(path.read_bytes())
api=requests.Session()
for s in archive:
 y=s['y']
 if y<1926 or s['final']:continue
 target=raw/(str(y)+'po.json')
 if not target.is_file():
  time.sleep(2.1)
  try:
   response=api.get('https://api-web.nhle.com/v1/playoff-bracket/'+str(y+1),timeout=14)
   if response.status_code in (403,429):break
   response.raise_for_status()
   if response.json().get("series"):target.write_bytes(response.content)
  except requests.RequestException:continue
 if not target.is_file():continue
 data=json.loads(target.read_bytes())
 series=[]
 for match in data['series']:
  if not match.get('winningTeamId') or not match.get('topSeedTeam') or not match.get('bottomSeedTeam'):continue
  series.append([match['playoffRound'],match['topSeedTeam']['abbrev'],match['topSeedWins'],match['bottomSeedWins'],match['bottomSeedTeam']['abbrev']])
 series.sort(reverse=True)
 final=series[0] if series and sum(a[0]==series[0][0] for a in series)==1 else None
 if final and final[2]!=final[3] and s['champ']==(final[1] if final[2]>final[3] else final[4]):
  s.update(series=series,final=final)
 else:print("Cannot validate",y,s['champ'],final,flush=True)
path.with_suffix('.tmp').write_text(json.dumps(archive,separators=(',',':'),ensure_ascii=False),'utf8')
path.with_suffix('.tmp').replace(path)
print('Brackets',sum(bool(s['final']) for s in archive),sum(len(s['series']) for s in archive))

