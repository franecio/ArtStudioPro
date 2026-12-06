$ErrorActionPreference = "SilentlyContinue"
$port = 4174
Set-Location $PSScriptRoot
Write-Host "ArtStudio Pro: http://localhost:$port"
Start-Process "http://localhost:$port"
if (Get-Command py -ErrorAction SilentlyContinue) { py -m http.server $port; exit }
if (Get-Command python -ErrorAction SilentlyContinue) { python -m http.server $port; exit }
if (Get-Command npx -ErrorAction SilentlyContinue) { npx --yes serve -l $port .; exit }
Write-Host "Instale Python ou Node para servir o site localmente."
Read-Host "Enter para sair"
