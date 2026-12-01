# Arquitectura

HStay es un monolito Next.js (App Router) con PostgreSQL vía Prisma 7, multi-arrendador, con 8 roles. La arquitectura es adecuada para el producto y no se planea reestructurarla; los cambios de fondo previstos están al final, con su issue.

> Mantiene este documento el hilo que cambie una de estas reglas, en la misma PR. Las versiones exactas de dependencias están en `package.json`; aquí solo las que condicionan cómo se escribe el código.

## Pila

| Pieza | Uso |
|---|---|
| Next.js 16 (App Router, React Server Components, Server Actions) | Páginas y escrituras. Lee `node_modules/next/dist/docs/` antes de tocar código: esta versión cambia APIs y convenciones |
| Prisma 7 con `@prisma/adapter-pg` | Acceso a datos. URLs en `prisma7.config.ts`, no en el esquema |
| PostgreSQL | Base única; candados de transacción para concurrencia |
| Zod | Validación de toda entrada de Server Actions |
| `jose` | Sesión con JWT propio ([decisión 001](decisiones/001-sesion-propia-jwt.md)) |
| Tailwind 4 + shadcn (Base UI) | Interfaz, según [`DESIGN.md`](../DESIGN.md) |
| Vitest | Pruebas unitarias (sin base) e integración (contra PostgreSQL real) |

## Capas

```
src/app/            páginas por grupo de rutas y rol (ver docs/dominio.md)
src/lib/queries/    lecturas, una por módulo
src/server/actions/ escrituras (Server Actions), validan con Zod
src/server/         núcleo de servidor compartido: auth, pagos, superadministrador, cupo
src/lib/*.ts        reglas puras (pagos, tarifas, estado de cuenta, "Hoy", moneda), probadas sin base
src/lib/db/         cliente con alcance, guardas, barrido
src/proxy.ts        control de acceso por rol en cada petición
prisma/             esquema, migraciones y seed de demostración
scripts/            crear superadministrador e importar ocupación (JS plano con pg)
```

- Las páginas leen con `src/lib/queries/*`; nunca escriben.
- Toda escritura es una Server Action en `src/server/actions/*` que pide sesión (`requireOrgUserAction`, `requireUserAction` o `requireSuperadminAction`), valida con Zod y devuelve un resultado tipado (`src/lib/action-result.ts`).
- Una regla de negocio que se pueda escribir sin base de datos vive en `src/lib/*.ts` y tiene prueba unitaria.

## Aislamiento entre arrendadoras

Es el punto más fuerte del proyecto y no se debilita.

- Cada tabla con datos de una arrendadora lleva `organizationId`.
- Páginas y acciones nunca usan el cliente de Prisma directo: piden la sesión con `requireOrgUser` / `requireOrgUserAction`, que devuelven `db`, un cliente limitado a la arrendadora de la sesión ([`src/lib/db/scoped.ts`](../src/lib/db/scoped.ts)). Ese cliente impone el filtro en cada lectura, actualización y borrado, y estampa la arrendadora en cada alta: un id de otra arrendadora "no existe".
- Las reglas del alcance están en [`src/lib/db/scope.ts`](../src/lib/db/scope.ts): cada modelo es de arrendadora (`TENANT_MODELS`), de plataforma (`PLATFORM_MODELS`) u `Organization`.
- Lo que el cliente no cubre son las llaves foráneas que llegan del navegador en un alta (por ejemplo, el `unitId` de un contrato nuevo): las acciones las verifican antes con [`src/lib/db/guards.ts`](../src/lib/db/guards.ts).
- La coherencia hijo-padre de arrendadora la impone la aplicación, no la base (ver mejoras opcionales, #19).

Candados que impiden saltarse esto sin darse cuenta:

| Candado | Qué impide |
|---|---|
| ESLint (`eslint.config.mjs`) | Importar `@/lib/prisma` fuera de los módulos de plataforma |
| [`src/test/architecture.test.ts`](../src/test/architecture.test.ts) | Un modelo sin clasificar o una Server Action que no exige sesión |
| [`src/test/actions-isolation.int.test.ts`](../src/test/actions-isolation.int.test.ts) | Que una acción toque datos de otra arrendadora con ids ajenos. Hoy lista acciones a mano y no cubre todos los módulos (#12) |

SQL directo (`$executeRaw`, `scripts/import-occupancy.mjs`) queda fuera de estos candados: úsalo solo para candados o en scripts revisados.

## Sesión y autorización

- JWT HS256 firmado con `AUTH_SECRET` en cookie `httpOnly`, `sameSite=lax`, 7 días. `secure` lo decide `X-Forwarded-Proto` o `COOKIE_SECURE`.
- [`src/proxy.ts`](../src/proxy.ts) decide qué rutas abre cada rol con [`src/lib/permissions.ts`](../src/lib/permissions.ts). La interfaz lee las mismas reglas para ocultar acciones.
- `requireUser*` revalida en la base en cada petición: cuenta activa, sesión única por usuario, arrendadora no suspendida, contraseña temporal pendiente y modo soporte vigente.
- Contraseñas con bcrypt; tokens de enlace (invitación, recuperación) guardados como SHA-256; "olvidé mi contraseña" responde igual exista o no la cuenta, con hash señuelo contra enumeración por tiempo.
- Límite de intentos: 5 por correo o 30 por IP en 15 minutos (`src/server/auth/throttle.ts`). Riesgos conocidos en #14.
- **Dueños técnicos:** la sección Equipo (`/superadmin/equipo`) y sus acciones (`src/server/superadmin/team-actions.ts`) exigen superadministrador cuyo correo, leído de la base, esté en `PLATFORM_OWNER_EMAILS`. La lista vive fuera de la base a propósito: ni un acceso a la base ni una cuenta de superadministrador robada pueden darse el permiso. Lo que da o quita acceso pide otra vez la contraseña, y los fallos cuentan para el bloqueo de acceso de quien actúa. Nadie actúa sobre sí mismo ni sobre otro dueño técnico. Todo queda en `AuditLog` con `organizationId` nulo (bitácora de plataforma), escrito en la misma transacción que el cambio, incluidos los fallos de contraseña. Desactivar, cerrar sesión o dar acceso nuevo cierran su modo soporte abierto.
- **Enlaces de acceso:** `deliverAccess` anula todos los enlaces sin usar de la cuenta (invitación y restablecimiento) antes de entregar uno nuevo; desactivar a un superadministrador también los anula.
- **Modo soporte (suplantación):** un claim en el JWT del superadministrador, revalidado contra `SupportSession` en cada petición. Actúa como la persona que eligió (cualquier rol de la arrendadora) con el nivel que eligió: *Solo ver* (cualquier superadministrador; `requireUserAction` rechaza toda Server Action) o *Ver y editar* (solo dueños técnicos). Máximo 4 horas, una arrendadora a la vez. La sesión efectiva separa identidad y autoría: `sub` es la persona (para filtros como "mis tareas"), `actorId` es quien actúa de verdad y es lo que se escribe en la bitácora y en "registrado por", "revisado por", etc. **Toda acción nueva firma con `session.actorId`** (bitácora y campos del equipo: `recordedById`, `reviewedById`, `doneById`, `createdById`, `reportedById` de un reporte del equipo; lo vigila `architecture.test.ts`). La excepción son los campos que nombran a la *parte* del dominio y no al autor: `submittedById` del comprobante y `reportedById` del reporte del inquilino usan `session.sub`, para que sigan siendo del inquilino; la bitácora dice quién lo hizo. Detalle en la [decisión 010](decisiones/010-suplantacion-en-modo-soporte.md).

## Concurrencia

Toda escritura que valida y luego escribe sobre un recurso compartido toma un candado `pg_advisory_xact_lock` **dentro de la transacción** y valida después de tomarlo:

| Llave del candado | Dónde | Protege |
|---|---|---|
| `hashtext(unitId)` | `lease-rules.ts`, `bookings.ts` | Contratos y reservas empalmados en la misma unidad |
| `hashtext('charge:' + chargeId)` | `src/server/payments-core.ts` | Pagos y aprobación de comprobantes que rebasan el cargo |
| `hashtext('payout:' + buildingId)` | `owners.ts` | Entregas al propietario que rebasan lo pendiente |

Cada candado tiene una prueba de integración que falla sin él. Una escritura concurrente nueva sigue el mismo patrón (definición de terminado en `AGENTS.md`).

## Dinero y moneda

- Montos en `Decimal(12,2)` en la base; la aritmética se hace en centavos.
- Cada propiedad tiene su moneda (`Building.currency`, `MXN` por defecto, o `USD`). Todo lo que cuelga de ella usa esa moneda; no hay tipo de cambio ni conversión ([decisión 005](decisiones/005-moneda-sin-conversion.md)).
- Un total que junta propiedades nunca suma monedas distintas: muestra una cifra por moneda (`MoneyByCurrency` en `src/lib/currency.ts`, `<Amounts>` en la interfaz).
- La moneda de una propiedad no cambia una vez que tiene movimientos.
- En pantalla, todo monto usa `<Amount>` ([`DESIGN.md`](../DESIGN.md) §5).

## Fechas y zona horaria

- Cada arrendadora tiene su zona en `Organization.timeZone` (IANA, predeterminada `America/Mexico_City`) y cada propiedad puede tener la suya en `Building.timeZone` (`NULL` = la de la arrendadora). Se eligen en Personalización y al editar la propiedad, de una lista corta ([`src/lib/time-zones.ts`](../src/lib/time-zones.ts)).
- `orgClock(db)` ([`src/lib/db/org-clock.ts`](../src/lib/db/org-clock.ts)) arma el reloj de la petición (`makeOrgClock` en `src/lib/clock.ts`): `clock.now` es la hora de pared de la arrendadora y `clock.nowFor(buildingId)` la de una propiedad. `zonedNow` devuelve esa hora como campos locales de un `Date`, que se pasa a `startOfToday(now)`, `periodKey(now)`, etc.
- **Lo que pasa en una propiedad usa su zona:** vencimientos de cargos y contratos (barrido), pendientes de "Hoy", días que le quedan a un contrato, fecha futura de un comprobante o de una entrega, "Terminar hoy", estado de cuenta del propietario. Para filtrar en la base con el "hoy" de cada propiedad se usa `perBuilding(clock, alcance, condición)`, que con una sola zona no agrega nada.
- **Lo que es de toda la arrendadora usa su zona:** el mes que se muestra por omisión en Cobros, Servicios, Reportes, Calendario y Captura, y la fecha del encabezado de "Hoy".
- Ese `Date` no es un instante real: nunca se guarda. Las marcas de tiempo (`createdAt`, `paidAt`, `endedAt`…) siguen siendo `new Date()`.
- El proceso sigue en UTC a propósito: las fechas de calendario se guardan a mediodía o medianoche local del servidor (`parseDateInput`), y cambiar `TZ` haría que las guardadas a medianoche se mostraran un día antes. Por eso no se aplicó el paliativo `TZ=America/Mexico_City` ([decisión 009](decisiones/009-zona-horaria-por-arrendadora.md)).
- En código de servidor no uses `startOfToday()` ni `periodKey(new Date())` sin `now`: pide `await buildingNow(db, buildingId)` para algo de una propiedad, u `orgClock(db)` / `orgNow(db)` para algo de toda la arrendadora.
- Las horas que ve el usuario se pintan en la zona del navegador con `LocalTime`.

## Procesos periódicos

No hay cron. Un barrido perezoso ([`src/lib/db/sweep.ts`](../src/lib/db/sweep.ts)) termina contratos vencidos y marca cargos vencidos al abrir el panel o el portal, como máximo una vez por hora por arrendadora (`Organization.lastSweepAt`). Ver [decisión 003](decisiones/003-barrido-perezoso.md). Generar cargos o mandar recordatorios a hora fija exigiría un proceso programado (#4).

## Archivos

Logos, comprobantes y fotos se guardan como data URL en columnas `text` (hasta ~1 MB; los comprobantes se reescalan en el navegador con `src/lib/images.ts`). Las fotos de comprobantes y entregas se sirven por rutas con permiso en lugar de viajar en la página. Es temporal: se moverán a almacenamiento S3 compatible ([decisión 004](decisiones/004-imagenes-en-base-temporal.md), #9). Mientras tanto, no selecciones columnas de imagen en consultas de listas.

## Identidad del producto y marca

- El producto (`APP` en `src/lib/app.ts`) se configura con `NEXT_PUBLIC_APP_*`, que se incrustan al compilar: cambiarlas exige volver a compilar la imagen.
- La marca de cada arrendadora vive en `Organization` y se inyecta como variables CSS en el render de servidor (`src/lib/brand.ts`). Ningún componente conoce el color de marca. Detalle en [`DESIGN.md`](../DESIGN.md) §2.

## Despliegue

Imagen Docker multietapa con salida `standalone`, migraciones al arrancar (`prisma migrate deploy`) y PostgreSQL en el mismo Compose. Encabezados de seguridad en `next.config.ts` (CSP sin nonces con `'unsafe-inline'`, `X-Frame-Options`, `nosniff`). Procedimientos en [`operacion.md`](operacion.md).

## Cambios previstos

| Cambio | Issue |
|---|---|
| Zona horaria por arrendadora | [decisión 009](decisiones/009-zona-horaria-por-arrendadora.md) |
| Archivos fuera de la base | #9 |
| Prueba de aislamiento exhaustiva | #12 |
| `Cascade` → `Restrict` en historial financiero | #15 |
| Paginación | #16 |
| Pruebas de extremo a extremo | #17 |
| Aislamiento en la base (FK compuestas o RLS), exclusión de reservas, CSP con nonces | #19 |
