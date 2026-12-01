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
| `PLATFORM_OWNER_EMAILS` | Correos (separados por comas) de los dueños técnicos: los únicos superadministradores que ven **Equipo** (`/superadmin/equipo`) y dan de alta o desactivan a otros. Vacía: nadie, y las altas siguen por el script. Cambiarla exige reiniciar la app |
| `SUPPORT_EMAIL` | A quién escribir desde `/premium` |
| `COOKIE_SECURE` | Vacío: lo decide `X-Forwarded-Proto`; `true` lo fuerza; `false` lo apaga |
| `DEMO_MODE` | `true` muestra las cuentas de prueba en el acceso. Nunca en producción |
| `DEMO_AUTO_SEED` | Solo la demo de Render (`render.yaml`): con `true` y `DEMO_MODE=true`, la imagen siembra la demo al arrancar si la base está vacía. Nunca en el VPS |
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

Imprime una contraseña temporal una sola vez. Revisa a qué base apunta antes de correrlo. El alta queda en la bitácora de plataforma como hecha por el script.

Después, pon tu correo en `PLATFORM_OWNER_EMAILS` de `.env.production` y reinicia la app (`docker compose --env-file .env.production up -d`). Desde ahí das de alta, desactivas o das acceso nuevo a los demás superadministradores en **Equipo**, con tu contraseña como confirmación; el script queda para emergencias. Los dueños técnicos no se pueden desactivar desde el panel: primero se quitan de la variable.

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
3. El primer arranque aplica las migraciones y, como el blueprint define `DEMO_MODE=true` y `DEMO_AUTO_SEED=true`, **siembra la demo sola si la base está vacía** (`seed-demo.mjs --if-empty`, en `docker-entrypoint.sh`). En los logs del despliegue aparece la lista de cuentas; con la base con datos dice "La base ya tiene datos: no se siembra la demo" y no toca nada. El blueprint también define `PLATFORM_OWNER_EMAILS=super@demo.mx`, para que el superadministrador de la demo vea **Equipo** (no definas `SEED_SUPERADMIN_EMAIL` en Render, o no coincidirán).

   Si un arranque se corta a media siembra (reinicio, falta de memoria), la base queda con datos a medias y los siguientes arranques ya no siembran. Se recupera corriendo el seed a mano con `SEED_ALLOW_WIPE`, como abajo.

   Para **volver a dejar la demo como nueva** (borrar lo que se haya capturado), corre el seed desde tu equipo con la **External Database URL**. **Borra todo lo que haya en esa base**: revisa que la URL sea la de la demo.

   ```powershell
   $env:DIRECT_URL = "<External Database URL>?sslmode=require"; $env:SEED_ALLOW_WIPE = "apprentas"; $env:SEED_SUPERADMIN_EMAIL = "super@demo.mx"; npm run db:seed; Remove-Item Env:DIRECT_URL, Env:SEED_ALLOW_WIPE, Env:SEED_SUPERADMIN_EMAIL
   ```

   El host de la External URL termina en `.ohio-postgres.render.com`; la Internal (`@dpg-…-a/apprentas`) solo funciona dentro de Render. Al terminar, el seed imprime la lista de cuentas; si no la ves, no cargó nada.

Limitaciones del plan gratuito:

- **La base caduca a los 30 días:** bórrala y crea otra desde el blueprint (**Manual Sync**). Al arrancar con la base nueva, la demo se siembra sola.
- **El servicio se duerme** tras unos 15 minutos sin visitas; la primera petición tarda cerca de un minuto.
- **Sin correo:** Render no permite SMTP en servicios gratuitos; las altas dan contraseña temporal.

## Migraciones

- `npm run db:migrate` crea una migración tras editar `schema.prisma` (desarrollo). `npm run db:deploy` aplica las pendientes.
- Aditivas por defecto; una que borre, renombre o transforme datos necesita aprobación de Jorge, plan de datos y respaldo previo. Una sola PR con migración abierta a la vez. Nunca se edita una migración integrada (reglas completas en [`AGENTS.md`](../AGENTS.md)).
- CI las aplica desde cero en cada PR.

## Respaldo y restauración

Respaldo diario de la base de producción, cifrado, en Google Drive (#10). Lo hacen los scripts de [`scripts/respaldo/`](../scripts/respaldo/), que corren en el VPS fuera de los contenedores:

| Archivo | Qué hace |
|---|---|
| `respaldo-db.sh` | `pg_dump` (formato custom, comprimido), lo valida con `pg_restore --list`, lo guarda en el VPS y lo sube a Drive. Aplica la retención solo si todo lo anterior salió bien y avisa al monitor |
| `restaurar-db.sh` | Prueba de restauración: baja un respaldo, lo restaura en un PostgreSQL desechable, cuenta filas y arranca la app contra la copia. No toca producción |
| `respaldo.env.example` | Plantilla de `/etc/hstay/respaldo.env` |

**Qué se guarda y cuánto tiempo**

| Dónde | Qué | Cuánto |
|---|---|---|
| VPS, `/var/backups/hstay/` | Un archivo por día | 7 días (`DIAS_LOCAL`) |
| Drive, `diario/` | Un archivo por día | 35 días (`DIAS_DIARIO`) |
| Drive, `mensual/` | El primer respaldo de cada mes | 400 días (`DIAS_MENSUAL`) |

Los archivos se llaman `hstay-AAAA-MM-DDTHHMMZ.dump` (hora UTC). En Drive van cifrados con un remoto `crypt` de rclone: Google solo ve nombres y contenido ilegibles, porque la base trae datos personales de inquilinos y huéspedes. Las imágenes viven hoy dentro de la base (decisión 004), así que van en el mismo respaldo.

**Lo que no está en el respaldo** y se guarda aparte, en el gestor de contraseñas de Jorge: `.env.production` (contraseña de la base, `AUTH_SECRET`, SMTP) y las **dos contraseñas del remoto cifrado**. Sin estas últimas, los respaldos de Drive no se pueden abrir: no hay forma de recuperarlas.

### Instalación en el VPS (una sola vez)

Se hace en el VPS con `sudo`; nada de esto entra a Git.

1. **rclone** ([instalación](https://rclone.org/install/)): `sudo -v ; curl https://rclone.org/install.sh | sudo bash`. Comprueba con `rclone version`.
2. **Remoto de Google Drive.** El VPS no tiene navegador: rclone da un comando para autorizar desde tu computadora. Instala rclone también ahí y en el VPS corre `sudo rclone config`:
   - `n` (nuevo), nombre `gdrive`, tipo `drive`.
   - `client_id` y `client_secret` vacíos (los de rclone bastan para un archivo al día; uno propio en modo de prueba de Google caduca a los 7 días).
   - `scope`: **`drive.file`** (rclone solo ve las carpetas que él mismo crea, no el resto de tu Drive).
   - `service_account_file` vacío, configuración avanzada `n`, **auto config `n`**: copia el comando `rclone authorize "drive" "…"` que muestra, córrelo en tu computadora, entra con tu cuenta de Google y pega en el VPS el token que te devuelve. Shared Drive `n`.
3. **Remoto cifrado** encima del anterior, en el mismo `sudo rclone config`:
   - `n`, nombre `hstay-cifrado`, tipo `crypt`, remote `gdrive:HStay-respaldos`.
   - `filename_encryption` `standard`, `directory_name_encryption` `true`.
   - Contraseña y *salt* (password2): `g` para generarlas, 256 bits. **Cópialas al gestor de contraseñas antes de seguir.**
   - Comprueba: `sudo rclone mkdir hstay-cifrado:` y `sudo rclone lsd gdrive:` (debe aparecer `HStay-respaldos`).
4. **Scripts**, desde la carpeta del repositorio en el VPS (la que tiene `docker-compose.yml`), una vez que el cambio esté en la rama desplegada:
   ```bash
   sudo install -d /usr/local/lib/hstay-respaldo /etc/hstay
   sudo install -m 755 scripts/respaldo/*.sh /usr/local/lib/hstay-respaldo/
   sudo install -m 600 scripts/respaldo/respaldo.env.example /etc/hstay/respaldo.env
   sudo nano /etc/hstay/respaldo.env      # COMPOSE_DIR = esa misma carpeta
   ```
   Si la base no es la del Compose (por ejemplo, un PostgreSQL administrado en Oracle Cloud), comenta `COMPOSE_DIR` y define `DATABASE_URL_RESPALDO`.
5. **Aviso si falla** (recomendado): crea un *check* gratuito en [healthchecks.io](https://healthchecks.io) con periodo de 1 día y gracia de 2 horas, con aviso a tu correo, y pon su URL en `AVISO_URL`. Si un día el respaldo falla o no corre, te llega un correo.
6. **Primer respaldo y prueba de restauración**, a mano:
   ```bash
   sudo /usr/local/lib/hstay-respaldo/respaldo-db.sh
   sudo /usr/local/lib/hstay-respaldo/restaurar-db.sh
   ```
   El segundo baja de Drive el respaldo que acabas de subir y debe terminar con `PRUEBA DE RESTAURACIÓN CORRECTA` y el número de arrendadoras, usuarios y propiedades que esperas.
7. **Programarlo** en `/etc/cron.d/hstay-respaldo`:
   ```cron
   SHELL=/bin/bash
   PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
   # 09:00 UTC = 03:00 en Ciudad de México. Revisa la zona del VPS con timedatectl.
   0 9 * * * root /usr/local/lib/hstay-respaldo/respaldo-db.sh >>/var/log/hstay-respaldo.log 2>&1
   ```

### Probar la restauración (una vez al mes)

```bash
sudo /usr/local/lib/hstay-respaldo/restaurar-db.sh                       # último de Drive
sudo /usr/local/lib/hstay-respaldo/restaurar-db.sh --remoto mensual/hstay-2026-12-01T0900Z.dump
sudo /usr/local/lib/hstay-respaldo/restaurar-db.sh --mantener            # deja la copia arriba para entrar
```

Crea una red, un PostgreSQL y un contenedor de la app con nombres `hstay-prueba-*`, sin puertos públicos (la app queda en `127.0.0.1:3999`), sin migraciones y sin SMTP, y los borra al terminar. Con `--mantener`, entra desde tu equipo con `ssh -L 3999:127.0.0.1:3999 <vps>` y abre `http://localhost:3999` con tu usuario de siempre. Anota cada prueba en el [registro](#registro-de-despliegues).

### Restaurar sobre producción

Solo con aprobación de Jorge y cuando la base de producción se perdió o se dañó. Reemplaza **todo** lo que hay en la base.

```bash
cd /carpeta/del/compose
E="--env-file .env.production"
sudo /usr/local/lib/hstay-respaldo/respaldo-db.sh            # si la base todavía responde: guarda el estado actual
sudo rclone lsf hstay-cifrado:diario                         # elige el respaldo
sudo rclone copyto hstay-cifrado:diario/hstay-….dump /tmp/restaurar.dump
docker compose $E stop app
docker compose $E exec -T db sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose $E exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl --exit-on-error' </tmp/restaurar.dump
docker compose $E start app                                   # aplica las migraciones que falten
sudo rm /tmp/restaurar.dump
```

**VPS nuevo:** instala Docker, clona el repositorio en la versión que corría, recupera `.env.production` del gestor de contraseñas, levanta solo la base (`docker compose $E up -d db`), configura rclone con las mismas contraseñas del remoto cifrado (paso 3) y sigue desde `rclone copyto`. Después `docker compose $E up -d --build`.

## Registro de despliegues

Una fila por despliegue, la más reciente arriba. La escribe el hilo de publicación (o Jorge, si despliega a mano).

| Fecha | Entorno | Versión / commit | Quién | Notas |
|---|---|---|---|---|
| — | Producción | Desconocida | — | Pendiente de verificar en el VPS (#11) |
| — | Demo | `develop` (despliegue automático) | Render | — |
