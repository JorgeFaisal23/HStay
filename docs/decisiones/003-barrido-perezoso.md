# 003 · Barrido perezoso en lugar de cron

**Estado:** Aceptada (registrada el 2026-11-30; implementada en v0.7.0).

## Contexto

Los contratos vencidos deben terminarse y los cargos con fecha pasada marcarse vencidos. El despliegue (VPS con Compose, Render gratuito que se duerme) no tiene un programador de tareas confiable.

## Decisión

Al abrir el panel o el portal, `src/lib/db/sweep.ts` hace ese trabajo para la arrendadora de la sesión, como máximo una vez por hora (`Organization.lastSweepAt`). Las pantallas no dependen solo del estado guardado: un cobro se considera vencido por fecha.

## Alternativas

- **Cron en el contenedor o servicio programado:** necesario para tareas a hora fija (enviar recordatorios, generar cargos), pero agrega infraestructura y no corre en Render gratuito dormido.

## Consecuencias

- Una arrendadora que nadie abre no se barre, y no importa porque nadie la ve.
- Generar cargos automáticamente (#4) o mandar recordatorios exigiría revisar esta decisión.
