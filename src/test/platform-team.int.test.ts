import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { signSession, type SessionPayload } from "@/lib/auth/jwt";
import { throttleKey } from "@/server/auth/throttle";
import { createOrgFixture, deleteOrgFixtures, type OrgFixture } from "@/test/fixtures";

/**
 * Equipo de plataforma: solo los dueños técnicos (PLATFORM_OWNER_EMAILS)
 * administran superadministradores, con su contraseña como confirmación, y
 * cada movimiento queda en la bitácora de plataforma.
 */

const jar = vi.hoisted(() => ({ token: "" }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "rentas_session" && jar.token ? { value: jar.token } : undefined),
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { createSuperadmin, setSuperadminActive, resetSuperadminAccess, forceSuperadminLogout } =
  await import("@/server/superadmin/team-actions");
const { getPlatformLog, listSuperadmins } = await import("@/server/superadmin/team-queries");

const tag = randomUUID().slice(0, 8);
const OWNER_PASSWORD = "dueno-tecnico-123";
const ownerEmail = `dueno-tecnico-${tag}@test.mx`;
const otherOwnerEmail = `otro-dueno-${tag}@test.mx`;

let fixture: OrgFixture;
let ownerId: string;
let otherOwnerId: string;
let staffId: string;
const userIds: string[] = [];

async function actAs(user: { id: string; email: string; role: SessionPayload["role"]; organizationId: string | null; slug: string | null }) {
  const sessionId = randomUUID();
  await prisma.user.update({ where: { id: user.id }, data: { currentSessionId: sessionId } });
  jar.token = await signSession({
    sub: user.id,
    email: user.email,
    name: "Prueba",
    role: user.role,
    sessionId,
    orgId: user.organizationId,
    orgSlug: user.slug,
  });
}

const actAsOwner = () =>
  actAs({ id: ownerId, email: ownerEmail, role: "SUPERADMIN", organizationId: null, slug: null });
const actAsStaff = () =>
  actAs({ id: staffId, email: `staff-${tag}@test.mx`, role: "SUPERADMIN", organizationId: null, slug: null });

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

async function superadmin(email: string, password = "x") {
  const user = await prisma.user.create({
    data: { email, name: `Super ${email.split("@")[0]}`, role: "SUPERADMIN", passwordHash: await bcrypt.hash(password, 4) },
  });
  userIds.push(user.id);
  return user.id;
}

beforeAll(async () => {
  vi.stubEnv("PLATFORM_OWNER_EMAILS", ` ${ownerEmail.toUpperCase()} , ${otherOwnerEmail}`);
  fixture = await createOrgFixture("equipo");
  ownerId = await superadmin(ownerEmail, OWNER_PASSWORD);
  otherOwnerId = await superadmin(otherOwnerEmail);
  staffId = await superadmin(`staff-${tag}@test.mx`);
});

beforeEach(async () => {
  await prisma.loginThrottle.deleteMany({ where: { key: throttleKey("email", ownerEmail) } });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  const created = await prisma.user.findMany({
    where: { email: { endsWith: `-${tag}@test.mx` } },
    select: { id: true },
  });
  const ids = [...new Set([...userIds, ...created.map((u) => u.id)])];
  await prisma.auditLog.deleteMany({ where: { OR: [{ userId: { in: ids } }, { entityId: { in: ids } }] } });
  await prisma.supportSession.deleteMany({ where: { superadminId: { in: ids } } });
  await prisma.loginThrottle.deleteMany({ where: { key: throttleKey("email", ownerEmail) } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await deleteOrgFixtures(fixture);
});

describe("acceso al equipo de plataforma", () => {
  it("rechaza a un superadministrador que no es dueño técnico", async () => {
    await actAsStaff();
    await expect(
      createSuperadmin({}, form({ name: "Nadie Nuevo", email: `nadie-${tag}@test.mx`, currentPassword: "x" })),
    ).rejects.toThrow(/permiso/);
    await expect(setSuperadminActive(otherOwnerId, false, "x")).rejects.toThrow(/permiso/);
    await expect(resetSuperadminAccess(otherOwnerId, "x")).rejects.toThrow(/permiso/);
    await expect(forceSuperadminLogout(ownerId)).rejects.toThrow(/permiso/);
    expect(await prisma.user.findUnique({ where: { email: `nadie-${tag}@test.mx` } })).toBeNull();
  });

  it("rechaza a un dueño de arrendadora aunque su correo esté en la lista", async () => {
    vi.stubEnv("PLATFORM_OWNER_EMAILS", `${ownerEmail},${fixture.owner.email}`);
    await actAs({
      id: fixture.owner.id,
      email: fixture.owner.email,
      role: "OWNER",
      organizationId: fixture.organizationId,
      slug: fixture.org.slug,
    });
    await expect(forceSuperadminLogout(staffId)).rejects.toThrow(/permiso/);
    vi.stubEnv("PLATFORM_OWNER_EMAILS", ` ${ownerEmail.toUpperCase()} , ${otherOwnerEmail}`);
  });
});

describe("alta de superadministradores", () => {
  it("pide la contraseña de quien actúa y cuenta los fallos", async () => {
    await actAsOwner();
    const email = `nuevo-${tag}@test.mx`;
    expect(await createSuperadmin({}, form({ name: "Nuevo Super", email, currentPassword: "" }))).toHaveProperty("error");
    expect(
      await createSuperadmin({}, form({ name: "Nuevo Super", email, currentPassword: "equivocada" })),
    ).toEqual({ error: "Tu contraseña no es correcta." });
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull();

    const throttle = await prisma.loginThrottle.findUnique({ where: { key: throttleKey("email", ownerEmail) } });
    expect(throttle?.failures).toBe(1);
    // El intento fallido queda en la bitácora de plataforma.
    const failed = await prisma.auditLog.findFirst({
      where: { userId: ownerId, organizationId: null, action: { contains: "contraseña fallida" } },
    });
    expect(failed).not.toBeNull();
  });

  it("crea la cuenta, le da acceso y la registra en la bitácora", async () => {
    await actAsOwner();
    const email = `alta-${tag}@test.mx`;
    const result = await createSuperadmin(
      {},
      form({ name: "Alta Nueva", email: email.toUpperCase(), currentPassword: OWNER_PASSWORD }),
    );
    expect(result.ok).toBe(true);
    // Sin SMTP en pruebas: contraseña temporal.
    expect(result.delivery?.method).toBe("password");

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.role).toBe("SUPERADMIN");
    expect(user.organizationId).toBeNull();
    expect(user.mustChangePassword).toBe(true);
    const temp = result.delivery?.method === "password" ? result.delivery.tempPassword : "";
    expect(await bcrypt.compare(temp, user.passwordHash)).toBe(true);

    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id } });
    expect(log.organizationId).toBeNull();
    expect(log.userId).toBe(ownerId);
    expect(log.action).toBe("Plataforma: alta de superadministrador");

    // Correo repetido (de cualquier rol).
    expect(
      await createSuperadmin({}, form({ name: "Repetida", email, currentPassword: OWNER_PASSWORD })),
    ).toHaveProperty("error");
    expect(
      await createSuperadmin({}, form({ name: "Repetida", email: fixture.owner.email, currentPassword: OWNER_PASSWORD })),
    ).toHaveProperty("error");
  });
});

describe("control de cuentas de superadministrador", () => {
  it("desactiva: cierra su sesión y su modo soporte; reactiva", async () => {
    await prisma.user.update({ where: { id: staffId }, data: { currentSessionId: "viva" } });
    const support = await prisma.supportSession.create({
      data: {
        organizationId: fixture.organizationId,
        superadminId: staffId,
        reason: "Prueba",
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await actAsOwner();

    expect(await setSuperadminActive(staffId, false, "equivocada")).toEqual({ error: "Tu contraseña no es correcta." });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: staffId } })).active).toBe(true);

    expect(await setSuperadminActive(staffId, false, OWNER_PASSWORD)).toEqual({ ok: true });
    const off = await prisma.user.findUniqueOrThrow({ where: { id: staffId } });
    expect(off.active).toBe(false);
    expect(off.currentSessionId).toBeNull();
    const ended = await prisma.supportSession.findUniqueOrThrow({ where: { id: support.id } });
    expect(ended.endedAt).not.toBeNull();
    expect(ended.endReason).toBe("MANUAL");

    // Sin acceso nuevo mientras está inactiva.
    expect(await resetSuperadminAccess(staffId, OWNER_PASSWORD)).toHaveProperty("error");

    expect(await setSuperadminActive(staffId, true, OWNER_PASSWORD)).toEqual({ ok: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: staffId } })).active).toBe(true);
  });

  it("no actúa sobre sí mismo, sobre otro dueño técnico ni sobre cuentas de arrendadora", async () => {
    await actAsOwner();
    for (const id of [ownerId, otherOwnerId, fixture.owner.id, fixture.tenant.id]) {
      expect(await setSuperadminActive(id, false, OWNER_PASSWORD)).toHaveProperty("error");
      expect(await resetSuperadminAccess(id, OWNER_PASSWORD)).toHaveProperty("error");
      expect(await forceSuperadminLogout(id)).toHaveProperty("error");
    }
    const tenant = await prisma.user.findUniqueOrThrow({ where: { id: fixture.tenant.id } });
    expect(tenant.active).toBe(true);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: otherOwnerId } })).active).toBe(true);
  });

  it("el acceso nuevo y la desactivación anulan los enlaces pendientes", async () => {
    await actAsOwner();
    const pending = () =>
      prisma.authToken.count({ where: { userId: staffId, usedAt: null } });
    const link = (purpose: "INVITE" | "RESET") =>
      prisma.authToken.create({
        data: {
          userId: staffId,
          purpose,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });

    await link("INVITE");
    // Sin SMTP la entrega es contraseña temporal: aun así el enlace viejo cae.
    expect((await resetSuperadminAccess(staffId, OWNER_PASSWORD)).ok).toBe(true);
    expect(await pending()).toBe(0);

    await link("INVITE");
    await link("RESET");
    expect(await setSuperadminActive(staffId, false, OWNER_PASSWORD)).toEqual({ ok: true });
    expect(await pending()).toBe(0);
    expect(await setSuperadminActive(staffId, true, OWNER_PASSWORD)).toEqual({ ok: true });
  });

  it("cerrar sesión también cierra su modo soporte abierto", async () => {
    const support = await prisma.supportSession.create({
      data: {
        organizationId: fixture.organizationId,
        superadminId: staffId,
        reason: "Prueba de cierre",
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await actAsOwner();
    expect(await forceSuperadminLogout(staffId)).toEqual({ ok: true });
    const ended = await prisma.supportSession.findUniqueOrThrow({ where: { id: support.id } });
    expect(ended.endReason).toBe("MANUAL");
    const log = await prisma.auditLog.findFirst({
      where: { entityId: staffId, action: "Plataforma: cierre de sesión de superadministrador" },
    });
    expect(log?.userId).toBe(ownerId);
  });

  it("da un acceso nuevo y cierra la sesión", async () => {
    await prisma.user.update({ where: { id: staffId }, data: { currentSessionId: "viva" } });
    await actAsOwner();

    expect(await forceSuperadminLogout(staffId)).toEqual({ ok: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: staffId } })).currentSessionId).toBeNull();

    const result = await resetSuperadminAccess(staffId, OWNER_PASSWORD);
    expect(result.ok).toBe(true);
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: staffId } });
    const temp = result.delivery?.method === "password" ? result.delivery.tempPassword : "";
    expect(await bcrypt.compare(temp, updated.passwordHash)).toBe(true);
    expect(updated.mustChangePassword).toBe(true);
  });
});

describe("consultas", () => {
  it("lista solo superadministradores y marca a los dueños técnicos", async () => {
    const members = await listSuperadmins();
    expect(members.every((m) => m.id !== fixture.owner.id)).toBe(true);
    expect(members.find((m) => m.id === ownerId)?.isOwner).toBe(true);
    expect(members.find((m) => m.id === staffId)?.isOwner).toBe(false);
  });

  it("la bitácora de plataforma no incluye lo que hacen las arrendadoras", async () => {
    const own = await prisma.auditLog.create({
      data: {
        organizationId: fixture.organizationId,
        userId: fixture.owner.id,
        action: `Acción de arrendadora ${tag}`,
        entity: "Organization",
      },
    });
    const { entries } = await getPlatformLog();
    expect(entries.some((e) => e.id === own.id)).toBe(false);
    expect(entries.some((e) => e.user?.email === ownerEmail)).toBe(true);
    await prisma.auditLog.delete({ where: { id: own.id } });
  });
});
