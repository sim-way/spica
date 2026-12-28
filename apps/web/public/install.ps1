# Spica CLI zero-runtime Windows installer
# Usage: irm https://spica.simway.io/install.ps1 | iex
$ErrorActionPreference = "Stop"

$Repo = "sim-way/spica"
$Version = if ($env:SPICA_VERSION) { $env:SPICA_VERSION } else { "latest" }
$InstallDir = if ($env:SPICA_INSTALL_DIR) { $env:SPICA_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA "Spica\bin" }

function Resolve-LatestTag {
  param([string]$Repository)

  try {
    $latest = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repository/releases/latest" -Headers @{ Accept = "application/vnd.github+json" }
    if ($latest.tag_name) { return [string]$latest.tag_name }
  } catch {
    # No stable release yet or rate-limited; fall back to listing releases (including pre-releases).
  }

  try {
    $releases = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repository/releases?per_page=10" -Headers @{ Accept = "application/vnd.github+json" }
    $first = $releases | Where-Object { -not $_.draft -and $_.tag_name } | Select-Object -First 1
    if ($first.tag_name) { return [string]$first.tag_name }
  } catch {
    # Fall back to scraping releases HTML.
  }

  $page = Invoke-WebRequest -Uri "https://github.com/$Repository/releases" -UseBasicParsing
  if ($page.Content -match "/$([regex]::Escape($Repository))/releases/tag/([^""?#]+)") {
    return $Matches[1]
  }

  throw "Could not resolve latest release tag for $Repository. Set `$env:SPICA_VERSION and retry."
}

$ArchiveName = "spica-windows-x64.zip"
if ($env:SPICA_DOWNLOAD_BASE_URL) {
  $BaseUrl = $env:SPICA_DOWNLOAD_BASE_URL.TrimEnd("/")
} elseif ($Version -eq "latest") {
  $Tag = Resolve-LatestTag -Repository $Repo
  $BaseUrl = "https://github.com/$Repo/releases/download/$Tag"
} else {
  $Tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
  $BaseUrl = "https://github.com/$Repo/releases/download/$Tag"
}

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("spica-install-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
  $ArchivePath = Join-Path $TmpDir $ArchiveName
  $ChecksumsPath = Join-Path $TmpDir "checksums.txt"

  Write-Host "Downloading Spica (windows-x64) from $BaseUrl..."
  Invoke-WebRequest -Uri "$BaseUrl/$ArchiveName" -OutFile $ArchivePath -UseBasicParsing

  if ($env:SPICA_SKIP_CHECKSUM -ne "1") {
    Invoke-WebRequest -Uri "$BaseUrl/checksums.txt" -OutFile $ChecksumsPath -UseBasicParsing
    $ExpectedLine = Get-Content $ChecksumsPath | Where-Object { $_ -match "\s+\*?$([regex]::Escape($ArchiveName))$" } | Select-Object -First 1
    if (-not $ExpectedLine) {
      throw "No checksum entry found for $ArchiveName in checksums.txt"
    }
    $Expected = ($ExpectedLine -split "\s+")[0].ToLowerInvariant()
    $Actual = (Get-FileHash -Path $ArchivePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($Actual -ne $Expected) {
      throw "Checksum mismatch for $ArchiveName (expected $Expected, got $Actual)"
    }
  }

  Expand-Archive -Path $ArchivePath -DestinationPath $TmpDir -Force
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  $DestPath = Join-Path $InstallDir "spica.exe"
  Move-Item -Path (Join-Path $TmpDir "spica.exe") -Destination $DestPath -Force

  Write-Host "Installed Spica to $DestPath"
  & $DestPath --version

  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if ($UserPath -notlike "*$InstallDir*") {
    Write-Host ""
    Write-Host "Add $InstallDir to your User PATH to run 'spica' from anywhere:"
    Write-Host "  [Environment]::SetEnvironmentVariable('Path', `$env:Path + ';$InstallDir', 'User')"
  }
} finally {
  Remove-Item -Recurse -Force -Path $TmpDir -ErrorAction SilentlyContinue
}
