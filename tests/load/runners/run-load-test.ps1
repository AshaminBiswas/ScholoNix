param(
  [ValidateSet("smoke", "mixed", "stress", "spike", "gps")]
  [string]$Scenario = "smoke",
  [string]$BaseUrl = "http://localhost:3000",
  [string]$TenantSlug = "",
  [string]$SessionCookie = "",
  [string]$AuthBearerToken = "",
  [string]$TestTripId = "",
  [string]$TestBusId = "",
  [switch]$SaveSummary
)

$ErrorActionPreference = "Stop"

$k6Cmd = Get-Command k6 -ErrorAction SilentlyContinue
$k6Exe = if ($k6Cmd) {
  $k6Cmd.Source
} elseif (Test-Path "$env:ProgramFiles\k6\k6.exe") {
  "$env:ProgramFiles\k6\k6.exe"
} else {
  $null
}
if (-not $k6Exe) {
  Write-Error "k6 is not installed. Run: winget install --id GrafanaLabs.k6 --source winget"
}

$scriptMap = @{
  smoke  = "tests/load/scenarios/smoke.js"
  mixed  = "tests/load/scenarios/http-mixed-load.js"
  stress = "tests/load/scenarios/stress.js"
  spike  = "tests/load/scenarios/spike.js"
  gps    = "tests/load/scenarios/live-bus-gps.js"
}

$targetScript = $scriptMap[$Scenario]
$k6Args = @("run", "-e", "BASE_URL=$BaseUrl")

if ($TenantSlug)      { $k6Args += @("-e", "TENANT_SLUG=$TenantSlug") }
if ($SessionCookie)   { $k6Args += @("-e", "SESSION_COOKIE=$SessionCookie") }
if ($AuthBearerToken) { $k6Args += @("-e", "AUTH_BEARER_TOKEN=$AuthBearerToken") }
if ($TestTripId)      { $k6Args += @("-e", "TEST_TRIP_ID=$TestTripId") }
if ($TestBusId)       { $k6Args += @("-e", "TEST_BUS_ID=$TestBusId") }

if ($SaveSummary) {
  $resultsDir = "tests/load/results"
  if (-not (Test-Path $resultsDir)) {
    New-Item -ItemType Directory -Path $resultsDir -Force | Out-Null
  }
  $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $k6Args += @("--summary-export", "$resultsDir/$Scenario-$timestamp.json")
}

$k6Args += $targetScript
Write-Host "Running k6 scenario '$Scenario' against $BaseUrl ..." -ForegroundColor Cyan
& $k6Exe @k6Args
exit $LASTEXITCODE
