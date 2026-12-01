# 009 · "Hoy" en la zona horaria de cada arrendadora

**Estado:** Aceptada por Jorge el 2026-11-30 (D3). Implementada en la PR #20 (punto 2); el punto 1 se descartó, ver "Implementación". Ampliada a zona por propiedad el 2026-12-01 (Jorge: "no debe estar limitado a una sola zona horaria").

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

## Zona por propiedad (2026-12-01)

Jorge pidió no limitar una arrendadora a una sola zona y eligió definirla por propiedad (frente a por unidad o solo por arrendadora).

- `Building.timeZone` opcional (migración `building_time_zone`, aditiva); vacía = la de la arrendadora, así quien opera en una sola zona no tiene que hacer nada.
- Vencimientos, "Hoy", el barrido y las validaciones de fecha de una propiedad usan su zona; el mes por omisión de las pantallas generales usa la de la arrendadora. Detalle en [`docs/arquitectura.md`](../arquitectura.md#fechas-y-zona-horaria).
- Selector con la skill `impeccable`: `TimeZoneSelect`, en Personalización y en el formulario de la propiedad ([`DESIGN.md`](../../DESIGN.md)).
