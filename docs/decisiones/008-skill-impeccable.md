# 008 · Toda decisión de UX/UI usa la skill impeccable

**Estado:** Aceptada. Regla de Jorge del 2026-11-30.

## Contexto

Jorge pidió que cualquier decisión de UX o UI pase por la skill [impeccable](https://github.com/pbakaus/impeccable) (Apache 2.0), y que se instale en el proyecto si no existe. HStay ya tiene un sistema visual propio en `DESIGN.md` ("vidrio sobre aurora") que es la fuente de verdad del frontend.

## Decisión

- La skill se versiona en el repositorio en `.claude/skills/impeccable/`, para que cada hilo la tenga al clonar sin instalar nada. Versión 4.12.0, copiada del commit `89dd7ea` de `pbakaus/impeccable` (2026-11-28).
- `.gitignore` sigue ignorando `.claude/` salvo `.claude/skills/`. El binario del motor que descarga el lanzador (`scripts/bin/`) no se versiona.
- No se instalan el *hook* de diseño (revisión automática en cada edición, en `.claude/settings.json`) ni los subagentes de la skill (`.claude/agents/`): cambian el comportamiento de todas las sesiones del proyecto y Jorge no los pidió explícitamente. Se pueden agregar después con `npx impeccable install --providers=claude --scope=project`.
- `DESIGN.md` gana sobre la skill. HStay es una superficie de modo **Operate**: se trabaja como refinamiento. Un rediseño que reemplace `DESIGN.md` necesita aprobación de Jorge.

## Alternativas

- **Instalación global en cada máquina:** los hilos en la nube arrancan con un clon limpio y no la tendrían.
- **Submódulo de Git:** fija la versión, pero cada hilo tendría que inicializarlo y la red de algunos entornos lo impide.
- **Plugin de Claude Code:** depende de la configuración de cada usuario, no del repositorio.

## Consecuencias

- Actualizar: copiar `.claude/skills/impeccable/` desde una versión nueva del repositorio de origen (o `npx impeccable update`) en una PR propia, y anotar la versión aquí.
- Si el lanzador no puede descargar su binario (red restringida), la skill indica leer `DESIGN.md` y sus referencias directamente; la regla sigue aplicando.
- La skill sugiere un `PRODUCT.md` (público, propósito, tono). Crearlo con `/impeccable init` es una tarea de UX pendiente; mientras tanto, `DESIGN.md` y `docs/dominio.md` dan ese contexto.
