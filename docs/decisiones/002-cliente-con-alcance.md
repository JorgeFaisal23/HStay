# 002 · Aislamiento por arrendadora con un cliente de Prisma con alcance

**Estado:** Aceptada (registrada el 2026-11-30; implementada en v0.7.0).

## Contexto

Varias arrendadoras comparten una sola base. Un filtro olvidado en una consulta expondría datos personales y financieros de otro cliente.

## Decisión

Cada tabla de arrendadora lleva `organizationId`. Páginas y acciones usan solo `db`, un cliente de Prisma extendido que impone el filtro en lecturas, actualizaciones y borrados y estampa la arrendadora en las altas (`src/lib/db/scoped.ts`, reglas en `scope.ts`). Las llaves foráneas que llegan del navegador se verifican con `guards.ts`. Lo refuerzan una regla de ESLint, `architecture.test.ts` y `actions-isolation.int.test.ts`.

## Alternativas

- **Row Level Security de PostgreSQL:** defensa en la base aunque falle la app, pero exige `set_config` por transacción con el adaptador de Prisma y una migración delicada. Queda como mejora opcional (#19).
- **Llaves foráneas compuestas `(id, organizationId)`:** la base impediría hijos de otra arrendadora; migración amplia sobre datos reales. Opcional (#19).
- **Una base por arrendadora:** aislamiento total, pero multiplica migraciones, respaldos y costo.

## Consecuencias

- Depende de disciplina: SQL directo (`$executeRaw`, importador) queda fuera del alcance.
- Todo modelo nuevo debe clasificarse en `scope.ts`; toda acción nueva necesita prueba desde otra arrendadora (definición de terminado).
