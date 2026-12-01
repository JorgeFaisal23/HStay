import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ButtonLink } from "@/components/shared/button-link";
import { LocalTime } from "@/components/shared/local-time";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireSuperadmin } from "@/lib/auth/session";
import { getPlatformLog } from "@/server/superadmin/team-queries";

export const metadata: Metadata = { title: "Bitácora de plataforma" };

/** "Plataforma: alta de…" → "Alta de…": aquí todo es de la plataforma. */
function actionLabel(action: string) {
  const text = action.replace(/^Plataforma: /, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Props = { searchParams: Promise<{ pagina?: string }> };

export default async function PlatformLogPage({ searchParams }: Props) {
  await requireSuperadmin();
  const params = await searchParams;
  const requested = Number.parseInt(params.pagina ?? "1", 10);
  const page = Number.isFinite(requested) && requested > 0 ? requested : 1;

  const { entries, total, pages } = await getPlatformLog(page);

  return (
    <>
      <PageHeader
        title="Bitácora de plataforma"
        description="Lo que hizo el staff de la plataforma, en cualquier arrendadora, y las altas y bajas de superadministradores."
      />

      {entries.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title={page > 1 ? "No hay más movimientos" : "Aún no hay movimientos"}
          description={
            page > 1
              ? "Esta página está vacía. Vuelve a la primera para ver lo más reciente."
              : "Aquí aparecerá cada acción del staff: altas de arrendadoras, cambios de plan, soporte y cuentas de superadministrador."
          }
          actions={
            page > 1 ? (
              <ButtonLink href="/superadmin/bitacora" variant="outline">
                Ir a lo más reciente
              </ButtonLink>
            ) : null
          }
        />
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <Table className="min-w-2xl">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-32">Cuándo</TableHead>
                  <TableHead>Quién</TableHead>
                  <TableHead>Qué hizo</TableHead>
                  <TableHead>Arrendadora</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="text-muted-foreground align-top whitespace-nowrap">
                      <LocalTime value={entry.createdAt} format="dateTime" />
                    </TableCell>
                    <TableCell className="align-top">
                      {entry.user ? (
                        <>
                          <p className="font-medium">{entry.user.name}</p>
                          <p className="text-muted-foreground text-xs">{entry.user.email}</p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Script del servidor</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top whitespace-normal">
                      <p>{actionLabel(entry.action)}</p>
                      {entry.detail ? (
                        <p className="text-muted-foreground text-xs text-pretty">{entry.detail}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top">
                      {entry.organization ? (
                        <Link
                          href={`/superadmin/organizaciones/${entry.organization.id}`}
                          className="hover:text-foreground underline-offset-4 hover:underline"
                        >
                          {entry.organization.name}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Plataforma</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {pages > 1 ? (
              <nav
                aria-label="Páginas de la bitácora"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <p className="text-muted-foreground text-xs tabular-nums">
                  Página {Math.min(page, pages)} de {pages} · {total.toLocaleString("es-MX")} movimientos
                </p>
                <div className="flex gap-2">
                  {page > 1 ? (
                    <ButtonLink href={`/superadmin/bitacora?pagina=${page - 1}`} variant="outline">
                      <ChevronLeft className="size-4" aria-hidden />
                      Más recientes
                    </ButtonLink>
                  ) : null}
                  {page < pages ? (
                    <ButtonLink href={`/superadmin/bitacora?pagina=${page + 1}`} variant="outline">
                      Anteriores
                      <ChevronRight className="size-4" aria-hidden />
                    </ButtonLink>
                  ) : null}
                </div>
              </nav>
            ) : null}
          </CardContent>
        </Card>
      )}
    </>
  );
}
