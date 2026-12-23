# Una puerta conjunta: no migra ni inicia la instalación de trabajo.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $root
$originalPath = $env:Path
try {
    & git diff --quiet HEAD --
    if ($LASTEXITCODE -ne 0) { throw 'Hay cambios versionados sin confirmar.' }
    $commit = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0 -or $commit -notmatch '^[a-f0-9]{40}$') { throw 'No se pudo identificar HEAD.' }
    $node = Get-Command node -ErrorAction SilentlyContinue
    $nodeVersion = if ($node) { & node -p "process.versions.node.split('.')[0]" } else { '' }
    if ($nodeVersion -ne '22') {
        $portable = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'WESPORTS-tools') -Directory -Filter 'node-v22.*-win-x64' -ErrorAction SilentlyContinue |
            Where-Object { Test-Path (Join-Path $_.FullName 'node.exe') } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if (!$portable) { throw 'Se requiere Node.js 22 (instalado o portable en LOCALAPPDATA/WESPORTS-tools).' }
        $env:Path = $portable.FullName + ';' + $env:Path
    }
    & node -e "if(process.versions.node.split('.')[0]!=='22')process.exit(1)"
    if ($LASTEXITCODE -ne 0) { throw 'Se requiere Node.js 22.' }
    $bash = Join-Path $env:ProgramFiles 'Git\bin\bash.exe'
    if (!(Test-Path $bash)) { throw 'No se encontró Git Bash en Program Files.' }
    & $bash -c "python3 -c 'import sys; assert sys.version_info >= (3,9)'"
    if ($LASTEXITCODE -ne 0) { throw 'Git Bash requiere Python 3.9+ invocable como python3.' }
    Write-Host "Entrega POS candidata / $commit"
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'validar-local.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas locales o los controles de seguridad.' }
    if ((& git rev-parse HEAD).Trim() -ne $commit) { throw 'HEAD cambió durante la validación.' }
    & $bash scripts/validar-integracion-local.sh
    if ($LASTEXITCODE -ne 0) { throw 'Falló la integración de Compose, Chromium o restauración.' }
    if ((& git rev-parse HEAD).Trim() -ne $commit) { throw 'HEAD cambió durante la validación.' }
    Write-Host "ENTREGA POS: PUERTAS LOCALES APROBADAS / $commit"
    Write-Host 'Revisa los avisos de npm audit, conserva la evidencia, y verifica el respaldo del origen antes de migrar.'
    Write-Host 'No se ha migrado la instalación de trabajo ni se ha fusionado main.'
} finally {
    $env:Path = $originalPath
    Pop-Location
}
