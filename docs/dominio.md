# Dominio

Vocabulario, roles y reglas de negocio vigentes de HStay. Si una regla de aquí cambia, se cambia en la misma PR que el código. El porqué de cada regla está en la decisión citada o en el historial ([`historial/PLAN_FASE_OBSERVACIONES_HSTAY.md`](historial/PLAN_FASE_OBSERVACIONES_HSTAY.md), tabla "Decisiones y supuestos").

## Glosario

| Término | Significa | En el código |
|---|---|---|
| **Producto** | El software, HStay | `APP` en `src/lib/app.ts` (`APP.name`, nunca el nombre escrito a mano) |
| **Plataforma** | Quien opera HStay y administra las arrendadoras | Rol `SUPERADMIN`, rutas `/superadmin` |
| **Arrendadora** | El cliente de HStay: la empresa o persona que renta. CARCAR es una arrendadora, no el producto | `Organization` |
| **Arrendador** o **dueño** | El usuario dueño de la cuenta de una arrendadora | Rol `OWNER` |
| **Propietario** | Dueño de un inmueble que administra la arrendadora, distinto de ella | Rol `PROPERTY_OWNER`, `Building.ownerId` |
| **Propiedad** | Edificio o casa con una o varias unidades | `Building` (rutas `/edificios`) |
| **Unidad** | Lo que se renta: departamento, cuarto, casa | `Unit` |
| **Renta corta** | Unidad que se reserva por noches (huéspedes) | `Unit.status = SHORT_TERM`, `Booking` |
| **Contrato** | Renta de largo plazo de una unidad a un inquilino | `Lease` |
| **Cargo** | Lo que el inquilino debe en un periodo (renta del mes) | `RentCharge` |
| **Pago** | Dinero recibido contra un cargo; puede ser parcial | `RentPayment` |
| **Comprobante** | Foto que el inquilino envía; queda "por revisar" y **no confirma el pago** | `PaymentProof` ([decisión 006](decisiones/006-comprobante-no-confirma-pago.md)) |
| **Servicio** | Cuenta de agua, luz, gas, mantenimiento, de una unidad o de la propiedad con reparto | `ServiceAccount`, `ServiceCharge` |
| **Tarea** | Limpieza o reparación asignada al equipo | `Task` |
| **Gasto** | Costo de una reparación, pendiente de aprobación | `Expense` |
| **Entrega** | Dinero que la arrendadora entrega al propietario | `OwnerPayout` |
| **Usuarios contratados** | Cupo de cuentas activas de una arrendadora (dueño, equipo, inquilinos y propietarios); lo fija la plataforma | `Organization.maxUsers` |
| **Modo soporte** | Acceso temporal de la plataforma a una arrendadora como una persona de ella, en *Solo ver* o *Ver y editar* | `SupportSession` |
| **Barrido** | Proceso perezoso que termina contratos vencidos y marca cargos vencidos | `src/lib/db/sweep.ts` |

Ojo con los dos "dueños": `OWNER` es el arrendador; `PROPERTY_OWNER` es el propietario del inmueble.

## Roles y rutas

Fuente de verdad: [`src/lib/permissions.ts`](../src/lib/permissions.ts) (rutas) y las Server Actions (qué escribe cada rol). Toda cuenta activa de una arrendadora ocupa un usuario contratado.

| Rol | Etiqueta | Entra a | Inicio | Puede |
|---|---|---|---|---|
| `SUPERADMIN` | Superadministrador | Solo `/superadmin` | `/superadmin` | Crear arrendadoras, cambiar plan, suspender, cupo de usuarios, equipo de cada una. Ve conteos, no datos de operación, salvo en modo soporte. Ve la bitácora de plataforma (`/superadmin/bitacora`). Si su correo está en `PLATFORM_OWNER_EMAILS` (dueño técnico), además administra a los demás superadministradores en `/superadmin/equipo` |
| `OWNER` | Arrendador | Todo el panel, incluida `/configuracion` | `/hoy` | Todo: operación, marca, equipo, asignar propiedades a Captura |
| `ADMIN` | Administrativo | El panel salvo `/configuracion` | `/hoy` | Propiedades, servicios, cobros, inquilinos, reservas, tareas, propietarios. No marca ni equipo |
| `VIEWER` | Consulta | `/dashboard`, `/calendario`, `/cuenta` | `/dashboard` | Solo lectura. No ve "Hoy" (adeudos y nombres) |
| `OPERATIONS` | Operación | Solo `/operacion` | `/operacion` | Ver y cerrar sus tareas (foto, costo, comprobante). Sin cobros ni datos de inquilinos |
| `PROPERTY_OWNER` | Propietario | Solo `/propietario` | `/propietario` | Ver el estado de cuenta de sus propiedades. Sin nombres de inquilinos ni huéspedes |
| `CAPTURE` | Captura | Solo `/captura` | `/captura` | Alta, corrección y cancelación de reservas de las propiedades asignadas (`BuildingAccess`) |
| `TENANT` | Inquilino | Solo `/portal` | `/portal` | Su contrato, cargos, pagos, servicios; enviar comprobantes y reportar problemas |

Accesos: `/a/{slug}/login` con la marca de la arrendadora; `/login` genérico para cualquiera; el navegador recuerda la última arrendadora (cookie `app_org`). En modo soporte el superadministrador ve y navega como la persona que eligió (con su rol); no entra a la cuenta personal de ninguna vista ni a `/cambiar-contrasena`, y en *Solo ver* ninguna acción guarda cambios.

## Reglas vigentes

### Cuentas

- No hay registro público: la plataforma crea la arrendadora con su dueño; el dueño crea su equipo; el equipo crea inquilinos y propietarios.
- Con correo configurado, la persona recibe un enlace para elegir contraseña (vence en 7 días). Sin correo, quien hace el alta ve una contraseña temporal una sola vez.
- Contraseña temporal: al entrar se exige cambiarla antes de usar la app.
- Recuperación: enlace de 1 hora y un solo uso; la respuesta es la misma exista o no la cuenta.
- Cambiar la contraseña cierra las demás sesiones. Una sola sesión activa por usuario.
- Un inquilino puede no tener correo: queda sin acceso al portal y ocupa usuario contratado.
- El correo es único en toda la plataforma.

### Plan y cupo

- Plan gratuito: hasta 2 propiedades y 20 unidades. Premium: sin límite (`PLAN_LIMITS`, `src/lib/plans.ts`). Bajar de plan no borra nada.
- Exportar CSV es de Premium.
- Las cuentas no dependen del plan: el cupo es `maxUsers`, que cambia el superadministrador. Revisión de límites: #3.
- El plan lo cambia la plataforma, no el arrendador; no hay cobro automático de suscripciones.

### Contratos

- Un contrato nuevo se rechaza si la unidad está en mantenimiento, ya tiene contrato vigente o tiene reservas en esas fechas (bajo candado por unidad).
- **Renovar:** nuevo vencimiento y, si cambia, renta nueva para los cargos que aún no se generan.
- **Editar:** en un contrato vigente se corrigen inicio, renta, depósito y día de pago; los cargos ya generados no cambian.
- **Terminar:** con fecha de hoy o anterior termina ya y libera la unidad; con fecha futura, termina ese día. Se borran los cargos posteriores sin pagos; los adeudos se conservan.
- **Cancelar:** solo sin pagos registrados.
- Día de pago del 1 al 31; en meses cortos vence el último día.
- El barrido termina los contratos vencidos ("Vencimiento").

### Cargos, pagos y comprobantes

- Los cargos mensuales se generan a mano con "Generar cargos"; "Hoy" avisa cuando faltan. Generarlos solos es #4.
- Un cobro está vencido si su fecha pasó y no está pagado (por fecha, no solo por el estado que pone el barrido).
- Pagos parciales: cada pago es una fila; no se puede pagar más de lo que falta. "Deshacer" borra los pagos del cargo.
- Solo `registerPayment` (OWNER, ADMIN) confirma un pago. El comprobante del inquilino exige foto, queda "por revisar" y, al aprobarse (con monto ajustable), crea el pago una sola vez; rechazarlo exige motivo visible para el inquilino.
- El comprobante de un pago es opcional (pagos en efectivo).

### Reservas y tarifas

- Una reserva se rechaza si se cruza con otra confirmada o con un contrato vigente o en borrador; la salida de una puede ser la llegada de la siguiente.
- Las capturadas en HStay se editan y cancelan; las de Airbnb no (la integración es simulada, #8).
- Tarifas opcionales por noche, semana y mes por unidad. Total sugerido por bloques: 30 noches = mensual, 7 = semanal, resto por noche; si falta una tarifa se usa la siguiente más chica y las noches sueltas se prorratean. El total sigue editable.
- `Unit.baseRent` es siempre la renta mensual de contrato.

### "Hoy"

- Los pendientes se derivan de los datos en cada carga, sin tabla propia: resolver un asunto es cambiar el dato de origen.
- Ventanas: llegadas, salidas y entregas a 7 días; contratos por vencer a 60 (urgentes a 30).
- La limpieza sigue a la reserva: si la reserva se cancela, la limpieza también.
- Lo ven OWNER y ADMIN; la pantalla se titula "Hoy".

### Tareas y gastos

- Reparaciones las reportan el equipo y el inquilino (con foto). Se asignan solo a cuentas activas de Operación o del equipo de la misma arrendadora.
- Una reparación se cierra con foto, costo y comprobante; con costo genera un gasto de la unidad pendiente de aprobación. Aprobado (una sola vez, monto ajustable), entra en Cobros, Reportes y el CSV de gastos.

### Propietarios

- Cada propiedad puede tener un propietario distinto de la arrendadora, con una fecha de inicio de cuentas (por defecto, el mes en que se asigna).
- **Pendiente al propietario** = rentas cobradas (por fecha de pago) + reservas (por su total, en el mes de salida, sin canceladas) − reparaciones aprobadas − servicios incluidos en la renta − entregas, desde el inicio de cuentas. Sin comisión de administración.
- Una entrega no puede rebasar lo pendiente, ser anterior al inicio de cuentas ni futura (candado por propiedad).

### Servicios

- Recibos de la propiedad con reparto: partes iguales, por metros cuadrados o sin reparto (`src/lib/services/allocation.ts`).
- Al propietario se le descuentan solo los servicios de cuentas incluidas en la renta.

### Dinero

- Moneda por propiedad, sin conversión; los totales nunca mezclan monedas ([decisión 005](decisiones/005-moneda-sin-conversion.md)).
- Depósitos: solo se conoce el pactado en el contrato; se rotula como dinero del inquilino. Seguimiento: #6.

### Propiedades y unidades

- Eliminar solo se permite si nunca tuvieron contratos, reservas, servicios, tareas, gastos ni entregas; con historial se editan. Archivar está pendiente (#18).

### Plataforma

- Suspender una arrendadora saca de inmediato a todos sus usuarios y no borra nada.
- Cada cambio de la plataforma o del soporte queda en la bitácora (`AuditLog`) de la arrendadora; el dueño y su equipo administrativo ven quién entró en soporte en los últimos 7 días.

## Lo que todavía no existe

Rotulado "Próximamente" en la interfaz (`ComingSoonBadge`), sin datos inventados: plantillas y firma digital de contratos, y exportar reportes a PDF (el CSV sí existe). Las automatizaciones (recordatorios) no forman parte del producto. Backlog completo en [GitHub Issues](https://github.com/JorgeFaisal23/HStay/issues).
