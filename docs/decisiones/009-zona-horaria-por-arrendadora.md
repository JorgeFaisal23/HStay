# 009 · "Hoy" en la zona horaria de cada arrendadora

**Estado:** Aceptada por Jorge el 2026-11-30 (D3). Implementada en la PR #20 (punto 2); el punto 1 se descartó, ver "Implementación".

## Contexto

`startOfToday()` (`src/lib/payments.ts`) usa la hora local del proceso y la imagen Docker corre en UTC. En México, de 18:00 a 24:00 el sistema ya considera que es el día siguiente: cargos vencidos un día antes, pendientes de "Hoy" corridos y validaciones de fecha futura erróneas. Hay una arrendadora real en México y se planean más, posiblemente en otras zonas.

## Decisión

1. Paliativo inmediato: `TZ=America/Mexico_City` en el contenedor.
2. Solución: `Organization.timeZone` (migración aditiva) y "hoy" calculado con la zona de la arrendadora, con pruebas de borde (por ejemplo, a las 23:30).

## Alternativas

- **Solo `TZ` fija:** una línea, pero supone que todas las arrendadoras están en la misma zona.

## Consecuencias

- Toca `startOfToday` y sus usos (barrido, "Hoy", pagos, comprobantes, entregas, contratos, tareas) y el esquema: va en serie con otras migraciones.
- Es prerrequisito de generar cargos automáticamente (#4).

## Implementación (PR #20)

- El paliativo `TZ=America/Mexico_City` **no se aplicó**: las fechas de calendario se guardan a mediodía o a medianoche local del proceso, y con otra `TZ` las de medianoche (por ejemplo, la fecha de una entrega al propietario) se verían un día antes. Se fue directo al punto 2.
- `Organization.timeZone` (migración `organization_time_zone`, aditiva). Sin pantalla para elegirla todavía: se ajusta en la base hasta que exista (con la skill `impeccable`).
- `zonedNow` / `orgNow` / `orgTimeZone`; pruebas de borde en `src/lib/clock.test.ts`. Detalle en [`docs/arquitectura.md`](../arquitectura.md#fechas-y-zona-horaria).
