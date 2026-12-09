[CmdletBinding()]
param([ValidateSet('setup','status','doctor','preflight')][string]$Accion = 'status')

$ErrorActionPreference = 'Stop'
$modo = $env:URBANPULSE_PAGOS_MODO
if ([string]::IsNullOrWhiteSpace($modo)) { $modo = 'deshabilitado' }
if ($modo -notin @('deshabilitado','demostracion','sandbox')) { throw 'Modo de pagos no disponible.' }

$opcionesSandbox = @(
    'URBANPULSE_MP_CLIENT_ID'
    'URBANPULSE_MP_CLIENT_SECRET'
    'URBANPULSE_MP_INTEGRADOR_ID'
    'URBANPULSE_MP_REDIRECT_URI'
    'URBANPULSE_MP_WEBHOOK_URL'
    'URBANPULSE_MP_WEBHOOK_SECRETO'
    'URBANPULSE_MP_CLAVES_CUSTODIA'
    'URBANPULSE_MP_CUSTODIA_VERSION'
    'URBANPULSE_MP_HOSTS_3DS'
)
Write-Output "Entorno: $modo"
Write-Output 'Creacion financiera externa: cerrada'
if ($Accion -eq 'setup') {
    Write-Output 'Define las variables en el entorno del proceso desde la custodia local.'
    Write-Output 'Usa la utilidad del laboratorio para generar y versionar la clave de custodia.'
}
if ($Accion -ne 'status') {
    $faltantes = @($opcionesSandbox | Where-Object {
        [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($_, 'Process'))
    })
    foreach ($nombre in $faltantes) { Write-Output "Falta: $nombre" }
    if ($Accion -eq 'preflight') {
        if ($faltantes.Count -gt 0 -or $modo -ne 'sandbox') { exit 1 }
        Write-Output 'Variables presentes. La acreditacion externa continua pendiente.'
    }
}
