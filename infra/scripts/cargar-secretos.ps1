<#
.SYNOPSIS
  Carga infra/secretos.prod.env en SSM Parameter Store (/aynisafe/prod/api/*) sin mostrar valores.

.DESCRIPTION
  Tarea 4.2 de openspec/changes/despliegue-aws. Cada línea VARIABLE=valor se guarda como SecureString
  en /aynisafe/prod/api/VARIABLE. FCM_CUENTA_SERVICIO_ARCHIVO es una ruta local: se sube el contenido
  del JSON a /aynisafe/prod/archivos/cuenta-servicio-fcm.

  Los valores viajan a la CLI dentro de un archivo JSON temporal (no en la línea de comandos) que se
  borra al terminar. La salida solo muestra nombres.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra/scripts/cargar-secretos.ps1
  powershell -ExecutionPolicy Bypass -File infra/scripts/cargar-secretos.ps1 -Archivo otra/ruta.env -Perfil aynisafe
#>
param(
  [string]$Archivo = (Join-Path $PSScriptRoot '..\secretos.prod.env'),
  [string]$Perfil = 'aynisafe',
  [string]$Region = 'us-east-2'
)

$ErrorActionPreference = 'Stop'
$prefijo = '/aynisafe/prod/api/'
$parametroFcm = '/aynisafe/prod/archivos/cuenta-servicio-fcm'

# Las compone el arranque de la instancia: no deben venir del archivo.
$reservadas = @('NODE_ENV', 'PORT', 'DATABASE_URL', 'REDIS_URL', 'API_PUBLIC_URL', 'WEB_ORIGIN', 'WEB_PUBLIC_URL',
  'TRUST_PROXY_HOPS', 'API_INSTANCIAS_MULTIPLES', 'GOOGLE_APPLICATION_CREDENTIALS', 'NODE_EXTRA_CA_CERTS')

# Sin estas, producción arranca a medias (correo, fotos, push o asistente desactivados).
$obligatorias = @('RATE_LIMIT_HMAC_SECRET', 'TRACKING_CODE_HMAC_SECRET', 'EMAIL_ADAPTER', 'GMAIL_CLIENT_ID',
  'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN', 'MAIL_REMITENTE_DIRECCION', 'CONTACTO_DESTINO',
  'EVIDENCIAS_ADAPTADOR', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET',
  'FCM_PROJECT_ID', 'ASISTENTE_API_KEY', 'ASISTENTE_MODELO', 'ASISTENTE_HABILITACION_PRODUCCION',
  'ANDROID_PACKAGE', 'ANDROID_CERT_SHA256')

if (-not (Test-Path -LiteralPath $Archivo)) {
  throw "No existe $Archivo. Copia infra/secretos.prod.env.ejemplo sin el sufijo y complétalo."
}

$valores = [ordered]@{}
$numero = 0
foreach ($linea in Get-Content -LiteralPath $Archivo -Encoding UTF8) {
  $numero++
  $texto = $linea.Trim()
  if ($texto -eq '' -or $texto.StartsWith('#')) { continue }
  $posicion = $texto.IndexOf('=')
  if ($posicion -lt 1) { throw "Línea $numero sin el formato VARIABLE=valor." }
  $nombre = $texto.Substring(0, $posicion).Trim()
  $valor = $texto.Substring($posicion + 1).Trim()
  if ($nombre -notmatch '^[A-Z][A-Z0-9_]*$') { throw "Línea ${numero}: nombre de variable no válido." }
  if ($reservadas -contains $nombre) { throw "Línea ${numero}: $nombre la compone el arranque; quítala del archivo." }
  if ($valor -eq '') { continue }
  $valores[$nombre] = $valor
}

$faltan = $obligatorias | Where-Object { -not $valores.Contains($_) }
if ($faltan) { throw "Faltan valores para: $($faltan -join ', ')" }
if ($valores['ASISTENTE_HABILITACION_PRODUCCION'] -ne 'ADR-012-opcion-E') {
  throw 'ASISTENTE_HABILITACION_PRODUCCION debe ser exactamente ADR-012-opcion-E.'
}
foreach ($hmac in 'RATE_LIMIT_HMAC_SECRET', 'TRACKING_CODE_HMAC_SECRET') {
  if ($valores[$hmac].Length -lt 32) { throw "$hmac debe tener al menos 32 caracteres." }
}

$temporal = [System.IO.Path]::GetTempFileName()
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Set-Parametro([string]$Nombre, [string]$Valor, [string]$Nivel = 'Standard') {
  $entrada = [ordered]@{ Name = $Nombre; Value = $Valor; Type = 'SecureString'; Overwrite = $true; Tier = $Nivel }
  [System.IO.File]::WriteAllText($temporal, ($entrada | ConvertTo-Json -Compress), $utf8)
  aws ssm put-parameter --profile $Perfil --region $Region --cli-input-json "file://$temporal" --output text --query Version | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "No se pudo guardar $Nombre." }
  Write-Host "  guardado  $Nombre"
}

try {
  Write-Host "Cargando en $Region ($Perfil):"
  foreach ($nombre in $valores.Keys) {
    if ($nombre -eq 'FCM_CUENTA_SERVICIO_ARCHIVO') { continue }
    Set-Parametro ($prefijo + $nombre) $valores[$nombre]
  }

  if ($valores.Contains('FCM_CUENTA_SERVICIO_ARCHIVO')) {
    $ruta = $valores['FCM_CUENTA_SERVICIO_ARCHIVO']
    if (-not (Test-Path -LiteralPath $ruta)) { throw 'FCM_CUENTA_SERVICIO_ARCHIVO no apunta a un archivo existente.' }
    $json = Get-Content -LiteralPath $ruta -Raw -Encoding UTF8
    $cuenta = $json | ConvertFrom-Json
    if ($cuenta.type -ne 'service_account') { throw 'El archivo de FCM no es una cuenta de servicio.' }
    if ($cuenta.project_id -ne $valores['FCM_PROJECT_ID']) { throw 'La cuenta de servicio no pertenece a FCM_PROJECT_ID.' }
    # Más de 4 KB exige el nivel avanzado (con costo); una cuenta de servicio suele ocupar ~2,3 KB.
    $nivel = if ($utf8.GetByteCount($json) -gt 4096) { 'Advanced' } else { 'Standard' }
    Set-Parametro $parametroFcm $json $nivel
  } else {
    Write-Warning 'Sin FCM_CUENTA_SERVICIO_ARCHIVO: las notificaciones push quedarán desactivadas.'
  }

  # Semilla de las contraseñas de demostración (design.md D13). Se crea una sola vez: cambiarla
  # invalidaría las contraseñas de las cuentas ya sembradas.
  $semillaNombre = '/aynisafe/prod/demostracion/semilla'
  # En Windows PowerShell 5.1, el stderr de un ejecutable con ErrorAction Stop aborta el script: aquí
  # «ParameterNotFound» es una respuesta esperada, así que se consulta con Continue.
  $preferencia = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  aws ssm get-parameter --profile $Perfil --region $Region --name $semillaNombre --query Parameter.Name --output text 2>$null | Out-Null
  $existeSemilla = ($LASTEXITCODE -eq 0)
  $ErrorActionPreference = $preferencia
  if (-not $existeSemilla) {
    $bytes = New-Object byte[] 48
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $semilla = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    Set-Parametro $semillaNombre $semilla
  } else {
    Write-Host "  conservado $semillaNombre"
  }
} finally {
  if (Test-Path -LiteralPath $temporal) { [System.IO.File]::Delete($temporal) }
}

Write-Host ''
Write-Host 'Nombres en SSM (sin valores):'
aws ssm get-parameters-by-path --profile $Perfil --region $Region --path /aynisafe/prod/ --recursive `
  --query 'Parameters[].Name' --output text
Write-Host ''
Write-Host 'Las instancias leen estos valores al arrancar. Para aplicarlos a las que ya corren, inicia un instance refresh.'
