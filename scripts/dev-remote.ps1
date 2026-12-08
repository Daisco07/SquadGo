$ErrorActionPreference = "Stop"

$Root = "C:\Code\GitHub\SquadGo"
$Tailscale = Join-Path $env:ProgramFiles "Tailscale\tailscale.exe"

$OldApi = $env:EXPO_PUBLIC_API_URL
$OldDotenv = $env:EXPO_NO_DOTENV

$OwnFunnel = $false
$Pushed = $false

function Test-PublicApi([string]$Url) {
    try {
        $Response = Invoke-WebRequest `
            -UseBasicParsing `
            -Uri $Url `
            -TimeoutSec 8

        return $Response.StatusCode -eq 200
    }
    catch {
        return $false
    }
}

try {
    Write-Host "`n=== SQUADGO REMOTE DEV ===" -ForegroundColor Cyan

    if (-not (Test-Path -LiteralPath $Tailscale)) {
        throw "Tailscale is not installed."
    }

    Push-Location $Root
    $Pushed = $true

    $Branch = (& git branch --show-current).Trim()

    if ($Branch -ne "feature/sms-auth") {
        throw "Unexpected Git branch: $Branch"
    }

    $Local = Invoke-WebRequest `
        -UseBasicParsing `
        -Uri "http://127.0.0.1:3000/api" `
        -TimeoutSec 10

    if ($Local.StatusCode -ne 200) {
        throw "Local backend is not ready."
    }

    Write-Host "Local API: READY" -ForegroundColor Green

    $StateText = (& $Tailscale status --json | Out-String)

    if ($LASTEXITCODE -ne 0) {
        throw "Cannot read Tailscale state."
    }

    $State = $StateText | ConvertFrom-Json

    if ($State.BackendState -ne "Running") {
        throw "Tailscale is not connected."
    }

    $Hostname = ([string]$State.Self.DNSName).TrimEnd(".")

    if (-not $Hostname.EndsWith(".ts.net")) {
        throw "Tailscale hostname unavailable."
    }

    $ApiUrl = "https://$Hostname/api"

    Write-Host "`n=== FUNNEL STATUS ===" -ForegroundColor Cyan

    $FunnelStatus = (& $Tailscale funnel status | Out-String)

    if ($LASTEXITCODE -ne 0) {
        throw "Cannot read Funnel status."
    }

    $Expected = $FunnelStatus -match (
        'proxy\s+http://(?:127\.0\.0\.1|localhost):3000(?:/|\s|$)'
    )

    $Active = Test-PublicApi $ApiUrl

    if ($Expected -and $Active) {
        Write-Host "Existing Funnel: READY" `
            -ForegroundColor Green
    }
    elseif ($Expected -or
            $FunnelStatus -match '(?i)Funnel on|proxy\s|tcp://') {
        throw "Funnel already configured but API is unavailable. Check the existing session; no changes made."
    }
    elseif ($Active) {
        throw "Public API is active but Funnel ownership is unclear. No new listener started."
    }
    else {
        Write-Host "Starting new Funnel..." -ForegroundColor Cyan

        & $Tailscale funnel --bg 3000

        if ($LASTEXITCODE -ne 0) {
            throw "Cannot start Funnel. If a foreground listener exists, close it with Ctrl+C."
        }

        $OwnFunnel = $true

        $Ready = $false

        for ($I = 0; $I -lt 12; $I++) {
            if (Test-PublicApi $ApiUrl) {
                $Ready = $true
                break
            }

            Start-Sleep -Seconds 2
        }

        if (-not $Ready) {
            throw "New Funnel did not become ready."
        }

        Write-Host "New Funnel: READY" `
            -ForegroundColor Green
    }

    $env:EXPO_PUBLIC_API_URL = $ApiUrl
    $env:EXPO_NO_DOTENV = "1"

    Write-Host "`n=== EXPO GO ===" -ForegroundColor Cyan
    Write-Host "API: $ApiUrl"
    Write-Host "Phone and computer may use different networks."
    Write-Host "Press Ctrl+C to finish."

    Push-Location (Join-Path $Root "mobile")

    try {
        & npx.cmd --no-install expo start --tunnel --go --clear

        if ($LASTEXITCODE -ne 0) {
            throw "Expo failed with code $LASTEXITCODE"
        }
    }
    finally {
        Pop-Location
    }
}
catch {
    Write-Host "`nNETWORK ERROR: $($_.Exception.Message)" `
        -ForegroundColor Red
}
finally {
    $env:EXPO_PUBLIC_API_URL = $OldApi
    $env:EXPO_NO_DOTENV = $OldDotenv

    if ($OwnFunnel) {
        Write-Host "Stopping Funnel created by this script..." `
            -ForegroundColor Yellow

        & $Tailscale funnel --https=443 off
    }
    else {
        Write-Host "Existing Funnel was not modified." `
            -ForegroundColor Yellow
    }

    if ($Pushed) {
        Pop-Location
    }

    Write-Host "`nSession finished."
}