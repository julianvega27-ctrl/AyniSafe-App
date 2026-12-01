#!/usr/bin/env bash
# Crea (o recrea) la copia aislada `ayni_safe_carga` a partir de `ayni_safe_dev` para el ensayo de carga.
# Usa pg_dump | pg_restore, que no exige detener la API de desarrollo. Datos sinteticos, solo locales.
# Uso (desde la raiz del repositorio): bash apps/api/carga/preparar-bd.sh
set -euo pipefail
cd "$(dirname "$0")/.."

URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2-)"
[ -n "$URL" ] || { echo "No se encontro DATABASE_URL en apps/api/.env"; exit 1; }
# postgresql://usuario:clave@host:puerto/base
SIN_ESQUEMA="${URL#postgresql://}"
CRED="${SIN_ESQUEMA%%@*}"
RESTO="${SIN_ESQUEMA#*@}"
export PGUSER="${CRED%%:*}"
export PGPASSWORD="${CRED#*:}"
HOST="${RESTO%%:*}"
PUERTO="${RESTO#*:}"; PUERTO="${PUERTO%%/*}"
ORIGEN="${RESTO##*/}"; ORIGEN="${ORIGEN%%\?*}"
DESTINO="ayni_safe_carga"
[ "$ORIGEN" = "ayni_safe_dev" ] || { echo "Se esperaba que DATABASE_URL apuntara a ayni_safe_dev y apunta a $ORIGEN."; exit 1; }

echo "Recreando $DESTINO desde $ORIGEN en $HOST:$PUERTO ..."
dropdb -h "$HOST" -p "$PUERTO" --if-exists "$DESTINO"
createdb -h "$HOST" -p "$PUERTO" "$DESTINO"
pg_dump -h "$HOST" -p "$PUERTO" -Fc --no-owner "$ORIGEN" | pg_restore -h "$HOST" -p "$PUERTO" --no-owner -d "$DESTINO"
echo "Listo. Incidentes en la copia: $(psql -h "$HOST" -p "$PUERTO" -d "$DESTINO" -Atc 'select count(*) from incidentes')"
