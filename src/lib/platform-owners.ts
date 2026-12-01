/**
 * Dueños técnicos de la plataforma: los únicos superadministradores que
 * administran a otros superadministradores (sección Equipo).
 *
 * La lista vive en la variable de entorno `PLATFORM_OWNER_EMAILS` (correos
 * separados por comas) y no en la base, a propósito: quien solo tenga acceso
 * a la base, o una cuenta de superadministrador robada, no puede darse este
 * permiso. Sin la variable, nadie lo tiene y las altas siguen por el script
 * `create-superadmin` (decisión de Jorge, 2026-12-01).
 */
export function platformOwnerEmails(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set(
    (env.PLATFORM_OWNER_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.includes("@")),
  );
}

export function isPlatformOwnerEmail(
  email: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(email) && platformOwnerEmails(env).has(email!.trim().toLowerCase());
}
