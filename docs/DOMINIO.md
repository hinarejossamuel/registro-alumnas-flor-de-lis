# Especificación de dominio

Registro de alumnas de cursos con cupo. Clínica Dermatoestética Flor de Lis (alias del negocio). Todos los datos son sintéticos.

## Entidades y relaciones

| Entidad | Id | Qué guarda | Relaciones |
|---|---|---|---|
| **Curso** (configuración) | `hifu`, `dermapen`… | nombre, duración, precio, cupo, edición | Fijo en `src/config/courses.ts`. No se crea desde la app. |
| **Alumna** (entidad principal) | `ALU-001` | identificador («Alumna 7»), email, curso, turno, seña, estado, observaciones, versión | 0..1 curso. Tiene N asistencias, N eventos, N propuestas. |
| **Asistencia** | `ASI-001` | alumna, curso, fecha | Pertenece a 1 alumna. Nunca se borra (ni con Baja ni con Archivar). |
| **Comando** | `CMD-…` | id, tipo, entidad, actor de demo, instante, revisión esperada, datos, resultado | Produce 0 o 1 evento. |
| **Evento** | `EVT-0001` | comando origen, alumna, propuesta (si es ajuste), perfil, motivo, versión anterior y nueva, efecto | Pertenece a 1 comando y 1 alumna. Solo se agregan. |
| **Propuesta** | `PRO-001` | alumna, versión de partida, cambios, motivo, creador, decisión, decisor, evento del ajuste | Apunta a 1 alumna. Si se aprueba, apunta al evento `correccion`. |
| **Línea base** | — | estado de cada alumna en la revisión 1 | Punto de partida para reconstruir desde eventos. |

### Qué es dato, qué es cálculo y qué es instantánea

- **Dato editable:** identificador, email, curso, turno, seña, estado, observaciones.
- **Cálculo derivado (nunca se guarda):** lugares ocupados, libres, contadores por estado, % de ocupación, seña promedio. Se recalculan siempre desde las fichas. No hay contadores aparte que puedan divergir. Los ids correlativos también se derivan del máximo existente.
- **Instantánea histórica:** `priceAtEnrollment` (precio congelado al inscribirse), `courseEdition` (edición del curso a la que pertenece), y `before` / `after` de cada evento.

## Estados

| Estado | ¿Ocupa lugar? | Tipo de uso | Siguiente con «Avanzar estado» |
|---|---|---|---|
| Consulta | No (en espera) | — | Inscripta (exige curso, seña > 0 y lugar libre) |
| Inscripta | **Sí** | Reservado | Cursando |
| Cursando | **Sí** | En uso (consumo físico) | Egresada |
| Egresada | No (lo liberó) | — | — |
| Baja | No (lo liberó) | — | Se puede **Reactivar** → Inscripta, si hay lugar ahora |

- La **Baja** se elige a mano desde Consulta, Inscripta o Cursando.
- **Archivar** es independiente del estado: oculta la ficha del listado y de los contadores (libera el lugar si lo ocupaba), sin borrar asistencias ni historial. **Reactivar** la vuelve a mostrar y exige capacidad si su estado ocupa lugar.
- Desde «Editar» solo se permiten las mismas transiciones hacia adelante. Para volver atrás (por ejemplo, Egresada → Cursando) se usa **Proponer corrección**, que decide un Revisor.

## Unidades y reglas de cálculo

- Dinero: pesos argentinos enteros, sin centavos. Se muestra con formato `es-AR` ($150.000).
- Fechas: `yyyy-mm-dd` en la zona `America/Argentina/Buenos_Aires`. Los períodos del historial son **inclusivos** en ambos extremos.
- `ocupa(alumna) = no archivada ∧ estado ∈ {Inscripta, Cursando} ∧ curso existe ∧ edición de la alumna = edición vigente del curso`.
- `ocupados(curso) = cantidad de alumnas que ocupan en ese curso`. `libres = cupo − ocupados`. `completo ⇔ ocupados ≥ cupo`.
- Seña: entero entre 0 y el precio (el congelado si ya se inscribió; si no, el vigente). Inscripta y Cursando exigen seña > 0. Sin curso, la seña es 0.
- Precio: se congela al entrar al ciclo de inscripción (Consulta/Baja → Inscripta) o al cambiar de curso. Los cálculos nuevos usan la configuración vigente.
- Nueva edición: subir `edition` de un curso en la configuración reinicia su cupo. Las fichas de la edición anterior se conservan, pero dejan de ocupar.
- Indicadores: si el denominador es 0 se muestra «Sin datos», nunca 0% ni promedio 0.

## Reto: «Cupo de estética y bajas con antecedentes»

> Las alumnas activas consumen plazas y las de espera no. Una baja archiva la relación sin borrar asistencias y su reactivación exige capacidad actual.

Cómo se resuelve:

1. **Activas vs. espera.** Solo Inscripta y Cursando cuentan (`occupiesSeat`). Una Consulta es la lista de espera: se puede cargar aunque el curso esté completo, y no crea asistencias ni pagos.
2. **Baja con antecedentes.** La Baja cambia el estado y libera el lugar en el mismo evento. Las asistencias (`ASI-…`), los eventos anteriores y el precio congelado quedan intactos. Ningún registro confirmado se borra físicamente.
3. **Reactivación con capacidad actual.** «Reactivar» vuelve a validar el cupo **en ese momento**: no reserva el lugar que tenía antes. Si otra alumna lo tomó, se rechaza con «Curso completo».
4. **Validación en el motor.** Todas las reglas viven en `src/domain/engine.ts` (funciones puras), no en los componentes. La pantalla usa las mismas funciones para avisar antes, pero el motor vuelve a validar.

### Por qué la operación se confirma o se rechaza completa

Cada comando se evalúa contra el estado confirmado y produce **un estado nuevo entero** (ficha + evento + registro del comando + revisión), o un rechazo. Nunca se escribe a medias:

- Si falla una regla (cupo, seña, transición, versión desactualizada, permiso), el motor devuelve el error y el estado de entrada queda tal cual (el motor no muta).
- Si la regla pasa pero falla `localStorage.setItem`, el estado en memoria no se reemplaza. El formulario conserva lo escrito y el mismo id de comando para reintentar.
- Recién después de guardar se muestra el éxito.

Si se pudiera aplicar a medias (por ejemplo, la ficha pasa a Inscripta pero el evento no se guarda), el contador del panel y el historial dejarían de coincidir. Eso es justo lo que la conciliación tiene que detectar.

## Trazabilidad

- **Comando:** `id`, `type`, `entity`, `entityId`, `actor` (actor sintético de demo), `at`, `expectedVersion`, `data`, `status`, `revision`, `fingerprint`, `result`.
- **Idempotencia:** el mismo id con los mismos datos devuelve el resultado guardado sin efecto nuevo. El mismo id con otros datos se rechaza (`ID_REUTILIZADO`) sin escribir.
- **Evento:** `commandId`, `before`/`after` (versión anterior y nueva), `effect` (cambio de estado, ± lugares por curso, diferencia de seña, archivo), `reason`, `profile`, `revision`, `proposalId`.
- **Propuesta:** creador y decisor sintéticos distintos (el motor rechaza `AUTOAPROBACION`). No mueve recursos hasta aprobarse. Si la ficha cambió desde la versión de partida, no se puede aprobar.
- **Perfiles de demo:** Operación (alta, edición, avance, baja, archivo, reactivación, propuestas), Revisor (propuestas y decisiones, nunca las propias), Auditor (solo lectura). Se aplica en `PERMISSIONS` del motor, no solo ocultando botones. **No es seguridad real.**
