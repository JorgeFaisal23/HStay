# 009 · "Hoy" en la zona horaria de cada arrendadora

**Estado:** Aceptada por Jorge el 2026-11-30 (D3). En implementación en otro hilo; actualizar este archivo y `docs/arquitectura.md` al integrarse.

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
