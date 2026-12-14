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
    [switch]$IncluirNuevosRecursos,
    # MAIN-CONSOLIDATION-UNIFIED-STARTUP-01: supervisor de procesos del lanzador oficial (scripts/urbanpulse.ps1).
    # demostracion: base de demostracion sembrada y proveedor de pagos de demostracion; desarrollo: base propia sin
    # pagos ni sembrado. Ninguno habilita pagos reales.
    [ValidateSet('demostracion', 'desarrollo')][string]$Entorno = 'demostracion',
    [ValidateSet('0', '1')][string]$Swagger = '1',
    [ValidateRange(1, 1440)][int]$SesionMinutos = 60,
    [ValidateSet('deshabilitado','real','simulado')][string]$MapasModo = 'deshabilitado',
    [bool]$MapasCaptura = $false,
    [string]$MapasArchivo,
    [switch]$Estado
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
$senalDetener = Join-Path $runtime 'detener'
# OBS-VP-13: registro de los procesos de esta demo (PID, instante de inicio, linea de ordenes y puertos). Permite
# detenerla desde otra consola aunque el lanzador original haya desaparecido sin ejecutar su bloque finally.
$registroProcesos = Join-Path $runtime 'demo-procesos.json'
# Punto de entrada oficial y unico del backend.
$salidaBackend = 'dist/urbanpulse'
$patronApi = "$salidaBackend/src/main.js"
$patronesApi = @($patronApi)
$patronWeb = 'node_modules/vite/bin/vite.js'
function Test-PatronApi([string]$Linea) {
    foreach ($p in $patronesApi) { if ($Linea.IndexOf($p, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return $true } }
    return $false
}
$bloqueosVite = Join-Path $frontend 'node_modules/.vite/lock'

function Get-InicioUtc([int]$Id) {
    $p = Get-Process -Id $Id -ErrorAction SilentlyContinue
    if ($p) { return $p.StartTime.ToUniversalTime().Ticks }
    return $null
}
function Test-UsuarioActual($Cim) {
    $duenio = $Cim | Invoke-CimMethod -MethodName GetOwner -ErrorAction SilentlyContinue
    return [bool]($duenio -and $duenio.ReturnValue -eq 0 -and "$($duenio.Domain)\$($duenio.User)" -eq "$env:USERDOMAIN\$env:USERNAME")
}
# Identidad verificada: el PID existe, es del usuario actual, tiene el ejecutable esperado, empezo en el instante
# registrado (si se conoce) y su linea de ordenes contiene la del lanzador. Un PID reutilizado no coincide.
function Test-ProcesoDemo([int]$Id, $Inicio, [string]$Ejecutable, [string]$Patron) {
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$Id" -ErrorAction SilentlyContinue
    if (!$cim -or $cim.Name -ne $Ejecutable) { return $false }
    if ($null -ne $Inicio -and "$Inicio" -ne '' -and (Get-InicioUtc $Id) -ne [long]$Inicio) { return $false }
    if ($Patron -and ([string]$cim.CommandLine).IndexOf($Patron, [StringComparison]::OrdinalIgnoreCase) -lt 0) { return $false }
    return (Test-UsuarioActual $cim)
}
function Get-Escuchas([int[]]$Puertos) {
    if (!$Puertos.Count) { return @() }
    return @(Get-NetTCPConnection -State Listen -LocalPort $Puertos -ErrorAction SilentlyContinue |
        Select-Object LocalPort, OwningProcess -Unique)
}
function Read-RegistroProcesos {
    if (!(Test-Path -LiteralPath $registroProcesos)) { return $null }
    try { return Get-Content -LiteralPath $registroProcesos -Raw | ConvertFrom-Json }
    catch { Write-Warning "Registro de procesos ilegible: $registroProcesos."; return $null }
}
function Write-RegistroProcesos($Registro) {
    $temporal = "$registroProcesos.tmp"
    $Registro | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $temporal -Encoding ASCII
    Move-Item -LiteralPath $temporal -Destination $registroProcesos -Force
}
function Get-ProcesosVivos($Registro) {
    return @(@($Registro.procesos) | Where-Object { Test-ProcesoDemo $_.pid $_.inicio 'node.exe' $_.patron })
}
# Demo sin registro (iniciada antes de esta correccion): el servidor web se vincula a ESTE proyecto por el bloqueo
# que Vite escribe en node_modules/.vite/lock (raiz, PID, inicio y URL con el puerto); la API, por compartir proceso
# padre con ese servidor web y escuchar en el puerto de API indicado. Sin vinculo verificable no se detiene nada.
function Find-DemoSinRegistro([int]$PApi, [int]$PWeb) {
    $hallados = @()
    $web = $null
    if (Test-Path -LiteralPath $bloqueosVite) {
        foreach ($archivo in Get-ChildItem -LiteralPath $bloqueosVite -Filter '*.json') {
            try { $r = Get-Content -LiteralPath $archivo.FullName -Raw | ConvertFrom-Json } catch { continue }
            if ($r.command -ne 'dev' -or !$r.root) { continue }
            if ([IO.Path]::GetFullPath([string]$r.root).TrimEnd('\') -ne [IO.Path]::GetFullPath($frontend).TrimEnd('\')) { continue }
            if (@($r.urls.local) -notcontains "https://127.0.0.1:$PWeb/") { continue }
            $inicio = ([string]$r.startTime) -replace '^win32:', ''
            if (!(Test-ProcesoDemo ([int]$r.pid) $inicio 'node.exe' $patronWeb)) { continue }
            if (!(@(Get-Escuchas @($PWeb)) | Where-Object { $_.OwningProcess -eq [int]$r.pid })) { continue }
            $web = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$r.pid)"
            $hallados += [pscustomobject]@{ rol = 'web'; pid = [int]$r.pid; inicio = $inicio; patron = $patronWeb }
        }
    }
    if ($web) {
        foreach ($e in Get-Escuchas @($PApi)) {
            $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$($e.OwningProcess)" -ErrorAction SilentlyContinue
            if (!$cim -or $cim.ParentProcessId -ne $web.ParentProcessId) { continue }
            foreach ($patron in $patronesApi) {
                if (Test-ProcesoDemo $e.OwningProcess $null 'node.exe' $patron) {
                    $hallados += [pscustomobject]@{ rol = 'api'; pid = [int]$e.OwningProcess; inicio = (Get-InicioUtc $e.OwningProcess); patron = $patron }
                    break
                }
            }
        }
    }
    return $hallados
}

function Stop-DemoRuntime {
    $registro = Read-RegistroProcesos
    $puertos = @()
    if ($registro) { $puertos = @([int]$registro.puertoApi, [int]$registro.puertoWeb) }
    elseif ($script:PuertosExplicitos) { $puertos = @($PuertoApi, $PuertoWeb) }

    # 1. Cierre ordenado: senal al lanzador original y espera a que cierre sus procesos.
    $lanzadorVivo = $false
    if ($registro -and $registro.lanzador) {
        $lanzadorVivo = Test-ProcesoDemo ([int]$registro.lanzador.pid) $registro.lanzador.inicio 'powershell.exe' $null
        if (!$lanzadorVivo) { $lanzadorVivo = Test-ProcesoDemo ([int]$registro.lanzador.pid) $registro.lanzador.inicio 'pwsh.exe' $null }
    }
    $vivosAntes = if ($registro) { @(Get-ProcesosVivos $registro) } else { @() }
    if (Test-Path -LiteralPath $runtime) { New-Item -Path $senalDetener -ItemType File -Force | Out-Null }
    if ($lanzadorVivo) {
        Wait-Process -Id ([int]$registro.lanzador.pid) -Timeout 20 -ErrorAction SilentlyContinue
    }

    # 2. Procesos de este entorno que sigan vivos, con identidad verificada. El backend oficial vigila la misma senal
    # y cierra de forma ordenada (conexiones y base SQLite); se le concede un plazo antes de forzar su detencion.
    $objetivos = @()
    if ($registro) {
        $api = @(Get-ProcesosVivos $registro | Where-Object { $_.rol -eq 'api' })
        if ($api.Count) { Wait-Process -Id @($api | ForEach-Object { [int]$_.pid }) -Timeout 10 -ErrorAction SilentlyContinue }
        $objetivos = Get-ProcesosVivos $registro
        foreach ($p in @($registro.procesos)) {
            if ((Get-Process -Id $p.pid -ErrorAction SilentlyContinue) -and !(@($objetivos) | Where-Object { $_.pid -eq $p.pid })) {
                Write-Warning "El PID $($p.pid) ya no es el proceso $($p.rol) registrado; no se detiene."
            }
        }
    } elseif ($puertos.Count) {
        $objetivos = @(Find-DemoSinRegistro $PuertoApi $PuertoWeb)
    }
    foreach ($o in $objetivos) { Stop-Process -Id $o.pid -ErrorAction SilentlyContinue }
    if ($objetivos.Count) { Wait-Process -Id @($objetivos | ForEach-Object { [int]$_.pid }) -Timeout 15 -ErrorAction SilentlyContinue }

    # 3. Comprobacion: ningun proceso de la demo vivo y puertos liberados (con margen para que el sistema los suelte).
    $vivos = @($objetivos | Where-Object { Test-ProcesoDemo $_.pid $_.inicio 'node.exe' $_.patron })
    $escuchas = @()
    for ($i = 0; $i -lt 40; $i++) {
        $escuchas = @(Get-Escuchas $puertos)
        if (!$escuchas.Count) { break }
        Start-Sleep -Milliseconds 250
    }
    $sinVerificar = @()
    $ajenos = @()
    foreach ($e in $escuchas) {
        $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$($e.OwningProcess)" -ErrorAction SilentlyContinue
        $linea = if ($cim) { "$($cim.Name) $($cim.CommandLine)".Trim() } else { 'proceso no visible' }
        $texto = "puerto $($e.LocalPort): PID $($e.OwningProcess) ($linea)"
        $esDemo = $cim -and $cim.Name -eq 'node.exe' -and ((Test-PatronApi ([string]$cim.CommandLine)) -or ([string]$cim.CommandLine).Contains($patronWeb))
        if ($esDemo) { $sinVerificar += $texto } else { $ajenos += $texto }
    }
    if ($vivos.Count -or $sinVerificar.Count) {
        $detalle = @($vivos | ForEach-Object { "PID $($_.pid) ($($_.rol))" }) + $sinVerificar
        throw ("La detencion no se completo. Siguen activos: " + ($detalle -join '; ') +
            ". No se detienen procesos cuya pertenencia a $runtime no se puede verificar; si corresponden a este entorno, " +
            "detenlos con Stop-Process -Id <PID>.")
    }
    foreach ($a in $ajenos) { Write-Warning "El $a no pertenece a esta demo; no se detiene." }

    # 4. Limpieza del registro y de la senal (el lanzador vivo la retira el mismo).
    if (Test-Path -LiteralPath $registroProcesos) { Remove-Item -LiteralPath $registroProcesos }
    if (Test-Path -LiteralPath $senalDetener) { Remove-Item -LiteralPath $senalDetener }
    if ($objetivos.Count) {
        Write-Output ("Demo detenida (" + (($objetivos | ForEach-Object { "$($_.rol) PID $($_.pid)" }) -join ', ') + ").")
    } elseif ($vivosAntes.Count) {
        Write-Output ("Demo detenida por su lanzador, con cierre ordenado (" +
            (($vivosAntes | ForEach-Object { "$($_.rol) PID $($_.pid)" }) -join ', ') + ").")
    } elseif ($registro -or $puertos.Count) {
        Write-Output 'La demo ya estaba detenida.'
    } elseif (Test-Path -LiteralPath $bloqueosVite) {
        Write-Output 'No hay procesos registrados en esta carpeta de ejecucion. Si la demo se inicio antes de esta correccion, indica -PuertoApi y -PuertoWeb.'
    } else {
        Write-Output 'No hay procesos registrados en esta carpeta de ejecucion.'
    }
    if ($puertos.Count -and !$ajenos.Count) { Write-Output ("Puertos libres: " + ($puertos -join ', ') + ".") }
}

$sondaTls = "const [u,a]=process.argv.slice(1);require('https').get(u,{ca:require('fs').readFileSync(a),timeout:1000}," +
    "r=>{r.resume();process.exit(r.statusCode<400?0:1)}).on('timeout',function(){this.destroy()}).on('error',()=>process.exit(1))"
function Test-Https([string]$Url) {
    if (!(Test-Path -LiteralPath $ancla)) { return $false }
    & $node -e $sondaTls $Url $ancla
    return ($LASTEXITCODE -eq 0)
}

# Estado de solo lectura: registro de procesos, identidad verificada, puertos, respuesta HTTPS y base SQLite.
function Show-EstadoRuntime {
    $registro = Read-RegistroProcesos
    $puertos = if ($registro) { @([int]$registro.puertoApi, [int]$registro.puertoWeb) } else { @($PuertoApi, $PuertoWeb) }
    $vivos = if ($registro) { @(Get-ProcesosVivos $registro) } else { @() }
    $escuchas = @(Get-Escuchas $puertos)
    $base = Join-Path $runtime 'urbanpulse.sqlite'
    Write-Output "Carpeta de ejecucion: $runtime"
    if ($registro) {
        foreach ($p in @($registro.procesos)) {
            $vivo = [bool](@($vivos) | Where-Object { $_.pid -eq $p.pid })
            Write-Output ("  {0}: PID {1} {2}" -f $p.rol, $p.pid, $(if ($vivo) { 'en ejecucion' } else { 'detenido' }))
        }
    } else {
        Write-Output '  Sin procesos registrados.'
    }
    foreach ($puerto in $puertos) {
        $e = @($escuchas | Where-Object { $_.LocalPort -eq $puerto })
        $propio = $e.Count -and (@($vivos) | Where-Object { $_.pid -eq $e[0].OwningProcess })
        $texto = if (!$e.Count) { 'libre' } elseif ($propio) { "en uso por UrbanPulse (PID $($e[0].OwningProcess))" } else { "OCUPADO por otro proceso (PID $($e[0].OwningProcess))" }
        Write-Output "  Puerto ${puerto}: $texto"
    }
    $apiOk = $false
    $webOk = $false
    if ($vivos.Count) {
        $apiOk = Test-Https "https://127.0.0.1:$($puertos[0])/openapi.json"
        $webOk = Test-Https "https://127.0.0.1:$($puertos[1])/"
        Write-Output "  Backend HTTPS: $(if ($apiOk) { 'responde' } else { 'no responde' })"
        Write-Output "  Frontend HTTPS: $(if ($webOk) { 'responde' } else { 'no responde' })"
    }
    if (Test-Path -LiteralPath $base) {
        $info = Get-Item -LiteralPath $base
        Write-Output ("  Base SQLite: {0} ({1:N0} bytes, modificada {2:yyyy-MM-dd HH:mm:ss})" -f $base, $info.Length, $info.LastWriteTime)
    } else {
        Write-Output "  Base SQLite: aun no creada ($base)"
    }
    if ($vivos.Count -and $apiOk -and $webOk) {
        Write-Output "Estado: EN EJECUCION"
        Write-Output "  Web:     https://127.0.0.1:$($puertos[1])"
        Write-Output "  API:     https://127.0.0.1:$($puertos[0])/api/v1"
        Write-Output "  Swagger: https://127.0.0.1:$($puertos[0])/docs"
    } elseif ($vivos.Count) {
        Write-Output 'Estado: PARCIAL (algun proceso no responde; consulte los logs de la carpeta de ejecucion o ejecute la detencion)'
    } else {
        Write-Output 'Estado: DETENIDO'
    }
}

$script:PuertosExplicitos = $PSBoundParameters.ContainsKey('PuertoApi') -or $PSBoundParameters.ContainsKey('PuertoWeb')
if ($Estado) {
    Show-EstadoRuntime
    return
}
if ($Detener) {
    Stop-DemoRuntime
    return
}
New-Item -Path $runtime -ItemType Directory -Force | Out-Null
$previo = Read-RegistroProcesos
if ($previo) {
    $activos = Get-ProcesosVivos $previo
    if ($activos.Count) {
        throw "La demo de $runtime ya esta en marcha (PID $(($activos | ForEach-Object { $_.pid }) -join ', ')). Detengala con npm run stop (o con -Detener)."
    }
    Remove-Item -LiteralPath $registroProcesos
}
# Puertos libres antes de compilar o sembrar: un puerto ocupado por otro proceso no se libera desde aqui.
$ocupados = @(Get-Escuchas @($puertoApi, $puertoWeb))
if ($ocupados.Count) {
    $detalle = @($ocupados | ForEach-Object {
        $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" -ErrorAction SilentlyContinue
        "puerto $($_.LocalPort): PID $($_.OwningProcess) $(if ($cim) { $cim.Name } else { '' })"
    })
    throw ("Puertos en uso: " + ($detalle -join '; ') + ". Detenga ese proceso o configure otros puertos.")
}
if (Test-Path -LiteralPath $senalDetener) { Remove-Item -LiteralPath $senalDetener }

function EjecutarNode {
    & $node @args
    if ($LASTEXITCODE -ne 0) { throw "Node termino con salida $LASTEXITCODE." }
}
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
    URBANPULSE_ENTORNO = $Entorno
    URBANPULSE_PAGOS_MODO = $(if ($Entorno -eq 'demostracion') { 'demostracion' } else { 'deshabilitado' })
    URBANPULSE_SENAL_DETENER = $senalDetener
    URBANPULSE_USUARIOS_SESION_MIN = "$SesionMinutos"
    URBANPULSE_USUARIOS_ORIGIN = $web
    URBANPULSE_USUARIOS_ORIGEN = $web
    URBANPULSE_USUARIOS_PUERTO = "$puertoApi"
    URBANPULSE_USUARIOS_DOCS = $Swagger
    URBANPULSE_USUARIOS_TLS_CLAVE = $clave
    URBANPULSE_USUARIOS_TLS_CERT = $cert
    URBANPULSE_WEB_TLS_CLAVE = $clave
    URBANPULSE_WEB_TLS_CERT = $cert
    URBANPULSE_API_TLS_CA = $ancla
    URBANPULSE_PROPIETARIO_PERFIL = 'https'
    URBANPULSE_API_HTTPS_TARGET = $api
    VITE_URBANPULSE_M08_PAYMENTS_ENABLED = $(if ($Entorno -eq 'demostracion') { 'true' } else { 'false' })
}
$previas = @{}
$procesos = @()
$ctrlCPrevio = $null
try {
    foreach ($nombre in $variables.Keys) {
        $previas[$nombre] = [Environment]::GetEnvironmentVariable($nombre, 'Process')
        [Environment]::SetEnvironmentVariable($nombre, $variables[$nombre], 'Process')
    }
    Write-Output "Compilando el backend oficial ($salidaBackend)..."
    EjecutarNode (Join-Path $backend 'node_modules/typescript/bin/tsc') -p (Join-Path $backend 'tsconfig.json') --outDir (Join-Path $backend $salidaBackend)
    # Solo la demostracion siembra datos sinteticos, y unicamente en una base vacia: una base existente se conserva
    # (el sembrador solo vuelve a emitir la acreditacion OBS01 de la demostracion).
    if ($Entorno -eq 'demostracion') {
        $argumentosSembrado = @((Join-Path $backend 'scripts/sembrar-pagos-demostracion.mjs'))
        if ($IncluirNuevosRecursos) { $argumentosSembrado += '--incluir-nuevos-recursos' }
        EjecutarNode @argumentosSembrado
    }

    # Los hijos reciben una entrada vacia: si heredaran la consola, Vite la leeria como TTY (atajos de teclado) y
    # consumiria Enter y Ctrl+C antes que este lanzador.
    $entradaVacia = Join-Path $runtime 'entrada-vacia.txt'
    [IO.File]::WriteAllText($entradaVacia, '')
    $procesos += Start-Process -FilePath $node -ArgumentList "`"$patronApi`"" -WorkingDirectory $backend -PassThru -WindowStyle Hidden -RedirectStandardInput $entradaVacia -RedirectStandardOutput (Join-Path $runtime 'api.log') -RedirectStandardError (Join-Path $runtime 'api.err.log')
    $registro = [ordered]@{
        version = 1; runtime = [IO.Path]::GetFullPath($runtime); raiz = $raiz; puertoApi = $puertoApi; puertoWeb = $puertoWeb
        lanzador = [ordered]@{ pid = $PID; inicio = "$(Get-InicioUtc $PID)" }
        procesos = @([ordered]@{ rol = 'api'; pid = $procesos[0].Id; inicio = "$(Get-InicioUtc $procesos[0].Id)"; patron = $patronApi })
    }
    Write-RegistroProcesos $registro
    EsperarServidor "$api/openapi.json" $procesos
    # Solo el hijo web necesita la clave de navegador. No pasarla como argumento ni escribirla.
    $opcionesWeb = @('"node_modules/vite/bin/vite.js"', '--port', "$puertoWeb")
    $claveMapa = '-'
    if ($MapasModo -eq 'real') {
        try {
            $lineas = @(Get-Content -LiteralPath $MapasArchivo -ErrorAction Stop | Where-Object { $_ -cmatch '^VITE_GEOAPIFY_API_KEY=' })
            if ($lineas.Count -eq 1 -and $lineas[0] -cmatch '^VITE_GEOAPIFY_API_KEY=([a-zA-Z0-9_-]{16,128})\s*$') {
                $claveMapa = $Matches[1]
            }
        } catch { $claveMapa = '-' }
        if ($claveMapa -eq '-') {
            Write-Warning 'Configuracion de Geoapify no disponible. Se conserva la ubicacion textual.'
            $MapasModo = 'deshabilitado'
        }
    } elseif ($MapasModo -eq 'simulado') {
        if ($Entorno -ne 'desarrollo' -or $env:URBANPULSE_MEDIA_PROVIDER -ne 'local') { throw 'Simulacion fuera de pruebas.' }
        $opcionesWeb += @('--mode', 'test')
    }
    $mapasWeb = @{
        VITE_MAPAS_MODO = $MapasModo
        VITE_MAPAS_CAPTURA_HABILITADA = ($MapasCaptura -and $MapasModo -ne 'deshabilitado').ToString().ToLowerInvariant()
        VITE_GEOAPIFY_API_KEY = $claveMapa
    }
    foreach ($nombre in $mapasWeb.Keys) {
        $previas[$nombre] = [Environment]::GetEnvironmentVariable($nombre, 'Process')
        [Environment]::SetEnvironmentVariable($nombre, $mapasWeb[$nombre], 'Process')
    }
    Write-Output "Mapas: $MapasModo"
    $procesos += Start-Process -FilePath $node -ArgumentList $opcionesWeb -WorkingDirectory $frontend -PassThru -WindowStyle Hidden -RedirectStandardInput $entradaVacia -RedirectStandardOutput (Join-Path $runtime 'web.log') -RedirectStandardError (Join-Path $runtime 'web.err.log')
    $registro.procesos += [ordered]@{ rol = 'web'; pid = $procesos[1].Id; inicio = "$(Get-InicioUtc $procesos[1].Id)"; patron = $patronWeb }
    Write-RegistroProcesos $registro
    EsperarServidor $web $procesos
    Write-Output "UrbanPulse ($Entorno) en ejecucion"
    Write-Output "  Web:     $web"
    Write-Output "  API:     $api/api/v1"
    Write-Output "  Swagger: $(if ($Swagger -eq '1') { "$api/docs" } else { 'deshabilitado' })"
    Write-Output "  Base:    $(Join-Path $runtime 'urbanpulse.sqlite')"
    Write-Output "Enter o Ctrl+C para detener. Desde otra consola: npm run stop"
    Write-Output "Procesos: API PID $($procesos[0].Id), web PID $($procesos[1].Id) (registro en $registroProcesos)."
    # Ctrl+C se lee como tecla (igual que Enter) mientras se espera: asi la detencion la hace este lanzador, con su
    # cierre ordenado, y no depende de como reparta la consola la senal entre npm, cmd y PowerShell.
    if (![Console]::IsInputRedirected) {
        try { $ctrlCPrevio = [Console]::TreatControlCAsInput; [Console]::TreatControlCAsInput = $true } catch { $ctrlCPrevio = $null }
    }
    while (!(Test-Path -LiteralPath $senalDetener) -and !@($procesos | Where-Object HasExited).Count) {
        if (![Console]::IsInputRedirected -and [Console]::KeyAvailable) {
            $tecla = [Console]::ReadKey($true)
            if ($tecla.Key -eq [ConsoleKey]::Enter -or ($tecla.Key -eq [ConsoleKey]::C -and ($tecla.Modifiers -band [ConsoleModifiers]::Control))) {
                Write-Output 'Deteniendo UrbanPulse...'
                break
            }
        }
        Start-Sleep -Milliseconds 250
    }
} finally {
    # Cierre ordenado: la senal la vigila el backend oficial, que cierra conexiones y base antes de terminar.
    $apiProceso = if ($procesos.Count) { $procesos[0] } else { $null }
    if ($apiProceso -and !$apiProceso.HasExited) {
        if (Test-Path -LiteralPath $runtime) { New-Item -Path $senalDetener -ItemType File -Force | Out-Null }
        $apiProceso | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue
    }
    $procesos | Where-Object { !$_.HasExited } | Stop-Process
    $procesos | Where-Object { !$_.HasExited } | Wait-Process -Timeout 15 -ErrorAction SilentlyContinue
    # El registro solo se retira si todos sus procesos terminaron; si no, -Detener podra completarlos despues.
    if (!@($procesos | Where-Object { !$_.HasExited }).Count -and (Test-Path -LiteralPath $registroProcesos)) {
        Remove-Item -LiteralPath $registroProcesos
    }
    if (Test-Path -LiteralPath $senalDetener) { Remove-Item -LiteralPath $senalDetener }
    if ($null -ne $ctrlCPrevio) { try { [Console]::TreatControlCAsInput = $ctrlCPrevio } catch { } }
    foreach ($nombre in $previas.Keys) {
        [Environment]::SetEnvironmentVariable($nombre, $previas[$nombre], 'Process')
    }
}
