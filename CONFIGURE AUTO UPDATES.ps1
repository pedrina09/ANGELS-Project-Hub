param(
  [Parameter(Mandatory=$true)][string]$GitHubOwner,
  [string]$Repository = "ANGELS-Project-Hub"
)
$ErrorActionPreference = "Stop"
$packagePath = Join-Path $PSScriptRoot "package.json"
$package = Get-Content $packagePath -Raw | ConvertFrom-Json
$package.build.publish[0].owner = $GitHubOwner
$package.build.publish[0].repo = $Repository
$package | ConvertTo-Json -Depth 30 | Set-Content $packagePath -Encoding UTF8
Write-Host "Update feed configured: https://github.com/$GitHubOwner/$Repository/releases"
Write-Host "Now push this project to that repository and publish the first v1.0.0 tag."