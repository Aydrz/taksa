$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$localPropsPath = Join-Path $projectRoot "android\local.properties"

function Read-LocalProperty([string]$Key) {
  if (-not (Test-Path $localPropsPath)) { return $null }
  foreach ($line in Get-Content $localPropsPath) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
    $idx = $trimmed.IndexOf("=")
    if ($idx -lt 1) { continue }
    $k = $trimmed.Substring(0, $idx).Trim()
    if ($k -eq $Key) {
      $val = $trimmed.Substring($idx + 1).Trim()
      # Unescape Java .properties backslashes and colons (e.g. C\:\\Sdk\\Android -> C:\Sdk\Android)
      return ($val -replace '\\:', ':' -replace '\\\\', '\')
    }
  }
  return $null
}

$jdkHome = if ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
  $env:JAVA_HOME
} else {
  $propJdk = Read-LocalProperty "jdk.dir"
  if ($propJdk -and (Test-Path "$propJdk\bin\java.exe")) {
    $propJdk
  } else {
    $javaCmd = Get-Command java -ErrorAction SilentlyContinue
    if ($javaCmd) { Split-Path -Parent (Split-Path -Parent $javaCmd.Source) } else { $null }
  }
}

$sdkHome = if ($env:ANDROID_HOME -and (Test-Path "$env:ANDROID_HOME\platforms")) {
  $env:ANDROID_HOME
} elseif ($env:ANDROID_SDK_ROOT -and (Test-Path "$env:ANDROID_SDK_ROOT\platforms")) {
  $env:ANDROID_SDK_ROOT
} else {
  $propSdk = Read-LocalProperty "sdk.dir"
  if ($propSdk -and (Test-Path "$propSdk\platforms")) {
    $propSdk
  } elseif (Test-Path "$env:LOCALAPPDATA\Android\Sdk\platforms") {
    "$env:LOCALAPPDATA\Android\Sdk"
  } else {
    $null
  }
}

if (-not $jdkHome -or -not (Test-Path "$jdkHome\bin\java.exe")) {
  throw "JDK 21 tidak ditemukan. Set JAVA_HOME atau jdk.dir di android/local.properties."
}
if (-not $sdkHome -or -not (Test-Path "$sdkHome\build-tools")) {
  throw "Android SDK tidak ditemukan. Set ANDROID_HOME atau sdk.dir di android/local.properties."
}

$buildToolsDir = Get-ChildItem "$sdkHome\build-tools" -Directory | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$nodeDir = if ($nodeCmd) { Split-Path -Parent $nodeCmd.Source } elseif ($env:TAKSA_NODE_HOME) { $env:TAKSA_NODE_HOME } else { $null }

$env:JAVA_HOME = $jdkHome
$env:ANDROID_HOME = $sdkHome
$env:ANDROID_SDK_ROOT = $sdkHome
if ($nodeDir) {
  $env:PATH = "$nodeDir;$jdkHome\bin;$buildToolsDir;$env:PATH"
} else {
  $env:PATH = "$jdkHome\bin;$buildToolsDir;$env:PATH"
}

Set-Location $projectRoot
$pkg = Get-Content (Join-Path $projectRoot "package.json") -Raw | ConvertFrom-Json
$appVersion = if ($pkg.appVersion) { [string]$pkg.appVersion } elseif ($pkg.version) { [string]$pkg.version } else { "0.1.0" }
$verMatch = [regex]::Match($appVersion.Trim(), '^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?')
$isPrerelease = $verMatch.Success -and ([int]$verMatch.Groups[1].Value -eq 0)
$versionCode = if ($verMatch.Success) {
  $maj = [int]$verMatch.Groups[1].Value
  $min = [int]$verMatch.Groups[2].Value
  $pat = [int]$verMatch.Groups[3].Value
  $rev = if ($verMatch.Groups[4].Success) { [int]$verMatch.Groups[4].Value } else { 0 }
  if ($rev -eq 0 -and $maj -eq 0 -and ($min -lt 2 -or ($min -eq 2 -and $pat -le 4))) {
    [int][math]::Max(1, ($maj * 10000) + ($min * 100) + $pat)
  } else {
    [int][math]::Max(1, ($maj * 100000) + ($min * 1000) + ($pat * 10) + $rev)
  }
} else {
  100
}

Write-Host "[1/5] Build production web bundle & sync Capacitor Android (v$appVersion code $versionCode)..."
npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[2/5] Compile Android release APK with Gradle..."
Push-Location (Join-Path $projectRoot "android")
try {
  & ".\gradlew.bat" assembleRelease --no-daemon "-PtaksaVersionName=$appVersion" "-PtaksaVersionCode=$versionCode"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}

$unsignedApk = Join-Path $projectRoot "android\app\build\outputs\apk\release\app-release-unsigned.apk"
if (-not (Test-Path $unsignedApk)) {
  throw "APK unsigned tidak ditemukan di $unsignedApk"
}

Write-Host "[3/5] Resolve release signing keystore (external env / local.properties / local .signing)..."
$defaultSigningDir = Join-Path $projectRoot ".signing"
$keystorePath = if ($env:TAKSA_KEYSTORE_PATH) {
  $env:TAKSA_KEYSTORE_PATH
} else {
  $propKs = Read-LocalProperty "taksa.keystore"
  if ($propKs) { $propKs } else { Join-Path $defaultSigningDir "taksa-release.jks" }
}

$keyAlias = if ($env:TAKSA_KEY_ALIAS) { $env:TAKSA_KEY_ALIAS } else { "taksa" }
$passFile = if ($env:TAKSA_KEYSTORE_PASS_FILE) {
  $env:TAKSA_KEYSTORE_PASS_FILE
} else {
  $propPass = Read-LocalProperty "taksa.keystorePassFile"
  if ($propPass) { $propPass } else { "$keystorePath.pass" }
}

$storePass = if ($env:TAKSA_KEYSTORE_PASS) { $env:TAKSA_KEYSTORE_PASS } else { $null }

if (-not (Test-Path $keystorePath)) {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $keystorePath) | Out-Null
  if (-not $storePass) {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $storePass = [Convert]::ToBase64String($bytes) -replace '[^a-zA-Z0-9]', ''
    Set-Content -Path $passFile -Value $storePass -NoNewline
  }
  & "$jdkHome\bin\keytool.exe" -genkeypair -v `
    -keystore $keystorePath `
    -storetype PKCS12 `
    -alias $keyAlias `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -storepass $storePass `
    -keypass $storePass `
    -dname "CN=Taksa App, OU=Mobile, O=Taksa, L=Indonesia, ST=ID, C=ID"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not $storePass) {
  if (Test-Path $passFile) {
    $storePass = (Get-Content -Path $passFile -Raw).Trim()
  } else {
    throw "Set TAKSA_KEYSTORE_PASS atau taksa.keystorePassFile di android/local.properties untuk signing."
  }
}

Write-Host "[4/5] Zipalign & sign Taksa v$appVersion release APK..."
$releaseDir = Join-Path $projectRoot "release"
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
$alignedApk = Join-Path $releaseDir "Taksa-v$appVersion-aligned.apk"
$finalApk = Join-Path $releaseDir "Taksa-v$appVersion.apk"

if (Test-Path $alignedApk) { Remove-Item $alignedApk -Force }
if (Test-Path $finalApk) { Remove-Item $finalApk -Force }

& "$buildToolsDir\zipalign.exe" -f -p 4 $unsignedApk $alignedApk
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& "$buildToolsDir\apksigner.bat" sign `
  --ks $keystorePath `
  --ks-key-alias $keyAlias `
  --ks-pass "pass:$storePass" `
  --key-pass "pass:$storePass" `
  --out $finalApk `
  $alignedApk
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Remove-Item $alignedApk -Force -ErrorAction SilentlyContinue

Write-Host "[5/5] Verify APK signature & package metadata..."
& "$buildToolsDir\apksigner.bat" verify --print-certs $finalApk
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$apkFileInfo = Get-Item $finalApk
$sizeBytes = [int64]$apkFileInfo.Length
$sizeMB = [math]::Round($sizeBytes / 1MB, 2)
$hash = (Get-FileHash $finalApk -Algorithm SHA256).Hash.ToUpperInvariant()

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$sumsPath = Join-Path $releaseDir "SHA256SUMS.txt"
[System.IO.File]::WriteAllText($sumsPath, "$hash  Taksa-v$appVersion.apk`n", $utf8NoBom)

$versionManifestPath = Join-Path $projectRoot "public\version.json"
$existingNotes = "Rilis Taksa v$appVersion"
if (Test-Path $versionManifestPath) {
  try {
    $prevManifest = Get-Content $versionManifestPath -Raw | ConvertFrom-Json
    if ($prevManifest.notes) { $existingNotes = [string]$prevManifest.notes }
  } catch {
    # Keep default notes string if existing file is unreadable.
  }
}

$manifestObj = [ordered]@{
  version = $appVersion
  versionCode = $versionCode
  tag = "v$appVersion"
  prerelease = $isPrerelease
  apkName = "Taksa-v$appVersion.apk"
  apkSizeBytes = $sizeBytes
  apkSha256 = $hash
  apkUrl = "https://github.com/Aydrz/taksa/releases/download/v$appVersion/Taksa-v$appVersion.apk"
  releaseUrl = "https://github.com/Aydrz/taksa/releases/tag/v$appVersion"
  publishedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  notes = $existingNotes
}
$manifestJson = ($manifestObj | ConvertTo-Json -Depth 4) + "`n"
[System.IO.File]::WriteAllText($versionManifestPath, $manifestJson, $utf8NoBom)

Write-Host "APK_READY=$finalApk"
Write-Host "APK_SIZE_MB=$sizeMB"
Write-Host "APK_SHA256=$hash"
Write-Host "SHA256SUMS_READY=$sumsPath"
Write-Host "VERSION_MANIFEST_READY=$versionManifestPath"
