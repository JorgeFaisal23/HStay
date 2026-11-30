# Fichas de cambio

Una ficha por cambio que toque reglas de dinero, permisos, esquema o más de un módulo. La escribe un hilo de análisis (PR solo de docs), la aprueba Jorge si cambia comportamiento visible o reglas de negocio, y el hilo de implementación la cumple. Un error acotado puede ir directo con su issue.

- Nombre: `NNN-slug.md`, numeración consecutiva. Copia [`000-plantilla.md`](000-plantilla.md).
- Cada criterio de aceptación termina en una prueba o en una evidencia que la PR señala.
- Al integrarse la PR, la ficha pasa a estado "Implementada" con el enlace a la PR. No se borra: es el registro del porqué.
- Si la implementación se desvía de la ficha, la PR lo explica y la ficha se actualiza en la misma PR.
