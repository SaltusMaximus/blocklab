$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'Open http://127.0.0.1:5175 in your desktop browser.'
& node (Join-Path $PSScriptRoot 'scripts/serve.mjs')
