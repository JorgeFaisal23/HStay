# HStay

> El producto se llama **HStay**. En el código se usa `APP.name` (variable
> `NEXT_PUBLIC_APP_NAME`, por defecto `HStay`). **CARCAR es un cliente** (una
> arrendadora), no el producto. Los nombres internos de base de datos y
> servicios (`apprentas`, `apprentas-demo`) se conservan para no romper los
> entornos que ya existen. El nombre visible se incrusta al compilar: tras
> cambiar `NEXT_PUBLIC_APP_NAME` hay que volver a compilar la imagen.

Plataforma de gestión de rentas: edificios con múltiples
unidades, control de servicios, cobros de renta, calendario unificado con
reservas de corta estancia y portal para inquilinos.

## Dos identidades

No hay que confundirlas:

| | Qué es | Dónde vive | Quién la cambia |
|---|---|---|---|
| **Producto** (`APP.name`) | El software | `src/lib/app.ts` | Variables `NEXT_PUBLIC_APP_*` al compilar; nadie desde la app |
| **Marca del arrendador** | Nombre, logo, color y tipografía de quien renta | Tabla `Organization` | El dueño, en `/configuracion/marca` |

La marca del arrendador viste la interfaz completa (panel, portal y acceso);
el producto aparece solo en los márgenes: pie del menú lateral, pie del portal,
pantalla de acceso, página de planes, favicon y metadatos. El distintivo del
producto usa su propio color (`APP.color`) para que no cambie con el color de
marca que elija cada cliente.

## Cuentas de demostración

Contraseña para todas: **`demo1234`**. Con `DEMO_MODE=true` la pantalla de
acceso muestra botones que llenan el formulario con cada perfil. En producción
`DEMO_MODE` va apagado y esas cuentas no deben existir.

El seed crea dos arrendadoras para que se vea el aislamiento entre ellas, más
la cuenta de la plataforma:

| Correo | Arrendadora | Rol | Qué puede hacer |
|---|---|---|---|
| `super@demo.mx` | — | Superadministrador | Administra las arrendadoras; ve sus datos solo en modo soporte |
| `dueno@demo.mx` | Rentas del Valle (`demo`, Premium) | Arrendador | Todo, incluida la marca y el equipo |
| `admin@demo.mx` | Rentas del Valle | Administrativo | Propiedades, servicios, cobros e inquilinos |
| `consulta@demo.mx` | Rentas del Valle | Consulta | **Solo lectura**: resumen y calendario |
| `operacion@demo.mx` | Rentas del Valle | Operación | Solo **sus tareas** de limpieza y reparación (`/operacion`), pensado para celular |
| `propietario@demo.mx` | Rentas del Valle | Propietario | Solo el **estado de cuenta** de Casa Juárez (`/propietario`): pendiente de entregarle, meses y entregas |
| `captura@demo.mx` | Rentas del Valle | Captura | Solo las **reservas** de Casa Juárez (`/captura`) |
| `inquilino@demo.mx` | Rentas del Valle | Inquilino | Portal con su contrato, pagos y servicios |
| `dueno2@demo.mx` | Casa Norte (`demo2`, gratuito) | Arrendador | Lo mismo, sobre sus propios datos |
| `inquilino2@demo.mx` | Casa Norte | Inquilino | Portal |

## Documentación

| Documento | Qué contiene |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Reglas de trabajo para personas y agentes: flujo de PR, definición de terminado, archivos calientes, versionado |
| [`DESIGN.md`](DESIGN.md) | Sistema visual (fuente de verdad del frontend) |
| [`docs/arquitectura.md`](docs/arquitectura.md) | Capas, aislamiento entre arrendadoras, sesión, candados, dinero, fechas y archivos |
| [`docs/dominio.md`](docs/dominio.md) | Glosario, roles y rutas, reglas de negocio vigentes (cuentas, contratos, cobros, reservas, propietarios) |
| [`docs/operacion.md`](docs/operacion.md) | Variables de entorno, despliegue en el VPS y en Render, importador, respaldos, registro de despliegues |
| [`docs/decisiones/`](docs/decisiones/) | Decisiones de arquitectura y de proceso |
| [`docs/specs/`](docs/specs/) | Fichas de cambio |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial por versión |
| [GitHub Issues](https://github.com/JorgeFaisal23/HStay/issues) | Backlog |

## Accesos

| URL | Quién | Marca |
|---|---|---|
| `/a/{slug}/login` | Usuarios de esa arrendadora (dueño, equipo, inquilinos, propietarios) | La de la arrendadora |
| `/login` | Cualquier usuario y el superadministrador | La del producto |
| `/superadmin` | Solo el superadministrador | La del producto |

No hay registro público: el superadministrador crea cada arrendadora con su dueño. Roles, rutas y reglas de negocio en [`docs/dominio.md`](docs/dominio.md); el primer superadministrador de producción se crea como dice [`docs/operacion.md`](docs/operacion.md#primer-superadministrador).

## Puesta en marcha

```bash
npm install
npm run db:deploy   # aplica las migraciones de prisma/migrations
npm run db:seed     # carga los datos de demostración (en una base con datos pide SEED_ALLOW_WIPE=<nombre de la base>)
npm run dev         # http://localhost:3000
```

`.env.local` gana sobre `.env` (en Next, en Prisma y en el seed). Úsalo para
apuntar a tu base local de desarrollo y nunca a producción.

### Base local de desarrollo

Basta un PostgreSQL local. Con los binarios de PostgreSQL instalados se puede
levantar un clúster propio, sin tocar el servicio del sistema:

```bash
initdb -D ~/pgdata/apprentas-dev -U postgres -A trust -E UTF8 --locale=C
pg_ctl -D ~/pgdata/apprentas-dev -o "-p 5433 -c listen_addresses=localhost" -l ~/pgdata/apprentas-dev.log start
createdb -h localhost -p 5433 -U postgres apprentas_dev
createdb -h localhost -p 5433 -U postgres apprentas_test
createdb -h localhost -p 5433 -U postgres apprentas_shadow
```

y en `.env.local` las URLs de `.env.example` (sección "Solo desarrollo").
`-A trust` deja entrar sin contraseña: solo para un clúster que escucha en
`localhost`.

Variables de entorno principales (lista completa en [`docs/operacion.md`](docs/operacion.md#variables-de-entorno)):

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión que usa la app en ejecución |
| `DIRECT_URL` | Conexión que Prisma usa para migrar (igual a `DATABASE_URL` salvo que haya un pooler) |
| `AUTH_SECRET` | Clave con la que se firman las sesiones |
| `NEXT_PUBLIC_APP_NAME` | Nombre del producto (por defecto `HStay`). También `NEXT_PUBLIC_APP_TAGLINE`, `NEXT_PUBLIC_APP_COLOR` y `NEXT_PUBLIC_APP_URL`. Se incrustan al compilar |
| `COOKIE_SECURE` | Cookie de sesión `secure`. Vacío: la decide `X-Forwarded-Proto` del proxy; `true` la fuerza; `false` la apaga |
| `DEMO_MODE` | `true` muestra las cuentas de prueba en el acceso. Nunca en producción |
| `DEMO_AUTO_SEED` | Solo la demo de Render: siembra la demo al arrancar si la base está vacía (ver [`docs/operacion.md`](docs/operacion.md#demo-en-render)) |
| `SHADOW_DATABASE_URL` | Solo desarrollo: base auxiliar de `migrate dev` |
| `TEST_DATABASE_URL` | Solo desarrollo: base de las pruebas de integración |

Otros comandos:

```bash
npm run db:migrate  # crea una migración nueva tras editar schema.prisma
npm run db:reset    # borra todo, reaplica migraciones y vuelve a sembrar
npm test            # pruebas unitarias (sin base de datos)
npm run test:int    # pruebas de integración (TEST_DATABASE_URL)
npm run db:studio   # explorador de la base de datos
npm run build       # build de producción
```

Las pruebas de integración no borran la base: aplican las migraciones con
`migrate deploy`, crean arrendadoras con identificadores únicos y eliminan solo
lo que crearon.

## Cómo está organizado

```
prisma/
  schema.prisma          modelo de datos
  migrations/            migraciones (0_init es el baseline)
  seed.ts                datos de demostración (borra la base: nunca contra producción)
scripts/                 crear superadministrador e importar ocupación
src/
  app/
    login/, a/[slug]/    acceso genérico y con marca de la arrendadora
    (dashboard)/         panel del arrendador y su equipo (menú lateral)
    (portal)/portal/     portal del inquilino
    (operacion)/         "Mis tareas" del rol Operación
    (propietario)/       estado de cuenta del propietario
    (captura)/           reservas del rol Captura
    (superadmin)/        panel de la plataforma
  components/
    ui/                  componentes de shadcn/ui (Base UI)
    shared/              piezas propias reutilizables
    layout/              menú lateral, menú de usuario, avisos
  lib/
    auth/                sesión con JWT firmado (jose)
    db/                  cliente con alcance por arrendadora, guardas, barrido
    queries/             lecturas de base de datos, una por módulo
    *.ts                 reglas puras (pagos, tarifas, moneda, "Hoy", permisos…)
  server/
    actions/             Server Actions (escrituras)
    auth/, superadmin/   núcleo de acceso y de la plataforma
  proxy.ts               control de acceso por rol
docs/                    arquitectura, dominio, operación, decisiones y fichas
```

Detalle de capas y reglas técnicas en [`docs/arquitectura.md`](docs/arquitectura.md).

## Alcance de la demo

- **La pantalla de Integraciones está oculta del menú.** La sincronización con
  Airbnb es simulada. Para volver a mostrarla, pon
  `SHOW_AIRBNB_INTEGRATION = true` en [`src/lib/features.ts`](src/lib/features.ts).
  El camino real (iCal) está en [`src/lib/airbnb/README.md`](src/lib/airbnb/README.md).
- **El plan lo cambia la plataforma**, no el arrendador: el seed deja a Rentas
  del Valle en Premium y a Casa Norte en gratuito.
- **Lo que todavía no existe se rotula "Próximamente"** (`ComingSoonBadge`):
  plantillas y firma digital de contratos, y exportar reportes a PDF (la
  exportación a CSV sí existe, en Premium). Ninguna pantalla muestra datos
  inventados.
- **Las imágenes se guardan como data URL** en la base; para producción se
  moverán a almacenamiento de archivos ([decisión 004](docs/decisiones/004-imagenes-en-base-temporal.md)).
- **Todos los datos son ficticios.**

## Despliegue

Producción corre en un VPS con Docker Compose y la demo en Render desde la rama
`develop`. Procedimientos, comandos del contenedor, importador de ocupación,
migraciones y respaldos en [`docs/operacion.md`](docs/operacion.md).
