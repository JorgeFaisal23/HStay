/**
 * Reglas del modo soporte (staff de HStay dentro de una arrendadora). Las
 * comparten la acción que lo abre, el formulario y los avisos.
 */

/** Cuánto dura una sesión de soporte antes de cerrarse sola. */
export const SUPPORT_DURATION_HOURS = 4;

export const SUPPORT_REASON_MIN = 10;
export const SUPPORT_REASON_MAX = 300;

/** Cuántos días ve la arrendadora el aviso de una sesión de soporte. */
export const SUPPORT_NOTICE_DAYS = 7;

/** Nombre de cada nivel del modo soporte, tal como lo elige el superadministrador. */
export const SUPPORT_ACCESS_LABELS = {
  READ: "Solo ver",
  EDIT: "Ver y editar",
} as const;

/** Qué implica cada nivel, en una línea. */
export const SUPPORT_ACCESS_HINTS = {
  READ: "Ves lo mismo que esa persona. Ningún botón guarda cambios.",
  EDIT: "Haces todo lo que esa persona puede hacer. Cada cambio queda a tu nombre.",
} as const;
