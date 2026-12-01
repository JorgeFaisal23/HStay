#!/bin/sh
# Punto de entrada de la imagen. Comandos:
#
#   start               (por defecto) aplica las migraciones pendientes y
#                       arranca la app. RUN_MIGRATIONS=false salta el paso.
#                       Con DEMO_MODE=true y DEMO_AUTO_SEED=true (las dos; solo
#                       las pone render.yaml), antes de arrancar siembra la
#                       demo si la base está vacía (nunca borra una con datos).
#   seed-demo           siembra la demo solo si la base está vacía.
#   migrate             solo aplica las migraciones pendientes.
#   baseline            marca una base creada antes de existir las migraciones
#                       (con `prisma db push`) como al día con 0_init. Una sola
#                       vez, y solo en esa base.
#   create-superadmin   crea un superadministrador: correo "Nombre".
#   import-occupancy    importa inquilinos, contratos y luz de una arrendadora:
#                       archivo.json --org <slug> [--apply]. Sin --apply solo simula.
#
# Ejemplo: docker compose run --rm app create-superadmin yo@ejemplo.com "Mi Nombre"

set -e

prisma() {
  (cd /migrator && node node_modules/prisma/build/index.js "$@")
}

command="${1:-start}"
[ $# -gt 0 ] && shift

case "$command" in
  start)
    if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
      echo "Aplicando migraciones pendientes…"
      prisma migrate deploy
    fi
    # La demo (Render) pierde su base cada 30 días: con la base vacía se
    # vuelve a sembrar sola. Si falla, la app arranca igual y queda el aviso.
    # Pide dos variables a propósito: un DEMO_MODE=true copiado por error a
    # una instalación nueva no basta para crear super@demo.mx con demo1234.
    if [ "${DEMO_MODE:-false}" = "true" ] && [ "${DEMO_AUTO_SEED:-false}" = "true" ]; then
      echo "DEMO_MODE: sembrando la demo si la base está vacía…"
      (cd /migrator && node seed-demo.mjs --if-empty) \
        || echo "Aviso: no se pudo sembrar la demo; revisa el error de arriba."
    fi
    exec node /app/server.js
    ;;
  seed-demo)
    cd /migrator && exec node seed-demo.mjs --if-empty
    ;;
  migrate)
    prisma migrate deploy
    ;;
  baseline)
    prisma migrate resolve --applied 0_init
    ;;
  create-superadmin)
    cd /migrator && exec node create-superadmin.mjs "$@"
    ;;
  import-occupancy)
    cd /migrator && exec node import-occupancy.mjs "$@"
    ;;
  *)
    exec "$command" "$@"
    ;;
esac
