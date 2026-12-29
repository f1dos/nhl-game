# Hockey Manager 27 · European payrolls, 2026/27

The opening data use [EuroCap](https://eurocaphockey.com/) and its [methodology](https://eurocaphockey.com/methodology.html).
EuroCap publishes its compilation and estimates under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The game converts the amounts to whole euros, matches them to its own player IDs and keeps the original evidence level. The source data have been adapted for this game.
Published KHL wages come from [Sport-Express](https://www.sport-express.ru/hockey/khl/money/2026-2027/). Swedish team payroll figures originate with Expressen. Individual allocations from team filings remain estimates.

## Coverage

The European and Eurasian menu contains 41 competitions. Fourteen overlap EuroCap's 2026/27 coverage. These are KHL, SHL, Liiga, ELH, National League, DEL, ICE, Slovak Extraliga, EIHL, Metal Ligaen, HockeyAllsvenskan, DEL2, [Ligue Magnus](https://eurocaphockey.com/league/magnus.html) and [Norway](https://eurocaphockey.com/league/norway.html).
There are 4,865 matched contracts across 189 clubs, including 4,136 players on the active opening roster and 729 in reserve. Of these contracts, 295 have reported wages. The remaining 4,570 are estimates, including ten allocated from a club filing. This update adds 509 player matches from 12 French and nine Norwegian clubs. Their individual pay estimates use the original confidence category from EuroCap. Seasonal budgets retain some room for recruitment.
The game estimates pay for unmatched players and the other 25 competitions. These include semi-professional leagues where a figure can represent a seasonal allowance. The model uses age, relative ability, league scale and team means. It does not infer a player's actual pay from their nationality.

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

## Lower-division finances

The December 2026 EuroCap snapshot covers all 14 clubs in [HockeyAllsvenskan](https://eurocaphockey.com/league/allsvenskan.html) and all 14 in [DEL2](https://eurocaphockey.com/league/del2.html). Published and estimated amounts are distinguished in the game. The €22,000 and €48,500 medians use all 359 and 366 gross rows. The model interpolates the 10th, 25th, 50th, 75th and 90th percentiles for new demands, subject to age and fit. Only 317 and 351 identities match their club in the game. Other entries contribute to the distribution but are never assigned to another player.

Home crowds use the observed home totals and sample sizes in division-attendance.json. The simulation changes demand with fan mood, derby interest, playoffs and pricing. Gate prices, operating allocations, amateur expense allowances and budgets outside EuroCap are model inputs. The club view separates first-team and reserve contract cost from the playing roster limit.

For Oberliga and Hockeytvåan the baseline annual team allocations are model estimates (€595k and €39k respectively). They vary by club resources. In Hockeytvåan this represents support and allowances. No player-specific salary disclosure is implied.
