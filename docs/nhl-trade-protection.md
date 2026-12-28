# NHL trade protection in the 2026/27 database

The source of the opening contract stays with the player when traded.
`src/data/nhl-protection.ts` uses the original annual contract key, including the
original club, and one entry for each season of that deal. It contains 394
contract records. The current playable roster contains 389 of those contracts.
The other five cover inactive records. As of the start of the 2026/27 season
308 players have protection and 81 contracts have protection starting later.

## How to read the data

| Code | Meaning |
| --- | --- |
| `-` | No protection recorded for that season |
| `T` | Full no-trade clause |
| `M` | Full no-movement clause |
| `10` | Ten destinations excluded |
| `+10` | Only ten destinations allowed |
| `M10`, `M+10` | Same lists with additional protection against assignment |
| `*` | Modified protection with unpublished size. The game uses ten exclusions and marks the size as simulated. |

The distinction between an approved list and an excluded list matters. For
example, [Dylan Larkin](https://capwages.com/teams/montreal_canadiens) has ten
approved destinations in his final three contract years. [John Tavares](https://capwages.com/teams/toronto_maple_leafs)
switches to five approved destinations. The date for [Evgeni Malkin](https://puckpedia.com/player/evgeni-malkin)
is modeled as the stated deadline to submit three names. [Cale Makar](https://puckpedia.com/player/cale-makar)
gains protection in 2027/28. Some clauses change within a season or depend on
performance in the save. See `earlyListDates` and `src/engine/tradeProtection.ts`.

Club names on submitted lists are generally private. For example, [NHL.com
reported a player's preferences without a complete list](https://www.nhl.com/news/vincent-trocheck-wont-go-to-west-team-if-traded-by-new-york-rangers).
The game labels generated names in the UI. A deterministic seed, player ID
and season determine them. Reloading, reordering teams or executing an allowed
trade keeps the list intact for that year. Negotiated lists instead store the
specific excluded club IDs through the term of the contract.

## Coverage and limitations

- The opening data is a static snapshot. Club rosters and published terms can change.
  We used the annual terms from the club pages below, checked against individual
  [PuckPedia](https://puckpedia.com/) contract notes. When notes conflict, the game
  uses the club table unless the individual record clarifies an extension, a
  conditional clause or an ambiguous date. For example, the published timing
  for [Anders Lee](https://puckpedia.com/player/anders-lee) differs from the
  [Utah listing](https://capwages.com/teams/utah_mammoth). The game uses Utah's
  deadline for reopening the list. Review these discrepancies when updating the dataset.
- All blocking checks use the receiving club, including AI cap relief, counters,
  deadline proposals and deals involving reserve players. A player with an active
  veto has given no consent for that move. Individual one-off waivers of a veto
  are outside this model. Assignment to the minors also requires clearance for a
  player with no-movement protection. Buyouts are handled separately.
- New requests use base ability, captaincy, a requested trade, player preferences,
  the proposed term and the earliest eligible year. [NHL CBA clause eligibility](https://capwages.com/cba/terms/no-trade-clause)
  is approximated using the player's age on June 30 or seven accrued seasons.
  Historical roster days are unavailable. `nhl-service.json` counts seasons
  before 2026 with at least 40 regular season appearances in the NHL, summing
  split seasons by external ID, capped at seven. This can undercount goalies,
  injured players and healthy scratches. New contracts use the same proxy for
  completed seasons plus projected service for future years.
- A signed extension becomes active on its first paid season. Replacement
  contracts never inherit an opening veto. European release fees are independent
  of NHL movement clauses. Exported saves preserve the terms.

## Club tables

- [ANA](https://capwages.com/teams/anaheim_ducks)
- [BOS](https://capwages.com/teams/boston_bruins)
- [BUF](https://capwages.com/teams/buffalo_sabres)
- [CAR](https://capwages.com/teams/carolina_hurricanes)
- [CBJ](https://capwages.com/teams/columbus_blue_jackets)
- [CGY](https://capwages.com/teams/calgary_flames)
- [CHI](https://capwages.com/teams/chicago_blackhawks)
- [COL](https://capwages.com/teams/colorado_avalanche)
- [DAL](https://capwages.com/teams/dallas_stars)
- [DET](https://capwages.com/teams/detroit_red_wings)
- [EDM](https://capwages.com/teams/edmonton_oilers)
- [FLA](https://capwages.com/teams/florida_panthers)
- [LAK](https://capwages.com/teams/los_angeles_kings)
- [MIN](https://capwages.com/teams/minnesota_wild)
- [MTL](https://capwages.com/teams/montreal_canadiens)
- [NJD](https://capwages.com/teams/new_jersey_devils)
- [NSH](https://capwages.com/teams/nashville_predators)
- [NYI](https://capwages.com/teams/new_york_islanders)
- [NYR](https://capwages.com/teams/new_york_rangers)
- [OTT](https://capwages.com/teams/ottawa_senators)
- [PHI](https://capwages.com/teams/philadelphia_flyers)
- [PIT](https://capwages.com/teams/pittsburgh_penguins)
- [SEA](https://capwages.com/teams/seattle_kraken)
- [SJS](https://capwages.com/teams/san_jose_sharks)
- [STL](https://capwages.com/teams/st_louis_blues)
- [TBL](https://capwages.com/teams/tampa_bay_lightning)
- [TOR](https://capwages.com/teams/toronto_maple_leafs)
- [UTA](https://capwages.com/teams/utah_mammoth)
- [VAN](https://capwages.com/teams/vancouver_canucks)
- [VGK](https://capwages.com/teams/vegas_golden_knights)
- [WPG](https://capwages.com/teams/winnipeg_jets)
- [WSH](https://capwages.com/teams/washington_capitals)

Run the focused checks with `node --import tsx --test tests/trade-protection.test.ts tests/new-screens-ui.test.ts tests/trades.test.ts tests/elite-contracts.test.ts`.
