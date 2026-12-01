# 001 · Sesión propia con JWT en vez de NextAuth

**Estado:** Aceptada (registrada el 2026-11-30; tomada antes de v0.7.0).

## Contexto

HStay solo necesita acceso por credenciales (correo y contraseña), con roles y una sesión que funcione igual en el proxy (runtime Edge) y en las Server Actions. NextAuth para esta versión de Next estaba en beta.

## Decisión

Un JWT HS256 firmado con `jose` en cookie `httpOnly` (`src/lib/auth/`), revalidado contra la base en cada petición (`requireUser*`): cuenta activa, sesión única, arrendadora no suspendida, contraseña temporal y modo soporte.

## Alternativas

- **NextAuth / Auth.js:** más proveedores, pero dependencia en beta y más superficie para un caso de solo credenciales.
- **Sesiones en base de datos sin JWT:** el proxy Edge no puede consultar la base en cada petición con el mismo cliente.

## Consecuencias

- Unas 60 líneas propias que hay que mantener y probar (`jwt.test.ts`, `accounts.int.test.ts`).
- Agregar inicio de sesión con Google u otro proveedor requeriría revisar esta decisión.
- `src/lib/auth/jwt.ts` es archivo caliente.
