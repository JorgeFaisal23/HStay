"use client";

import { useActionState, useState } from "react";
import { LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Field, FormError, NativeSelect } from "@/components/shared/form-field";
import { startSupportSession } from "@/server/superadmin/support";
import {
  SUPPORT_ACCESS_HINTS,
  SUPPORT_ACCESS_LABELS,
  SUPPORT_DURATION_HOURS,
  SUPPORT_REASON_MAX,
  SUPPORT_REASON_MIN,
} from "@/lib/support";
import { ROLE_LABELS } from "@/lib/labels";
import type { SupportAccess } from "@/lib/auth/jwt";
import type { SupportTargetGroup } from "@/server/superadmin/queries";
import type { ActionResult } from "@/lib/action-result";

const LEVELS: SupportAccess[] = ["READ", "EDIT"];

/**
 * Entrar a la arrendadora en modo soporte como una persona concreta: se elige
 * a quién, qué se puede hacer (Solo ver o Ver y editar) y el motivo.
 */
export function SupportEntry({
  orgId,
  name,
  disabled,
  groups,
  canEdit,
}: {
  orgId: string;
  name: string;
  disabled: boolean;
  groups: SupportTargetGroup[];
  /** Ver y editar: solo los dueños técnicos de la plataforma. */
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(startSupportSession, {});
  const [userId, setUserId] = useState("");
  const [access, setAccess] = useState<SupportAccess>("READ");
  const [reason, setReason] = useState("");

  const target = groups.flatMap((group) => group.users).find((user) => user.id === userId);
  const ready = Boolean(target) && reason.trim().length >= SUPPORT_REASON_MIN;
  const firstName = target?.name.split(" ")[0];

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="outline" disabled={disabled || groups.length === 0}>
            <LifeBuoy className="size-4" aria-hidden />
            Entrar como…
          </Button>
        }
      />
      <AlertDialogContent>
        <form action={action} className="space-y-4">
          <input type="hidden" name="orgId" value={orgId} />
          <input type="hidden" name="access" value={access} />
          <AlertDialogHeader>
            <AlertDialogTitle>Entrar a {name} como otra persona</AlertDialogTitle>
            <AlertDialogDescription>
              Verás la app tal como la ve esa persona, durante {SUPPORT_DURATION_HOURS} horas
              como máximo. Su dueño verá en su panel que entraste, como quién y el motivo.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <Field label="Como quién" htmlFor="support-user" required>
            <NativeSelect
              id="support-user"
              name="userId"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              required
            >
              <option value="" disabled>
                Elige una persona
              </option>
              {groups.map((group) => (
                <optgroup key={group.role} label={ROLE_LABELS[group.role]}>
                  {group.users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} · {ROLE_LABELS[group.role]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </NativeSelect>
          </Field>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Qué puedes hacer</legend>
            <RadioGroup
              value={access}
              onValueChange={(value) => setAccess(value as SupportAccess)}
              aria-label="Qué puedes hacer"
            >
              {LEVELS.map((level) => {
                const locked = level === "EDIT" && !canEdit;
                const id = `support-access-${level}`;
                return (
                  <Label
                    key={level}
                    htmlFor={id}
                    className="has-data-checked:border-primary has-data-checked:bg-brand-soft hover:bg-accent/60 flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors has-disabled:cursor-not-allowed has-disabled:opacity-60"
                  >
                    <RadioGroupItem id={id} value={level} disabled={locked} className="mt-0.5" />
                    <span className="space-y-0.5">
                      <span className="block text-sm font-medium">{SUPPORT_ACCESS_LABELS[level]}</span>
                      <span className="text-muted-foreground block text-xs">
                        {locked
                          ? "Solo los dueños técnicos de la plataforma pueden editar como otra persona."
                          : SUPPORT_ACCESS_HINTS[level]}
                      </span>
                    </span>
                  </Label>
                );
              })}
            </RadioGroup>
          </fieldset>

          <Field
            label="Motivo"
            htmlFor="support-reason"
            required
            hint={`Entre ${SUPPORT_REASON_MIN} y ${SUPPORT_REASON_MAX} caracteres. Ejemplo: "El dueño dice que no ve el pago de la unidad 2B".`}
          >
            <Textarea
              id="support-reason"
              name="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={SUPPORT_REASON_MAX}
              rows={3}
              required
            />
          </Field>
          <FormError message={state.error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={pending || !ready}>
              {pending ? "Entrando…" : firstName ? `Entrar como ${firstName}` : "Entrar"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
