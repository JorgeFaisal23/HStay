#!/usr/bin/env bash
# Prueba de restauración: baja un respaldo, lo restaura en un PostgreSQL
# desechable y arranca la app contra él. No toca la base de producción (#10).
#
#   sudo scripts/respaldo/restaurar-db.sh                 # el último de Drive
#   sudo scripts/respaldo/restaurar-db.sh --archivo /var/backups/hstay/hstay-….dump
#   sudo scripts/respaldo/restaurar-db.sh --remoto mensual/hstay-….dump
#   sudo scripts/respaldo/restaurar-db.sh --mantener      # deja todo arriba para entrar
#
# Opciones:
#   --archivo RUTA   usa un respaldo local en vez de bajarlo de Drive.
#   --remoto RUTA    ruta dentro del destino de rclone (diario/… o mensual/…).
#   --imagen IMAGEN  imagen de la app (por defecto apprentas:latest).
#   --sin-app        solo restaura y cuenta filas; no arranca la app.
#   --mantener       no borra los contenedores al terminar (para revisar a mano).
#   --puerto N       puerto local de la app de prueba (por defecto 3999).
#
# Restaurar SOBRE producción es otro procedimiento, manual y con aprobación:
# docs/operacion.md, "Respaldo y restauración".

set -Eeuo pipefail
umask 077

DIR_SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/respaldo/comun.sh
. "$DIR_SCRIPT/comun.sh"

archivo=""
ruta_remota=""
imagen="apprentas:latest"
con_app=true
mantener=false
puerto=3999

while [ $# -gt 0 ]; do
  case "$1" in
    --archivo) archivo="${2:?falta la ruta}"; shift 2 ;;
    --remoto) ruta_remota="${2:?falta la ruta}"; shift 2 ;;
    --imagen) imagen="${2:?falta la imagen}"; shift 2 ;;
    --sin-app) con_app=false; shift ;;
    --mantener) mantener=true; shift ;;
    --puerto) puerto="${2:?falta el puerto}"; shift 2 ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) falla "opción desconocida: $1" ;;
  esac
done

cargar_config

id="$(date -u +%Y%m%d%H%M%S)"
red="hstay-prueba-$id"
db="hstay-prueba-db-$id"
app="hstay-prueba-app-$id"
trabajo="$(mktemp -d)"

limpiar() {
  rm -rf "$trabajo"
  [ "$mantener" = true ] && return
  docker rm -f "$app" "$db" >/dev/null 2>&1 || true
  docker network rm "$red" >/dev/null 2>&1 || true
}
trap limpiar EXIT

# 1. Elegir y bajar el respaldo.
if [ -z "$archivo" ]; then
  if [ -z "$ruta_remota" ]; then
    ultimo="$(rclone lsf --files-only --include 'hstay-*.dump' "$(remoto diario)" | sort | tail -n 1)"
    [ -n "$ultimo" ] || falla "no hay respaldos en $(remoto diario)"
    ruta_remota="diario/$ultimo"
  fi
  archivo="$trabajo/$(basename "$ruta_remota")"
  log "bajando $(remoto "$ruta_remota")…"
  rclone copyto "$(remoto "$ruta_remota")" "$archivo"
fi
[ -s "$archivo" ] || falla "el respaldo $archivo no existe o está vacío"
log "respaldo: $archivo ($(du -h "$archivo" | cut -f1))"

# 2. PostgreSQL desechable, en su propia red y sin puertos publicados.
contrasena="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
docker network create "$red" >/dev/null
docker run -d --name "$db" --network "$red" \
  -e POSTGRES_USER=hstay -e POSTGRES_PASSWORD="$contrasena" -e POSTGRES_DB=hstay \
  "$POSTGRES_IMAGE" >/dev/null
log "esperando a PostgreSQL ($db)…"
listo=false
for _ in $(seq 1 60); do
  # El arranque inicial reinicia el servidor una vez: se espera a que acepte
  # conexiones por TCP, que solo se abre al terminar.
  if docker exec "$db" psql -h 127.0.0.1 -U hstay -d hstay -c 'select 1' >/dev/null 2>&1; then
    listo=true
    break
  fi
  sleep 1
done
[ "$listo" = true ] || falla "el PostgreSQL de prueba no arrancó"

# 3. Restaurar.
log "restaurando…"
docker exec -i "$db" pg_restore -U hstay -d hstay --no-owner --no-acl --exit-on-error <"$archivo"

# 4. Qué trae.
sql() { docker exec "$db" psql -U hstay -d hstay -Atq -c "$1"; }
log "contenido restaurado:"
for tabla in Organization User Building Unit Lease RentCharge RentPayment Booking Expense; do
  printf '  %-17s %s filas\n' "$tabla" "$(sql "select count(*) from \"$tabla\"")"
done
printf '  %-17s %s\n' "última migración" \
  "$(sql 'select migration_name from _prisma_migrations where finished_at is not null order by finished_at desc limit 1')"
printf '  %-17s %s\n' "último cambio" "$(sql 'select max("createdAt") from "AuditLog"')"

# 5. Arrancar la app contra la copia.
if [ "$con_app" = true ]; then
  docker image inspect "$imagen" >/dev/null 2>&1 \
    || falla "no existe la imagen $imagen (constrúyela con docker compose build o usa --sin-app)"
  secreto="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  url="postgresql://hstay:$contrasena@$db:5432/hstay"
  # Sin migraciones: la prueba es que la app lea el respaldo tal cual.
  # Sin SMTP: la copia no debe mandar correos a nadie.
  docker run -d --name "$app" --network "$red" -p "127.0.0.1:$puerto:3000" \
    -e DATABASE_URL="$url" -e DIRECT_URL="$url" -e AUTH_SECRET="$secreto" \
    -e RUN_MIGRATIONS=false -e COOKIE_SECURE=false -e APP_URL="http://localhost:$puerto" \
    "$imagen" >/dev/null
  log "esperando a la app en http://127.0.0.1:$puerto…"
  ok=false
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$puerto/login" 2>/dev/null; then
      ok=true
      break
    fi
    sleep 2
  done
  if [ "$ok" != true ]; then
    docker logs --tail 40 "$app" >&2 || true
    falla "la app no respondió en /login"
  fi
  # /a/<slug>/login lee la arrendadora de la base: prueba que la app ve los datos.
  slug="$(sql 'select slug from "Organization" order by "createdAt" limit 1')"
  if [ -n "$slug" ]; then
    # 200 exacto: con una arrendadora que no existe la app redirige (307).
    codigo="$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:$puerto/a/$slug/login")"
    [ "$codigo" = 200 ] || falla "la app no encontró la arrendadora $slug en la copia (HTTP $codigo)"
    log "la app leyó de la copia la arrendadora $slug (/a/$slug/login)"
  fi
  log "la app respondió con la copia restaurada"
fi

log "PRUEBA DE RESTAURACIÓN CORRECTA: $(basename "$archivo")"
if [ "$mantener" = true ]; then
  cat <<MSG

Quedó arriba para revisarla a mano (no manda correos):
  - App: http://127.0.0.1:$puerto  (desde tu equipo: ssh -L $puerto:127.0.0.1:$puerto <vps>)
  - Base: docker exec -it $db psql -U hstay -d hstay
Al terminar:
  docker rm -f $app $db && docker network rm $red
MSG
fi
