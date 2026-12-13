<#
.SYNOPSIS
  Muestra la contraseña de UNA cuenta sembrada de demostración (design.md D13).

.DESCRIPTION
  La contraseña no se guarda en ningún lado: se deriva con HMAC-SHA256 de la semilla guardada en SSM
  (/aynisafe/prod/demostracion/semilla) y del correo, igual que apps/api/scripts/demostracion/sembrado.ts.
  Úsala solo para la cuenta que vas a abrir; no la pegues en el chat ni la guardes en el repositorio.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra/scripts/clave-demostracion.ps1 carlos.quispe@aynisafe.online
#>
param(
  [Parameter(Mandatory = $true)][string]$Correo,
  [string]$Perfil = 'aynisafe',
  [string]$Region = 'us-east-2'
)
$ErrorActionPreference = 'Stop'
$semilla = aws ssm get-parameter --profile $Perfil --region $Region --name /aynisafe/prod/demostracion/semilla `
  --with-decryption --query Parameter.Value --output text
if ($LASTEXITCODE -ne 0 -or -not $semilla) { throw 'No se pudo leer la semilla de SSM.' }
$hmac = New-Object System.Security.Cryptography.HMACSHA256 (,[System.Text.Encoding]::UTF8.GetBytes($semilla))
$huella = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Correo.Trim().ToLowerInvariant()))
$b64 = [Convert]::ToBase64String($huella).TrimEnd('=').Replace('+', '-').Replace('/', '_')
"Ay-$($b64.Substring(0, 20))-9q"
