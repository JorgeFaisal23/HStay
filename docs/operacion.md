# Operación

Entornos, despliegue, migraciones, respaldos y tareas de mantenimiento. Lo mantiene el hilo de publicación; cada despliegue se anota en el [registro](#registro-de-despliegues).

> Ningún hilo despliega a producción, entra al VPS ni usa credenciales reales sin aprobación de Jorge. Los datos de clientes (`docs/clientes/*/privado/`) nunca entran a Git.

## Entornos

| Entorno | Dónde | Rama | Base | Notas |
|---|---|---|---|---|
| Desarrollo | Tu equipo | la de tu hilo | PostgreSQL local (`.env.local`) | Ver [README](../README.md#puesta-en-marcha) |
| CI | GitHub Actions | cada PR | PostgreSQL de servicio | `.github/workflows/ci.yml`: lint, tipos, pruebas, integración, auditoría, build |
| Demo | Render | `develop` | PostgreSQL gratuito de Render | `DEMO_MODE=true`, datos ficticios del seed |
| Producción | VPS con Docker Compose | `main` (etiquetada) | PostgreSQL del Compose | Al menos una arrendadora real (CARCAR). Versión desplegada sin registrar (#11) |

## Variables de entorno

Plantillas: [`.env.example`](../.env.example) (desarrollo) y [`.env.production.example`](../.env.production.example) (VPS). `.env.local` gana sobre `.env` en Next, Prisma y el seed.

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión que usa la app en ejecución |
| `DIRECT_URL` | Conexión que Prisma usa para migrar (igual a `DATABASE_URL` salvo que haya un pooler) |
| `AUTH_SECRET` | Clave con la que se firman las sesiones |
| `NEXT_PUBLIC_APP_NAME`, `_TAGLINE`, `_COLOR`, `_URL` | Identidad del producto. Se incrustan al compilar: cambiarlas exige `--build`. Valores actuales: `HStay` y `#6D28D9` |
| `APP_URL` | Base de los enlaces de correo; obligatoria en producción para mandarlos |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Correo. Sin `SMTP_HOST`, las altas dan contraseña temporal |
| `SUPPORT_EMAIL` | A quién escribir desde `/premium` |
| `COOKIE_SECURE` | Vacío: lo decide `X-Forwarded-Proto`; `true` lo fuerza; `false` lo apaga |
| `DEMO_MODE` | `true` muestra las cuentas de prueba en el acceso. Nunca en producción |
| `RUN_MIGRATIONS` | `false` desactiva las migraciones al arrancar el contenedor |
| `SHADOW_DATABASE_URL`, `TEST_DATABASE_URL` | Solo desarrollo: base auxiliar de `migrate dev` y base de integración |
| `SEED_SUPERADMIN_EMAIL` | Solo desarrollo: superadministrador que crea el seed |

Correo probado con cualquier SMTP. **Gmail:** `smtp.gmail.com`, puerto `465`, tu correo y una [contraseña de aplicación](https://myaccount.google.com/apppasswords) (unos 500 correos al día). **Brevo** (gratuito, 300 al día): `smtp-relay.brevo.com`, puerto `587`, usuario y clave SMTP de su panel; verifica el remitente de `MAIL_FROM`.

## Producción (VPS con Docker)

El repositorio trae [`Dockerfile`](../Dockerfile), [`docker-compose.yml`](../docker-compose.yml) (app + PostgreSQL) y [`.env.production.example`](../.env.production.example).

```bash
cp .env.production.example .env.production   # llénalo: contraseña de la base, AUTH_SECRET…
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production run --rm app create-superadmin tu@correo.com "Tu Nombre"
```

- `--env-file` alimenta las variables `${...}` del Compose (base de datos y argumentos de build); `env_file` las pasa al contenedor en ejecución.
- **Migraciones:** el contenedor aplica las pendientes al arrancar (`prisma migrate deploy`).
- **Identidad del producto:** `NEXT_PUBLIC_APP_*` se incrustan al compilar; cambiarlas requiere `--build`. Si `.env.production` del VPS se copió de una plantilla anterior, puede tener `NEXT_PUBLIC_APP_COLOR=#12263F` (color provisional): cámbialo a `#6D28D9` al desplegar (#11).
- La imagen usa el modo `standalone`: lleva `server.js` y solo los módulos que la app usa, más `/migrator` con lo mínimo para migrar y crear superadministradores.
- Con un PostgreSQL propio, quita el servicio `db` del Compose y define `DATABASE_URL` y `DIRECT_URL`.
- **Proxy:** pon delante un proxy inverso con HTTPS (Caddy, Nginx…) que mande `X-Forwarded-Proto` y reescriba `X-Forwarded-For`; HSTS va en el proxy cuando HTTPS funcione. Hoy no está confirmado qué hace el proxy del VPS ni que el puerto 3000 no esté expuesto (#14). Una prueba sin proxy por `http://IP:3000` funciona porque la cookie no se marca `secure`.

### Comandos del contenedor

Definidos en [`docker-entrypoint.sh`](../docker-entrypoint.sh):

| Comando | Qué hace |
|---|---|
| `start` (por defecto) | Aplica migraciones y arranca la app |
| `migrate` | Solo aplica migraciones |
| `baseline` | Marca una base creada antes de las migraciones como al día con `0_init` (una sola vez) |
| `create-superadmin correo "Nombre"` | Crea un superadministrador con contraseña temporal |
| `import-occupancy archivo.json --org <slug> [--apply]` | Importa inquilinos, contratos y número de luz sobre unidades que ya existen. Sin `--apply` solo simula |

### Primer superadministrador

En producción el seed nunca se corre. Con Docker, el comando `create-superadmin` de arriba. Fuera de Docker, contra la base de `DIRECT_URL` (o `DATABASE_URL`):

```bash
node scripts/create-superadmin.mjs correo@ejemplo.com "Nombre Apellido"
```

Imprime una contraseña temporal una sola vez. Revisa a qué base apunta antes de correrlo.

### Base existente creada con `db push`

La base de producción original se creó con `prisma db push`, antes de `prisma/migrations`. **Una sola vez**, antes del primer arranque con migraciones, respáldala y márcala como al día; si no, la app intentará crear tablas que ya existen:

```bash
pg_dump "$DATABASE_URL" > respaldo-antes-de-migrar.sql
docker compose --env-file .env.production run --rm app baseline
docker compose --env-file .env.production up -d
```

Las migraciones siguientes convierten esa base al modelo multi-arrendador: los datos existentes quedan en una arrendadora cuyo slug sale de su nombre de marca.

### Importar ocupación de una arrendadora

Los archivos de ocupación traen datos personales: viven en `docs/clientes/<cliente>/privado/` (ignorado por Git) y se suben al servidor a mano.

```bash
# Desde tu computadora
scp docs/clientes/carcar/privado/chichen-ocupacion.json usuario@servidor:/tmp/

# En el servidor: simular, revisar el reporte y después aplicar
docker compose --env-file .env.production run --rm \
  -v /tmp/chichen-ocupacion.json:/data/ocupacion.json:ro \
  app import-occupancy /data/ocupacion.json --org carcar
docker compose --env-file .env.production run --rm \
  -v /tmp/chichen-ocupacion.json:/data/ocupacion.json:ro \
  app import-occupancy /data/ocupacion.json --org carcar --apply

rm /tmp/chichen-ocupacion.json
```

- Contratos vencidos quedan terminados ("Vencimiento"); para volver a rentarle a ese inquilino se usa **Asignar unidad** en su ficha.
- Cada inquilino nuevo ocupa un usuario contratado. Si no caben, no se importa nada y el reporte dice cuánto ampliar el cupo.
- Correrlo dos veces no duplica inquilinos, contratos ni servicios.
- El importador usa SQL directo y no tiene pruebas (#13): revisa siempre la simulación antes de `--apply`.

## Demo en Render

Se despliega desde `develop` con [`render.yaml`](../render.yaml): la misma imagen más un PostgreSQL gratuito.

1. En Render: **New > Blueprint**, el repositorio y la rama `develop`. Crea la base `apprentas-demo-db` y el servicio `apprentas-demo`.
2. Llena `NEXT_PUBLIC_APP_URL` y `APP_URL` con la URL del servicio. Si aún no se conoce, despliega y vuelve a desplegar después de definirlas.
3. El primer arranque aplica las migraciones. Para cargar los datos de demostración, copia la **External Database URL** y corre el seed desde tu equipo. **El seed borra todo lo que haya en esa base**: revisa que la URL sea la de la demo. Sobre una base vacía corre directo; si ya tiene datos se niega, salvo que `SEED_ALLOW_WIPE` traiga exactamente el nombre de esa base (en la demo, `apprentas`).

   ```powershell
   $env:DIRECT_URL = "<External Database URL>?sslmode=require"; $env:SEED_ALLOW_WIPE = "apprentas"; npm run db:seed; Remove-Item Env:DIRECT_URL, Env:SEED_ALLOW_WIPE
   ```

   El host de la External URL termina en `.ohio-postgres.render.com`; la Internal (`@dpg-…-a/apprentas`) solo funciona dentro de Render. Al terminar, el seed imprime la lista de cuentas; si no la ves, no cargó nada.

Limitaciones del plan gratuito:

- **La base caduca a los 30 días:** bórrala, crea otra desde el blueprint (**Manual Sync**) y repite el seed.
- **El servicio se duerme** tras unos 15 minutos sin visitas; la primera petición tarda cerca de un minuto.
- **Sin correo:** Render no permite SMTP en servicios gratuitos; las altas dan contraseña temporal.

## Migraciones

- `npm run db:migrate` crea una migración tras editar `schema.prisma` (desarrollo). `npm run db:deploy` aplica las pendientes.
- Aditivas por defecto; una que borre, renombre o transforme datos necesita aprobación de Jorge, plan de datos y respaldo previo. Una sola PR con migración abierta a la vez. Nunca se edita una migración integrada (reglas completas en [`AGENTS.md`](../AGENTS.md)).
- CI las aplica desde cero en cada PR.

## Respaldo y restauración

**Estado: sin política documentada.** Jorge indicó (2026-11-30) que los respaldos "se guardan en el PostgreSQL en oracledb"; falta confirmar si es una copia fuera del VPS, con qué frecuencia y si se ha probado restaurarla. Objetivo y criterios en #10. Hasta entonces, antes de cualquier despliegue con migración:

```bash
docker compose --env-file .env.production exec db pg_dump -U <usuario> <base> > respaldo-$(date +%F).sql
```

Guarda el archivo fuera del VPS.

## Registro de despliegues

Una fila por despliegue, la más reciente arriba. La escribe el hilo de publicación (o Jorge, si despliega a mano).

| Fecha | Entorno | Versión / commit | Quién | Notas |
|---|---|---|---|---|
| — | Producción | Desconocida | — | Pendiente de verificar en el VPS (#11) |
| — | Demo | `develop` (despliegue automático) | Render | — |
