$ErrorActionPreference = "Stop"
$Repo = "ANGELS-Project-Hub"
$VersionTag = "v1.0.0"
$Description = "ANGELS game development project hub"

# Windows PowerShell 5.1 can promote native stderr output to ErrorRecord objects.
# Capture it, then use the native process exit code as the authoritative result.
function Invoke-Native {
    param(
        [Parameter(Mandatory=$true)][string]$Command,
        [string[]]$Arguments = @()
    )
    $oldPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $nativeOutput = @(& $Command @Arguments 2>&1)
        $nativeExitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $oldPreference
    }
    if ($null -eq $nativeExitCode) { $nativeExitCode = 0 }
    if ($nativeExitCode -ne 0) {
        $details = ($nativeOutput | ForEach-Object { "$_" }) -join [Environment]::NewLine
        throw "$Command $($Arguments -join ' ') failed (exit $nativeExitCode).`n$details"
    }
    return ,$nativeOutput
}
function Run-And-Show {
    param([string]$Command,[string[]]$Arguments=@())
    $result = Invoke-Native $Command $Arguments
    foreach ($line in $result) { Write-Host "$line" }
    return ,$result
}

Write-Host ""
Write-Host "ANGELS Project Hub - first release setup" -ForegroundColor Cyan
Write-Host "Repository: $Repo (PUBLIC)"
Write-Host "This setup uses stable Electron Builder and GitHub Releases auto-updates."
Write-Host ""

foreach ($required in @("node","npm","git","gh")) {
    if (-not (Get-Command $required -ErrorAction SilentlyContinue)) {
        throw "$required is missing. Install Node.js LTS, Git for Windows and GitHub CLI, then rerun this script."
    }
}

Run-And-Show "gh" @("auth","status") | Out-Null
$ownerLines = Invoke-Native "gh" @("api","user","--jq",".login")
$Owner = (($ownerLines | Select-Object -Last 1) -as [string]).Trim()
if (-not $Owner) { throw "Could not read the GitHub username from gh auth." }

$PackagePath = Join-Path $PSScriptRoot "package.json"
$Package = Get-Content $PackagePath -Raw | ConvertFrom-Json
$Package.build.publish[0].owner = $Owner
$Package.build.publish[0].repo = $Repo
$packageJson = $Package | ConvertTo-Json -Depth 40
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($PackagePath, $packageJson + [Environment]::NewLine, $utf8NoBom)

$GitIgnore = @"
node_modules/
release/
dist/
*.log
.DS_Store
Thumbs.db
"@
Set-Content (Join-Path $PSScriptRoot ".gitignore") $GitIgnore -Encoding UTF8

Push-Location $PSScriptRoot
try {
    Write-Host "Installing dependencies..." -ForegroundColor Cyan
    Run-And-Show "npm" @("install") | Out-Null

    if (-not (Test-Path (Join-Path $PSScriptRoot ".git"))) {
        Run-And-Show "git" @("init") | Out-Null
    }
    Run-And-Show "git" @("branch","-M","main") | Out-Null

    $nameLines = Invoke-Native "gh" @("api","user","--jq",".name")
    $gitName = (($nameLines | Select-Object -Last 1) -as [string]).Trim()
    if (-not $gitName) { $gitName = $Owner }
    $emailLines = Invoke-Native "gh" @("api","user","--jq",".email")
    $gitEmail = (($emailLines | Select-Object -Last 1) -as [string]).Trim()
    if (-not $gitEmail) { $gitEmail = "$Owner@users.noreply.github.com" }

    Run-And-Show "git" @("config","user.name",$gitName) | Out-Null
    Run-And-Show "git" @("config","user.email",$gitEmail) | Out-Null
    Run-And-Show "git" @("add","-A") | Out-Null

    $statusLines = Invoke-Native "git" @("status","--porcelain")
    if (@($statusLines).Count -gt 0) {
        Run-And-Show "git" @("commit","-m","ANGELS Project Hub v1.0.0") | Out-Null
    } else {
        Write-Host "Source is already committed."
    }

    # gh repo list returns an ordinary successful empty list for a missing repo.
    # This avoids intentionally requesting a 404, which PowerShell 5.1 mishandles.
    $repoLines = Invoke-Native "gh" @("repo","list",$Owner,"--limit","1000","--json","name","--jq",".[].name")
    $existingRepoNames = @($repoLines | ForEach-Object { "$_".Trim() })
    $repoExists = $existingRepoNames -contains $Repo

    if (-not $repoExists) {
        Write-Host "Creating public GitHub repository..." -ForegroundColor Cyan
        Run-And-Show "gh" @("repo","create","$Owner/$Repo","--public","--description",$Description) | Out-Null
    } else {
        Write-Host "The repository already exists; reusing it."
    }

    $remoteLines = Invoke-Native "git" @("remote")
    $remoteNames = @($remoteLines | ForEach-Object { "$_".Trim() })
    if ($remoteNames -contains "origin") {
        Run-And-Show "git" @("remote","set-url","origin","https://github.com/$Owner/$Repo.git") | Out-Null
    } else {
        Run-And-Show "git" @("remote","add","origin","https://github.com/$Owner/$Repo.git") | Out-Null
    }

    Write-Host "Pushing ANGELS source to GitHub..." -ForegroundColor Cyan
    Run-And-Show "git" @("push","-u","origin","main") | Out-Null

    $tagLines = Invoke-Native "git" @("tag","--list",$VersionTag)
    if (@($tagLines | ForEach-Object { "$_".Trim() }) -contains $VersionTag) {
        throw "The tag $VersionTag already exists locally. Do not overwrite a published release; use the next version."
    }
    Run-And-Show "git" @("tag",$VersionTag) | Out-Null
    Run-And-Show "git" @("push","origin",$VersionTag) | Out-Null

    Write-Host ""
    Write-Host "SOURCE UPLOADED AND BUILD TRIGGERED" -ForegroundColor Green
    Write-Host "Repository: https://github.com/$Owner/$Repo"
    Write-Host "Open the repository > Actions > Build and publish ANGELS for Windows."
    Write-Host "When the workflow succeeds, open Releases and download ANGELS-Project-Hub-Setup-1.0.0.exe."
} finally {
    Pop-Location
}
