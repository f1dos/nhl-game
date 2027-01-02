# Hockey Manager 27 content library

The Windows build takes a library directory outside the repository. Keep the master art, Blender file, WAV sources and downloaded data caches there. The nine optional packs below ship with the full build.

| Pack | Purpose | Runtime behaviour |
| --- | --- | --- |
| Banners | Three woven pennants per club | Selected club and season in the club archive |
| Gear | Skin, knit, shell finishes and goalie graphics | Shared textures and the two selected clubs |
| Ice | 4096 × 1772 full-rink groove and snow maps, generated with `node scripts/bake-ice.mjs <library>` | One home rink on High. Uses procedural detail when disabled. |
| Rinks | Worn ice, LED artwork and Blender dressing rooms | Home venue and selected club previews |
| Motion | Joint curves and metadata | Loaded during arena setup and sampled before limb constraints |
| Sound | Rink effects and one horn mix per club | Decode the match set and the home horn |
| History | Seasons, playoff series, club totals, coaching and player records | Summary first, individual rosters on demand, careers split into 128 buckets |
| Media | Roster pictures and club logos | Local image responses for matching URLs, including existing careers |
| Alumni | Additional historical portraits and their index | Reuses existing Media entries for overlapping players |

Core, Database, Models, Textures, Audio, Languages, Uniforms and Fonts ship in both editions. Keep the same edition and version together. The manifest in the executable is the reference for integrity checks. Independent packs allow a missing or damaged file to be replaced from the matching distribution. The launcher reads the index and checks lengths first. Full hashing is user initiated. Optional packs that fail the index check are skipped and flagged in settings. The ZIP builder reopens every file and checks its SHA-256 before replacing a previous ZIP.

## Preparing a fresh library

Use a new folder for a different roster snapshot. The examples below assume PowerShell, Blender 5.3 with Cycles, Python 3.11+ with NumPy, Pillow, requests, SciPy and soundfile, and the project's npm dependencies. Run from the repository root.

```powershell
$lib = Join-Path (Split-Path (Get-Location)) 'ClubPacks'
New-Item -ItemType Directory -Force -Path $lib | Out-Null
.\node_modules\.bin\tsx.cmd scripts/asset-clubs.ts $lib
node scripts/bake-ice.mjs $lib
python scripts/weave-materials.py $lib
python scripts/goalie-graphics.py $lib
python scripts/bake-ice.py $lib
python scripts/bake-movement.py $lib
blender -b --factory-startup --python scripts/model-clubhouse.py -- $lib
blender -b "$lib\Clubhouse.blend" --python scripts/render-clubhouse.py -- $lib
blender -b "$lib\Clubhouse.blend" --python scripts/render-clubhouse.py -- $lib world
```

The club exporter includes all 867 team IDs in the 51 competitions. To bake only clubs missing from an older library, run `node --import tsx scripts/asset-clubs.ts <new-directory> <older-directory>/clubs.json`. Merge the resulting Ice, Rinks, Gear and Banners assets into the full library before packing. The three-letter codes include the reserved Windows filename `CON`. Store the bare stem locally as `_CON`. The pack index restores the virtual ID. To limit CPU use while rendering the three pennants, pass `--serial` to the compiled banner generator.

After building, check the installed virtual paths with `python scripts/check-club-packs.py <game>/Content <library>/clubs.json`. Use a full club export for this check, including the teams in the original library. This checks 6,069 keys for the 867-club snapshot. It does not require the master files or verify that every team has unique dressing-room and horn assets.

The room is an original shared design with club colors, numbers, lighting and camera variations. The render script skips existing room files. The club name is baked into the result. Inspect a sample of long names after a database refresh. The arena also has runtime geometry, separate from the pre-rendered room.

Place source effects in the library root as WAV files. The input names are `stands`, `cheers`, `goal`, `edges`, `shots`, `boards`, `wall`, `glass`, `mitt`, `gasp`, `net`, `draw`, `pad` and `bench`. The time cuts depend on the master takes. The horn mixes are sound designs for the game.

```powershell
python scripts/bake-match-audio.py $lib
```

The historical register combines the [NHL standings](https://www.nhl.com/standings/) and published roster, playoff and [coaching records](https://records.nhl.com/registry/head-coach-regular-season). The scripts use cached responses under `nhl`. Historical images are matched by player ID. The image collectors use roster links and skip unavailable files. Keep the image caches if you intend to regenerate the portrait index. Check rights to redistribute third-party images before publishing a build.

```powershell
python scripts/collect-portraits.py $lib
python scripts/season-archive.py $lib --clubs
python scripts/historical-tables.py $lib
python scripts/season-archive.py $lib --reuse --clubs --old
python scripts/playoff-ledger.py $lib
python scripts/archive-index.py $lib
python scripts/archive-portraits.py $lib
python scripts/archive-portraits.py $lib --classics
python scripts/archive-portraits.py $lib --merge
python scripts/validate-content.py $lib
```

Use [the Windows instructions](README.md) to build the executable and ZIP. To test graphics without a user profile, run `python scripts/preview-packs.py dist "$lib\Release" 19475` locally and point the browser tests at the loopback address. Only compare FPS with Blender rendering stopped. Use the same quality, resolution, camera and number of live frames on both versions.

