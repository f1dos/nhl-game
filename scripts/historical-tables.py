"""Merge the NHL Records season ledger with official standings / playoff brackets."""
import json,sys,requests,time
from pathlib import Path
from collections import defaultdict
root=Path(sys.argv[1])
raw=root/'nhl'
folder=root/'History'
def read(p):return json.loads(p.read_bytes())
def write(p,x):p.write_text(json.dumps(x,separators=(',',':'),ensure_ascii=False),'utf8')
def records(endpoint):
 path=raw/(endpoint+'-all.json')
 if path.exists():return read(path)
 rows=[]
 while True:
  r=requests.get('https://records.nhl.com/site/api/'+endpoint+'?limit=1000&start='+str(len(rows)),timeout=30)
  r.raise_for_status()
  info=r.json()
  rows.extend(info['data'])
  if len(rows)>=info['total'] or not info['data']:break
  time.sleep(1)
 assert len(set(a['id'] for a in rows))==len(rows)==info['total']
 write(path,rows)
 return rows
table=defaultdict(list)
for t in records('franchise-season-results'):
 y=t['seasonId']//10000
 if 1917<=y<=2025 and y!=2004 and t['gameTypeId']==2 and t['gamesPlayed']:table[y].append(t)
static={x['y']:x for x in read(folder/'seasons.json')}
result=[]
for y,rows in sorted(table.items(),reverse=True):
 if len(rows)<2:continue
 clubs=[]
 end=static.get(y,{})
 series=end.get("series",[])
 final=end.get('final')
 for a in sorted(rows,key=lambda a:(a.get("leagueSequence") or 99,-a["points"],-a["wins"])):
  clubs.append(dict(code=a["triCode"],name=a["teamName"],gp=a['gamesPlayed'],w=a["wins"],l=a["losses"],ot=a["overtimeLosses"] or 0,ties=a['ties'] or 0,pts=a["points"],gf=a["goals"],ga=a['goalsAgainst'],rank=a["leagueSequence"],f=a['franchiseId'],so=a.get('shutouts'),pim=a.get('penaltyMinutes')))
 winners=[x for x in rows if x['seriesAbbrev']=='SCF' and x['decision']=='W' and x['playoffRound']==x['finalPlayoffRound']]
 champ=winners[0]['triCode'] if len(winners)==1 else None
 if final and final[0]==4:
  bracket=final[1] if final[2]>final[3] else final[4]
  if not champ:champ=bracket
  if champ!=bracket:final=None;series=[]
 else:final=None
 result.append(dict(y=y,clubs=clubs,champ=champ,final=final,series=series,complete=True))
assert len(result)>95
print('seasons',len(result),'clubs',sum(len(q["clubs"]) for q in result),'champions',sum(bool(q["champ"]) for q in result),'finals',sum(bool(q['final']) for q in result))
write(folder/'seasons.json',result)
records('coach')
import runpy
runpy.run_path(str(Path(__file__).with_name('coach-ledger.py')),run_name='__main__')

