# 004 · Imágenes como data URL en la base, de forma temporal

**Estado:** Aceptada como temporal (registrada el 2026-11-30). Se reemplazará cuando se implemente #9.

## Contexto

Logos, comprobantes de pago, fotos de tareas y comprobantes de entregas necesitaban guardarse sin infraestructura adicional en la demo.

## Decisión

Se guardan como data URL en columnas `text` (hasta ~1 MB). Los comprobantes se reescalan y recomprimen a JPEG en el navegador (`src/lib/images.ts`); las fotos de comprobantes y entregas se sirven por rutas con permiso en vez de viajar en la página.

## Alternativas

- **S3 compatible (R2, S3, Backblaze):** escala y respaldo del proveedor; requiere cuenta y credenciales. **Aprobada por Jorge el 2026-11-30 (D5)** como destino.
- **Volumen local del VPS:** barato, pero un solo servidor y respaldo aparte.

## Consecuencias

- La base y los respaldos crecen con cada foto; las listas que seleccionan la imagen pesan más.
- Mientras siga vigente: no seleccionar columnas de imagen en listas.
- B-10 (documentos del inquilino, #5) espera a #9.
