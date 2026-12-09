[CmdletBinding()]
param(
    [switch]$Detener,
    # UX02: puertos y carpeta de ejecución independientes de la demo joint-r2 (valores por defecto sin cambios).
    [ValidateRange(1024, 65535)][int]$PuertoApi = 5443,
    [ValidateRange(1024, 65535)][int]$PuertoWeb = 5188,
    [string]$Runtime,
    # DH-UX02-07: certificado hoja emitido por la CA local de desarrollo (scripts/certificados-desarrollo.ps1).
    [string]$CertificadoHoja,
    [string]$ClaveHoja,
    [string]$CaDesarrollo,
    # OBS01 de la demostración con inclusión explícita de recursos nuevos (decisión del operador).
    [switch]$IncluirNuevosRecursos
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$raiz = Split-Path -Parent $PSScriptRoot
$runtime = if ($Runtime) { $Runtime } else { Join-Path $raiz '.ai-context/pagos-demostracion' }
$backend = Join-Path $raiz 'backend'
$frontend = Join-Path $raiz 'frontend'
$node = (Get-Command node.exe -ErrorAction Stop).Source
$usarHoja = [bool]$CertificadoHoja
if ($usarHoja -and (!$ClaveHoja -or !$CaDesarrollo)) { throw 'CertificadoHoja exige ClaveHoja y CaDesarrollo.' }
$cert = if ($usarHoja) { $CertificadoHoja } else { Join-Path $runtime 'localhost.cert.pem' }
$clave = if ($usarHoja) { $ClaveHoja } else { Join-Path $runtime 'localhost.key.pem' }
# Ancla de confianza para curl y el proxy de Vite: la CA local o, sin ella, el propio certificado autofirmado.
$ancla = if ($usarHoja) { $CaDesarrollo } else { $cert }
$puertoApi = $PuertoApi
$puertoWeb = $PuertoWeb
$api = "https://127.0.0.1:$puertoApi"
$web = "https://127.0.0.1:${puertoWeb}"
New-Item -Path $runtime -ItemType Directory -Force | Out-Null
$senalDetener = Join-Path $runtime 'detener'
if ($Detener) {
    New-Item -Path $senalDetener -ItemType File -Force | Out-Null
    return
}
if (Test-Path -LiteralPath $senalDetener) { Remove-Item -LiteralPath $senalDetener }

function EjecutarNode {
    & $node @args
    if ($LASTEXITCODE -ne 0) { throw "Node termino con salida $LASTEXITCODE." }
}
$sondaTls = "const [u,a]=process.argv.slice(1);require('https').get(u,{ca:require('fs').readFileSync(a),timeout:1000}," +
    "r=>{r.resume();process.exit(r.statusCode<400?0:1)}).on('timeout',function(){this.destroy()}).on('error',()=>process.exit(1))"
function EsperarServidor($url, $procesos) {
    for ($i = 0; $i -lt 80; $i++) {
        if (@($procesos | Where-Object HasExited).Count) { throw "Un servidor se detuvo. Consulta los logs en $runtime." }
        # Sonda con Node y el ancla exacta (cadena, nombre y vigencia verificados). curl.exe (Schannel) exige además
        # comprobar la revocación, imposible con una CA local sin CRL, y no se relaja ninguna verificación TLS.
        & $node -e $sondaTls $url $ancla
        if ($LASTEXITCODE -eq 0) { return }
        Start-Sleep -Milliseconds 250
    }
    throw "El servidor no respondio en $url. Consulta los logs en $runtime."
}
if ($usarHoja) {
    foreach ($archivo in @($cert, $clave, $ancla)) {
        if (!(Test-Path -LiteralPath $archivo)) { throw "No existe $archivo. Genera la hoja con scripts/certificados-desarrollo.ps1." }
    }
} elseif (!(Test-Path -LiteralPath $cert) -or !(Test-Path -LiteralPath $clave)) {
    $configTls = Join-Path $runtime 'openssl.cnf'
    @(
        '[req]'
        'distinguished_name = dn'
        '[dn]'
    ) | Set-Content -LiteralPath $configTls -Encoding ASCII
    openssl req -config $configTls -x509 -newkey rsa:2048 -sha256 -days 30 -nodes -keyout $clave -out $cert -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo generar el certificado local.' }
}

$variables = @{
    URBANPULSE_USUARIOS_SQLITE = Join-Path $runtime 'urbanpulse.sqlite'
    URBANPULSE_PAGOS_MODO = 'demostracion'
    URBANPULSE_USUARIOS_ORIGIN = $web
    URBANPULSE_USUARIOS_ORIGEN = $web
    URBANPULSE_USUARIOS_PUERTO = "$puertoApi"
    URBANPULSE_USUARIOS_DOCS = '1'
    URBANPULSE_USUARIOS_TLS_CLAVE = $clave
    URBANPULSE_USUARIOS_TLS_CERT = $cert
    URBANPULSE_WEB_TLS_CLAVE = $clave
    URBANPULSE_WEB_TLS_CERT = $cert
    URBANPULSE_API_TLS_CA = $ancla
    URBANPULSE_PROPIETARIO_PERFIL = 'https'
    URBANPULSE_API_HTTPS_TARGET = $api
    VITE_URBANPULSE_M08_PAYMENTS_ENABLED = 'true'
}
$previas = @{}
$procesos = @()
try {
    foreach ($nombre in $variables.Keys) {
        $previas[$nombre] = [Environment]::GetEnvironmentVariable($nombre, 'Process')
        [Environment]::SetEnvironmentVariable($nombre, $variables[$nombre], 'Process')
    }
    EjecutarNode (Join-Path $backend 'node_modules/typescript/bin/tsc') -p (Join-Path $backend 'tsconfig.json') --outDir (Join-Path $backend 'dist/pagos-demostracion')
    $argumentosSembrado = @((Join-Path $backend 'scripts/sembrar-pagos-demostracion.mjs'))
    if ($IncluirNuevosRecursos) { $argumentosSembrado += '--incluir-nuevos-recursos' }
    EjecutarNode @argumentosSembrado

    $procesos += Start-Process -FilePath $node -ArgumentList '"dist/pagos-demostracion/src/app-usuarios.js"' -WorkingDirectory $backend -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'api.log') -RedirectStandardError (Join-Path $runtime 'api.err.log')
    EsperarServidor "$api/openapi.json" $procesos
    # Vite recibe el destino real por la variable dedicada del proxy.
    $procesos += Start-Process -FilePath $node -ArgumentList @('"node_modules/vite/bin/vite.js"', '--port', "$puertoWeb") -WorkingDirectory $frontend -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'web.log') -RedirectStandardError (Join-Path $runtime 'web.err.log')
    EsperarServidor $web $procesos
    Write-Output "UrbanPulse $web"
    Write-Output "Swagger $api/docs"
    Write-Output "Enter para detener. Desde otra consola: ./scripts/demo-pagos.ps1 -Detener -Runtime '$runtime'"
    while (!(Test-Path -LiteralPath $senalDetener) -and !@($procesos | Where-Object HasExited).Count) {
        if (![Console]::IsInputRedirected -and [Console]::KeyAvailable) {
            if ([Console]::ReadKey($true).Key -eq [ConsoleKey]::Enter) { break }
        }
        Start-Sleep -Milliseconds 250
    }
} finally {
    $procesos | Where-Object { !$_.HasExited } | Stop-Process
    if (Test-Path -LiteralPath $senalDetener) { Remove-Item -LiteralPath $senalDetener }
    foreach ($nombre in $previas.Keys) {
        [Environment]::SetEnvironmentVariable($nombre, $previas[$nombre], 'Process')
    }
}
