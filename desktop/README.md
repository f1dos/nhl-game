# Hockey Manager 27 for Windows x64

Run the following command from the repository root in PowerShell with the project dependencies installed.

```powershell
.\desktop\build-windows.ps1
```

The build checks TypeScript, creates a production bundle, verifies the downloaded WebView2 SDK archive by SHA-256, then compiles the window with the Windows .NET Framework x64 compiler. Pass `-OutputDirectory` to keep the executable outside `dist` between builds. Use `-UseExistingBuild` only if the production bundle is current.

Launch `dist\downloads\Hockey-Manager-27.exe` on a Windows machine with Microsoft Edge WebView2 Runtime and .NET Framework 4.6.2 or newer. The game loads packaged resources directly. The title menu has a fullscreen toggle and an exit button. F11 toggles fullscreen during play.

## Careers

The desktop profile lives under `%LOCALAPPDATA%\Hockey Manager 27\Profile`. Existing installations continue to use their original profile. Moving the executable leaves this profile in place. To bring over a browser career, use **Settings → Export JSON** in the browser, then **Load career → Import career from JSON** in the desktop app. The original career remains in the browser. Some externally hosted portraits, crests and fonts require a connection.

## Smoke test

```powershell
$check = Start-Process -FilePath '.\dist\downloads\Hockey-Manager-27.exe' -ArgumentList '--verify' -PassThru -Wait -WindowStyle Hidden
$check.ExitCode
Get-Content -LiteralPath "$env:LOCALAPPDATA\Hockey Manager 27\verify.log"
```

The test uses a separate `TestProfile`. It opens the menu and checks a High quality match with 12 players on the ice. A successful run exits with code 0.
