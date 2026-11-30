<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reglas para cualquier hilo o agente

Este archivo es lo primero que lee cualquier sesión que trabaje en HStay (`CLAUDE.md` lo importa). Si una regla de aquí choca con lo que diga otro documento del repositorio, gana esta y el otro documento se corrige en la misma PR.

## Antes de escribir código

1. Instala dependencias con `npm ci`. Sin `node_modules` no existe la guía de Next que exige el bloque de arriba (`node_modules/next/dist/docs/`), ni el cliente de Prisma, ni las pruebas.
2. Lee la guía de Next que corresponda a lo que vas a tocar.
3. Lee la ficha (`docs/specs/`) o el issue que te asignaron, y los documentos de la tabla siguiente que toquen tu cambio.
4. Nunca uses credenciales de producción ni datos reales de clientes. `docs/clientes/*/privado/`, `Llaves/` y los `.env*` reales nunca entran a Git.

## Dónde está cada documento

| Documento | Qué contiene |
|---|---|
| [`README.md`](README.md) | Qué es HStay, arranque local, cuentas demo y enlaces |
| [`DESIGN.md`](DESIGN.md) | Sistema visual: tokens, tipografía, dinero, componentes, lista de revisión (§15) |
| [`docs/arquitectura.md`](docs/arquitectura.md) | Capas, aislamiento por arrendadora, sesión, candados, dinero, fechas, archivos |
| [`docs/dominio.md`](docs/dominio.md) | Glosario, roles y rutas, reglas de negocio vigentes |
| [`docs/operacion.md`](docs/operacion.md) | Entornos, despliegue (VPS y Render), migraciones, respaldos, importador, registro de despliegues |
| [`docs/decisiones/`](docs/decisiones/) | Una decisión de arquitectura o de proceso por archivo; no se reescriben, se reemplazan |
| [`docs/specs/`](docs/specs/) | Ficha por cambio, con criterios Dado / Cuando / Entonces |
| [`docs/historial/`](docs/historial/) | Documentos cerrados (por ejemplo, el plan de la fase de observaciones) |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial por versión (lo edita solo el hilo de publicación, ver abajo) |
| [GitHub Issues](https://github.com/JorgeFaisal23/HStay/issues) | Backlog: pendientes de negocio (`negocio`), deuda técnica (`deuda-tecnica`), operación (`operacion`); `requiere-decision` marca los que esperan a Jorge |

# Diseño

Todo cambio de interfaz sigue [`DESIGN.md`](DESIGN.md): tokens, tipografía, dinero, componentes y la lista de revisión final. Si falta una regla, se agrega primero en `DESIGN.md` y después se escribe el código.

**Toda decisión de UX o UI usa la skill `impeccable`** (regla de Jorge, 2026-11-30). Vive versionada en [`.claude/skills/impeccable/`](.claude/skills/impeccable/SKILL.md) (versión en su `SKILL.md`; origen en [`docs/decisiones/008-skill-impeccable.md`](docs/decisiones/008-skill-impeccable.md)). Aplica a pantallas nuevas, rediseños, críticas, auditorías y ajustes visuales, por pequeños que sean:

- Cárgala antes de proponer o escribir cualquier cambio de interfaz y sigue su flujo (contexto, playbook del subcomando, `reference/craft-floor.md` antes de editar).
- `DESIGN.md` sigue siendo la fuente de verdad. La skill lo lee como contexto; HStay es una superficie de modo **Operate** (la persona completa una tarea), así que se trabaja como **refinamiento**: conserva la identidad "vidrio sobre aurora", la marca de cada arrendadora y el texto existente. Reemplazar `DESIGN.md` o el mundo visual es un rediseño y necesita aprobación de Jorge.
- Si la skill propone una regla que no está en `DESIGN.md`, la regla se agrega primero en `DESIGN.md` (archivo caliente, ver abajo).
- Si el lanzador de la skill no puede correr (sin red para descargar su binario), sigue sus pasos leyendo `DESIGN.md` y sus referencias directamente, como indica su propio `SKILL.md`.

# Flujo de trabajo

## Ramas e integración

- `main` = lo publicado y etiquetado. `develop` = integración; la demo de Render despliega desde ahí.
- Una rama por hilo, creada desde `develop`. Nada de commits directos a `develop` ni a `main`: todo entra por PR con CI en verde.
- Una PR por cambio completo (esquema, acción, consulta, interfaz, pruebas y documentación juntos), del tamaño que se revisa en una sesión. Si no cabe, se divide la ficha.
- La PR usa la plantilla [`.github/pull_request_template.md`](.github/pull_request_template.md).
- Integra a `develop` el coordinador cuando CI está en verde y la revisión aprobó. `develop` → `main`, los despliegues y cualquier paso irreversible los aprueba Jorge ([`docs/decisiones/007-proceso-por-hilos.md`](docs/decisiones/007-proceso-por-hilos.md)).
- Un cambio que toca autenticación, permisos, aislamiento, dinero, migraciones o despliegue lo revisa un hilo revisor independiente antes de integrarse.

## Definición de terminado (toda PR)

- [ ] Cumple cada criterio de la ficha o del issue, y la PR dice dónde se prueba cada uno.
- [ ] **Acción nueva:** exige sesión con `require*Action`, usa el cliente con alcance, verifica llaves foráneas con `src/lib/db/guards.ts` y tiene prueba de integración por rol y desde otra arrendadora.
- [ ] **Regla de dinero:** prueba unitaria en centavos y por moneda.
- [ ] **Escritura concurrente:** candado dentro de la transacción y una prueba que falla sin él.
- [ ] **Modelo nuevo:** clasificado en `src/lib/db/scope.ts` (lo exige `architecture.test.ts`).
- [ ] **Interfaz:** decisión tomada con la skill `impeccable`, lista de `DESIGN.md` §15 y capturas a 375 px y 1280 px, en claro y oscuro, adjuntas a la PR.
- [ ] **Documentación** tocada en la misma PR (README, `docs/`, `DESIGN.md`) y entrada de CHANGELOG redactada en la descripción de la PR.
- [ ] CI en verde. Mientras trabajas, corre solo las pruebas afectadas; la suite completa corre en CI.
- [ ] Sin dependencias nuevas sin aprobación (justificación en la PR).

## Archivos calientes

Cada uno lo cambia un solo hilo a la vez; el coordinador los reserva en la instrucción de arranque. Si tu cambio necesita uno que no te reservaron, pregunta antes de tocarlo.

- `prisma/schema.prisma` y `prisma/migrations/`
- `prisma/seed.ts` y `src/lib/demo-accounts.ts`
- `src/lib/permissions.ts`, `src/lib/auth/jwt.ts`, `src/lib/db/scope.ts`
- `src/components/layout/app-sidebar.tsx`
- `DESIGN.md`
- `package.json` y `package-lock.json`
- `CHANGELOG.md` (solo el hilo de publicación)
- `.github/workflows/` (solo el hilo de publicación y entorno)

## Migraciones

- Aditivas por defecto. Una migración que borre, renombre o transforme datos necesita aprobación de Jorge, plan de datos y respaldo previo.
- Una sola PR abierta con migración a la vez. Antes de integrarla: rebase sobre `develop` y `prisma migrate deploy` limpio en CI.
- Nunca se edita una migración ya integrada.

## Dependencias y seguridad

- Dependencia nueva: requiere aprobación y justificación en la PR.
- CI corre `npm audit --omit=dev` y falla con avisos críticos en dependencias de producción (la meta es subir el umbral a altos cuando Prisma resuelva los suyos; ver `.github/workflows/ci.yml`).
- Ningún hilo despliega a producción ni toca el VPS sin aprobación de Jorge.

# Versionado y Registro de Cambios (Changelog)

El proyecto utiliza **Versionado Semántico 2.0.0** ([SemVer](https://semver.org/lang/es/)) y mantiene el historial en [`CHANGELOG.md`](CHANGELOG.md) siguiendo la convención de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

**Una sola mano cambia versión, CHANGELOG y tags: el hilo de publicación** (decisión D6, [`docs/decisiones/007-proceso-por-hilos.md`](docs/decisiones/007-proceso-por-hilos.md)). Las demás PR no editan `CHANGELOG.md`, `"version"` de `package.json` / `package-lock.json` ni `APP.version`: redactan su entrada en la sección "Entrada de CHANGELOG" de la descripción de la PR, con la subsección que corresponde, y el hilo de publicación las reúne.

## Nomenclatura de Versiones (`MAJOR.MINOR.PATCH`)

- **`MAJOR` (X.0.0)**: Cambios incompatibles (breaking changes).
  - Modificaciones estructurales o destructivas en la base de datos o arquitectura multi-inquilino que requieran migraciones manuales sin retrocompatibilidad.
  - Modificaciones en contratos de APIs públicas o cambios que rompan la compatibilidad hacia atrás en flujos centrales.
- **`MINOR` (0.X.0 o X.Y.0)**: Nuevas funcionalidades y capacidades completadas que son retrocompatibles.
  - Culminación de hitos o fases del producto (e.g. Módulo de Superadministrador, Gestión global de usuarios, Control de cuotas por arrendadora, etc.).
  - Adición de nuevos endpoints, server actions, tablas o modelos sin alterar los existentes.
  - Cada incremento MINOR debe reflejarse en `"version"` de `package.json` y `package-lock.json`.
- **`PATCH` (X.Y.Z)**: Correcciones de errores y mantenimiento retrocompatible.
  - Solución de bugs o fallas lógicas.
  - Parches y endurecimiento de seguridad.
  - Ajustes de UI/UX siguiendo [`DESIGN.md`](DESIGN.md) o mejoras internas de rendimiento/refactorización sin alterar el comportamiento funcional.

## Convención de Etiquetas Git (Tags)

- Toda versión liberada se etiqueta en Git con el prefijo `v`: `vMAJOR.MINOR.PATCH` (por ejemplo: `v0.7.0`, `v1.0.0`).
- Las versiones 0.1.0 a 0.6.0 están en `CHANGELOG.md` pero no tienen tag: se publicaron antes de esta convención. Los tags empiezan en `v0.7.0`.

## Estructura de `CHANGELOG.md`

Todo cambio significativo se documenta en [`CHANGELOG.md`](CHANGELOG.md) bajo el encabezado de versión correspondiente:
- **Formato del encabezado de versión**: `## [X.Y.Z] - AAAA-MM-DD` (o `## [Sin publicar]` para cambios integrados en `develop` que aún no se publican).
- **Subsecciones admitidas**:
  - `### Añadido`: Nuevas características o módulos implementados.
  - `### Cambiado`: Modificaciones en funcionalidades existentes.
  - `### Obsoleto`: Funcionalidades que dejarán de tener soporte próximamente.
  - `### Eliminado`: Características o código removido deliberadamente.
  - `### Corregido`: Corrección de errores y comportamiento inesperado.
  - `### Seguridad`: Vulnerabilidades resueltas o mejoras en autenticación/autorización.

## Flujo para Futuros Cambios

**En cada PR (cualquier hilo):**

1. **Diseño**: si hay cambios de interfaz, usar la skill `impeccable` y verificar primero [`DESIGN.md`](DESIGN.md).
2. **Entrada de CHANGELOG**: redactarla en la descripción de la PR (no en `CHANGELOG.md`).
3. **Verificación**: CI en verde (lint, tipos, pruebas unitarias e integración, build, auditoría). Localmente: `npm run lint` y las pruebas afectadas.

**En la publicación (solo el hilo de publicación, con aprobación de Jorge):**

1. Reunir en `CHANGELOG.md` las entradas de las PR integradas desde la última versión.
2. Calcular la versión y ejecutar `npm version [major|minor|patch] --no-git-tag-version`; `APP.version` sigue a `package.json` (lo vigila `app.test.ts`).
3. PR de `develop` a `main`; tras integrarla, `git tag vX.Y.Z` y registro del despliegue en [`docs/operacion.md`](docs/operacion.md).
