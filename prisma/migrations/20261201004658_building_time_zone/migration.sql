-- Zona horaria propia de una propiedad (NULL = la de la arrendadora).
-- Aditiva: no toca datos existentes.
ALTER TABLE "Building" ADD COLUMN "timeZone" TEXT;
