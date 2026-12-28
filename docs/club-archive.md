# Club history and marks

The English *Club history* button on the club page uses the same component in NHL and European careers. The database is a snapshot through 2025/26. The game appends its own seasons and never writes an entire historical archive or a texture into a career.

## Data

* [Hockey Archives annual tables and play-offs](https://www.hockeyarchives.info/archives.htm) provide the results for European clubs. Files use the country name and the **ending** year. For example, [Tcheque2026](https://www.hockeyarchives.info/Tcheque2026.htm) corresponds to 2025/26. The JSON uses the **starting** year. The Czech timeline also uses the Czechoslovak competition. The [Dutch federation](https://www.ijshockey.nl/competities) supplied lower-division standings.
* The NHL compact file is a subset of the existing desktop History pack. The full edition loads that pack first. Toronto's franchise includes the Arenas and St. Patricks. Atlanta's modern franchise belongs to Winnipeg.
* [Dynamo's title list](https://www.hcdynamo.cz/mistrovske-tituly) is the reference for the seven championships. The 2004/05 Czech promotion belongs to [České Budějovice](https://hcmotor.cz/clanek.asp?id=1680). A later transfer of the competition licence does not move that result to Hradec Králové.
* A club can have results in several competitions. A title in a lower division stays attached to that season's division. A shared crest does not transfer a senior team's results to the reserves. Historical ranks are relative to the table published for that competition, sometimes a conference or group. Earlier years, unaffiliated clubs and incomplete playoff series may be missing.
* Milano (MHC), Kaluga (KLG), KHA and Tilburg Trappers 2 (TT2) have no verified pre-career record in this snapshot. Show the archive notice and retain the current and saved seasons. Never invent zero-point seasons to fill a gap.

## Schema and updates

Each European record in `src/data/club-archive-europe.json` is addressed by team ID and season. Values in order are league, rank, points, wins, regulation losses, extra-time losses, ties, goals for, goals against, title flag, series. Each series stores round, opponent, series wins, series losses from the club's perspective. The last round in imported series is 4. A name can stand in for the opponent ID if the opponent is outside the playable database. Winning a series alone is not proof of a championship.

The last-season index in `src/data/defending-clubs.json` includes the competition, with 1 for champion and 2 for runner-up. Only the opening year uses it. Career results take priority and a division change cancels the carry-over.

## Crest assets

[Updated crest sources](club-crest-sources.json) include [Dynamo's vector](https://hcdynamo.cz/) and [Sparta's vector](https://www.hcsparta.cz/). The other raster assets under `src/assets/clubhouse/marks` are copies of the Media pack originals indexed by the corresponding club's logo URL in `world-2026-27.json`. Check the image content before replacing a badge. Some vendor SVG files only contain a bitmap.

Vite emits the raster marks as individual textures. Both portable editions have the same crest coverage. A club with a genuine SVG takes the vector path instead. The full Banners pack also has separate silver backgrounds for losing finalists.

## Verification

Run `node --import tsx --test tests/club-history.test.ts tests/club-world.test.ts tests/club-studio.test.ts` from the project root. Compare the club ID and division before merging a new data source. Cross-check both views of each series. The gallery should show a gold pennant for Pardubice in 2025/26 and a silver one in 2024/25. Test the compact build offline as well.
