[CmdletBinding()]
param(
    [switch]$Detener,
    # Puertos propios de UX02; 5443/5188 pertenecen a la demo joint-r2 y se rechazan.
    [ValidateRange(1024, 65535)][int]$PuertoApi = 5543,
    [ValidateRange(1024, 65535)][int]$PuertoWeb = 5288,
    # Base SQLite y registros fuera del repositorio. Por defecto: _runtime/UX02/demo-<carpeta del worktree>.
    [string]$Runtime,
    # Carpeta de scripts/certificados-desarrollo.ps1 (CA local UX02 y hoja localhost/127.0.0.1).
    [string]$Tls,
    # Habilita el autorregistro de clientes (URBANPULSE_USUARIOS_REGISTRO=1) solo en esta instancia local.
    # Desactivado por defecto, como en demo-pagos.ps1; útil para probar reservas simultáneas con varias cuentas.
    [switch]$RegistroClientes
)
# OBSOLETO desde MAIN-CONSOLIDATION-UNIFIED-STARTUP-01: el arranque oficial es `npm run dev` (scripts/urbanpulse.ps1),
# con la configuración centralizada en urbanpulse.local.json. Se conserva por compatibilidad con los worktrees UX02.
# Demostración UX02: compone demo-pagos.ps1 con puertos, base y certificados propios.
# El manifiesto OBS01 que emite el sembrador incluye los recursos nuevos (decisión 3 de approval.md, opción
# explícita del contrato del operador). Así el titular puede crear canchas sin que el operador vuelva a acreditar.
# No instala certificados, no desactiva TLS y no realiza operaciones financieras externas (proveedor de demostración).
$ErrorActionPreference = 'Stop'
Write-Warning 'demo-ux02.ps1 esta obsoleto: use npm run dev / npm run stop / npm run status desde la raiz.'
$raiz = Split-Path -Parent $PSScriptRoot
$base = Join-Path (Split-Path -Parent $raiz) '_runtime/UX02'
if (!$Runtime) { $Runtime = Join-Path $base ('demo-' + (Split-Path -Leaf $raiz)) }
if (!$Tls) { $Tls = Join-Path $base 'tls-desarrollo' }
$demo = Join-Path $PSScriptRoot 'demo-pagos.ps1'
if ($Detener) {
    # OBS-VP-13: la detención usa el registro de procesos del runtime; los puertos, si se indican, permiten además
    # identificar una demo iniciada antes de ese registro. Falla con salida distinta de 0 si no se completa.
    $argumentos = @{ Detener = $true; Runtime = $Runtime }
    if ($PSBoundParameters.ContainsKey('PuertoApi') -or $PSBoundParameters.ContainsKey('PuertoWeb')) {
        $argumentos.PuertoApi = $PuertoApi
        $argumentos.PuertoWeb = $PuertoWeb
    }
    & $demo @argumentos
    return
}
if ($PuertoApi -in 5443, 5188 -or $PuertoWeb -in 5443, 5188) { throw 'Los puertos 5443/5188 pertenecen a la demo joint-r2.' }
if ([IO.Path]::GetFullPath($Runtime).StartsWith([IO.Path]::GetFullPath($raiz), [StringComparison]::OrdinalIgnoreCase)) {
    throw 'La carpeta de ejecución debe estar fuera del repositorio.'
}
$hoja = Join-Path $Tls 'ux02-localhost.cert.pem'
$clave = Join-Path $Tls 'ux02-localhost.key.pem'
$ca = Join-Path $Tls 'ux02-ca.cert.pem'
foreach ($archivo in @($hoja, $clave, $ca)) {
    if (!(Test-Path -LiteralPath $archivo)) { throw "No existe $archivo. Ejecuta ./scripts/certificados-desarrollo.ps1 -Generar." }
}
# Toolchain exigida (Node 24.22.3) si está disponible en el runtime compartido.
$portable = Join-Path (Split-Path -Parent $raiz) '_runtime/A4/toolchain/node-v24.22.3-win-x64'
if (Test-Path -LiteralPath (Join-Path $portable 'node.exe')) { $env:Path = "$portable;$env:Path" }
$registroPrevio = $env:URBANPULSE_USUARIOS_REGISTRO
if ($RegistroClientes) { $env:URBANPULSE_USUARIOS_REGISTRO = '1' } else { Remove-Item Env:URBANPULSE_USUARIOS_REGISTRO -ErrorAction SilentlyContinue }
try {
    & $demo -PuertoApi $PuertoApi -PuertoWeb $PuertoWeb -Runtime $Runtime -CertificadoHoja $hoja -ClaveHoja $clave -CaDesarrollo $ca `
        -IncluirNuevosRecursos
} finally {
    if ($null -eq $registroPrevio) { Remove-Item Env:URBANPULSE_USUARIOS_REGISTRO -ErrorAction SilentlyContinue } else { $env:URBANPULSE_USUARIOS_REGISTRO = $registroPrevio }
}
