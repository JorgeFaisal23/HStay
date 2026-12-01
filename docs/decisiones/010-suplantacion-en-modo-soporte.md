# 010 · Suplantación en modo soporte

**Estado:** Aceptada por Jorge el 2026-12-01 (tarjeta de decisión: "Ver: todos. Editar: dueños técnicos").

## Contexto

Jorge pidió que el superadministrador pueda entrar a cualquier arrendadora como cualquier persona de ella (cualquier rol), ver y hacer lo que esa persona puede hacer, y elegir antes de entrar qué le está permitido. Ya existía el modo soporte (v0.15.0): entraba siempre como Administrativo, 4 horas, con motivo y aviso a la arrendadora.

## Decisión

1. **Se amplía el modo soporte, no se crea otro mecanismo.** `SupportSession` gana `targetUserId` (la persona) y `access` (`READ` o `EDIT`). Migración aditiva; las sesiones anteriores quedan sin persona y con `EDIT`, que es lo que eran.
2. **Dos niveles, elegidos al entrar:** *Solo ver* (ninguna Server Action pasa: lo impone `requireUserAction`) y *Ver y editar* (todo lo que la persona puede hacer). Sin permisos por área.
3. **Quién:** *Solo ver* lo abre cualquier superadministrador; *Ver y editar*, solo los dueños técnicos (`PLATFORM_OWNER_EMAILS`, misma regla que la sección Equipo).
4. **Identidad y autoría separadas.** La sesión efectiva toma el `sub`, nombre, correo y rol de la persona, para que "mis tareas", "mis propiedades" o "mi contrato" den lo mismo que a ella. Lo que se hace se firma con `actorId` (el superadministrador): bitácora y campos "registrado por", "revisado por", "reportado por", etc.
5. **Siempre bloqueado:** la cuenta personal de cada vista y el cambio de contraseña; el panel de plataforma mientras dura.
6. Se revalida en cada petición: fila abierta, misma persona y nivel que el token, persona activa, en esa arrendadora y con el mismo rol.

## Alternativas

- **Permisos por área** (pagos, contratos, equipo…): más fino, pero obliga a clasificar cada acción y a mantener esa clasificación. Se puede añadir después sobre `access`.
- **Firmar como la persona suplantada:** la bitácora mentiría sobre quién hizo el cambio.
- **Iniciar una sesión real de la persona:** le cerraría su sesión (sesión única por usuario) y perdería el rastro del superadministrador.

## Consecuencias

- Cada Server Action que firma algo usa `session.actorId`; las que filtran por la persona usan `session.sub`. Una acción nueva debe elegir bien (ver `docs/arquitectura.md`).
- Inicio y fin quedan en la bitácora de la arrendadora (`Como Ana López (Inquilino) · Solo ver · motivo`) y, por ser de un superadministrador, en la de plataforma.
