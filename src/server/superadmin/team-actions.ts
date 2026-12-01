"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isEmailInUse } from "@/lib/db/accounts";
import { isPlatformOwnerEmail } from "@/lib/platform-owners";
import { deliverAccess, unusablePasswordHash, type AccessDelivery } from "@/server/auth/access";
import {
  LIMITS,
  clearFailures,
  lockedUntil,
  minutesUntil,
  registerFailure,
  throttleKey,
} from "@/server/auth/throttle";
import { requirePlatformOwnerAction, type OwnerSession } from "./platform-owner";
import type { ActionResult } from "@/lib/action-result";

/**
 * Equipo de plataforma: alta y control de las cuentas de superadministrador.
 * Solo los dueños técnicos (`PLATFORM_OWNER_EMAILS`, ver
 * src/lib/platform-owners.ts).
 *
 * Reglas:
 * - Lo que da o quita acceso (alta, desactivar, reactivar, nuevo acceso) pide
 *   otra vez la contraseña de quien actúa. Los fallos cuentan para el bloqueo
 *   de su propio acceso, así una sesión robada no puede adivinarla.
 * - Nadie actúa sobre sí mismo (para eso está Mi cuenta) ni sobre otro dueño
 *   técnico (primero se le quita de la variable de entorno).
 * - Cada movimiento queda en la bitácora de plataforma (organizationId nulo).
 */

const STEP_UP_MISSING = "Escribe tu contraseña para confirmar.";

async function confirmPassword(owner: OwnerSession, password: unknown): Promise<string | null> {
  if (typeof password !== "string" || password.length === 0) return STEP_UP_MISSING;

  const key = throttleKey("email", owner.ownerEmail);
  const locked = await lockedUntil([key]);
  if (locked) {
    return `Demasiados intentos con tu contraseña. Espera ${minutesUntil(locked)} minutos.`;
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: owner.sub },
    select: { passwordHash: true },
  });
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    await registerFailure(key, LIMITS.email);
    return "Tu contraseña no es correcta.";
  }
  await clearFailures(key);
  return null;
}

async function logTeamAction(actorId: string, targetId: string, action: string, detail: string) {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: null,
        userId: actorId,
        action: `Plataforma: ${action}`,
        entity: "User",
        entityId: targetId,
        detail,
      },
    });
  } catch (error) {
    console.error("No se pudo registrar en la bitácora:", error);
  }
}

function refresh() {
  revalidatePath("/superadmin/equipo");
  revalidatePath("/superadmin/bitacora");
}

const NOT_FOUND = { error: "No se encontró esa cuenta de superadministrador." };

/**
 * La cuenta sobre la que se actúa: superadministrador, distinto de quien
 * actúa y que no sea dueño técnico.
 */
async function findTarget(owner: OwnerSession, userId: string) {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, active: true },
  });
  if (!target || target.role !== "SUPERADMIN") return { error: NOT_FOUND.error } as const;
  if (target.id === owner.sub) {
    return { error: "No puedes hacerlo sobre tu propia cuenta. Usa Mi cuenta." } as const;
  }
  if (isPlatformOwnerEmail(target.email)) {
    return {
      error: "Es dueño técnico de la plataforma. Quítalo primero de PLATFORM_OWNER_EMAILS.",
    } as const;
  }
  return { target } as const;
}

function describe(target: { name: string; email: string | null }) {
  return `${target.name} · ${target.email ?? "sin correo"}`;
}

// ------------------------------------------------------------------ alta

const createSchema = z.object({
  name: z.string().trim().min(3, "Escribe su nombre completo.").max(80),
  email: z.string().trim().toLowerCase().email("Escribe un correo válido."),
});

export type CreateSuperadminResult = ActionResult & { delivery?: AccessDelivery };

/** Alta de un superadministrador: recibe un enlace por correo o una contraseña temporal. */
export async function createSuperadmin(
  _prev: CreateSuperadminResult,
  formData: FormData,
): Promise<CreateSuperadminResult> {
  const owner = await requirePlatformOwnerAction();

  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };

  const stepUp = await confirmPassword(owner, formData.get("currentPassword"));
  if (stepUp) return { error: stepUp };

  if (await isEmailInUse(parsed.data.email)) {
    return { error: "Ese correo ya tiene una cuenta en la plataforma." };
  }

  const user = await prisma.user.create({
    data: {
      email: parsed.data.email,
      name: parsed.data.name,
      role: "SUPERADMIN",
      organizationId: null,
      passwordHash: await unusablePasswordHash(),
    },
    select: { id: true },
  });
  const delivery = await deliverAccess(user.id, "INVITE");

  await logTeamAction(
    owner.sub,
    user.id,
    "alta de superadministrador",
    `${describe(parsed.data)} · acceso por ${delivery.method === "email" ? "correo" : "contraseña temporal"}`,
  );

  refresh();
  return { ok: true, delivery };
}

// ------------------------------------------------------------------ control

/**
 * Desactivar corta el acceso en el acto: cierra su sesión y cualquier modo
 * soporte abierto. Su historial se conserva. Reactivar no le da contraseña:
 * entra con la que tenía o se le da un acceso nuevo.
 */
export async function setSuperadminActive(
  userId: string,
  active: boolean,
  currentPassword: string,
): Promise<ActionResult> {
  const owner = await requirePlatformOwnerAction();
  const found = await findTarget(owner, userId);
  if (!found.target) return { error: found.error };
  const { target } = found;

  const stepUp = await confirmPassword(owner, currentPassword);
  if (stepUp) return { error: stepUp };
  if (target.active === active) return { ok: true };

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: target.id },
      data: active ? { active: true } : { active: false, currentSessionId: null },
    }),
    ...(active
      ? []
      : [
          prisma.supportSession.updateMany({
            where: { superadminId: target.id, endedAt: null },
            data: { endedAt: now, endReason: "MANUAL" },
          }),
        ]),
  ]);
  await logTeamAction(
    owner.sub,
    target.id,
    active ? "reactivación de superadministrador" : "desactivación de superadministrador",
    describe(target),
  );

  refresh();
  return { ok: true };
}

/** Nuevo acceso (enlace o contraseña temporal). Su contraseña y su sesión dejan de servir. */
export async function resetSuperadminAccess(
  userId: string,
  currentPassword: string,
): Promise<ActionResult & { delivery?: AccessDelivery }> {
  const owner = await requirePlatformOwnerAction();
  const found = await findTarget(owner, userId);
  if (!found.target) return { error: found.error };
  const { target } = found;
  if (!target.active) return { error: "Reactiva la cuenta antes de darle acceso." };

  const stepUp = await confirmPassword(owner, currentPassword);
  if (stepUp) return { error: stepUp };

  const delivery = await deliverAccess(target.id, "RESET");
  await logTeamAction(owner.sub, target.id, "nuevo acceso de superadministrador", describe(target));

  refresh();
  return { ok: true, delivery };
}

/** Cierra su sesión abierta; puede volver a entrar con su contraseña. */
export async function forceSuperadminLogout(userId: string): Promise<ActionResult> {
  const owner = await requirePlatformOwnerAction();
  const found = await findTarget(owner, userId);
  if (!found.target) return { error: found.error };
  const { target } = found;

  await prisma.user.update({ where: { id: target.id }, data: { currentSessionId: null } });
  await logTeamAction(owner.sub, target.id, "cierre de sesión de superadministrador", describe(target));

  refresh();
  return { ok: true };
}
