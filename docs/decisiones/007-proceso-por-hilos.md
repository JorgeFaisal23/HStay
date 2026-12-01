# 007 · Proceso de desarrollo por hilos, PR y CI

**Estado:** Aceptada por Jorge el 2026-11-30 (plan de la evaluación de ingeniería del 2026-11-29, decisiones D1, D2, D4, D6 y D7).

## Contexto

Hasta v0.15.0 todo se integró con commits directos a `develop`, sin CI, sin PR ni issues, y con un plan de fase en un solo archivo de 50 KB. Ahora trabajan varios hilos de Claude en paralelo, cada uno con su copia del repositorio y sin memoria de los demás.

## Decisión

- **Especificación ligera por cambio:** una ficha en `docs/specs/` con criterios Dado / Cuando / Entonces cuando el cambio toca dinero, permisos, esquema o más de un módulo. Jorge la aprueba si cambia comportamiento visible o reglas de negocio.
- **Un hilo por cambio completo**, no por capa técnica. Como máximo dos hilos de implementación a la vez; hilos de análisis y de revisión cuando hacen falta; un solo hilo de publicación y entorno.
- **Una rama por hilo desde `develop` y una PR con CI** (GitHub Actions con PostgreSQL, D2). Nada de commits directos a `develop` ni `main`.
- **Integración (D4):** el coordinador integra a `develop` con CI en verde y revisión; Jorge aprueba `develop` → `main`, despliegues y todo paso irreversible.
- **CHANGELOG y versión (D6):** solo el hilo de publicación los cambia; cada PR redacta su entrada en la descripción.
- **Backlog (D1):** GitHub Issues, con etiquetas `negocio`, `deuda-tecnica`, `operacion` y `requiere-decision`.
- **Dependencias (D7):** Dependabot mensual agrupado, después de la fase 0.
- Reglas operativas (definición de terminado, archivos calientes, migraciones) en `AGENTS.md`.

## Alternativas

- **Scrum con sprints:** un solo responsable humano y hilos que terminan en horas; la cadencia solo agrega espera.
- **Hilos permanentes por capa (frontend, backend, BD):** una funcionalidad toca todas las capas a la vez; partirla crea dependencias entre hilos sobre los mismos archivos.
- **Que cada PR edite el CHANGELOG:** con varios hilos, `CHANGELOG.md` y `package.json` chocarían en casi cada PR.
- **Backlog en `docs/backlog.md`:** genera conflictos de edición entre hilos.

## Consecuencias

- La primera corrida de CI es el diagnóstico real de las pruebas.
- El plan de fase de observaciones se archiva en `docs/historial/` y sus pendientes pasan a issues (#2 a #19).
- Las versiones 0.1.0 a 0.6.0 quedan sin tag: anteceden a la convención.
