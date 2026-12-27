"""Count head coaching achievements only, excluding trophies earned as a player."""
from pathlib import Path
import sys,json,time,requests
from collections import defaultdict
root=Path(sys.argv[1])
raw=root/'nhl'
def read(p):return json.loads(p.read_bytes())
def registry(kind):
 p=raw/f'coach-teams-{kind}.json'
 if not p.exists():
  response=requests.get('https://records.nhl.com/site/api/coach-franchise-records',params=dict(exp='gameTypeId='+str(kind),include='coach.id',limit=1000,start=0),timeout=23)
  response.raise_for_status()
  p.write_bytes(response.content)
  time.sleep(2)
 doc=read(p)
 assert len(doc['data'])==doc['total']
 ledger=defaultdict(list)
 for r in doc['data']:
  ledger[r['coach']['id']].append(r)
 return ledger
season=registry(2)
playoff=registry(3)
out=[]
for c in read(raw/'coach-all.json'):
 if not c.get('fullName'):continue
 k=c['id']
 yrs=season[k]
 po=playoff[k]
 stats=lambda group,key:sum((r[key] or 0) for r in group) if group else None
 clubs=sorted({r['teamAbbrev'] for r in yrs+po if r['teamAbbrev']})
 out.append([c['fullName'],c['nationalityCode'],stats(yrs or po,'stanleyCups'),stats(yrs,'jackAdams'),(c['birthDate'] or '')[:4],clubs,stats(yrs,'games'),stats(yrs,'wins'),stats(po,'games'),stats(po,'wins')])
assert next(c for c in out if c[0]=='Jacques Lemaire')[2]==1
assert next(c for c in out if c[0]=='Scotty Bowman')[2]==9
out.sort(key=lambda t:(-(t[2] or 0),-(t[7] or 0),t[0]))
(root/'History'/'coaches.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),'utf8')
print(len(out),'profiles',sum(c[6]!=None for c in out),'regular season',sum(c[8]!=None for c in out),'playoffs')

