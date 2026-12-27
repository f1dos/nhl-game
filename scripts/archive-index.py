from pathlib import Path
from collections import defaultdict
import json,re,sys
def compile(root):
 d=Path(root)/'History'
 players=defaultdict(list)
 people={}
 seasons=json.loads((d/'seasons.json').read_bytes())
 ids=set()
 for s in seasons:
  for t in s['clubs']:
   key=str(s['y'])+'-'+str(t['code'])
   path=d/(key+'.json')
   t['roster']=path.is_file()
   if not path.is_file():continue
   ids.add(key)
   for rec in json.loads(path.read_bytes()):
    uid=rec[0]
    if not uid:continue
    people.setdefault(uid,rec[1:3])
    players[uid].append([s['y'],t['code'],rec[3],rec[4],rec[5],rec[6],rec[7],rec[8],rec[9],rec[10],rec[11]])
 assert len(ids)>0
 (d/'seasons.json').write_text(json.dumps(seasons,separators=(',',':'),ensure_ascii=False),'utf8')
 (d/'careers').mkdir(exist_ok=True)
 chunks=defaultdict(dict)
 for key,rows in players.items():chunks[int(key)%128][key]=rows
 for index,batch in chunks.items():
  (d/'careers'/(str(index)+'.json')).write_text(json.dumps(batch,separators=(',',':')),'utf8')
 # Index only. Deep career splits are loaded in small pages on selection.
 leaders=[]
 for uid,(name,pos) in people.items():
  years=players[uid]
  cols=(2,7,10) if pos=='G' else (2,3,4,5)
  totals=[sum((row[c] or 0) for row in years) for c in cols]
  # Pick a whole season, including the other side of a midyear trade.
  # Open its busiest club and leave both stints in the detail view.
  annual=defaultdict(list)
  for row in years:annual[row[0]].append(row)
  peak=max(annual.values(),key=lambda group:(sum(row[7 if pos=='G' else 5] or 0 for row in group),sum(row[2] for row in group)))
  best=max(peak,key=lambda row:row[2])
  leaders.append([uid,name,pos,years[-1][0],years[0][0],best[0],best[1],*totals])
 leaders.sort(key=lambda t:(t[2]=='G',-t[-1] if t[2]!='G' else -t[-2],-t[7],t[1]))
 (d/'leaders.json').write_text(json.dumps(leaders,separators=(',',':'),ensure_ascii=False),'utf8')
 print(len(ids),'club seasons',len(players),'players',sum(len(p) for p in players.values()),'seasons played')
if __name__=='__main__':compile(sys.argv[1])
