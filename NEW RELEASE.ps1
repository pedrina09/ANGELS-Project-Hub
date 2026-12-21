param([Parameter(Mandatory=$true)][string]$Version)
$ErrorActionPreference = "Stop"

function Invoke-Native {
    param([Parameter(Mandatory=$true)][string]$Command,[string[]]$Arguments=@())
    $oldPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = @(& $Command @Arguments 2>&1)
        $code = $LASTEXITCODE
    } finally { $ErrorActionPreference = $oldPreference }
    if ($code -ne 0) {
        $details = ($output | ForEach-Object { "$_" }) -join [Environment]::NewLine
        throw "$Command $($Arguments -join ' ') failed ($code).`n$details"
    }
    foreach ($line in $output) { Write-Host "$line" }
}

if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Use a version like 1.0.1 (without the v)." }
$tag = "v$Version"
$packagePath = Join-Path $PSScriptRoot "package.json"
$package = Get-Content $packagePath -Raw | ConvertFrom-Json
if ([version]$Version -le [version]$package.version) {
    throw "New version must be higher than current version $($package.version)."
}
$package.version = $Version
$json = $package | ConvertTo-Json -Depth 40
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($packagePath, $json + [Environment]::NewLine, $utf8NoBom)

Push-Location $PSScriptRoot
try {
    Invoke-Native "git" @("add","-A")
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { $status = @(& git status --porcelain 2>&1); $statusCode = $LASTEXITCODE }
    finally { $ErrorActionPreference = $old }
    if ($statusCode -ne 0) { throw "Could not read Git status." }
    if ($status.Count -eq 0) { throw "No app changes found to publish." }
    Invoke-Native "git" @("commit","-m","Release $tag")
    Invoke-Native "git" @("push","origin","main")
    $existing = Invoke-Native "git" @("tag","--list",$tag)
    if (@($existing | ForEach-Object { "$_".Trim() }) -contains $tag) {
        throw "Tag $tag already exists. Choose a higher version."
    }
    Invoke-Native "git" @("tag",$tag)
    Invoke-Native "git" @("push","origin",$tag)
    Write-Host "Release $tag pushed. GitHub Actions will build and publish the Windows installer."
} finally { Pop-Location }
