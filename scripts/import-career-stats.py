"""Snapshot NHL player landing season totals before the playable 2026/27 season."""
import concurrent.futures, json, pathlib, re, subprocess, tempfile, time
root = pathlib.Path(__file__).resolve().parents[1]
data = root / "src/data"
cache = pathlib.Path(tempfile.gettempdir()) / "hockey-player-landings"
cache.mkdir(exist_ok=True)
ids = set(re.findall(r'\b(?:id: |)(84\d{5})(?=,|:)', (data/"nhl-2026-27.ts").read_text() + (data/"opening-ratings.ts").read_text() + (data/"season-trades.ts").read_text()))
def load(pid):
    file = cache / (pid+".json")
    if not file.exists():
        response = subprocess.check_output(["curl.exe","-fsSL","--retry","3","--max-time","25","https://api-web.nhle.com/v1/player/"+pid+"/landing"])
        payload = json.loads(response)
        if payload["playerId"] != int(pid): raise ValueError(pid)
        file.write_bytes(response)
    rows = []
    for s in json.loads(file.read_bytes()).get("seasonTotals",[]):
        if s["season"] >= 20262027 or s["gameTypeId"] not in (2,3): continue
        team = s.get("teamName",{}).get("default","")
        rows.append([s["season"]//10000,s["leagueAbbrev"],team,s["gameTypeId"],s["gamesPlayed"],s.get("goals",0),s.get("assists",0),s.get("wins"),s.get("savePctg"),s.get("goalsAgainstAvg")])
    return pid, rows
def load_minor(pid):
    league, number = pid.split("-")
    key, site, lg = {"ahl":("ccb91f29d6744675",3,4), "ohl":("d33ffebb443a4536",1,1), "whl":("f1aa699db3d81487",0,7), "ushl":("e828f89b243dc43f",0,1)}[league]
    file = cache / (pid+".json")
    if not file.exists():
        url = f"https://lscluster.hockeytech.com/feed/?feed=statviewfeed&view=player&player_id={number}&key={key}&client_code={league}&site_id={site}&lang=en&league_id={lg}"
        raw = subprocess.check_output(["curl.exe","-fsSL","--retry","3","--max-time","30",url])
        payload = json.loads(raw.strip().strip(b"();"))
        if payload == []: return pid, []
        if str(payload["info"]["playerId"]) != number: raise ValueError(pid)
        file.write_text(json.dumps(payload["careerStats"]))
    rows = []
    for block in json.loads(file.read_text()):
        for sec in block["sections"]:
            playoff = sec["title"] == "Playoffs"
            if not playoff and sec["title"] != "Regular Season": continue
            for entry in sec["data"]:
                r = entry["row"]
                match = re.search(r"(?:19|20)\d{2}",r.get("season_name",""))
                if not match: continue
                year = int(match.group()) - int(playoff and not re.search(r"\d{4}[-/]\d{2}",r["season_name"]))
                if year >= 2026: continue
                def num(*keys):
                    for k in keys:
                        try: return float(r[k])
                        except (KeyError,ValueError,TypeError): pass
                    return None
                rows.append([year,league.upper(),r.get("team_name",""),3 if playoff else 2,int(num("games_played") or 0),int(num("goals") or 0),int(num("assists") or 0),num("wins"),num("save_percentage","savepct"),num("goals_against_average","goals_against_avg")])
    return pid,rows
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
    records = dict(pool.map(load,sorted(ids)))
    minors = set(re.findall(r'"id": "((?:ahl|ohl)-[0-9]+)"',(data/"minor-leagues-2026-27.ts").read_text()))
    minors.update(re.findall(r'"id": "((?:whl|ushl)-[0-9]+)"',(data/"scouting-leagues-2026-27.ts").read_text()))
    records.update(pool.map(load_minor,sorted(minors)))
(data/"pre-career-stats.json").write_text(json.dumps(records,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
print(len(records),"players",sum(map(len,records.values())),"season records")
