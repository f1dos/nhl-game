"""Fetch the NHL's regular season tables, playoff results and optional club splits."""
import requests,sys,time,json,threading,concurrent.futures as cf,datetime as dt
from pathlib import Path
root=Path(sys.argv[1])
raw=root/'nhl'
raw.mkdir(exist_ok=True,parents=True)
folder=root/'History'
folder.mkdir(exist_ok=True)
local=threading.local()
def get(key,url):
 out=raw/(str(key)+'.json')
 try:
  if out.exists():return json.loads(out.read_bytes())
  if not hasattr(local,'s'): local.s=requests.Session()
  r=local.s.get(url,timeout=(6,10));time.sleep(2.2)
  r.raise_for_status()
  v=r.json()
  if v:out.write_bytes(r.content)
  return v
 except Exception:return {}
api='https://api-web.nhle.com/v1/'
def season(s):
 y=s['id']//10000
 if y<1917 or y>2025 or not s.get('regularSeasonEndDate') or y==2004:return
 last=dt.date.fromisoformat(s['regularSeasonEndDate'][:10])
 for delta in [0,-1,1,-2]:
  table=get(str(y)+'st'+str(delta),api+'standings/'+str(last+dt.timedelta(days=delta))).get('standings',[])
  if table and str(table[0]['seasonId'])==str(s['id']):break
 else:return
 t=[dict(code=a['teamAbbrev']['default'],name=a['teamName']['default'],gp=a['gamesPlayed'],w=a['wins'],l=a['losses'],ot=a.get('otLosses',0),ties=a.get('ties',0),pts=a['points'],gf=a['goalFor'],ga=a['goalAgainst'],rank=a.get('leagueSequence',999)) for a in table]
 t.sort(key=lambda z:(z['rank'],-z['pts']))
 playoff=get(str(y)+'po',api+'playoff-bracket/'+str(y+1)).get('series',[]) if y>=1979 else []
 series=[]
 for a in playoff:
  if not a.get('winningTeamId') or not a.get('topSeedTeam') or not a.get('bottomSeedTeam'):continue
  series.append([a.get('playoffRound'),a['topSeedTeam']['abbrev'],a['topSeedWins'],a['bottomSeedWins'],a['bottomSeedTeam']['abbrev']])
 series.sort(reverse=True)
 final=series[0] if series and sum(a[0]==series[0][0] for a in series)==1 else None
 return dict(y=y,clubs=t,final=final,series=series,date=table[0]['date'],complete=sum(x['gp'] for x in t)==2*s.get('totalRegularSeasonGames',0))
def write(path,data):path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),'utf8')
years=get('years','https://api.nhle.com/stats/rest/en/season')['data']
with cf.ThreadPoolExecutor(2) as pool:
 base=json.loads((folder/'seasons.json').read_text('utf8')) if '--reuse' in sys.argv else [x for x in pool.map(season,sorted(years,key=lambda s:-s['id'])) if x]
 print('table years',len(base),'complete',sum(x['complete'] for x in base),[(x['y'],x['final'],x['complete']) for x in base[:6]],flush=True)
 if '--reuse' not in sys.argv:write(folder/'seasons.json',base)
 def load(pair):
  y,team=pair
  code=team['code']
  data=get(str(y)+code,api+'club-stats/'+code+'/'+str(y)+str(y+1)+'/2')
  if not data.get('skaters') or str(data.get('season'))!=str(y)+str(y+1):return 0
  people=[]
  for key in ['skaters','goalies']:
   for p in data.get(key,[]):
    people.append([p['playerId'],p['firstName'].get('default','')+' '+p['lastName'].get('default',''),p.get('positionCode','G'),p.get('gamesPlayed',0),p.get('goals',0),p.get('assists',0),p.get('points',0),p.get('plusMinus'),p.get('wins'),p.get('savePercentage'),p.get('goalsAgainstAverage'),p.get('shutouts')])
  people.sort(key=lambda a:(a[2]=='G',-a[6],-a[4],-a[3]))
  if any(t[0] and t[3] for t in people):write(folder/(str(y)+'-'+code+'.json'),people)
  return len(people)
 if '--clubs' in sys.argv:
  pairs=[(s['y'],t) for s in base for t in s['clubs'] if s['y']<1998 or '--old' not in sys.argv]
  for i,count in enumerate(pool.map(load,pairs)):
   if i%100==0:print(i,len(pairs),flush=True)
