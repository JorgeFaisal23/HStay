# Decisiones

Una decisión por archivo, media página: contexto, decisión, alternativas y consecuencias. Una decisión no se reescribe: si cambia, se escribe otra que la reemplaza y la anterior pasa a estado "Reemplazada por NNN".

- Nombre: `NNN-titulo-en-minusculas.md`, numeración consecutiva.
- Estado: Propuesta, Aceptada, Reemplazada por NNN o Retirada.
- La escribe quien propone la decisión, en la misma PR que la implementa (o en una PR solo de docs si es de proceso).

| # | Decisión | Estado |
|---|---|---|
| [001](001-sesion-propia-jwt.md) | Sesión propia con JWT en vez de NextAuth | Aceptada |
| [002](002-cliente-con-alcance.md) | Aislamiento por arrendadora con un cliente de Prisma con alcance | Aceptada |
| [003](003-barrido-perezoso.md) | Barrido perezoso en lugar de cron | Aceptada |
| [004](004-imagenes-en-base-temporal.md) | Imágenes como data URL en la base, de forma temporal | Aceptada (temporal; se reemplaza con #9) |
| [005](005-moneda-sin-conversion.md) | Moneda por propiedad, sin conversión | Aceptada |
| [006](006-comprobante-no-confirma-pago.md) | El comprobante del inquilino no confirma el pago | Aceptada |
| [007](007-proceso-por-hilos.md) | Proceso de desarrollo por hilos, PR y CI | Aceptada |
| [008](008-skill-impeccable.md) | Toda decisión de UX/UI usa la skill impeccable | Aceptada |
| [009](009-zona-horaria-por-arrendadora.md) | "Hoy" en la zona horaria de cada arrendadora | Aceptada (en implementación) |
| [010](010-suplantacion-en-modo-soporte.md) | Suplantación en modo soporte: persona y nivel elegidos al entrar | Aceptada |
