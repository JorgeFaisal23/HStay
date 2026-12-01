<!-- Plantilla de PR de HStay. La definición de terminado completa está en AGENTS.md. Borra las secciones que no apliquen (escribe "No aplica" si prefieres dejarlas). -->

## Qué cambia y por qué

<!-- Una o dos frases. El resultado primero. -->

**Ficha o issue:** <!-- docs/specs/NNN-slug.md o #NN -->

## Criterios de aceptación y dónde se prueban

| Criterio | Prueba o evidencia |
|---|---|
| <!-- Dado … cuando … entonces … --> | <!-- archivo de prueba, captura o paso manual --> |

## Pruebas corridas

<!-- Comandos y resultado. CI corre la suite completa; aquí lo que corriste mientras trabajabas. -->

## Interfaz

- [ ] No cambia la interfaz.
- [ ] Decisión tomada con la skill `impeccable` (subcomando usado: …).
- [ ] Lista de `DESIGN.md` §15 revisada.
- [ ] Capturas a 375 px y 1280 px, en claro y oscuro, adjuntas abajo.

## Base de datos

- [ ] Sin migración.
- [ ] Migración aditiva: <!-- nombre -->
- [ ] Migración que borra, renombra o transforma datos: aprobada por Jorge el <!-- fecha -->, con plan de datos y respaldo previo.

## Seguridad y aislamiento

<!-- Solo si toca acciones, permisos, sesión, dinero o concurrencia. -->

- [ ] Acción nueva con `require*Action`, cliente con alcance, `guards.ts` y prueba por rol y desde otra arrendadora.
- [ ] Escritura concurrente con candado dentro de la transacción y prueba que falla sin él.
- [ ] Modelo nuevo clasificado en `src/lib/db/scope.ts`.
- [ ] Requiere hilo revisor independiente (auth, permisos, aislamiento, dinero, migraciones o despliegue).

## Documentación

- [ ] Actualicé lo que cambia: README, `docs/`, `DESIGN.md`.
- [ ] Sin dependencias nuevas (o aprobada: <!-- cuál y por qué -->).

## Entrada de CHANGELOG

<!-- La copia el hilo de publicación a CHANGELOG.md. No edites CHANGELOG.md ni la versión en esta PR. -->

```markdown
### Añadido | Cambiado | Corregido | Seguridad | Eliminado | Obsoleto
- …
```

## Riesgos y pendientes

<!-- Lo que queda abierto, desviaciones de la ficha y decisiones que se necesitan. -->
