[CmdletBinding()]
param(
    [Parameter(Position = 0)][ValidateSet('iniciar', 'detener', 'estado', 'certificados', 'configuracion', 'aprovisionar')][string]$Accion = 'estado',
    # D-10 (ADM01): alta de administrador por el operador sobre la base del entorno (npm run aprovisionar -- <correo>).
    [Parameter(Position = 1)][string]$Correo,
    [Parameter(Position = 2)][ValidateSet('administrador', 'propietario')][string]$Rol = 'administrador'
)
# Lanzador oficial de UrbanPulse (npm run dev | stop | status | certificados desde la raiz del repositorio).
#
# - Lee la configuracion centralizada: valores por defecto + urbanpulse.local.json (local, ignorado por Git) o el
#   archivo indicado en URBANPULSE_CONFIG. Las rutas relativas se resuelven desde la raiz del repositorio.
# - Valida requisitos (Node, dependencias, certificados, puertos) y delega el arranque, la supervision y la
#   detencion de procesos en scripts/demo-pagos.ps1 (registro de procesos con identidad verificada).
# - Inicia un solo backend (backend/src/main.ts) y un solo frontend (Vite con proxy HTTPS) sobre la base SQLite
#   del entorno elegido. No reinicializa datos, no instala certificados y no habilita pagos reales.
# Compatible con Windows PowerShell 5.1 y PowerShell 7. Mensajes en ASCII (archivo sin BOM).
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$raiz = Split-Path -Parent $PSScriptRoot
$padre = Split-Path -Parent $raiz

function Resolve-Ruta([string]$Valor) {
    if ([string]::IsNullOrWhiteSpace($Valor)) { return $null }
    if ([IO.Path]::IsPathRooted($Valor)) { return [IO.Path]::GetFullPath($Valor) }
    return [IO.Path]::GetFullPath((Join-Path $raiz $Valor))
}

function Get-Configuracion {
    $c = [ordered]@{
        entorno = 'demostracion'
        puertoApi = 5643
        puertoWeb = 5388
        runtime = $null
        tls = (Join-Path $padre '_runtime/UrbanPulse/tls-desarrollo')
        node = $null
        registroClientes = $false
        swagger = $true
        sesionMinutos = 60
        # ADM01-E (ADR-015): fotografias. local (por defecto, en <runtime>/multimedia) | r2 | deshabilitado.
        # Con r2, multimediaArchivoR2 es la RUTA del archivo privado de credenciales (fuera del repositorio);
        # este lanzador nunca lee ni muestra su contenido: lo valida el backend sin revelar valores.
        multimedia = 'local'
        multimediaDirectorio = $null
        multimediaArchivoR2 = $null
        # Prefijo opcional de las claves de objeto (por defecto urbanpulse/<entorno>); separa runtimes que comparten bucket.
        multimediaPrefijo = $null
        mapasModo = 'deshabilitado'
        mapasCaptura = $false
        mapasArchivo = $null
    }
    $archivo = if ($env:URBANPULSE_CONFIG) { Resolve-Ruta $env:URBANPULSE_CONFIG } else { Join-Path $raiz 'urbanpulse.local.json' }
    $origen = 'valores por defecto'
    if (Test-Path -LiteralPath $archivo) {
        try { $local = Get-Content -LiteralPath $archivo -Raw | ConvertFrom-Json }
        catch { throw "El archivo de configuracion $archivo no es JSON valido." }
        foreach ($p in $local.PSObject.Properties) {
            if ($p.Name.StartsWith('_')) { continue }
            if (!$c.Contains($p.Name)) { throw "Clave desconocida en ${archivo}: $($p.Name)." }
            $c[$p.Name] = $p.Value
        }
        $origen = $archivo
    } elseif ($env:URBANPULSE_CONFIG) {
        throw "No existe el archivo de configuracion indicado en URBANPULSE_CONFIG: $archivo."
    }
    if ($c.entorno -notin @('demostracion', 'desarrollo')) {
        throw "entorno '$($c.entorno)' no admitido por el lanzador (demostracion | desarrollo). Sandbox y produccion no se inician desde aqui."
    }
    foreach ($nombre in @('puertoApi', 'puertoWeb')) {
        $v = 0
        if (![int]::TryParse("$($c[$nombre])", [ref]$v) -or $v -lt 1024 -or $v -gt 65535) { throw "$nombre debe ser un entero entre 1024 y 65535." }
        $c[$nombre] = $v
    }
    if ($c.puertoApi -eq $c.puertoWeb) { throw 'puertoApi y puertoWeb deben ser distintos.' }
    $min = 0
    if (![int]::TryParse("$($c.sesionMinutos)", [ref]$min) -or $min -lt 1 -or $min -gt 1440) { throw 'sesionMinutos debe estar entre 1 y 1440.' }
    $c.sesionMinutos = $min
    foreach ($nombre in @('registroClientes', 'swagger')) {
        if ($c[$nombre] -isnot [bool]) { throw "$nombre debe ser true o false." }
    }
    if (!$c.runtime) { $c.runtime = Join-Path $padre ('_runtime/UrbanPulse/' + $c.entorno) }
    $c.runtime = Resolve-Ruta $c.runtime
    if ($c.multimedia -notin @('local', 'r2', 'deshabilitado')) { throw "multimedia debe ser local, r2 o deshabilitado." }
    $c.multimediaDirectorio = if ($c.multimediaDirectorio) { Resolve-Ruta $c.multimediaDirectorio } else { Join-Path $c.runtime 'multimedia' }
    $c.multimediaArchivoR2 = Resolve-Ruta $c.multimediaArchivoR2
    if ($c.multimedia -eq 'r2' -and !$c.multimediaArchivoR2) { throw 'Con multimedia = r2 indique multimediaArchivoR2 (ruta del archivo privado, fuera del repositorio).' }
    if ($c.multimediaPrefijo -and $c.multimediaPrefijo -cnotmatch '^[a-z0-9][a-z0-9_-]*(/[a-z0-9][a-z0-9_-]*){0,5}$') { throw 'multimediaPrefijo solo admite segmentos en minusculas, digitos, - y _ separados por /.' }
    if ($c.mapasModo -isnot [string] -or $c.mapasModo -cnotin @('deshabilitado','real','simulado') -or $c.mapasCaptura -isnot [bool]) {
        throw 'Revise mapasModo (deshabilitado, real o simulado) y mapasCaptura (booleano).'
    }
    if ($c.mapasModo -eq 'simulado' -and ($c.entorno -ne 'desarrollo' -or $c.multimedia -ne 'local')) {
        throw 'Simulacion solo para pruebas en desarrollo con multimedia local.'
    }
    if ($c.mapasModo -eq 'real') {
        $c.mapasArchivo = Resolve-Ruta $c.mapasArchivo
        if (!$c.mapasArchivo -or !(Test-Path -LiteralPath $c.mapasArchivo -PathType Leaf)) {
            Write-Warning 'Sin archivo de Geoapify. Mapas deshabilitados.'
            $c.mapasModo = 'deshabilitado'
        }
    }
    if ($c.mapasModo -eq 'deshabilitado') { $c.mapasCaptura = $false }
    $c.tls = Resolve-Ruta $c.tls
    $c.node = Resolve-Ruta $c.node
    foreach ($nombre in @('runtime', 'tls', 'multimediaDirectorio', 'multimediaArchivoR2', 'mapasArchivo')) {
        if (!$c[$nombre]) { continue }
        if ($c[$nombre].StartsWith($raiz.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) -or $c[$nombre] -eq $raiz) {
            throw "La carpeta '$nombre' ($($c[$nombre])) debe estar fuera del repositorio: contiene la base SQLite o claves privadas."
        }
    }
    $c.origen = $origen
    return [pscustomobject]$c
}

function Use-Node($Config) {
    $portable = if ($Config.node) { $Config.node } else { Join-Path $padre '_runtime/A4/toolchain/node-v24.22.3-win-x64' }
    if (Test-Path -LiteralPath (Join-Path $portable 'node.exe')) { $env:Path = "$portable;$env:Path" }
    elseif ($Config.node) { throw "No existe node.exe en la carpeta configurada: $($Config.node)." }
    $comando = Get-Command node.exe -ErrorAction SilentlyContinue
    if (!$comando) { throw 'No se encontro Node.js. Instale Node 24.22.3 o configure "node" en urbanpulse.local.json.' }
    $version = (& $comando.Source --version).Trim()
    if ($version -notmatch '^v(\d+)\.') { throw "Version de Node no reconocida: $version." }
    if ([int]$Matches[1] -lt 24) { throw "Se requiere Node 24 (recomendado v24.22.3); se encontro $version." }
    if ($version -ne 'v24.22.3') { Write-Warning "Node ${version}: la version acreditada del proyecto es v24.22.3." }
    return $version
}

function Get-Tls($Config) {
    return [pscustomobject]@{
        hoja = Join-Path $Config.tls 'ux02-localhost.cert.pem'
        clave = Join-Path $Config.tls 'ux02-localhost.key.pem'
        ca = Join-Path $Config.tls 'ux02-ca.cert.pem'
    }
}

function Get-DescripcionMultimedia($Config) {
    switch ($Config.multimedia) {
        'local' { return "almacenamiento local ($($Config.multimediaDirectorio))" }
        'r2' { return "Cloudflare R2 (credenciales en archivo privado; valores no mostrados; prefijo $(if ($Config.multimediaPrefijo) { $Config.multimediaPrefijo } else { "urbanpulse/$($Config.entorno)" }))" }
        default { return 'deshabilitadas' }
    }
}

$demo = Join-Path $PSScriptRoot 'demo-pagos.ps1'
try {
    $config = Get-Configuracion
    $tls = Get-Tls $config
    switch ($Accion) {
        'configuracion' {
            Write-Output "Configuracion ($($config.origen)):"
            $config | Select-Object entorno, puertoApi, puertoWeb, runtime, tls, node, registroClientes, swagger, sesionMinutos, multimedia, multimediaDirectorio, multimediaArchivoR2, multimediaPrefijo, mapasModo, mapasCaptura | Format-List
        }
        'certificados' {
            $script = Join-Path $PSScriptRoot 'certificados-desarrollo.ps1'
            if ((Test-Path -LiteralPath $tls.hoja) -and (Test-Path -LiteralPath $tls.ca)) { & $script -Verificar -Directorio $config.tls }
            else { & $script -Generar -Directorio $config.tls }
        }
        'estado' {
            [void](Use-Node $config)
            Write-Output "UrbanPulse - entorno $($config.entorno) (configuracion: $($config.origen))"
            Write-Output "Fotografias: $(Get-DescripcionMultimedia $config)"
            & $demo -Estado -Runtime $config.runtime -PuertoApi $config.puertoApi -PuertoWeb $config.puertoWeb `
                -CertificadoHoja $tls.hoja -ClaveHoja $tls.clave -CaDesarrollo $tls.ca
        }
        'aprovisionar' {
            # D-10 (ADM01): la contrasena se lee de forma segura y viaja solo por la entrada estandar del proceso;
            # no queda en argumentos, variables de entorno, historial ni archivos. No crea la base si no existe.
            if ([string]::IsNullOrWhiteSpace($Correo)) { throw 'Indique el correo: npm run aprovisionar -- <correo> [administrador|propietario]' }
            [void](Use-Node $config)
            $base = Join-Path $config.runtime 'urbanpulse.sqlite'
            if (!(Test-Path -LiteralPath $base)) { throw "No existe la base del entorno: $base. Inicie primero el entorno con: npm run dev" }
            $backend = Join-Path $raiz 'backend'
            $tsc = Join-Path $backend 'node_modules/typescript/bin/tsc'
            if (!(Test-Path -LiteralPath $tsc)) { throw 'Faltan dependencias del backend. Ejecute: npm run instalar' }
            $salida = Join-Path $backend 'dist/urbanpulse'
            Write-Output 'Compilando el backend oficial...'
            & node.exe $tsc -p (Join-Path $backend 'tsconfig.json') --outDir $salida
            if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el backend.' }
            $primera = Read-Host -AsSecureString "Contrasena para $Correo ($Rol)"
            $segunda = Read-Host -AsSecureString 'Repita la contrasena'
            $plano = { param($s) [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)) }
            $clave = & $plano $primera
            if ($clave -cne (& $plano $segunda)) { throw 'Las contrasenas no coinciden.' }
            $inicio = New-Object Diagnostics.ProcessStartInfo
            $inicio.FileName = (Get-Command node.exe).Source
            $inicio.Arguments = '"' + (Join-Path $salida 'src/main.js') + '" --aprovisionar ' + $Rol + ' "' + $Correo.Replace('"', '') + '"'
            $inicio.WorkingDirectory = $backend
            $inicio.UseShellExecute = $false
            $inicio.RedirectStandardInput = $true
            $inicio.EnvironmentVariables['URBANPULSE_USUARIOS_SQLITE'] = $base
            $inicio.EnvironmentVariables['URBANPULSE_ENTORNO'] = $config.entorno
            # Con la consola en UTF-8, .NET Framework escribe el BOM en la entrada redirigida al crear el proceso
            # (AutoFlush del StreamWriter) y la contrasena llegaria con U+FEFF delante: se usa UTF-8 sin preambulo.
            $entradaPrevia = [Console]::InputEncoding
            try { [Console]::InputEncoding = New-Object Text.UTF8Encoding($false) } catch { }
            try { $proceso = [Diagnostics.Process]::Start($inicio) } finally { try { [Console]::InputEncoding = $entradaPrevia } catch { } }
            $entrada = New-Object IO.StreamWriter($proceso.StandardInput.BaseStream, (New-Object Text.UTF8Encoding($false)))
            $entrada.Write($clave)
            $entrada.Close()
            $clave = $null
            $proceso.WaitForExit()
            if ($proceso.ExitCode -ne 0) { throw 'Aprovisionamiento denegado (correo, contrasena o base no validos, o cuenta existente).' }
        }
        'detener' {
            [void](Use-Node $config)
            & $demo -Detener -Runtime $config.runtime -PuertoApi $config.puertoApi -PuertoWeb $config.puertoWeb
        }
        'iniciar' {
            $version = Use-Node $config
            foreach ($dep in @('backend/node_modules/typescript/bin/tsc', 'frontend/node_modules/vite/bin/vite.js')) {
                if (!(Test-Path -LiteralPath (Join-Path $raiz $dep))) { throw "Faltan dependencias ($dep). Ejecute: npm run instalar" }
            }
            foreach ($archivo in @($tls.hoja, $tls.clave, $tls.ca)) {
                if (!(Test-Path -LiteralPath $archivo)) { throw "No existe $archivo. Genere los certificados locales con: npm run certificados" }
            }
            Write-Output "UrbanPulse - entorno $($config.entorno), Node $version (configuracion: $($config.origen))"
            Write-Output "Fotografias: $(Get-DescripcionMultimedia $config)"
            if ($config.multimedia -eq 'r2' -and !(Test-Path -LiteralPath $config.multimediaArchivoR2)) { throw "No existe el archivo privado indicado en multimediaArchivoR2." }
            $mediaPrevias = @{}
            $mediaVariables = @{
                URBANPULSE_MEDIA_PROVIDER = $config.multimedia
                URBANPULSE_MEDIA_LOCAL_DIR = $(if ($config.multimedia -eq 'local') { $config.multimediaDirectorio } else { $null })
                URBANPULSE_MEDIA_R2_ARCHIVO = $(if ($config.multimedia -eq 'r2') { $config.multimediaArchivoR2 } else { $null })
                URBANPULSE_MEDIA_PREFIJO = $(if ($config.multimediaPrefijo) { $config.multimediaPrefijo } else { $null })
            }
            foreach ($nombre in $mediaVariables.Keys) {
                $mediaPrevias[$nombre] = [Environment]::GetEnvironmentVariable($nombre, 'Process')
                [Environment]::SetEnvironmentVariable($nombre, $mediaVariables[$nombre], 'Process')
            }
            $registroPrevio = $env:URBANPULSE_USUARIOS_REGISTRO
            if ($config.registroClientes) { $env:URBANPULSE_USUARIOS_REGISTRO = '1' } else { Remove-Item Env:URBANPULSE_USUARIOS_REGISTRO -ErrorAction SilentlyContinue }
            try {
                $argumentos = @{
                    MapasModo = $config.mapasModo; MapasCaptura = $config.mapasCaptura; MapasArchivo = $config.mapasArchivo
                    PuertoApi = $config.puertoApi; PuertoWeb = $config.puertoWeb; Runtime = $config.runtime
                    CertificadoHoja = $tls.hoja; ClaveHoja = $tls.clave; CaDesarrollo = $tls.ca
                    Entorno = $config.entorno; Swagger = $(if ($config.swagger) { '1' } else { '0' }); SesionMinutos = $config.sesionMinutos
                }
                # Decision 3 de UX02: en la demostracion, la acreditacion OBS01 incluye los recursos nuevos del titular.
                if ($config.entorno -eq 'demostracion') { $argumentos.IncluirNuevosRecursos = $true }
                & $demo @argumentos
            } finally {
                if ($null -eq $registroPrevio) { Remove-Item Env:URBANPULSE_USUARIOS_REGISTRO -ErrorAction SilentlyContinue } else { $env:URBANPULSE_USUARIOS_REGISTRO = $registroPrevio }
                foreach ($nombre in $mediaPrevias.Keys) { [Environment]::SetEnvironmentVariable($nombre, $mediaPrevias[$nombre], 'Process') }
            }
        }
    }
} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
