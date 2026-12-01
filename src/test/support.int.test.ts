import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, signSession, verifySession } from "@/lib/auth/jwt";
import { createOrgFixture, deleteOrgFixtures, type OrgFixture } from "@/test/fixtures";

/**
 * Modo soporte con la sesión real: el superadministrador entra a una
 * arrendadora como una persona de ella, con el nivel que eligió (Solo ver o
 * Ver y editar), actúa con alcance y a su propio nombre, y sale (a mano, por
 * vencimiento, porque la arrendadora se suspende o porque la persona cambia).
 */

class Redirect extends Error {
  constructor(public path: string) {
    super(`REDIRECT ${path}`);
  }
}

const jar = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.cookies.has(name) ? { value: jar.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => {
      jar.cookies.set(name, value);
    },
    delete: (name: string) => {
      jar.cookies.delete(name);
    },
  }),
  headers: async () => new Headers({ host: "localhost:3000" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Redirect(path);
  },
}));

const { startSupportSession, endSupportSession } = await import("@/server/superadmin/support");
const { requireOrgUserAction, supportEnded } = await import("@/lib/auth/session");
const { updateBuilding } = await import("@/server/actions/properties");
const { reportRepairFromPortal } = await import("@/server/actions/tasks");
const { changePassword } = await import("@/server/auth/account-actions");
const { setOrganizationPlan } = await import("@/server/superadmin/actions");
const { recentSupportSessions } = await import("@/lib/queries/support");
const { createOrgDb } = await import("@/lib/db/scoped");

let a: OrgFixture;
let b: OrgFixture;
let superId: string;
let superEmail: string;

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

async function redirectOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Redirect) return error.path;
    throw error;
  }
  return null;
}

async function currentSession() {
  return verifySession(jar.cookies.get(SESSION_COOKIE));
}

async function actAsSuperadmin() {
  const sessionId = randomUUID();
  await prisma.user.update({ where: { id: superId }, data: { currentSessionId: sessionId } });
  jar.cookies.set(
    SESSION_COOKIE,
    await signSession({
      sub: superId,
      email: superEmail,
      name: "Staff",
      role: "SUPERADMIN",
      sessionId,
      orgId: null,
      orgSlug: null,
    }),
  );
}

/** El superadministrador de la prueba es dueño técnico (puede Ver y editar). */
function asPlatformOwner(on: boolean) {
  if (on) process.env.PLATFORM_OWNER_EMAILS = superEmail;
  else delete process.env.PLATFORM_OWNER_EMAILS;
}

type EnterOptions = { userId?: string; access?: "READ" | "EDIT"; reason?: string };

function enterResult(org: OrgFixture, { userId, access = "EDIT", reason = "Corregir datos que pidió el dueño" }: EnterOptions = {}) {
  return startSupportSession({}, form({ orgId: org.organizationId, userId: userId ?? org.owner.id, access, reason }));
}

async function enter(org: OrgFixture, options: EnterOptions = {}) {
  return redirectOf(enterResult(org, options));
}

beforeAll(async () => {
  a = await createOrgFixture("soporte-a");
  b = await createOrgFixture("soporte-b");
  superEmail = `staff-${randomUUID().slice(0, 8)}@test.mx`;
  const superadmin = await prisma.user.create({
    data: { email: superEmail, name: "Staff", role: "SUPERADMIN", passwordHash: "x" },
  });
  superId = superadmin.id;
});

afterAll(async () => {
  asPlatformOwner(false);
  await prisma.supportSession.deleteMany({ where: { superadminId: superId } });
  await deleteOrgFixtures(a, b);
  await prisma.user.delete({ where: { id: superId } });
});

beforeEach(async () => {
  jar.cookies.clear();
  asPlatformOwner(true);
  await prisma.supportSession.deleteMany({ where: { superadminId: superId } });
  await prisma.organization.update({ where: { id: a.organizationId }, data: { status: "ACTIVE" } });
  await prisma.user.update({ where: { id: a.owner.id }, data: { active: true, role: "OWNER" } });
  await prisma.user.update({ where: { id: a.tenant.id }, data: { active: true, email: a.tenant.email } });
  await actAsSuperadmin();
});

describe("entrar en modo soporte", () => {
  it("exige un motivo", async () => {
    const result = await enterResult(a, { reason: "corto" });
    expect(result.error).toMatch(/motivo/);
    expect(await prisma.supportSession.count({ where: { superadminId: superId } })).toBe(0);
  });

  it("no entra a una arrendadora suspendida", async () => {
    await prisma.organization.update({ where: { id: a.organizationId }, data: { status: "SUSPENDED" } });
    const result = await enterResult(a, { reason: "Revisar un cobro duplicado" });
    expect(result.error).toMatch(/suspendido/);
  });

  it("solo el superadministrador puede abrirlo", async () => {
    const sessionId = randomUUID();
    await prisma.user.update({ where: { id: a.owner.id }, data: { currentSessionId: sessionId } });
    jar.cookies.set(
      SESSION_COOKIE,
      await signSession({
        sub: a.owner.id,
        email: a.owner.email,
        name: "Dueño",
        role: "OWNER",
        sessionId,
        orgId: a.organizationId,
        orgSlug: a.org.slug,
      }),
    );
    await expect(enter(b)).rejects.toThrow(/permiso/);
  });

  it("pide una persona activa, con acceso y de esa misma arrendadora", async () => {
    expect((await enterResult(a, { userId: "" })).error).toMatch(/como quién/);
    expect((await enterResult(a, { userId: b.owner.id })).error).toMatch(/no es de esta arrendadora/);
    expect((await enterResult(a, { userId: superId })).error).toMatch(/no es de esta arrendadora/);

    await prisma.user.update({ where: { id: a.tenant.id }, data: { active: false } });
    expect((await enterResult(a, { userId: a.tenant.id })).error).toMatch(/desactivada/);

    await prisma.user.update({ where: { id: a.tenant.id }, data: { active: true, email: null } });
    expect((await enterResult(a, { userId: a.tenant.id })).error).toMatch(/no tiene acceso/);

    expect((await enterResult(a, { access: "ADMIN" as "EDIT" })).error).toMatch(/qué puedes hacer/);
    expect(await prisma.supportSession.count({ where: { superadminId: superId } })).toBe(0);
  });

  it("Ver y editar es solo para los dueños técnicos; Solo ver, para cualquiera", async () => {
    asPlatformOwner(false);
    expect((await enterResult(a, { access: "EDIT" })).error).toMatch(/dueños técnicos/);
    expect(await prisma.supportSession.count({ where: { superadminId: superId } })).toBe(0);

    expect(await enter(a, { access: "READ" })).toBe("/hoy");
    const row = await prisma.supportSession.findFirstOrThrow({ where: { superadminId: superId } });
    expect(row.access).toBe("READ");
  });
});

describe("como el dueño, con Ver y editar", () => {
  it("es el dueño para la app y el superadministrador para la bitácora", async () => {
    expect(await enter(a)).toBe("/hoy");

    const row = await prisma.supportSession.findFirstOrThrow({ where: { superadminId: superId } });
    expect(row).toMatchObject({ organizationId: a.organizationId, targetUserId: a.owner.id, access: "EDIT", endedAt: null });

    const session = await currentSession();
    expect(session?.role).toBe("SUPERADMIN");
    expect(session?.sub).toBe(superId);
    expect(session?.support).toMatchObject({ id: row.id, access: "EDIT", target: { id: a.owner.id, role: "OWNER" } });

    const { session: effective, orgId, db } = await requireOrgUserAction(["OWNER"]);
    expect(effective).toMatchObject({ role: "OWNER", sub: a.owner.id, actorId: superId });
    expect(orgId).toBe(a.organizationId);
    // La otra arrendadora sigue sin verse.
    expect(await db.building.findUnique({ where: { id: b.building.id } })).toBeNull();

    const start = await prisma.auditLog.findFirst({
      where: { organizationId: a.organizationId, entity: "SupportSession", entityId: row.id },
    });
    expect(start?.userId).toBe(superId);
    expect(start?.detail).toBe(`Como ${a.owner.name} (Arrendador) · Ver y editar · Corregir datos que pidió el dueño`);
  });

  it("edita la operación y queda en la bitácora a nombre del superadministrador", async () => {
    await enter(a);
    const result = await updateBuilding(
      {},
      form({ buildingId: a.building.id, name: "Edificio corregido", address: "Calle 2", currency: "MXN" }),
    );
    expect(result.error).toBeUndefined();
    const building = await prisma.building.findUniqueOrThrow({ where: { id: a.building.id } });
    expect(building.name).toBe("Edificio corregido");

    const log = await prisma.auditLog.findFirst({
      where: { organizationId: a.organizationId, entityId: a.building.id },
      orderBy: { createdAt: "desc" },
    });
    expect(log?.userId).toBe(superId);
  });

  it("no cambia la contraseña de la persona ni administra la plataforma", async () => {
    await enter(a);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: a.owner.id }, select: { passwordHash: true } });
    const result = await changePassword({}, form({ current: "x", password: "OtraClave-12345", confirm: "OtraClave-12345" }));
    expect(result.error).toMatch(/contraseña de nadie/);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: a.owner.id }, select: { passwordHash: true } });
    expect(after.passwordHash).toBe(before.passwordHash);

    await expect(setOrganizationPlan(a.organizationId, "PREMIUM")).rejects.toThrow(/permiso/);
  });
});

describe("Solo ver", () => {
  it("ve como la persona pero ninguna acción escribe", async () => {
    await enter(a, { access: "READ" });
    const before = await prisma.building.findUniqueOrThrow({ where: { id: a.building.id } });
    await expect(
      updateBuilding({}, form({ buildingId: a.building.id, name: "No debería", address: "Calle 9", currency: "MXN" })),
    ).rejects.toThrow(/Solo ver/);
    const after = await prisma.building.findUniqueOrThrow({ where: { id: a.building.id } });
    expect(after.name).toBe(before.name);
  });

  it("como inquilino, entra a su portal y no puede reportar", async () => {
    expect(await enter(a, { userId: a.tenant.id, access: "READ" })).toBe("/portal");
    await expect(reportRepairFromPortal({ title: "Gotera en el baño" })).rejects.toThrow(/Solo ver/);
    expect(await prisma.task.count({ where: { organizationId: a.organizationId, title: "Gotera en el baño" } })).toBe(0);
  });
});

describe("como inquilino, con Ver y editar", () => {
  it("el reporte es del inquilino y la bitácora firma como superadministrador", async () => {
    await enter(a, { userId: a.tenant.id, access: "EDIT" });
    const result = await reportRepairFromPortal({ title: "Fuga en la cocina" });
    expect(result.error).toBeUndefined();

    // La unidad sale del contrato del inquilino suplantado.
    const task = await prisma.task.findFirstOrThrow({ where: { organizationId: a.organizationId, title: "Fuga en la cocina" } });
    expect(task.unitId).toBe(a.unit.id);
    // La parte del dominio es el inquilino: así lo ve en "Mis reportes".
    expect(task.reportedById).toBe(a.tenant.id);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { organizationId: a.organizationId, entityId: task.id } });
    expect(log.userId).toBe(superId);
    await prisma.auditLog.delete({ where: { id: log.id } });
    await prisma.task.delete({ where: { id: task.id } });
  });
});

describe("salir", () => {
  it("terminar lo cierra, lo registra y regresa a la ficha", async () => {
    await enter(a);
    const path = await redirectOf(endSupportSession());
    expect(path).toBe(`/superadmin/organizaciones/${a.organizationId}`);

    const row = await prisma.supportSession.findFirstOrThrow({ where: { superadminId: superId } });
    expect(row.endedAt).not.toBeNull();
    expect(row.endReason).toBe("MANUAL");

    const session = await currentSession();
    expect(session?.role).toBe("SUPERADMIN");
    expect(session?.support).toBeUndefined();
    await expect(requireOrgUserAction()).rejects.toThrow(/permiso/);
  });

  it("en Solo ver también se puede terminar", async () => {
    await enter(a, { access: "READ" });
    expect(await redirectOf(endSupportSession())).toBe(`/superadmin/organizaciones/${a.organizationId}`);
  });

  it("vencido o con la arrendadora suspendida, deja de dar acceso sin cerrar la sesión", async () => {
    await enter(a);
    const session = (await currentSession())!;

    await prisma.supportSession.update({
      where: { id: session.support!.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await supportEnded(session)).toBe(true);
    await expect(requireOrgUserAction()).rejects.toThrow(/soporte terminó/);
    // La cookie del superadministrador sigue ahí.
    expect(jar.cookies.has(SESSION_COOKIE)).toBe(true);

    await prisma.supportSession.update({
      where: { id: session.support!.id },
      data: { expiresAt: new Date(Date.now() + 60_000) },
    });
    expect(await supportEnded(session)).toBe(false);
    await prisma.organization.update({ where: { id: a.organizationId }, data: { status: "SUSPENDED" } });
    expect(await supportEnded(session)).toBe(true);
  });

  it("si la persona se desactiva o cambia de rol, deja de dar acceso", async () => {
    await enter(a, { userId: a.tenant.id });
    const session = (await currentSession())!;
    expect(await supportEnded(session)).toBe(false);

    await prisma.user.update({ where: { id: a.tenant.id }, data: { active: false } });
    expect(await supportEnded(session)).toBe(true);

    await prisma.user.update({ where: { id: a.tenant.id }, data: { active: true, role: "PROPERTY_OWNER" } });
    expect(await supportEnded(session)).toBe(true);
    await prisma.user.update({ where: { id: a.tenant.id }, data: { role: "TENANT" } });
    expect(await supportEnded(session)).toBe(false);
  });

  it("un token que no coincide con la fila (persona o nivel) no vale", async () => {
    await enter(a, { access: "READ" });
    const session = (await currentSession())!;
    const support = session.support!;
    expect(await supportEnded({ ...session, support: { ...support, access: "EDIT" } })).toBe(true);
    expect(await supportEnded({ ...session, support: { ...support, target: { ...support.target!, id: a.tenant.id, role: "TENANT" } } })).toBe(true);
    expect(await supportEnded({ ...session, support: { ...support, target: undefined } })).toBe(true);
  });

  it("una sesión anterior a la suplantación sigue como Administrativo con edición", async () => {
    const row = await prisma.supportSession.create({
      data: {
        organizationId: a.organizationId,
        superadminId: superId,
        reason: "Sesión abierta antes del cambio",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const real = (await currentSession())!;
    const legacy = { ...real, support: { id: row.id, orgId: a.organizationId, orgSlug: a.org.slug, expiresAt: Math.floor(Date.now() / 1000) + 60 } };
    jar.cookies.set(SESSION_COOKIE, await signSession(legacy));
    expect(await supportEnded(legacy)).toBe(false);
    const { session } = await requireOrgUserAction(["ADMIN"]);
    expect(session).toMatchObject({ sub: superId, actorId: superId, role: "ADMIN" });
  });

  it("entrar a otra arrendadora cierra la sesión anterior", async () => {
    await enter(a);
    await actAsSuperadmin();
    await enter(b);
    const rows = await prisma.supportSession.findMany({
      where: { superadminId: superId },
      orderBy: { startedAt: "asc" },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].endedAt).not.toBeNull();
    expect(rows[1].endedAt).toBeNull();
  });

  it("la arrendadora ve el aviso con el motivo", async () => {
    await enter(a, { reason: "Revisar el contrato de la unidad 101" });
    const notices = await recentSupportSessions(createOrgDb(a.organizationId));
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      reason: "Revisar el contrato de la unidad 101",
      staffName: "Staff",
      endedAt: null,
      access: "EDIT",
      target: { name: a.owner.name, role: "OWNER" },
    });
    expect(await recentSupportSessions(createOrgDb(b.organizationId))).toHaveLength(0);
  });
});
