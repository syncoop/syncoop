<#
.SYNOPSIS
  Run a local development instance of Syncoop: database, server and client. Press Ctrl+C to stop everything.
.EXAMPLE
  .\dev.ps1
.EXAMPLE
  .\dev.ps1 -Demo
.EXAMPLE
  .\dev.ps1 -ApiPort 4001 -ClientPort 8081
.EXAMPLE
  .\dev.ps1 -MongoUri mongodb://localhost/syncoop
#>
param(
  # Include the professional office with 300 lots and sample Premium and Pro prices
  [switch]$Demo,
  [int]$ApiPort = 4000,
  [int]$ClientPort = 8080,
  [int]$DbPort = 27117,
  # Use this database, left as it is, instead of the one started by the script. It must be a replica set, see README.md
  [string]$MongoUri
)

$ErrorActionPreference = 'Stop'
$serverDir = Join-Path $PSScriptRoot 'server'
$clientDir = Join-Path $PSScriptRoot 'client'
$dataDir = Join-Path $serverDir '.dev'
$processes = @()

function Test-Listening([int]$Port) {
  [bool]([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -eq $Port })
}

function Start-Node([string]$Directory, [string[]]$Arguments) {
  $process = Start-Process node -ArgumentList $Arguments -WorkingDirectory $Directory -NoNewWindow -PassThru
  $null = $process.Handle # Required to read the exit code later
  $process
}

function Wait-Port([int]$Port, [string]$Name, $Process, [int]$Seconds = 60) {
  $end = (Get-Date).AddSeconds($Seconds)
  while (-not (Test-Listening $Port)) {
    if ($Process.HasExited) { throw "The $Name stopped during its startup, see the messages above." }
    if ((Get-Date) -gt $end) { throw "The $Name did not start within $Seconds seconds." }
    Start-Sleep -Milliseconds 200
  }
}

if ($Demo -and $MongoUri) { throw 'The example is only added to the database started by this script. For your own one, use "npm run seed -- --demo" in the server folder.' }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required, see README.md.' }

$ports = @($ApiPort, $ClientPort)
if (-not $MongoUri) { $ports += $DbPort }
foreach ($port in $ports) {
  if (Test-Listening $port) {
    throw "Port $port is already used by another program. Stop it, or choose other ports with -ApiPort, -ClientPort or -DbPort."
  }
}

foreach ($dir in $serverDir, $clientDir) {
  if (-not (Test-Path (Join-Path $dir 'node_modules'))) {
    Write-Host "Installing the dependencies of $dir" -ForegroundColor Cyan
    Push-Location $dir
    try { & npm.cmd install } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw "npm install failed in $dir" }
  }
}

$secretBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($secretBytes)
$settings = @{
  NODE_ENV         = 'development'
  PORT             = "$ApiPort"
  TOKEN_SECRET     = [BitConverter]::ToString($secretBytes)
  MONGODB_URI      = if ($MongoUri) { $MongoUri } else { "mongodb://127.0.0.1:$DbPort/syncoop" }
  WEBSITE_ROOT     = "http://localhost:$ClientPort"
  UPLOAD_DIRECTORY = Join-Path $dataDir 'uploads'
  VITE_API_BASE    = "http://localhost:$ApiPort"
}
if ($Demo) {
  # Sample prices in euros excluding VAT. Use a dummy transfer, no payment provider.
  $planDefaults = @{
    PLAN_PRICE                  = '60'
    PLAN_FREE_UNITS             = '5'
    PLAN_INCLUDED_UNITS         = '15'
    PLAN_PRICE_UNIT             = '6'
    PLAN_INCLUDE_ANNEXES        = 'false'
    PLAN_TRIAL_DAYS             = '30'
    PLAN_PRO_TRIAL_DAYS         = '30'
    PLAN_PRO_INCLUDED_UNITS     = '50'
    PLAN_PRO_PRICE              = '228'
    PLAN_PRO_PRICE_PERSON       = '0'
    PLAN_PRO_PRICE_LOT          = '2.40'
    PLAN_PRO_PRICE_RENTAL       = '9.60'
    PLAN_PRO_PRICE_COLLABORATOR = '60'
    PLAN_SELLER_NAME            = 'Syncoop Demo'
    PLAN_SELLER_ADDRESS         = '1 rue de la Demo, 67000 Strasbourg'
    PLAN_SELLER_SIREN           = '000000000'
    PLAN_SELLER_VAT             = 'FR00000000000'
    PLAN_IBAN                   = 'FR0000000000000000000000000'
  }
  foreach ($name in $planDefaults.Keys) {
    if (-not [Environment]::GetEnvironmentVariable($name)) {
      $settings[$name] = $planDefaults[$name]
    }
  }
}
$previous = @{}

try {
  foreach ($name in $settings.Keys) {
    $previous[$name] = [Environment]::GetEnvironmentVariable($name)
    [Environment]::SetEnvironmentVariable($name, $settings[$name])
  }
  $null = New-Item -ItemType Directory -Force $settings.UPLOAD_DIRECTORY

  if (-not $MongoUri) {
    Write-Host 'Starting the database (the first run may download MongoDB)' -ForegroundColor Cyan
    $database = Start-Node $serverDir @('scripts/dev-db.js', $DbPort, '.dev/db')
    $processes += $database
    Wait-Port $DbPort 'database' $database 600
    $seed = Start-Node $serverDir (@('scripts/dev-seed.js') + $(if ($Demo) { '--demo'; '--large' }))
    $seed.WaitForExit()
    if ($seed.ExitCode -ne 0) { throw 'The database could not be initialized, see the messages above.' }
  }

  Write-Host 'Starting the server and the client' -ForegroundColor Cyan
  $server = Start-Node $serverDir @('scripts/dev-watch.js')
  $processes += $server
  $client = Start-Node $clientDir @('node_modules/vite/bin/vite.js', '--port', $ClientPort, '--strictPort')
  $processes += $client
  Wait-Port $ApiPort 'server' $server
  Wait-Port $ClientPort 'client' $client

  Write-Host ''
  Write-Host "Syncoop is ready on http://localhost:$ClientPort (API on http://localhost:$ApiPort)" -ForegroundColor Green
  if (-not $MongoUri) { Write-Host 'First login: admin / admin' -ForegroundColor Green }
  if ($Demo) { Write-Host "Demo plans: http://localhost:$ClientPort/tarifs (Premium and Pro)" -ForegroundColor Green }
  Write-Host 'Press Ctrl+C to stop.' -ForegroundColor Green

  while (-not ($processes | Where-Object { $_.HasExited })) { Start-Sleep -Milliseconds 500 }
  Write-Host 'One of the programs stopped, stopping the others.' -ForegroundColor Yellow
} finally {
  # Ctrl+C is also received by the programs: let them stop by themselves first
  foreach ($process in $processes) {
    if (-not $process.WaitForExit(3000)) { & taskkill.exe /PID $process.Id /T /F 2>$null | Out-Null }
  }
  foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name, $previous[$name]) }
}
