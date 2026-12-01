import type { Metadata } from "next";
import { PiggyBank, Receipt, TrendingUp } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Amount } from "@/components/shared/amount";
import { ButtonLink } from "@/components/shared/button-link";
import { CURRENCY_LABELS, isCurrency } from "@/lib/currency";
import { PremiumGate } from "@/components/premium/premium-gate";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { requireOrgUser } from "@/lib/auth/session";
import { orgNow } from "@/lib/db/org-clock";
import { requireCurrentOrg } from "@/lib/org";
import { chartPalette } from "@/lib/brand";
import { getReportsData } from "@/lib/queries/reports";
import { moneyCompact, periodLabel, recentPeriods } from "@/lib/format";
import { ExportMenu } from "@/components/reports/export-menu";
import {
  IncomeVsExpensesChart,
  ProfitByBuildingChart,
  ServiceBreakdownChart,
} from "./report-charts";

export const metadata: Metadata = { title: "Reportes" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ moneda?: string }>;
}) {
  const { db } = await requireOrgUser(["OWNER", "ADMIN"]);
  const { moneda } = await searchParams;
  const [data, org, now] = await Promise.all([
    getReportsData(db, 6, isCurrency(moneda) ? moneda : undefined),
    requireCurrentOrg(),
    orgNow(db),
  ]);
  const currency = data.currency;
  // Colores concretos derivados de la marca: Recharts no resuelve var() en los
  // atributos del SVG.
  const colors = chartPalette(org.primaryColor);

  const net = data.totals.income - data.totals.expenses;
  const margin =
    data.totals.income === 0
      ? 0
      : Math.round((net / data.totals.income) * 100);

  return (
    <>
      <PageHeader
        title="Reportes"
        description="Rentabilidad, ocupación y gasto de tus propiedades a lo largo del tiempo."
        action={
          <ExportMenu
            enabled={org.plan === "PREMIUM"}
            months={recentPeriods(2, now).map((period) => ({
              period,
              label: periodLabel(period).toLowerCase(),
            }))}
          />
        }
      />

      <PremiumGate
        title="Reportes y analítica"
        description="Mide la rentabilidad real de cada propiedad, compara meses y detecta en qué se te va el dinero."
      >
        <div className="space-y-6">
          {/* Un reporte es de una sola moneda: sus gráficas no mezclan pesos con dólares. */}
          {data.currencies.length > 1 ? (
            <nav aria-label="Moneda del reporte" className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Propiedades en</span>
              {data.currencies.map((c) => (
                <ButtonLink
                  key={c}
                  href={`/reportes?moneda=${c}`}
                  variant={c === currency ? "default" : "outline"}
                  size="sm"
                  aria-current={c === currency ? "page" : undefined}
                >
                  {CURRENCY_LABELS[c]}
                </ButtonLink>
              ))}
            </nav>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Renta facturada (6 meses)"
              value={<Amount value={data.totals.income} currency={currency} compact />}
              hint={`${moneyCompact(data.totals.collected, currency)} efectivamente cobrados`}
              icon={TrendingUp}
              tone="brand"
            />
            <StatCard
              label="Gastos"
              value={<Amount value={data.totals.expenses} currency={currency} compact />}
              hint="Servicios y reparaciones aprobadas"
              icon={Receipt}
            />
            <StatCard
              label="Resultado neto"
              value={<Amount value={net} currency={currency} compact />}
              hint={`Margen del ${margin}%`}
              icon={PiggyBank}
            />
            <StatCard
              label="Ingreso por renta corta"
              value={<Amount value={data.totals.shortTermIncome} currency={currency} compact />}
              hint="Reservas confirmadas y completadas"
              icon={TrendingUp}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Ingresos contra gastos</CardTitle>
              <CardDescription>
                Renta facturada y gasto en servicios, mes a mes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <IncomeVsExpensesChart data={data.monthly} colors={colors} currency={currency} />
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Resultado por propiedad</CardTitle>
                <CardDescription>
                  Cuánto deja cada inmueble después de servicios.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ProfitByBuildingChart data={data.byBuilding} colors={colors} currency={currency} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>En qué se va el gasto</CardTitle>
                <CardDescription>
                  Distribución por tipo de servicio y reparaciones aprobadas.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ServiceBreakdownChart data={data.serviceBreakdown} colors={colors} currency={currency} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Detalle por propiedad</CardTitle>
            </CardHeader>
            <CardContent>
              <Table className="min-w-2xl">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Propiedad</TableHead>
                    <TableHead scope="col" className="text-right">Ingresos</TableHead>
                    <TableHead scope="col" className="text-right">Gastos</TableHead>
                    <TableHead scope="col" className="text-right">Neto</TableHead>
                    <TableHead scope="col" className="text-right">Margen</TableHead>
                    <TableHead scope="col" className="w-40 pl-4">Ocupación</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byBuilding.map((building) => (
                    <TableRow key={building.id}>
                      <TableCell className="font-medium">{building.name}</TableCell>
                      <TableCell className="text-right">
                        <Amount value={building.income} currency={currency} className="font-normal" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Amount value={building.expenses} currency={currency} className="font-normal" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Amount value={building.net} currency={currency} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {building.margin}%
                      </TableCell>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-2">
                          <Progress value={building.occupancy} className="flex-1" />
                          <span className="text-muted-foreground w-9 text-right text-xs tabular-nums">
                            {building.occupancy}%
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </PremiumGate>
    </>
  );
}
