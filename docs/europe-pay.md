# Hockey Manager 27 · European payrolls, 2026/27

The opening data use [EuroCap](https://eurocaphockey.com/) and its [methodology](https://eurocaphockey.com/methodology.html).
EuroCap publishes its compilation and estimates under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The game converts the amounts to whole euros, matches them to its own player IDs and keeps the original evidence level. The source data have been adapted for this game.
Published KHL wages come from [Sport-Express](https://www.sport-express.ru/hockey/khl/money/2026-2027/). Swedish team payroll figures originate with Expressen. Individual allocations from team filings remain estimates.

## Coverage

The game contains 22 European divisions with 305 clubs. Twelve overlap EuroCap's 2026/27 coverage. These are KHL, SHL, Liiga, ELH, National League, DEL, ICE, Slovak Extraliga, EIHL, Metal Ligaen, HockeyAllsvenskan and DEL2.
There are 4,356 matched contracts across 168 clubs, including 3,685 players on the active opening roster and 671 in reserve. Of these contracts, 295 have reported wages. The remaining 4,061 are estimates, including ten allocated from a club filing.
The game estimates pay for the other 474 players on those clubs and for the ten other divisions. These include semi-professional leagues where a figure can represent a seasonal allowance. The model uses age, relative ability, league scale and team means. It does not infer a player's actual pay from their nationality.

## Units and comparison

- North American careers use USD. European careers display EUR, down to a single euro. Storage is in millions and the conversion boundary for European inputs is the whole euro.
- For an opening deal, seasonal salary is the negotiated amount. If EuroCap provides a separate gross cost for a net deal, the payroll and loan split use that gross cost. New deals are entered as annual club cost. There is no live personal tax calculator.
- Active payroll covers registered players plus retained, buyout and loan obligations. The reserves are listed separately from that total. The source site can count additional players. For example, [Pardubice](https://eurocaphockey.com/club/hc-dynamo-pardubice.html) has 36 listed players on EuroCap and 24 in the game's opening roster. The two gross totals therefore differ.
- Club budgets, salary demands, foreign release fees, contract lengths without a known expiry, bonuses, staff costs and relegation clauses are game rules. Budget room is not an assertion of a real club's cash balance or a statutory league cap. The KHL uses a model limit of RUB 950 million at 90 RUB per EUR. Cross-market estimates use a fixed USD 1.10 per EUR for repeatable simulations.
- On a division drop, the game models a relegation clause based on the change in wage level. Promotion keeps the terms. Youth, support players and next-season cover use local salary ranges.
- Opening matches in older careers are repriced once when the save is read. Simulated wages, offers and ledger amounts are converted to the new scale. Previously rendered news text and dialogue transcripts are historical records. Export a copy of the old save before continuing if you need to keep its old finances.

## Maintenance

The snapshot in `src/data/eurocap-2026-27.json` uses team code, original roster index and a full-name guard. Each row holds the game name, negotiated EUR, gross EUR and evidence level. Changes to the opening roster require reviewing identity matches and running `tests/euro-pay.test.ts`. Unmatched identities use the game model.

Run `python scripts/check-eurocap.py <pages>` with Python 3 and beautifulsoup4 to verify the snapshot against locally saved `club-<slug>.html` pages. Reviewed alternative spellings are scoped by club in `scripts/eurocap-names.json`. The check validates identities, negotiated amounts, gross costs, evidence categories and team totals. It makes no network requests and never updates the database.
