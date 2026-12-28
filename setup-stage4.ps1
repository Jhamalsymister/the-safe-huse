#==========================================================================
# Stage 4 helper: set az devops defaults (organization + project)
# Prompts for input, validates the org exists, applies defaults, verifies.
#
# Run with PowerShell:
#     powershell -ExecutionPolicy Bypass -File .\setup-stage4.ps1
#==========================================================================
param(
    [string]$Organization,
    [string]$Project
)

$Az = "C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd"
if (-not (Test-Path $Az)) {
    $Az = (Get-Command az -ErrorAction SilentlyContinue).Source
}
if (-not $Az) {
    Write-Host "Azure CLI not found. Install with: winget install Microsoft.AzureCLI" -ForegroundColor Red
    exit 1
}

function Test-Org([string]$OrgUrl) {
    if ($OrgUrl -notmatch '^https?://') {
        if ($OrgUrl -match '^[A-Za-z0-9_.-]+$') {
            $OrgUrl = "https://dev.azure.com/$OrgUrl"
        } else {
            Write-Host "  Invalid organization name: '$OrgUrl' (use letters/digits/._- only)" -ForegroundColor Yellow
            return $null
        }
    }
    $h = ([uri]$OrgUrl).Host
    if ($h -notmatch '(?i)^dev\.azure\.com$|^(.*?)\.visualstudio\.com$') {
        Write-Host "  Organization must be on dev.azure.com or *.visualstudio.com - got: $h" -ForegroundColor Yellow
        return $null
    }
    $parts = $OrgUrl.TrimEnd('/').Split('/')
    $name = $parts[$parts.Length - 1]
    if ($name -match '\s') {
        Write-Host "  Organization cannot contain spaces: '$name'" -ForegroundColor Yellow
        return $null
    }
    try {
        $r = Invoke-WebRequest -Uri "https://dev.azure.com/$name" -UseBasicParsing -TimeoutSec 15 -MaximumRedirection 0 -ErrorAction Stop
        if ($r.StatusCode -eq 200 -or $r.StatusCode -eq 302 -or $r.StatusCode -eq 203) {
            return "https://dev.azure.com/$name"
        }
        Write-Host "  Organization '$name' returned HTTP $($r.StatusCode) (not found)." -ForegroundColor Yellow
        return $null
    } catch {
        $sc = $_.Exception.Response.StatusCode.value__
        if ($sc -eq 404) { Write-Host "  Organization '$name' does not exist (404)." -ForegroundColor Yellow }
        else { Write-Host "  Could not verify organization (HTTP $sc). Check the name/URL." -ForegroundColor Yellow }
        return $null
    }
}

function Get-Arg([string]$Prompt) {
    for ($i = 0; $i -lt 5; $i++) {
        $v = Read-Host $Prompt
        if (-not [string]::IsNullOrWhiteSpace($v)) { return $v.Trim() }
        Write-Host "  (required)" -ForegroundColor Yellow
    }
    throw "Too many invalid attempts for: $Prompt"
}

Write-Host ""
Write-Host "=== Stage 4: Azure DevOps defaults ===" -ForegroundColor Cyan
Write-Host "Organization must be a REAL Azure DevOps org (must exist at dev.azure.com)." -ForegroundColor DarkGray
Write-Host "Create one at https://dev.azure.com if needed." -ForegroundColor DarkGray
Write-Host ""

if (-not $Organization) { $Organization = Get-Arg "Organization URL or name (e.g. https://dev.azure.com/theweldingdivision or theweldingdivision)" }
if (-not $Project) { $Project = Get-Arg "Project name (e.g. my-site, no spaces)" }

$OrgUrl = Test-Org $Organization
if (-not $OrgUrl) {
    Write-Host ""
    Write-Host "Stage 4 FAILED: organization could not be verified." -ForegroundColor Red
    Write-Host "No defaults were applied." -ForegroundColor Red
    exit 2
}

$Project = $Project.Trim()
if ($Project -match '\s') {
    Write-Host "Project cannot contain spaces ('$Project'). Skipping configure." -ForegroundColor Red
    exit 3
}

Write-Host ""
Write-Host "Applying defaults..." -ForegroundColor Cyan
& $Az devops configure --defaults organization=$OrgUrl project=$Project
if ($LASTEXITCODE -ne 0) {
    Write-Host "Stage 4 FAILED: az devops configure returned $LASTEXITCODE" -ForegroundColor Red
    exit 4
}

Write-Host ""
Write-Host "Saved defaults:" -ForegroundColor Green
& $Az devops configure -l 2>$null

Write-Host ""
Write-Host "Verifying project access (first real test)..." -ForegroundColor Cyan
$out = & $Az devops project list -o json 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "Stage 4 SUCCEEDED - organization and project are reachable." -ForegroundColor Green
    Write-Host "Try:  az devops project list   /   az repos list"
} else {
    Write-Host "Defaults applied, but project access test reported an issue:" -ForegroundColor Yellow
    Write-Host $out | Select-Object -First 10
}
exit 0