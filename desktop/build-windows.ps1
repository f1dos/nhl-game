param(
  [string]$OutputDirectory,
  [string]$BuildCache=(Join-Path $env:LOCALAPPDATA 'Hockey Manager 27\Build'),
  [switch]$UseExistingBuild,
  [string]$ContentLibrary=$env:HM27_CONTENT_ROOT
)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
if(!$ContentLibrary) {
  $sibling=Join-Path (Split-Path -Parent $root) 'ClubPacks'
  if(Test-Path -LiteralPath (Join-Path $sibling 'library.ready')){$ContentLibrary=$sibling}
}
if($ContentLibrary -and !(Test-Path -LiteralPath $ContentLibrary -PathType Container)){
  throw "Missing content library: $ContentLibrary"
}
if(!$ContentLibrary){Write-Warning 'Building the compact edition without optional data. Pass -ContentLibrary for the full game.'}
if (!$OutputDirectory) {$OutputDirectory=Join-Path $root 'dist\downloads'}
$dest=[IO.Path]::GetFullPath($OutputDirectory)
$cache=[IO.Path]::GetFullPath($BuildCache)
$version='1.0.4402.50'
$sha='CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
$archive=Join-Path $cache "webview-$version.zip"
$sdk=Join-Path $cache $version
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
Push-Location -LiteralPath $root
try {
  if(!$UseExistingBuild){
    node node_modules/typescript/bin/tsc --noEmit
    if($LASTEXITCODE){throw 'TypeScript failed'}
    node node_modules/vite/bin/vite.js build
    if($LASTEXITCODE){throw 'Vite build failed'}
  }
  [IO.Directory]::CreateDirectory($cache) | Out-Null
  [IO.Directory]::CreateDirectory($dest) | Out-Null
  if (!(Test-Path -LiteralPath $archive)){
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $archive
  }
  if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $sha){throw 'WebView2 SDK digest mismatch'}
  if (!(Test-Path -LiteralPath $sdk)){
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($archive,$sdk)
  }
  Add-Type -AssemblyName System.Drawing
  $iconPath=Join-Path $cache 'game.ico'
  $source=[Drawing.Image]::FromFile((Join-Path $root 'src\assets\manager-icon.jpg'))
  try{
    $im=[Drawing.Bitmap]::new($source,256,256)
    $data=[IO.MemoryStream]::new()
    $im.Save($data,[Drawing.Imaging.ImageFormat]::Png)
    $writer=[IO.BinaryWriter]::new([IO.File]::Create($iconPath))
    try {
      $writer.Write([byte[]](0,0,1,0,1,0,0,0,0,0,1,0,32,0))
      $writer.Write([int]$data.Length)
      $writer.Write([int]22)
      $writer.Write($data.ToArray())
    } finally { $writer.Dispose();$data.Dispose();$im.Dispose() }
  } finally { $source.Dispose() }

  $game=Join-Path $dest 'Hockey-Manager-27.exe'
  $dist=Join-Path $root 'dist'
  $options=@('/nologo','/target:winexe','/platform:x64','/optimize+',"/win32icon:$iconPath","/out:$game",
    '/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll','/reference:System.Core.dll','/reference:System.Web.Extensions.dll',
    "/resource:$dest\Content\manifest.json,game/manifest.json",
    "/resource:$sdk\runtimes\win-x64\native\WebView2Loader.dll,WebView2Loader.dll",
    "/resource:$sdk\LICENSE.txt,LICENSE.txt","/resource:$sdk\NOTICE.txt,NOTICE.txt",
    "/resource:$dist\index.html,game/index.html")
  foreach($dll in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll'){
    $options+="/reference:$sdk\lib\net462\$dll"
    $options+="/resource:$sdk\lib\net462\$dll,$dll"
  }
  $packer=@((Join-Path $PSScriptRoot 'pack.py'),$dist,$dest)
  if($ContentLibrary){$packer+=@('--library',$ContentLibrary)}
  & python @packer
  if($LASTEXITCODE){throw 'Packing failed'}
  & $compiler @options (Join-Path $PSScriptRoot 'GameWindow.cs') (Join-Path $PSScriptRoot 'ContentPacks.cs')
  if($LASTEXITCODE){throw 'Windows compilation failed'}
  Get-Item -LiteralPath $game|Select-Object FullName,Length
} finally {Pop-Location}
