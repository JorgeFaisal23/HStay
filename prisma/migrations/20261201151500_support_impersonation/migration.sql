-- Suplantación en modo soporte: el superadministrador entra como una persona
-- concreta de la arrendadora y elige antes si solo ve o también edita.
--
-- Aditiva: un enum y dos columnas nuevas. Las sesiones existentes quedan con
-- persona nula (actuaban como Administrativo) y nivel EDIT, que es lo que eran.


-- CreateEnum
CREATE TYPE "SupportAccess" AS ENUM ('READ', 'EDIT');

-- AlterTable
ALTER TABLE "SupportSession" ADD COLUMN     "access" "SupportAccess" NOT NULL DEFAULT 'EDIT',
ADD COLUMN     "targetUserId" TEXT;

-- CreateIndex
CREATE INDEX "SupportSession_targetUserId_idx" ON "SupportSession"("targetUserId");

-- AddForeignKey
ALTER TABLE "SupportSession" ADD CONSTRAINT "SupportSession_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

