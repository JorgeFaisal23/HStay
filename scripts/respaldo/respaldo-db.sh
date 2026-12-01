#!/usr/bin/env bash
# Respaldo diario de la base de producción de HStay fuera del VPS (#10).
#
#   sudo scripts/respaldo/respaldo-db.sh
#
# 1. Saca un pg_dump en formato custom (comprimido) de la base.
# 2. Lo valida con pg_restore --list y revisa que traiga las tablas de HStay.
# 3. Lo guarda en DIR_LOCAL y lo sube con rclone a <destino>/diario/; el primero
#    de cada mes también a <destino>/mensual/.
# 4. Borra lo que pasó de DIAS_LOCAL, DIAS_DIARIO y DIAS_MENSUAL. Si algo antes
#    falla, no borra nada.
# 5. Avisa a AVISO_URL (si existe) que terminó bien o que falló.
#
# Configuración: /etc/hstay/respaldo.env (plantilla en respaldo.env.example).
# Instalación, cron y restauración: docs/operacion.md, "Respaldo y restauración".

set -Eeuo pipefail
umask 077

DIR_SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/respaldo/comun.sh
. "$DIR_SCRIPT/comun.sh"

avisar() {
  [ -n "${AVISO_URL:-}" ] || return 0
  curl -fsS -m 15 --retry 3 -o /dev/null --data-raw "${2:-}" "${AVISO_URL%/}$1" || log "aviso: no se pudo llamar a AVISO_URL"
}

paso="leer la configuración"
tmp=""
terminado=false
al_salir() {
  local codigo=$?
  [ -n "$tmp" ] && rm -f "$tmp"
  if [ "$terminado" != true ]; then
    [ "$codigo" -ne 0 ] || codigo=1
    log "ERROR al $paso (código $codigo)" >&2
    avisar /fail "Falló el respaldo de HStay al $paso (código $codigo)"
  fi
  exit "$codigo"
}
trap al_salir EXIT

cargar_config
mkdir -p "$DIR_LOCAL"

# Un respaldo a la vez.
exec 9>"$DIR_LOCAL/.respaldo.lock"
paso="tomar el candado"
flock -n 9 || falla "ya hay un respaldo corriendo"

avisar /start ""

marca="$(date -u +%Y-%m-%dT%H%MZ)"
mes="$(date -u +%Y-%m)"
nombre="hstay-$marca.dump"
destino_local="$DIR_LOCAL/$nombre"
tmp="$destino_local.parcial"

paso="sacar el pg_dump"
log "respaldo $nombre: pg_dump…"
if [ -n "${DATABASE_URL_RESPALDO:-}" ]; then
  # La URL viaja por el entorno, no en la línea de comandos.
  DBURL="$DATABASE_URL_RESPALDO" docker run --rm -e DBURL --network host "$POSTGRES_IMAGE" \
    sh -c 'exec pg_dump --dbname="$DBURL" --format=custom --compress=6' >"$tmp"
else
  # Usuario y base salen del entorno del contenedor: no hace falta la contraseña.
  # shellcheck disable=SC2016
  compose exec -T "$DB_SERVICE" \
    sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --compress=6' >"$tmp"
fi

paso="validar el respaldo"
contenido="$(pg_herramienta pg_restore --list <"$tmp")"
for tabla in Organization User Building Unit Lease RentCharge RentPayment Booking _prisma_migrations; do
  grep -Eq "TABLE DATA public \"?$tabla\"? " <<<"$contenido" \
    || falla "el respaldo no trae datos de la tabla $tabla"
done
mv "$tmp" "$destino_local"
tmp=""
tamano="$(du -h "$destino_local" | cut -f1)"
log "respaldo válido: $destino_local ($tamano)"

paso="subir a $(remoto diario)"
rclone copyto "$destino_local" "$(remoto "diario/$nombre")"
# Confirma que el archivo quedó arriba con el mismo tamaño.
local_bytes="$(stat -c %s "$destino_local")"
remoto_bytes="$(rclone lsf --format s "$(remoto "diario/$nombre")")"
[ "$local_bytes" = "$remoto_bytes" ] || falla "el tamaño en Drive ($remoto_bytes) no coincide con el local ($local_bytes)"
log "subido a $(remoto "diario/$nombre")"

paso="subir la copia mensual"
if [ -z "$(rclone lsf --include "hstay-$mes-*" "$(remoto mensual)" 2>/dev/null)" ]; then
  rclone copyto "$destino_local" "$(remoto "mensual/$nombre")"
  log "copia mensual de $mes: $(remoto "mensual/$nombre")"
fi

paso="aplicar la retención"
find "$DIR_LOCAL" -maxdepth 1 -name 'hstay-*.dump' -mtime +"$DIAS_LOCAL" -print -delete
rclone delete --min-age "${DIAS_DIARIO}d" --include 'hstay-*.dump' "$(remoto diario)"
rclone delete --min-age "${DIAS_MENSUAL}d" --include 'hstay-*.dump' "$(remoto mensual)"

terminado=true
log "listo: $nombre ($tamano)"
avisar "" "$nombre ($tamano)"
