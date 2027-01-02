"""Rebuild the 2026/27 snapshot from downloaded CapWages team pages."""
import sys, json, re, unicodedata
from pathlib import Path
from datetime import date

def normalized(value):
    return re.sub('[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', value).encode('ascii','ignore').decode().lower()).strip()

def dollars(value):
    return int(re.sub('[^0-9]', '', value or '') or 0)

def table(name, kind, rows):
    entries = (f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n' for k,v in sorted(rows.items()))
    return f'export const {name}: {kind} = {{\n' + ''.join(entries) + '};\n'

clubs = {}
for file in Path(sys.argv[1]).glob('cw-team-*.html'):
    tag = re.search(r'<script id="__NEXT_DATA__".*?>(.*?)</script>', file.read_text(encoding='utf8'))
    page = json.loads(tag[1])['props']['pageProps']
    clubs[page['teamMetadata']['tricode']] = page
assert len(clubs) == 32
names = {normalized(page['teamName']): team for team,page in clubs.items()}
contracts, picks, births, owners = {}, {}, {}, {}
retained, retained_by_team = {}, {}
for team,page in clubs.items():
    for section in ('roster','non-roster','inactive'):
        for group in page['data'].get(section, {}).values():
            for player in group:
                if ', ' not in player['name']: continue
                key = normalized(' '.join(player['name'].split(', ')[::-1]))
                seasons = {}
                for contract in player.get('contracts', []):
                    for detail in contract['details']:
                        year = int(detail['season'][:4])
                        cap = dollars(detail.get('capHit'))
                        if cap and year >= 2026:
                            split = detail.get('retention') or {}
                            active = split.get(page['teamName']) or split.get('*')
                            if active and year not in seasons:
                                retained.setdefault(team+'|'+key, {})[year] = cap - dollars(active['capHit'])
                                for other,part in split.items():
                                    other_id = names.get(normalized(other))
                                    if other_id and other_id != team:
                                        totals = retained_by_team.setdefault(other_id, {})
                                        totals[year] = totals.get(year, 0) + dollars(part['capHit'])
                            seasons.setdefault(year, (cap, dollars(detail.get('totalSalary')) or None, contract.get('expiryStatus')))
                if 2026 not in seasons: continue
                cap_hits, salaries = [], []
                year = 2026
                while year in seasons:
                    cap, cash, status = seasons[year]
                    cap_hits.append(cap)
                    salaries.append(cash)
                    year += 1
                if team == 'VAN' and key == 'elias pettersson':
                    key += '|D' if player['officialPosition'] == 'D' else '|C'
                # The provider includes qualifiers, e.g. RFA (Arb) and
                # RFA (10.2). Neither grants unrestricted free agency.
                status_code = (status or '').strip().upper().split('(', 1)[0].strip()
                if status_code not in ('UFA', 'RFA'):
                    raise ValueError(f'Unrecognised expiry status for {team} / {key}: {status!r}')
                contracts[team+'|'+key] = [status_code, cap_hits, salaries]
                owners.setdefault(key,set()).add(team)
                births.setdefault((team,player.get('born')), []).append(key)
    for pick in page['draftPicks']:
        origin = names.get(normalized(pick['team']))
        if origin and origin != team and not pick.get('isTradedAway') and 2027 <= int(pick['year']) <= 2030:
            picks[f"{pick['year']}-{pick['round']}-{origin}"] = team
aliases = {'DET|samuel montembeault': 'DET|sam montembeault', 'MTL|samuel montembeault': 'DET|sam montembeault'}
db = Path('src/data/nhl-2026-27.ts').read_text(encoding='utf8')
for team,body in re.findall(r'^  ([A-Z]{3}): \[(.*?)^  \],',db,re.S|re.M):
    for first,last,born in re.findall(r'firstName: "([^"]+)",\s*lastName: "([^"]+)".*?birthDate: "([\d-]+)"',body,re.S):
        key = normalized(first+' '+last)
        full = team+'|'+key
        if full in contracts or full in aliases or full+'|C' in contracts: continue
        b = date.fromisoformat(born)
        opts = births.get((team,b.strftime('%b.')+' '+str(b.day)+', '+str(b.year)),[])
        match = [v for v in opts if v.split()[-1]==key.split()[-1] or v.split()[0]==key.split()[0]]
        if len(match)==1: aliases[full]=team+'|'+match[0]
        elif len(owners.get(key,[]))==1: aliases[full]=next(iter(owners[key]))+'|'+key
        else: print('Unmatched:',full,born,opts)
s = '// CapWages team tables, 2026-11-29. USD by season starting in 2026/27.\n'
s += table('annualContracts','Record<string, ["UFA" | "RFA", number[], (number | null)[]]>',contracts)
s += table('contractAliases','Record<string, string>',aliases)
s += table('retainedOnPlayer','Record<string, Record<number, number>>',retained)
s += table('retainedByClub','Record<string, Record<number, number>>',retained_by_team)
s += table('openingPickOwners','Record<string, string>',picks)
Path('src/data/annual-contracts.ts').write_text(s,encoding='utf8')
print('Contracts:',len(contracts),'Aliases:',len(aliases),'Traded picks:',len(picks))
