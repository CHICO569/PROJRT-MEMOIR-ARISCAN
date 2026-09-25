# Télécharge le corpus AgriBot dans ce dossier (clic droit > Exécuter avec PowerShell, ou lancer TELECHARGER.bat)
$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$base = Split-Path -Parent $MyInvocation.MyCommand.Path
$ok = 0; $ko = @()
Get-Content (Join-Path $base "liste.txt") -Encoding UTF8 | ForEach-Object {
  if ($_ -notmatch "\|") { return }
  $p = $_.Split("|"); $dir = Join-Path $base $p[0]; $out = Join-Path $dir $p[1]; $url = $p[2]
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  if (Test-Path $out) { Write-Host "[deja] $($p[1])"; $ok++; return }
  try {
    Invoke-WebRequest -Uri $url -OutFile $out -UserAgent "Mozilla/5.0" -TimeoutSec 120 -UseBasicParsing
    $head = [System.IO.File]::ReadAllBytes($out)[0..3] -join ","
    if ($head -eq "37,80,68,70") { Write-Host "[OK]   $($p[1])" -ForegroundColor Green; $ok++ }
    else { Remove-Item $out; throw "pas un PDF (page web ou acces refuse)" }
  } catch { Write-Host "[ECHEC] $($p[1]) : $($_.Exception.Message)" -ForegroundColor Red; $ko += "$($p[1]) -> $url" }
}
Write-Host "`n$ok document(s) telecharge(s)."
if ($ko.Count) { Write-Host "Echecs (ouvre ces liens a la main dans le navigateur) :" -ForegroundColor Yellow; $ko | ForEach-Object { Write-Host "  $_" } ; $ko | Set-Content (Join-Path $base "echecs.txt") -Encoding UTF8 }
Read-Host "`nAppuie sur Entree pour fermer"
