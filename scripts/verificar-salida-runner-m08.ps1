[CmdletBinding()]
param([string]$NpmCli)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$fixture = Join-Path ([IO.Path]::GetTempPath()) "urbanpulse-m08-runner-$([Guid]::NewGuid().ToString('N'))"
$carpetaScript = New-Item -ItemType Directory -Path (Join-Path $fixture 'scripts') -Force
$carpetaTsc = New-Item -ItemType Directory -Path (Join-Path $fixture 'backend/node_modules/typescript/bin') -Force
$runner = Join-Path $carpetaScript.FullName 'test-cf01-m08-r1.ps1'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'test-cf01-m08-r1.ps1') -Destination $runner
@'
const { mkdirSync, writeFileSync } = require("node:fs");
const { join, dirname } = require("node:path");
const out = process.argv[process.argv.indexOf("--outDir") + 1];
const modulo = join(out, "src/disponibilidad/infraestructura/politica-operativa-piloto.js");
const prueba = join(out, "test-m08/salida.test.js");
mkdirSync(dirname(modulo), { recursive: true });
mkdirSync(dirname(prueba), { recursive: true });
writeFileSync(modulo, "");
writeFileSync(prueba, 'require("node:test")("resultado controlado", () => require("node:assert/strict").equal(process.env.URBANPULSE_PRUEBA_SALIDA_M08, "0"));');
'@ | Set-Content -LiteralPath (Join-Path $carpetaTsc.FullName 'tsc') -Encoding ASCII

$anterior = $env:URBANPULSE_PRUEBA_SALIDA_M08
try {
    $argumentos = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $runner, '-SoloM08',
        '-HuellaCf01Previa', ('0' * 64))
    if ($NpmCli) { $argumentos += @('-NpmCli', $NpmCli) }
    foreach ($esperado in @(0, 1)) {
        $env:URBANPULSE_PRUEBA_SALIDA_M08 = "$esperado"
        $tap = (& powershell.exe @argumentos) -join [Environment]::NewLine
        $real = $LASTEXITCODE
        $aprobadas = 1 - $esperado
        if ($real -ne $esperado -or $tap -notmatch '(?m)^# tests 1\s*$' -or
            $tap -notmatch "(?m)^# pass $aprobadas\s*$" -or $tap -notmatch "(?m)^# fail $esperado\s*$") {
            throw "Salida esperada $esperado, obtenida $real. $tap"
        }
        Write-Output "PowerShell 5.1: salida $real, TAP 1 prueba, $aprobadas aprobada y $esperado fallida."
    }
} finally {
    $env:URBANPULSE_PRUEBA_SALIDA_M08 = $anterior
    $resuelto = (Resolve-Path -LiteralPath $fixture).Path
    if ($resuelto -eq [IO.Path]::GetFullPath($fixture) -and
        (Split-Path -Leaf $resuelto) -match '^urbanpulse-m08-runner-[0-9a-f]{32}$' -and
        (Split-Path -Parent $resuelto) -eq [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')) {
        Remove-Item -LiteralPath $resuelto -Recurse -Force
    }
}
