[CmdletBinding()]
param(
    [string]$NpmCli,
    [switch]$SoloM08,
    [string]$HuellaCf01Previa
)

$ErrorActionPreference = 'Stop'
# Comprobar cada comando nativo igual en Windows PowerShell 5.1 y PowerShell 7.
$PSNativeCommandUseErrorActionPreference = $false
$raiz = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $raiz
try {
    if ((node --version) -ne 'v24.22.3') { throw 'Se requiere Node v24.22.3.' }
    $npmVersion = if ($NpmCli) { node $NpmCli --version } else { npm --version }
    if ($npmVersion -ne '11.19.1') { throw 'Se requiere npm 11.19.1.' }
    openssl version
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $referencia = if ($HuellaCf01Previa) { $HuellaCf01Previa } else { $env:URBANPULSE_CF01_HUELLA_PREVIA }
    if ($referencia -notmatch '^[a-f0-9]{64}$') {
        throw 'Se requiere una huella CF01 externa acreditada; no se calcula desde la composición bajo prueba.'
    }

    if (!$SoloM08) {
        if ($NpmCli) { node $NpmCli --prefix backend test } else { npm --prefix backend test }
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    $tsc = 'backend/node_modules/typescript/bin/tsc'
    $salida = "backend/dist/verify-cf01-m08-$([Guid]::NewGuid().ToString('N'))"
    node $tsc -p backend/tsconfig.json --outDir $salida
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $modulo = [Uri]::new((Resolve-Path "$salida/src/disponibilidad/infraestructura/politica-operativa-piloto.js").Path).AbsoluteUri
    $anterior = $env:URBANPULSE_CF01_HUELLA_PREVIA
    try {
        $env:URBANPULSE_CF01_HUELLA_PREVIA = $referencia
        node $tsc -p backend/test-m08/tsconfig.json --outDir $salida
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        $pruebas = @(Get-ChildItem -LiteralPath "$salida/test-m08" -Filter '*.test.js' | ForEach-Object FullName)
        if (!$pruebas.Count) { throw 'No se encontraron pruebas M08.' }
        node --test --test-isolation=none --test-reporter=tap $pruebas
        exit $LASTEXITCODE
    } finally {
        $env:URBANPULSE_CF01_HUELLA_PREVIA = $anterior
    }
} finally {
    Pop-Location
}
