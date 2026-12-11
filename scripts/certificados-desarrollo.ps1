[CmdletBinding(DefaultParameterSetName = 'Verificar')]
param(
    [Parameter(ParameterSetName = 'Generar', Mandatory)][switch]$Generar,
    [Parameter(ParameterSetName = 'Renovar', Mandatory)][switch]$Renovar,
    [Parameter(ParameterSetName = 'Verificar')][switch]$Verificar,
    [Parameter(ParameterSetName = 'Instalar', Mandatory)][switch]$Instalar,
    [Parameter(ParameterSetName = 'Desinstalar', Mandatory)][switch]$Desinstalar,
    [Parameter(ParameterSetName = 'Eliminar', Mandatory)][switch]$Eliminar,
    # Huella SHA-256 del certificado DER de la CA, tal como la muestra -Verificar (con o sin dos puntos).
    [Parameter(ParameterSetName = 'Instalar', Mandatory)]
    [Parameter(ParameterSetName = 'Desinstalar', Mandatory)][string]$HuellaSha256,
    # Carpeta fuera del repositorio; contiene las claves privadas de la CA y de la hoja.
    # Por defecto, junto al repositorio (_runtime/UrbanPulse/tls-desarrollo); el lanzador oficial pasa la carpeta
    # configurada en urbanpulse.local.json («tls»).
    [string]$Directorio = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) '_runtime/UrbanPulse/tls-desarrollo'),
    [ValidateRange(1, 90)][int]$DiasCa = 90,
    [ValidateRange(1, 30)][int]$DiasHoja = 30
)
# DH-UX02-07 · CA local de desarrollo de UrbanPulse UX02 y certificado hoja para HTTPS local (localhost y 127.0.0.1).
# - Solo para desarrollo local; nunca para producción. No reutiliza la CA del laboratorio de Mercado Pago.
# - Las claves privadas quedan fuera del repositorio, con una ACL que solo concede acceso al usuario actual.
# - -Instalar solo actúa sobre Cert:\CurrentUser\Root (nunca LocalMachine), exige la huella SHA-256 exacta de la CA
#   y Windows pide además su propia confirmación interactiva. -Desinstalar retira exclusivamente el certificado
#   cuya huella SHA-256 coincide. Ninguna acción desactiva verificaciones TLS.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$raiz = (Resolve-Path (Split-Path -Parent $PSScriptRoot)).Path
$destino = [IO.Path]::GetFullPath($Directorio)
if ($destino.StartsWith($raiz, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'La carpeta de certificados debe estar fuera del repositorio.'
}
if ($destino -match '(?i)mercado ?pago|mp-lab|MercadoPago-R2B') { throw 'No se reutiliza la carpeta ni la CA del laboratorio de Mercado Pago.' }

$sujetoCa = 'CN=UrbanPulse UX02 CA local de desarrollo'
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

function PrepararConfiguracion {
    New-Item -ItemType Directory -Force -Path $destino | Out-Null
    # Configuración mínima propia: no depende del openssl.cnf del sistema ni lo modifica.
    @('[req]', 'distinguished_name = dn', '[dn]') | Set-Content -LiteralPath $configuracion -Encoding ASCII
    $env:OPENSSL_CONF = $configuracion
}

function ProtegerClave([string]$ruta) {
    # Sin herencia y con control total solo para el usuario actual (por SID).
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $salida = & icacls.exe $ruta /inheritance:r /grant:r "*${sid}:(F)" 2>&1
    if ($LASTEXITCODE -ne 0) { throw "No se pudo restringir la ACL de ${ruta}: $salida" }
}

function CertificadoCa {
    if (!(Test-Path -LiteralPath $caCert)) { throw "No existe la CA en $destino. Usa -Generar." }
    New-Object Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList $caCert
}

function HuellaSha256([Security.Cryptography.X509Certificates.X509Certificate2]$certificado) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash($certificado.RawData))).Replace('-', '') } finally { $sha.Dispose() }
}

function Normalizar([string]$huella) { ($huella -replace '[:\s]', '').ToUpperInvariant() }

function InstaladasConHuella([string]$huella) {
    @(Get-ChildItem Cert:\CurrentUser\Root | Where-Object { (HuellaSha256 $_) -eq $huella })
}

function Detalle([string]$etiqueta, [string]$ruta) {
    $texto = Invoke-OpensslDev x509 -in $ruta -noout -text
    $huella = (Invoke-OpensslDev x509 -in $ruta -noout -fingerprint -sha256) -replace '^.*=', ''
    $linea = { param($patron) ($texto | Where-Object { $_ -match $patron } | Select-Object -First 1) }
    $siguiente = { param($patron) $i = [Array]::FindIndex([string[]]$texto, [Predicate[string]]{ param($l) $l -match $patron }); if ($i -ge 0) { $texto[$i + 1].Trim() } else { '-' } }
    Write-Output "[$etiqueta] $ruta"
    Write-Output ("  Sujeto:            {0}" -f ((& $linea '^\s*Subject:') -replace '^\s*Subject:\s*', ''))
    Write-Output ("  Emisor:            {0}" -f ((& $linea '^\s*Issuer:') -replace '^\s*Issuer:\s*', ''))
    Write-Output ("  Algoritmo:         {0} / {1}" -f ((& $linea 'Public Key Algorithm') -replace '^.*:\s*', ''), ((& $linea 'ASN1 OID|NIST CURVE') -replace '^.*:\s*', ''))
    Write-Output ("  Firma:             {0}" -f ((& $linea 'Signature Algorithm') -replace '^.*:\s*', ''))
    Write-Output ("  Vigencia:          {0} → {1}" -f ((& $linea 'Not Before') -replace '^.*Before\s*:\s*', ''), ((& $linea 'Not After') -replace '^.*After\s*:\s*', ''))
    Write-Output ("  Basic Constraints: {0}" -f (& $siguiente 'X509v3 Basic Constraints'))
    Write-Output ("  Key Usage:         {0}" -f (& $siguiente 'X509v3 Key Usage'))
    Write-Output ("  EKU:               {0}" -f (& $siguiente 'X509v3 Extended Key Usage'))
    Write-Output ("  SAN:               {0}" -f (& $siguiente 'X509v3 Subject Alternative Name'))
    Write-Output ("  SHA-256:           {0}" -f $huella)
}

function VerificarTodo {
    Detalle 'CA' $caCert
    if (Test-Path -LiteralPath $hojaCert) {
        Detalle 'Hoja' $hojaCert
        Write-Output ("  Cadena:            {0}" -f ((Invoke-OpensslDev verify -CAfile $caCert -purpose sslserver $hojaCert) -join ' '))
    }
    foreach ($clave in @($caClave, $hojaClave)) {
        if (Test-Path -LiteralPath $clave) {
            $acl = (Get-Acl -LiteralPath $clave)
            Write-Output ("  ACL {0}: herencia {1}; {2}" -f (Split-Path -Leaf $clave),
                $(if ($acl.AreAccessRulesProtected) { 'deshabilitada' } else { 'HABILITADA' }),
                (($acl.Access | ForEach-Object { "$($_.IdentityReference)=$($_.FileSystemRights)" }) -join ', '))
        }
    }
    $huella = HuellaSha256 (CertificadoCa)
    $instaladas = InstaladasConHuella $huella
    Write-Output ("Estado en Cert:\CurrentUser\Root: {0}" -f $(if ($instaladas.Count) { "instalada (Thumbprint SHA-1 $($instaladas[0].Thumbprint))" } else { 'no instalada' }))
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
    Invoke-OpensslDev genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out $hojaClave | Out-Null
    ProtegerClave $hojaClave
    Invoke-OpensslDev req -new -key $hojaClave -subj '/CN=localhost/O=UrbanPulse UX02 desarrollo' -out $hojaCsr | Out-Null
    Invoke-OpensslDev x509 -req -in $hojaCsr -CA $caCert -CAkey $caClave -CAcreateserial -days $DiasHoja -sha256 -extfile $extHoja -out $hojaCert | Out-Null
    Remove-Item -LiteralPath $hojaCsr
    Invoke-OpensslDev verify -CAfile $caCert -purpose sslserver $hojaCert | Out-Null
}

$confPrevia = $env:OPENSSL_CONF
try {
    switch ($PSCmdlet.ParameterSetName) {
        'Generar' {
            if (Test-Path -LiteralPath $caClave) { throw "Ya existe una CA en $destino. Usa -Renovar para la hoja o -Eliminar." }
            PrepararConfiguracion
            Invoke-OpensslDev genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out $caClave | Out-Null
            ProtegerClave $caClave
            Invoke-OpensslDev req -new -x509 -key $caClave -subj "/$($sujetoCa.Replace(', ', '/'))" -days $DiasCa -sha256 `
                -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign,cRLSign' -out $caCert | Out-Null
            EmitirHoja
            VerificarTodo
        }
        'Renovar' {
            if (!(Test-Path -LiteralPath $caClave) -or !(Test-Path -LiteralPath $caCert)) { throw 'No existe la CA local. Usa -Generar.' }
            PrepararConfiguracion
            EmitirHoja
            VerificarTodo
        }
        'Verificar' {
            PrepararConfiguracion
            VerificarTodo
        }
        'Instalar' {
            $certificado = CertificadoCa
            $huella = HuellaSha256 $certificado
            if ($huella -ne (Normalizar $HuellaSha256)) { throw "La huella indicada no corresponde a $caCert ($huella)." }
            if ($certificado.Subject -ne $sujetoCa -or $certificado.Issuer -ne $sujetoCa) { throw 'El certificado no es la CA UX02 autofirmada esperada.' }
            if (InstaladasConHuella $huella) { Write-Output "La CA $huella ya está en Cert:\CurrentUser\Root."; return }
            # Windows muestra su propia advertencia de seguridad y exige confirmación interactiva.
            $almacen = New-Object Security.Cryptography.X509Certificates.X509Store -ArgumentList 'Root', 'CurrentUser'
            $almacen.Open('ReadWrite')
            try { $almacen.Add($certificado) } finally { $almacen.Close() }
            if (!(InstaladasConHuella $huella)) { throw 'La instalación no se completó (¿se rechazó la confirmación de Windows?).' }
            Write-Output "CA $huella instalada en Cert:\CurrentUser\Root."
        }
        'Desinstalar' {
            $huella = Normalizar $HuellaSha256
            $instaladas = InstaladasConHuella $huella
            if ($instaladas.Count -eq 0) { Write-Output "No hay ninguna CA con huella $huella en Cert:\CurrentUser\Root."; return }
            if ($instaladas.Count -ne 1 -or $instaladas[0].Subject -ne $sujetoCa) { throw 'La huella no identifica exclusivamente a la CA UX02.' }
            $almacen = New-Object Security.Cryptography.X509Certificates.X509Store -ArgumentList 'Root', 'CurrentUser'
            $almacen.Open('ReadWrite')
            try { $almacen.Remove($instaladas[0]) } finally { $almacen.Close() }
            if (InstaladasConHuella $huella) { throw 'La retirada no se completó (¿se rechazó la confirmación de Windows?).' }
            Write-Output "CA $huella retirada de Cert:\CurrentUser\Root."
        }
        'Eliminar' {
            if ((Test-Path -LiteralPath $caCert) -and (InstaladasConHuella (HuellaSha256 (CertificadoCa)))) {
                throw 'La CA sigue instalada en Cert:\CurrentUser\Root. Usa antes -Desinstalar -HuellaSha256 <huella>.'
            }
            foreach ($archivo in $archivos) { if (Test-Path -LiteralPath $archivo) { Remove-Item -LiteralPath $archivo -Force } }
            if ((Test-Path -LiteralPath $destino) -and !(Get-ChildItem -LiteralPath $destino -Force)) { Remove-Item -LiteralPath $destino }
            Write-Output "Archivos de la CA y de la hoja eliminados de $destino."
        }
    }
} finally {
    $env:OPENSSL_CONF = $confPrevia
}

if ($PSCmdlet.ParameterSetName -in @('Generar', 'Renovar')) {
    Write-Output ''
    Write-Output 'Siguiente paso (sin instalar nada): npm run dev'
    Write-Output 'Confianza en el navegador: requiere la confirmación expresa del responsable para la huella mostrada:'
    Write-Output '  ./scripts/certificados-desarrollo.ps1 -Instalar -HuellaSha256 <huella SHA-256 de la CA>'
}
