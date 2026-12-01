import { LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/shared/callout";
import { LocalTime } from "@/components/shared/local-time";
import { endSupportSession } from "@/server/superadmin/support";
import { ROLE_LABELS } from "@/lib/labels";
import { SUPPORT_ACCESS_LABELS } from "@/lib/support";
import type { EffectiveSession } from "@/lib/auth/jwt";

/**
 * Barra fija mientras el staff de la plataforma da soporte: recuerda en qué
 * arrendadora está, como quién, qué puede hacer, hasta cuándo, y le da la
 * salida. Va en todas las vistas (panel, portal, operación, propietario,
 * captura); fuera de soporte no pinta nada.
 */
export function SupportBanner({ session, orgName }: { session: EffectiveSession; orgName: string }) {
  const { support } = session;
  if (!support || !session.supportSessionId) return null;

  const access = support.access ?? "EDIT";
  const expiresAt = new Date(support.expiresAt * 1000);

  return (
    <Callout tone="warning" variant="banner" icon={LifeBuoy}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p>
          <strong className="font-medium">Modo soporte</strong> en {orgName}
          {support.target ? (
            <>
              , como <strong className="font-medium">{support.target.name}</strong> (
              {ROLE_LABELS[support.target.role]})
            </>
          ) : null}
          . <strong className="font-medium">{SUPPORT_ACCESS_LABELS[access]}</strong>:{" "}
          {access === "READ"
            ? "no puedes hacer cambios."
            : "lo que cambies queda en su bitácora a tu nombre."}{" "}
          {/* Sin punto final: la hora ya puede terminar en "p.m." */}
          Termina a las <LocalTime value={expiresAt} />
        </p>
        <form action={endSupportSession}>
          <Button type="submit" size="sm" variant="outline">
            Terminar soporte
          </Button>
        </form>
      </div>
    </Callout>
  );
}
