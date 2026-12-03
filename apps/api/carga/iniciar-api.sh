#!/usr/bin/env bash
# Compila y arranca la API para el ensayo de carga: copia aislada `ayni_safe_carga`, puerto 3100, sin
# correos ni fotos reales (EMAIL_ADAPTER=prueba, EVIDENCIAS_ADAPTADOR=deshabilitado) y sin push.
# Se usa la API compilada (`dist`), no `tsx watch`, para medir la aplicacion y no el modo desarrollo.
# Uso (desde la raiz del repositorio): bash apps/api/carga/iniciar-api.sh
set -euo pipefail
cd "$(dirname "$0")/.."

URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2-)"
export DATABASE_URL="${URL%/*}/ayni_safe_carga"
export PORT="${PORT_CARGA:-3100}"
export EMAIL_ADAPTER=prueba
export EVIDENCIAS_ADAPTADOR=deshabilitado
export NODE_ENV=development
# Cada solicitud simula un cliente con IP propia (cabecera X-Forwarded-For): sin esto, los VU saldrian de una sola IP
# y el control de abuso «10 registros de invitado por hora y por IP» frenaria la carga. Solo en el entorno de carga.
export TRUST_PROXY_HOPS=1
# Se definen vacias (no `unset`): dotenv volveria a cargarlas desde .env y no sobrescribe las ya definidas.
export FCM_PROJECT_ID= GOOGLE_APPLICATION_CREDENTIALS=

echo "Compilando ..."
npm run build --silent
mkdir -p ../../docs/validacion/carga
echo "API de carga en http://127.0.0.1:$PORT (base ayni_safe_carga). Detenla con Ctrl+C."
exec node dist/main.js
