# 006 · El comprobante del inquilino no confirma el pago

**Estado:** Aceptada (registrada el 2026-11-30; decidida por Jorge el 2026-10-25, B-03).

## Contexto

El inquilino puede enviar desde el portal una foto de su transferencia o recibo. Si eso marcara el cargo como pagado, un comprobante falso o equivocado cambiaría la cobranza.

## Decisión

Solo `registerPayment` (OWNER, ADMIN) crea un pago. El comprobante exige foto, queda "por revisar" y, al aprobarlo el equipo (con monto ajustable), se crea el pago una sola vez, bajo el candado del cargo. Rechazar exige un motivo que el inquilino ve; puede reenviar.

## Alternativas

- **Confirmación automática:** menos trabajo para el equipo, pero riesgo de pagos marcados sin revisión.

## Consecuencias

- "Hoy" y Cobros muestran los comprobantes por revisar.
- Si se deshace el pago creado al aprobar, el comprobante queda "Aprobado" sin pago ligado (se conserva la historia).
