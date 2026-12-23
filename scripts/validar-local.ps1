# Puerta local de pruebas; Windows PowerShell 5.1+ y Docker Desktop (contenedores Linux).
# No toca la instalación wesports-pg ni publica puertos.
[CmdletBinding()]
param([switch]$SoloPruebas)
$ErrorActionPreference = 'Stop'
function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Exe terminó con código $LASTEXITCODE" }
}
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $root
$run = [Guid]::NewGuid().ToString('N')
$lab = "wesports-local-test-$run"
$temp = Join-Path ([IO.Path]::GetTempPath()) "wesports-local-$run"
$created = $false
try {
    Invoke-Checked git @('diff','--quiet','HEAD','--')
    $commit = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0 -or $commit -notmatch '^[a-f0-9]{40}$') { throw 'No se pudo identificar HEAD.' }
    Invoke-Checked docker @('info','--format','{{.OSType}}')
    New-Item -ItemType Directory -Path $temp | Out-Null
    $archive = Join-Path $temp 'source.zip'
    $source = Join-Path $temp 'source'
    Invoke-Checked git @('archive','--format=zip',"--output=$archive",'HEAD')
    Expand-Archive -LiteralPath $archive -DestinationPath $source
    $version = (Get-Content -Raw (Join-Path $source 'package.json') | ConvertFrom-Json).version
    Write-Host "Validando WESPORTS $version / $commit"
    $password = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
    Invoke-Checked docker @('run','-d','--name',$lab,'--label','wesports.local.test=true','-e','POSTGRES_USER=wesports_test','-e',"POSTGRES_PASSWORD=$password",'postgres:17')
    $created = $true
    $ready = $false
    for ($i=0; $i -lt 60; $i++) {
        & docker exec $lab pg_isready -h 127.0.0.1 -U wesports_test -d postgres *> $null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'PostgreSQL de laboratorio no inició.' }
    $mount = "type=bind,source=$source,target=/source,readonly"
    $commands = @'
set -eu
mkdir /work
cp -a /source/. /work/
cd /work
npm ci --ignore-scripts
find src test scripts -name '*.js' -print0 | xargs -0 -n1 node --check
npm test
for f in scripts/backup.sh scripts/restore-isolated.sh scripts/backup-smoke.sh; do bash -n "$f"; done
node -e "const fs=require('fs'),ejs=require('ejs');for(const f of fs.readdirSync('src/views'))if(f.endsWith('.ejs'))ejs.compile(fs.readFileSync('src/views/'+f,'utf8'),{filename:f});"
if [ "$WESPORTS_LOCAL_SECURITY" = 1 ]; then npm audit --omit=dev --audit-level=high; fi
'@
    # Archivo LF sin BOM: evita problemas de comillas de bash -c en Windows PowerShell 5.1.
    $runner = Join-Path $temp 'run-tests.sh'
    [IO.File]::WriteAllText($runner, ($commands -replace "`r",""), (New-Object System.Text.UTF8Encoding($false)))
    $runnerMount = "type=bind,source=$runner,target=/run-tests.sh,readonly"
    $security = if ($SoloPruebas) { '0' } else { '1' }
    Invoke-Checked docker @('run','--rm','--network',"container:$lab",'--mount',$mount,'--mount',$runnerMount,'-e','WESPORTS_PG_TEST=1','-e',"PG_TEST_PASSWORD=$password",'-e',"WESPORTS_LOCAL_SECURITY=$security",'node:22-bookworm-slim','bash','/run-tests.sh')
    if (-not $SoloPruebas) {
        Invoke-Checked docker @('run','--rm','--network','none','-e','SEMGREP_SEND_METRICS=off','--mount',$mount,'semgrep/semgrep:1.145.0','semgrep','scan','--config','/source/security/semgrep.yml','--metrics=off','--disable-version-check','--error','--exclude','public','/source/src')
        Invoke-Checked docker @('run','--rm','--network','none','--mount',$mount,'ghcr.io/gitleaks/gitleaks:v8.30.1','dir','/source','--redact=100','--no-banner','--gitleaks-ignore-path','/source/.gitleaksignore')
    }
    Write-Host "PRUEBAS LOCALES APROBADAS: $version / $commit"
    if ($SoloPruebas) { Write-Host 'Auditoría de dependencias, SAST y secretos: no ejecutados.' }
    else { Write-Host 'Auditoría de dependencias, SAST y secretos: aprobados.' }
    Write-Host 'Pendiente por separado: Compose con rol limitado, Chromium, respaldo/restauración y aceptación local.'
} finally {
    if ($created) { & docker rm -f -v $lab | Out-Null; if ($LASTEXITCODE -ne 0) { Write-Warning "No se pudo retirar el laboratorio $lab." } }
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
    Pop-Location
}
