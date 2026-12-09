[CmdletBinding(DefaultParameterSetName = 'Huella')]
param(
    [Parameter(ParameterSetName = 'Generar', Mandatory)][switch]$Generar,
    [Parameter(ParameterSetName = 'Renovar', Mandatory)][switch]$Renovar,
    [Parameter(ParameterSetName = 'Huella')][switch]$Huella,
    [Parameter(ParameterSetName = 'Eliminar', Mandatory)][switch]$Eliminar,
    # Carpeta fuera del repositorio; contiene las claves privadas de la CA y de la hoja.
    [string]$Directorio = 'D:/UrbanPulse-Worktrees/_runtime/UX02/tls-desarrollo',
    [ValidateRange(1, 90)][int]$DiasCa = 90,
    [ValidateRange(1, 30)][int]$DiasHoja = 30
)
# DH-UX02-07 · CA local de desarrollo y certificado hoja para HTTPS local (localhost y 127.0.0.1).
# Este script NO instala ni modifica almacenes de certificados de Windows, no desactiva la validación TLS y no
# reutiliza la CA del laboratorio de Mercado Pago. La confianza en el navegador requiere una autorización humana
# específica: el script solo muestra el comando correspondiente.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$raiz = (Resolve-Path (Split-Path -Parent $PSScriptRoot)).Path
$destino = [IO.Path]::GetFullPath($Directorio)
if ($destino.StartsWith($raiz, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'La carpeta de certificados debe estar fuera del repositorio.'
}
if ($destino -match '(?i)mercado ?pago|mp-lab|MercadoPago-R2B') { throw 'No se reutiliza la carpeta ni la CA del laboratorio de Mercado Pago.' }

$caClave = Join-Path $destino 'ux02-ca.key.pem'
$caCert = Join-Path $destino 'ux02-ca.cert.pem'
$hojaClave = Join-Path $destino 'ux02-localhost.key.pem'
$hojaCert = Join-Path $destino 'ux02-localhost.cert.pem'
$hojaCsr = Join-Path $destino 'ux02-localhost.csr.pem'
$extHoja = Join-Path $destino 'hoja.ext.cnf'
$configuracion = Join-Path $destino 'openssl.cnf'
$archivos = @($caClave, $caCert, $hojaClave, $hojaCert, $hojaCsr, $extHoja, $configuracion, (Join-Path $destino 'ux02-ca.cert.srl'))

function Invoke-OpensslDev {
    # En PowerShell 5.1 el stderr informativo de openssl se convertiría en error terminante: se captura como texto.
    $ErrorActionPreference = 'Continue'
    $salida = @(& openssl.exe @args 2>&1 | ForEach-Object { "$_" })
    if ($LASTEXITCODE -ne 0) { throw ("openssl terminó con salida {0}: {1}" -f $LASTEXITCODE, ($salida -join ' ')) }
    $salida
}

function MostrarHuellas {
    foreach ($par in @(@('CA', $caCert), @('Hoja', $hojaCert))) {
        if (Test-Path -LiteralPath $par[1]) {
            $texto = & openssl.exe x509 -in $par[1] -noout -fingerprint -sha256 -subject -enddate
            Write-Output ("{0}: {1}" -f $par[0], ($texto -join ' | '))
        }
    }
}

function EmitirHoja {
    @(
        'basicConstraints = critical, CA:FALSE'
        'keyUsage = critical, digitalSignature, keyEncipherment'
        'extendedKeyUsage = serverAuth'
        'subjectAltName = DNS:localhost, IP:127.0.0.1'
        'subjectKeyIdentifier = hash'
        'authorityKeyIdentifier = keyid, issuer'
    ) | Set-Content -LiteralPath $extHoja -Encoding ASCII
    Invoke-OpensslDev genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out $hojaClave
    Invoke-OpensslDev req -new -key $hojaClave -subj '/CN=localhost/O=UrbanPulse UX02 desarrollo' -out $hojaCsr
    Invoke-OpensslDev x509 -req -in $hojaCsr -CA $caCert -CAkey $caClave -CAcreateserial -days $DiasHoja -sha256 -extfile $extHoja -out $hojaCert
    Remove-Item -LiteralPath $hojaCsr
    Invoke-OpensslDev verify -CAfile $caCert -purpose sslserver $hojaCert
}

function PrepararConfiguracion {
    New-Item -ItemType Directory -Force -Path $destino | Out-Null
    # Configuración mínima propia: no depende del openssl.cnf del sistema ni lo modifica.
    @('[req]', 'distinguished_name = dn', '[dn]') | Set-Content -LiteralPath $configuracion -Encoding ASCII
    $env:OPENSSL_CONF = $configuracion
}

$confPrevia = $env:OPENSSL_CONF
try {
switch ($PSCmdlet.ParameterSetName) {
    'Generar' {
        if (Test-Path -LiteralPath $caClave) { throw "Ya existe una CA en $destino. Usa -Renovar para la hoja o -Eliminar." }
        PrepararConfiguracion
        Invoke-OpensslDev genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out $caClave
        Invoke-OpensslDev req -new -x509 -key $caClave -subj '/CN=UrbanPulse UX02 CA local de desarrollo' -days $DiasCa -sha256 `
            -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign,cRLSign' -out $caCert
        EmitirHoja
        MostrarHuellas
    }
    'Renovar' {
        if (!(Test-Path -LiteralPath $caClave) -or !(Test-Path -LiteralPath $caCert)) { throw 'No existe la CA local. Usa -Generar.' }
        PrepararConfiguracion
        EmitirHoja
        MostrarHuellas
    }
    'Huella' { MostrarHuellas }
    'Eliminar' {
        foreach ($archivo in $archivos) { if (Test-Path -LiteralPath $archivo) { Remove-Item -LiteralPath $archivo } }
        if ((Test-Path -LiteralPath $destino) -and !(Get-ChildItem -LiteralPath $destino -Force)) { Remove-Item -LiteralPath $destino }
        Write-Output "Archivos de la CA y de la hoja eliminados de $destino."
        Write-Output 'Si la CA se instaló con autorización, retirarla manualmente (revisar la huella antes):'
        Write-Output "  Get-ChildItem Cert:\CurrentUser\Root | Where-Object Subject -like '*UrbanPulse UX02 CA local*' | Remove-Item"
        return
    }
}
} finally {
    $env:OPENSSL_CONF = $confPrevia
}

if ($PSCmdlet.ParameterSetName -ne 'Huella') {
    Write-Output ''
    Write-Output 'Uso con la demo UX02 (sin instalar nada):'
    Write-Output "  ./scripts/demo-pagos.ps1 -PuertoApi 5543 -PuertoWeb 5288 -CertificadoHoja '$hojaCert' -ClaveHoja '$hojaClave' -CaDesarrollo '$caCert'"
    Write-Output ''
    Write-Output 'Confianza en el navegador: REQUIERE AUTORIZACIÓN HUMANA ESPECÍFICA. Este script no la ejecuta.'
    Write-Output 'Comando que el responsable puede ejecutar tras comprobar la huella SHA-256 de la CA:'
    Write-Output "  Import-Certificate -FilePath '$caCert' -CertStoreLocation Cert:\CurrentUser\Root"
}
