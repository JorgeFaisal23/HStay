# Funciones compartidas por respaldo-db.sh y restaurar-db.sh. No se ejecuta solo.
# shellcheck shell=bash

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
falla() { log "ERROR: $*" >&2; exit 1; }

cargar_config() {
  local config="${RESPALDO_CONFIG:-/etc/hstay/respaldo.env}"
  [ -r "$config" ] || falla "no encuentro la configuración $config (copia scripts/respaldo/respaldo.env.example)"
  # shellcheck disable=SC1090
  . "$config"

  COMPOSE_ENV_FILE="${COMPOSE_ENV_FILE:-.env.production}"
  DB_SERVICE="${DB_SERVICE:-db}"
  DIR_LOCAL="${DIR_LOCAL:-/var/backups/hstay}"
  DIAS_LOCAL="${DIAS_LOCAL:-7}"
  DIAS_DIARIO="${DIAS_DIARIO:-35}"
  DIAS_MENSUAL="${DIAS_MENSUAL:-400}"
  POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:18}"
  : "${RCLONE_DESTINO:?Define RCLONE_DESTINO en $config}"
  # "remoto:" o "remoto:carpeta": sin diagonal final.
  RCLONE_DESTINO="${RCLONE_DESTINO%/}"

  if [ -z "${DATABASE_URL_RESPALDO:-}" ]; then
    : "${COMPOSE_DIR:?Define COMPOSE_DIR o DATABASE_URL_RESPALDO en $config}"
    [ -f "$COMPOSE_DIR/$COMPOSE_ENV_FILE" ] || falla "no existe $COMPOSE_DIR/$COMPOSE_ENV_FILE"
  fi

  command -v docker >/dev/null || falla "falta docker"
  command -v rclone >/dev/null || falla "falta rclone (https://rclone.org/install/)"
}

# docker compose v2, o docker-compose v1 si el VPS es más viejo.
compose() {
  if docker compose version >/dev/null 2>&1; then
    docker compose --project-directory "$COMPOSE_DIR" --env-file "$COMPOSE_DIR/$COMPOSE_ENV_FILE" "$@"
  else
    docker-compose --project-directory "$COMPOSE_DIR" --env-file "$COMPOSE_DIR/$COMPOSE_ENV_FILE" "$@"
  fi
}

# Ruta remota: destino "remoto:" + "diario" → "remoto:diario"; "remoto:hstay" → "remoto:hstay/diario".
remoto() {
  case "$RCLONE_DESTINO" in
    *:) printf '%s%s' "$RCLONE_DESTINO" "$1" ;;
    *) printf '%s/%s' "$RCLONE_DESTINO" "$1" ;;
  esac
}

# Corre pg_restore u otra herramienta de PostgreSQL en un contenedor desechable.
# Lee el archivo por la entrada estándar.
pg_herramienta() {
  docker run --rm -i "$POSTGRES_IMAGE" "$@"
}
