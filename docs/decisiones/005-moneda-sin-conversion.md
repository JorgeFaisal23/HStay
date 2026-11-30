# 005 · Moneda por propiedad, sin conversión

**Estado:** Aceptada (registrada el 2026-11-30; implementada en v0.13.0).

## Contexto

Algunas arrendadoras cobran propiedades en dólares y otras en pesos. Jorge confirmó (2026-11-30) que el cobro en dólares importa para los clientes que vienen.

## Decisión

Cada propiedad tiene su moneda (`Building.currency`: `MXN` por defecto o `USD`). Todo lo que cuelga de ella se expresa en esa moneda. No hay tipo de cambio: un total que junta propiedades muestra una cifra por moneda (`MoneyByCurrency`, `<Amounts>`). La moneda no cambia una vez que la propiedad tiene movimientos.

## Alternativas

- **Moneda por arrendadora:** más simple, pero no cubre a quien tiene propiedades en ambas monedas.
- **Conversión con tipo de cambio:** exige fuente de tipo de cambio y fecha de conversión; cifras que nadie cobró realmente.

## Consecuencias

- Toda suma de dinero nueva debe agrupar por moneda (definición de terminado: prueba por moneda).
- Reportes y gráficas son de una sola moneda a la vez.
