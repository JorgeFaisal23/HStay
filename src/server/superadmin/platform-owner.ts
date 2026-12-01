import "server-only";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSuperadmin, requireSuperadminAction } from "@/lib/auth/session";
import { isPlatformOwnerEmail } from "@/lib/platform-owners";
import type { SessionPayload } from "@/lib/auth/jwt";

/**
 * Acceso a la sección Equipo: superadministrador con sesión válida y cuyo
 * correo (el de la base, no el del token) está en `PLATFORM_OWNER_EMAILS`.
 */

async function ownerEmail(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, role: true },
  });
  if (!user || user.role !== "SUPERADMIN" || !isPlatformOwnerEmail(user.email)) return null;
  return user.email;
}

export type OwnerSession = SessionPayload & { ownerEmail: string };

/** ¿La sesión de plataforma es de un dueño técnico? Para mostrar u ocultar la sección. */
export async function isPlatformOwner(session: SessionPayload): Promise<boolean> {
  return (await ownerEmail(session.sub)) !== null;
}

/** Para páginas: a quien no es dueño técnico la sección no existe (404). */
export async function requirePlatformOwner(): Promise<OwnerSession> {
  const session = await requireSuperadmin();
  const email = await ownerEmail(session.sub);
  if (!email) notFound();
  return { ...session, ownerEmail: email };
}

/** Para Server Actions: lanza en vez de responder 404. */
export async function requirePlatformOwnerAction(): Promise<OwnerSession> {
  const session = await requireSuperadminAction();
  const email = await ownerEmail(session.sub);
  if (!email) throw new Error("No tienes permiso para realizar esta acción.");
  return { ...session, ownerEmail: email };
}
