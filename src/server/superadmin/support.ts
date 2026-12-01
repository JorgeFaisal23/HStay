"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSuperadminAction, requireSupportAction } from "@/lib/auth/session";
import { SUPPORT_REASON_MAX, SUPPORT_REASON_MIN } from "@/lib/support";
import { homePathFor } from "@/lib/permissions";
import { SUPPORT_ACCESS, type OrgRole } from "@/lib/auth/jwt";
import type { ActionResult } from "@/lib/action-result";
import { closeSupportSession, openSupportSession } from "./support-session";
import { isPlatformOwner } from "./platform-owner";

/**
 * Modo soporte: el superadministrador entra a una arrendadora como una
 * persona concreta de ella (ve lo que ella ve), con el nivel que elige antes
 * de entrar, por tiempo limitado y con un motivo que la arrendadora ve.
 *
 * Solo ver lo abre cualquier superadministrador; Ver y editar, solo los
 * dueños técnicos (`PLATFORM_OWNER_EMAILS`), porque actúa sobre cobros,
 * contratos y equipo como si fuera esa persona.
 */

const startSchema = z.object({
  orgId: z.string().min(1),
  userId: z.string().min(1, "Elige como quién entras."),
  access: z.enum(SUPPORT_ACCESS, { error: "Elige qué puedes hacer." }),
  reason: z
    .string()
    .trim()
    .min(SUPPORT_REASON_MIN, `Explica el motivo en al menos ${SUPPORT_REASON_MIN} caracteres; la arrendadora lo verá.`)
    .max(SUPPORT_REASON_MAX, `El motivo admite hasta ${SUPPORT_REASON_MAX} caracteres.`),
});

/** Abre el modo soporte y lleva al panel de la arrendadora. */
export async function startSupportSession(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireSuperadminAction();

  const parsed = startSchema.safeParse({
    orgId: formData.get("orgId"),
    userId: formData.get("userId") ?? "",
    access: formData.get("access"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const org = await prisma.organization.findUnique({
    where: { id: parsed.data.orgId },
    select: { id: true, slug: true, status: true },
  });
  if (!org) return { error: "No se encontró la arrendadora." };
  if (org.status !== "ACTIVE") {
    return { error: "El acceso de esta arrendadora está suspendido. Reactívalo antes de dar soporte." };
  }

  if (parsed.data.access === "EDIT" && !(await isPlatformOwner(session))) {
    return { error: "Ver y editar solo lo abren los dueños técnicos de la plataforma. Entra con Solo ver." };
  }

  // La persona: de esa arrendadora, activa y con acceso (un inquilino sin
  // correo no tiene vista que ver).
  const target = await prisma.user.findFirst({
    where: { id: parsed.data.userId, organizationId: org.id },
    select: { id: true, name: true, email: true, role: true, active: true },
  });
  if (!target || target.role === "SUPERADMIN") return { error: "Esa persona no es de esta arrendadora." };
  if (!target.active) return { error: "Esa cuenta está desactivada. Reactívala antes de entrar como ella." };
  if (!target.email) return { error: "Esa persona no tiene acceso a la app: no hay nada que ver como ella." };

  const role = target.role as OrgRole;
  await openSupportSession(
    session,
    org,
    { id: target.id, name: target.name, email: target.email, role },
    parsed.data.access,
    parsed.data.reason,
  );
  revalidatePath(`/superadmin/organizaciones/${org.id}`);
  redirect(homePathFor(role));
}

/** Termina el modo soporte y regresa a la ficha de la arrendadora. */
export async function endSupportSession(): Promise<void> {
  const session = await requireSupportAction();
  const orgId = session.support.orgId;
  await closeSupportSession(session, "MANUAL");
  revalidatePath(`/superadmin/organizaciones/${orgId}`);
  redirect(`/superadmin/organizaciones/${orgId}`);
}
