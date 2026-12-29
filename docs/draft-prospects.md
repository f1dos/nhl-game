# NHL entry draft, opening 2026/27 snapshot

The game uses a local snapshot. Opening a career does not require an Elite Prospects login or an internet connection. This is coverage of the public lists below, not an export of the full commercial database.

| Source | 2027 | 2028 | 2029 |
| --- | ---: | ---: | ---: |
| Public Elite Prospects Draft Center | 152 | 33 | 5 |
| NHL Central Scouting preliminary players to watch | 433 | – | – |
| Overlap | 143 | – | – |
| Distinct registered candidates | 442 | 33 | 5 |

* [Elite Prospects 2027](https://www.eliteprospects.com/draft-center/2027), [2028](https://www.eliteprospects.com/draft-center/2028), [2029](https://www.eliteprospects.com/draft-center/2029)
* [NHL Central Scouting preliminary list](https://media.d3.nhle.com/image/private/t_document/prd/ooeazaxsz8401xbkyrsx.pdf)
* [NHL roster notes on previously unselected players](https://www.nhl.com/news/2027-world-junior-championship-rosters)

The register uses factual biographical fields. 457 records have a matched public profile number. The other 23 have local IDs. Aliases and existing league IDs join alternate spellings to the same person. A name alone cannot identify a namesake in a dated roster. An unknown passport is marked INT. Headshots use the existing league media library where available, with initials as fallback.

GP, G and A where supplied are a 2026/27 snapshot. For goalies only games played are imported. Height and weight are in cm and kg. The game models specific forward roles where only F was reported. Talent tiers, development, personality, scout reports and ratings are simulations. The game does not prescribe draft order.

The 224 selection slots are independent of the number of candidates. A scouting-stage save can adopt the data without resetting its reports. An in-progress or finished draft is kept intact. Unselected juniors can return through their age-20 class. Existing rights, drafted players and signed contracts take precedence. New generated youth intakes and real players from the game's other feeds remain enabled.

Run `node --import tsx --test tests/entry-register.test.ts tests/nhl-reserve.test.ts tests/draft.test.ts` after a change to the register.
