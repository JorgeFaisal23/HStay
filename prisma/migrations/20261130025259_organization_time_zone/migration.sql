-- Zona horaria por arrendadora: decide qué día es "hoy" para ella. Aditiva:
-- las arrendadoras existentes quedan en America/Mexico_City y ninguna fecha
-- guardada cambia.
-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'America/Mexico_City';
