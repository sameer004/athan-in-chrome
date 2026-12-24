# Packages the extension for the Chrome Web Store: dist/salah-namaz-prayer-reminder-<version>.zip
# Usage (from the project folder):  powershell -ExecutionPolicy Bypass -File scripts/build.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json
$version = $manifest.version

# Everything the extension loads at runtime; docs, store assets and scripts stay out of the package.
$include = @(
  'manifest.json', 'background.js', 'offscreen.html', 'offscreen.js', 'athan.html', 'athan.js',
  'popup.html', 'popup.css', 'popup.js', 'options.html', 'options.css', 'options.js',
  'timetable.html', 'timetable.css', 'timetable.js', 'welcome.html', 'welcome.css', 'welcome.js',
  'privacy.html', 'theme-boot.js', 'lib', 'overlay', 'assets', 'icons'
)

$dist = Join-Path $root 'dist'
$stage = Join-Path $dist 'stage'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force $stage | Out-Null
foreach ($item in $include) {
  $src = Join-Path $root $item
  if (-not (Test-Path $src)) { throw "Missing $item" }
  Copy-Item -Recurse $src (Join-Path $stage $item)
}

$zip = Join-Path $dist "salah-namaz-prayer-reminder-$version.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
# Compress-Archive on Windows PowerShell writes "\" separators, which the Web Store rejects; write "/" entries.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  Get-ChildItem -Recurse -File $stage | ForEach-Object {
    $entry = $_.FullName.Substring($stage.Length + 1).Replace('\', '/')
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $entry, 'Optimal') | Out-Null
  }
} finally {
  $archive.Dispose()
}
Remove-Item -Recurse -Force $stage
$size = [math]::Round((Get-Item $zip).Length / 1MB, 2)
Write-Host "Built $zip ($size MB)"
