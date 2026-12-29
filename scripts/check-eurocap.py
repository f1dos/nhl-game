"""Audit the HM27 snapshot against a local copy of EuroCap's 2026/27 club pages.

EuroCap https://eurocaphockey.com/ (compilation and estimates, CC BY 4.0).
Reported KHL figures from Sport-Express. Swedish team filings from Expressen.
Run with Python 3 and beautifulsoup4. Does not download or change game data.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
from bs4 import BeautifulSoup


def read_rows(file):
    html = BeautifulSoup(file.read_bytes(), "html.parser")
    for tr in html.select("tr:has(td)"):
        fields = tr.find_all("td")
        amounts = [int(x.replace(",", "")) for x in
                   re.findall(r"€([\d,]+)", fields[5].get_text(" "))]
        if len(amounts) not in (1, 2) or not 0 < amounts[0] <= amounts[-1]:
            raise ValueError(f"{file.name} - invalid pay {amounts}")
        yield (fields[1].get_text(strip=True), amounts[0], amounts[-1],
               fields[6].get_text(strip=True))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pages", type=Path, help="directory with club-<slug>.html files")
    args = parser.parse_args()
    data = Path(__file__).resolve().parents[1] / "src/data"
    roster = json.loads((data / "world-2026-27.json").read_bytes())
    roster += json.loads((data / "expanded-2026-27.json").read_bytes())
    wages = json.loads((data / "eurocap-2026-27.json").read_bytes())
    aliases = json.loads(Path(__file__).with_name("eurocap-names.json").read_bytes())
    players = {club["id"]: club["players"] for club in roster}
    problems = []
    evidence = Counter()
    for club, snapshot in wages.items():
        page = args.pages / ("club-" + snapshot["slug"] + ".html")
        rows = list(read_rows(page))
        if (len(rows) != snapshot["roster"] or
                sum(row[2] for row in rows) != snapshot["gross"]):
            problems.append(f"{club} - club payroll or roster changed")
        by_name = Counter(row[0] for row in rows)
        seen = set()
        for i, (name, salary, cost, basis) in snapshot["players"].items():
            source_name = aliases.get(club, {}).get(name, name)
            if (players[club][int(i)][0] != name or by_name[source_name] != 1
                    or source_name in seen or (source_name, salary, cost, basis) not in rows):
                problems.append(f"{club} - {name} - check identity and amounts")
            evidence[basis] += 1
            seen.add(source_name)
    print(len(wages), "clubs,", sum(evidence.values()), "players", dict(evidence))
    if problems:
        raise SystemExit("\n".join(problems))


if __name__ == "__main__":
    main()
