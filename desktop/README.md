# Hockey Manager 27 for Windows x64

Run from the repository root with the project dependencies, Python 3.11+ and the Windows .NET Framework x64 compiler installed. The compact build contains the core game and fonts. The full build also includes the local library described in [Content packs](CONTENT.md).

```powershell
$library = (Resolve-Path '..\ClubPacks').Path
$output = Join-Path $library 'Release'
.\desktop\build-windows.ps1 -ContentLibrary $library -OutputDirectory $output
python desktop/zip-game.py $output "$library\Hockey-Manager-27-Win64.zip"
```

The build checks TypeScript, creates a production bundle, verifies the downloaded WebView2 SDK archive by SHA-256, then compiles the window with the Windows .NET Framework x64 compiler. Pass `-OutputDirectory` to keep the executable outside `dist` between builds. Use `-UseExistingBuild` only if the production bundle is current.

Extract the entire ZIP and run `Hockey-Manager-27.exe` on Windows with Microsoft Edge WebView2 Runtime and .NET Framework 4.6.2 or newer. Keep the executable, `Content` and `Licenses` together. The game starts in borderless fullscreen on the display under the pointer. Press F11 to switch to a window or back. Use **Settings → Content packs → Verify files** to check local files against the hashes embedded in the executable. Leave settings to stop an active scan.

With no explicit arguments the build writes to `dist\downloads`. It selects the library from `HM27_CONTENT_ROOT` or a sibling `ClubPacks` directory with a successful `library.ready` validation. With neither present, it builds the compact game and prints a warning. Use a fresh output directory when changing editions.

## Careers

The desktop profile lives under `%LOCALAPPDATA%\Hockey Manager 27\Profile`. Existing installations continue to use their original profile. Moving the game folder leaves this profile in place. To bring over a browser career, use **Settings → Export JSON** in the browser, then **Load career → Import career from JSON** in the desktop app. The original career remains in the browser. Fonts are local. Images missing from the installed library can still require a connection. Initials appear when no player photo is available.

## Smoke test

```powershell
$check = Start-Process -FilePath "$output\Hockey-Manager-27.exe" -ArgumentList '--verify' -PassThru -Wait -WindowStyle Hidden
$check.ExitCode
Get-Content -LiteralPath "$env:LOCALAPPDATA\Hockey Manager 27\verify.log"
```

The test uses a separate `TestProfile`. It opens the menu, starts the integrity check, exercises the portrait and history library when installed and checks a High quality match with 12 players on the ice. A successful run exits with code 0.
