import { NativeSelect } from "@/components/shared/form-field";
import { timeZoneLabel, timeZoneOptions } from "@/lib/time-zones";

/**
 * Selector de zona horaria (nativo, como todos los selects de formulario).
 * Con `inheritFrom`, la primera opción es "Igual que la arrendadora" y se envía
 * vacía: la propiedad sigue a la arrendadora si esta cambia de zona.
 */
export function TimeZoneSelect({
  id,
  name,
  defaultValue,
  inheritFrom,
}: {
  id: string;
  name: string;
  defaultValue?: string | null;
  /** Zona de la arrendadora: agrega la opción "Igual que la arrendadora". */
  inheritFrom?: string;
}) {
  return (
    <NativeSelect id={id} name={name} defaultValue={defaultValue ?? ""}>
      {inheritFrom ? (
        <option value="">Igual que la arrendadora</option>
      ) : null}
      {timeZoneOptions(defaultValue).map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.zones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {/* Con el select cerrado no se ve el grupo: la opción dice el país. */}
              {timeZoneLabel(zone.id)}
            </option>
          ))}
        </optgroup>
      ))}
    </NativeSelect>
  );
}
