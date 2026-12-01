import "server-only";
import { prisma } from "@/lib/prisma";
import { isPlatformOwnerEmail } from "@/lib/platform-owners";
import { lockStatus } from "./queries";

/** Cuentas del staff de la plataforma, activas primero. */
export async function listSuperadmins() {
  const users = await prisma.user.findMany({
    where: { role: "SUPERADMIN" },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      active: true,
      mustChangePassword: true,
      createdAt: true,
      currentSessionId: true,
    },
  });
  const locks = await lockStatus(users.map((u) => u.email));
  return users.map(({ currentSessionId, ...user }) => ({
    ...user,
    hasSession: currentSessionId !== null,
    lockedUntil: (user.email && locks.get(user.email)) || null,
    isOwner: isPlatformOwnerEmail(user.email),
  }));
}

export type TeamMember = Awaited<ReturnType<typeof listSuperadmins>>[number];

export const PLATFORM_LOG_PAGE = 50;

/**
 * Bitácora de plataforma: lo que hizo el staff (en cualquier arrendadora) y
 * los movimientos sin arrendadora, como altas de superadministradores. Nunca
 * incluye lo que hacen los usuarios de las arrendadoras.
 */
export async function getPlatformLog(page = 1) {
  const where = {
    OR: [{ organizationId: null }, { user: { role: "SUPERADMIN" as const } }],
  };
  const [entries, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PLATFORM_LOG_PAGE,
      take: PLATFORM_LOG_PAGE,
      select: {
        id: true,
        action: true,
        detail: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
        organization: { select: { id: true, name: true } },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { entries, total, pages: Math.max(1, Math.ceil(total / PLATFORM_LOG_PAGE)) };
}

export type PlatformLogEntry = Awaited<ReturnType<typeof getPlatformLog>>["entries"][number];
