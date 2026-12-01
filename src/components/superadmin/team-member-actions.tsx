"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FormError } from "@/components/shared/form-field";
import { AccessDeliveryNotice } from "@/components/auth/access-delivery-notice";
import type { AccessDelivery } from "@/server/auth/access";
import {
  forceSuperadminLogout,
  resetSuperadminAccess,
  setSuperadminActive,
} from "@/server/superadmin/team-actions";

type Member = { id: string; name: string; email: string | null; active: boolean; hasSession: boolean };

type Mode = "deactivate" | "reactivate" | "reset";

const COPY: Record<Mode, { title: string; description: string; confirm: string; busy: string }> = {
  deactivate: {
    title: "Desactivar a",
    description:
      "Sale en el acto, se cierra cualquier modo soporte que tenga abierto y no podrá volver a entrar hasta que lo reactives. Su historial se conserva.",
    confirm: "Desactivar",
    busy: "Desactivando…",
  },
  reactivate: {
    title: "Reactivar a",
    description:
      "Vuelve a entrar con la contraseña que tenía. Si no la recuerda, dale un acceso nuevo después.",
    confirm: "Reactivar",
    busy: "Reactivando…",
  },
  reset: {
    title: "Nuevo acceso para",
    description:
      "Recibe un enlace para elegir contraseña o, sin correo configurado, verás una contraseña temporal para entregarle. Su contraseña y su sesión actuales dejan de servir.",
    confirm: "Dar acceso nuevo",
    busy: "Procesando…",
  },
};

/**
 * Acciones sobre otra cuenta de superadministrador. Lo que da o quita acceso
 * pide la contraseña de quien actúa; cerrar sesión no.
 */
export function TeamMemberActions({ member }: { member: Member }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<Mode | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [delivery, setDelivery] = useState<AccessDelivery>();

  const open = (next: Mode) => {
    setMode(next);
    setPassword("");
    setError(undefined);
    setDelivery(undefined);
  };

  const logout = () =>
    startTransition(async () => {
      const result = await forceSuperadminLogout(member.id);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Sesión cerrada.");
      router.refresh();
    });

  const confirm = () =>
    startTransition(async () => {
      if (!mode) return;
      setError(undefined);
      if (mode === "reset") {
        const result = await resetSuperadminAccess(member.id, password);
        if (result.error || !result.delivery) {
          setError(result.error ?? "No se pudo dar el acceso nuevo.");
          return;
        }
        setDelivery(result.delivery);
        router.refresh();
        return;
      }
      const result = await setSuperadminActive(member.id, mode === "reactivate", password);
      if (result.error) {
        setError(result.error);
        return;
      }
      setMode(null);
      toast.success(mode === "reactivate" ? "Acceso reactivado." : "Acceso desactivado.");
      router.refresh();
    });

  const copy = mode ? COPY[mode] : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" disabled={pending} aria-label={`Acciones para ${member.name}`}>
              <MoreHorizontal className="size-4" aria-hidden />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={!member.hasSession} onClick={logout}>
            Cerrar su sesión
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!member.active || !member.email} onClick={() => open("reset")}>
            Dar acceso nuevo
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {member.active ? (
            <DropdownMenuItem onClick={() => open("deactivate")}>Desactivar acceso</DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => open("reactivate")}>Reactivar acceso</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={mode !== null} onOpenChange={(next) => (next ? null : setMode(null))}>
        <DialogContent className="sm:max-w-md">
          {copy ? (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {copy.title} {member.name}
                </DialogTitle>
                <DialogDescription>
                  {delivery ? "Listo. Quedó registrado en la bitácora de plataforma." : copy.description}
                </DialogDescription>
              </DialogHeader>
              {delivery ? (
                <AccessDeliveryNotice delivery={delivery} />
              ) : (
                <div className="space-y-4">
                  <Field label="Tu contraseña" htmlFor={`step-up-${member.id}`} required hint="Para confirmar que eres tú.">
                    <Input
                      id={`step-up-${member.id}`}
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </Field>
                  <FormError message={error} />
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setMode(null)}>
                  {delivery ? "Cerrar" : "Cancelar"}
                </Button>
                {delivery ? null : (
                  <Button
                    type="submit"
                    variant={mode === "deactivate" ? "destructive" : "default"}
                    disabled={pending || password.length === 0}
                  >
                    {pending ? copy.busy : copy.confirm}
                  </Button>
                )}
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
