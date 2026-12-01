import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { NewSuperadminDialog } from "@/components/superadmin/new-superadmin-dialog";
import { TeamMemberActions } from "@/components/superadmin/team-member-actions";
import { shortDate } from "@/lib/format";
import { requirePlatformOwner } from "@/server/superadmin/platform-owner";
import { listSuperadmins } from "@/server/superadmin/team-queries";

export const metadata: Metadata = { title: "Equipo de plataforma" };

export default async function PlatformTeamPage() {
  const session = await requirePlatformOwner();
  const members = await listSuperadmins();

  return (
    <>
      <PageHeader
        title="Equipo de plataforma"
        description="Las cuentas de superadministrador: alta, acceso y desactivación. Cada movimiento queda en la bitácora de plataforma."
        action={<NewSuperadminDialog />}
      />

      <Card>
        <CardContent>
          <ul className="divide-y">
            {members.map((member) => {
              const isSelf = member.id === session.sub;
              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.name}
                      {isSelf ? <span className="text-muted-foreground font-normal"> (tú)</span> : null}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {member.email ?? "Sin correo"} · alta el {shortDate(member.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {member.isOwner ? <StatusBadge tone="info">Dueño técnico</StatusBadge> : null}
                    <StatusBadge tone={member.active ? "success" : "neutral"}>
                      {member.active ? "Activo" : "Inactivo"}
                    </StatusBadge>
                    {member.lockedUntil ? <StatusBadge tone="danger">Acceso bloqueado</StatusBadge> : null}
                    {member.mustChangePassword ? (
                      <StatusBadge tone="warning">Contraseña temporal</StatusBadge>
                    ) : null}
                    {member.hasSession ? <StatusBadge tone="info">Sesión abierta</StatusBadge> : null}
                    {isSelf || member.isOwner ? null : <TeamMemberActions member={member} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <p className="text-muted-foreground max-w-prose text-xs text-pretty">
        Los dueños técnicos se definen en la variable <code>PLATFORM_OWNER_EMAILS</code> del
        servidor y solo ellos ven esta sección. Tu propia cuenta se administra en{" "}
        <Link href="/superadmin/cuenta" className="hover:text-foreground underline underline-offset-4">
          Mi cuenta
        </Link>
        .
      </p>
    </>
  );
}
