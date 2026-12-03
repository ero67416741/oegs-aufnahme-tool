<# :
@echo off
rem ====================================================================
rem  OeGS Aufnahme-Tool starten (Doppelklick auf diese Datei)
rem  Startet einen kleinen lokalen Webserver mit Windows-Bordmitteln
rem  (PowerShell) und oeffnet das Tool im Browser. Keine Installation.
rem  Beenden: dieses Fenster schliessen.
rem ====================================================================
setlocal
set "OEGS_DIR=%~dp0"
set "OEGS_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression (Get-Content -Raw -LiteralPath $env:OEGS_SELF)"
echo.
echo Server beendet.
pause
exit /b
#>

# ---------------------------------------------------------------- PowerShell-Teil
# Liefert die Dateien dieses Ordners nur an den eigenen Rechner aus (localhost).
$dir = $env:OEGS_DIR.TrimEnd('\')
$typen = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.mjs'  = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json'
  '.csv'  = 'text/csv; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.wasm' = 'application/wasm'
  '.task' = 'application/octet-stream'
}

# Freien Port suchen (8000 bis 8010)
$listener = $null
for ($port = 8000; $port -le 8010; $port++) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$port/")
  try { $l.Start(); $listener = $l; break } catch { }
}
if (-not $listener) {
  Write-Host 'FEHLER: Kein freier Port zwischen 8000 und 8010 gefunden.' -ForegroundColor Red
  return
}

$url = "http://localhost:$port/index.html"
Write-Host ''
Write-Host '  OeGS Aufnahme-Tool' -ForegroundColor Green
Write-Host "  Adresse:  $url"
Write-Host '  Beenden:  dieses Fenster schliessen'
Write-Host ''
if (-not $env:OEGS_NO_BROWSER) { Start-Process $url }

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $rel = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ($rel -eq '') { $rel = 'index.html' }
      $voll = [System.IO.Path]::GetFullPath((Join-Path $dir $rel))
      # Nichts ausserhalb des Tool-Ordners ausliefern
      $erlaubt = $voll.StartsWith($dir + '\', [System.StringComparison]::OrdinalIgnoreCase)
      if ($erlaubt -and (Test-Path -LiteralPath $voll -PathType Leaf)) {
        $bytes = [System.IO.File]::ReadAllBytes($voll)
        $ext = [System.IO.Path]::GetExtension($voll).ToLower()
        if ($typen.ContainsKey($ext)) { $res.ContentType = $typen[$ext] }
        else { $res.ContentType = 'application/octet-stream' }
        # Kein Zwischenspeichern, damit Aenderungen an der HTML sofort sichtbar sind
        $res.Headers.Add('Cache-Control', 'no-store')
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
        Write-Host "  200  /$rel"
      } else {
        $res.StatusCode = 404
        Write-Host "  404  /$rel" -ForegroundColor Yellow
      }
    } catch {
      try { $res.StatusCode = 500 } catch { }
    } finally {
      try { $res.Close() } catch { }
    }
  }
} finally {
  $listener.Stop()
}
