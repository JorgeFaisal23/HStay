"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FormError } from "@/components/shared/form-field";
import { AccessDeliveryNotice } from "@/components/auth/access-delivery-notice";
import { createSuperadmin, type CreateSuperadminResult } from "@/server/superadmin/team-actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Creando…" : "Crear cuenta"}
    </Button>
  );
}

function NewSuperadminForm({ onDone }: { onDone: () => void }) {
  const [state, formAction] = useActionState<CreateSuperadminResult, FormData>(createSuperadmin, {});

  if (state.ok && state.delivery) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Cuenta creada</DialogTitle>
          <DialogDescription>
            Entra por /login. Quedó registrada en la bitácora de plataforma.
          </DialogDescription>
        </DialogHeader>
        <AccessDeliveryNotice delivery={state.delivery} />
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Cerrar
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <form action={formAction} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Agregar superadministrador</DialogTitle>
        <DialogDescription>
          Administra todas las arrendadoras y puede entrar en modo soporte. No podrá
          administrar al equipo de plataforma.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <Field label="Nombre completo" htmlFor="sa-name" required>
          <Input id="sa-name" name="name" required autoComplete="off" placeholder="Ana Ruiz" />
        </Field>
        <Field
          label="Correo"
          htmlFor="sa-email"
          required
          hint="Recibe un enlace para elegir contraseña o, sin correo configurado, verás una contraseña temporal."
        >
          <Input
            id="sa-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            placeholder="ana@ejemplo.com"
          />
        </Field>
        <Field label="Tu contraseña" htmlFor="sa-current" required hint="Para confirmar que eres tú.">
          <Input
            id="sa-current"
            name="currentPassword"
            type="password"
            required
            autoComplete="current-password"
          />
        </Field>
        <FormError message={state.error} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Submit />
      </DialogFooter>
    </form>
  );
}

/** Alta de un superadministrador. Solo para dueños técnicos. */
export function NewSuperadminDialog() {
  const [open, setOpen] = useState(false);
  // Cada apertura empieza con el formulario limpio.
  const [round, setRound] = useState(0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setRound((r) => r + 1);
      }}
    >
      <DialogTrigger
        render={
          <Button>
            <UserPlus className="size-4" aria-hidden />
            Agregar superadministrador
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <NewSuperadminForm key={round} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
