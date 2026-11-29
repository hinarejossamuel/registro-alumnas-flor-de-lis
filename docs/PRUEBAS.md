# Suite de pruebas

## Cómo ejecutarla

```bash
npm install
npm test
```

Corre `vitest run` sobre `tests/*.test.ts`. Prueba el dominio puro (motor, persistencia, migración, restauración y conciliación), sin navegador.

- **Reloj fijo:** todas las pruebas usan `FIXED_NOW = 2026-12-01T10:00:00-03:00` (`tests/helpers.ts`). La semilla se arma con instantes fijos.
- **Fixture aislada:** el caso «cupo 8» usa un curso de prueba propio (`fixtureConfig`), que no reemplaza el catálogo comercial.
- **Adaptador local:** `memoryAdapter()` imita `localStorage`. `failingAdapter()` hace fallar `write()` igual que un `QuotaExceededError`.

## Resultados observados

Ejecución del 29/11/2026 en Windows 10, Node v26.13.1 y Vitest 2.1.8 (`npx vitest run --reporter=verbose`):

```
 ✓ tests/comandos.test.ts > Comandos repetidos (idempotencia) > mismo id y mismos datos: un único efecto y el mismo resultado
 ✓ tests/comandos.test.ts > Comandos repetidos (idempotencia) > mismo id con otros datos: rechazo sin escrituras
 ✓ tests/comandos.test.ts > Comandos repetidos (idempotencia) > reenviar el comando rechazado de la semilla devuelve el mismo rechazo
 ✓ tests/comandos.test.ts > Revisiones desactualizadas > editar con versión anterior a la vigente da conflicto y no escribe
 ✓ tests/comandos.test.ts > Revisiones desactualizadas > aprobar una propuesta sobre una ficha que cambió da conflicto
 ✓ tests/comandos.test.ts > Perfiles de demo aplicados en el motor > Auditor no cambia datos aunque invoque el motor directamente
 ✓ tests/comandos.test.ts > Perfiles de demo aplicados en el motor > Revisor no puede dar altas; Operación no puede decidir propuestas
 ✓ tests/comandos.test.ts > Perfiles de demo aplicados en el motor > una propuesta no mueve recursos y su creador no puede aprobarla
 ✓ tests/comandos.test.ts > Perfiles de demo aplicados en el motor > una corrección aprobada crea un ajuste vinculado sin reescribir antecedentes
 ✓ tests/persistencia.test.ts > Carga inicial > carga la semilla solo si no existe la clave propia
 ✓ tests/persistencia.test.ts > Carga inicial > si la clave existe pero está dañada no recarga la semilla ni la pisa
 ✓ tests/persistencia.test.ts > Fallo del adaptador local > fallo antes del commit: estado anterior intacto; reintentar con el mismo id guarda una sola operación
 ✓ tests/persistencia.test.ts > Migración v1 → v2 > conserva ids y cantidades, agrega revision 1 y listas vacías
 ✓ tests/persistencia.test.ts > Migración v1 → v2 > al cargar, la v1 se migra y recién después se reemplaza la copia
 ✓ tests/persistencia.test.ts > Migración v1 → v2 > una v1 con referencia inexistente deja intacto el estado previo
 ✓ tests/persistencia.test.ts > Rechazo de restauración inválida > acepta una copia v2 válida
 ✓ tests/persistencia.test.ts > Rechazo de restauración inválida > rechaza copia truncada
 ✓ tests/persistencia.test.ts > Rechazo de restauración inválida > rechaza ids repetidos
 ✓ tests/persistencia.test.ts > Rechazo de restauración inválida > rechaza referencias inválidas y versiones desconocidas
 ✓ tests/persistencia.test.ts > Rechazo de restauración inválida > rechaza una copia que supera el cupo
 ✓ tests/persistencia.test.ts > Conciliación y reloj fijo > detecta y muestra una diferencia entre fichas y eventos (no la oculta con cero)
 ✓ tests/persistencia.test.ts > Conciliación y reloj fijo > límites de período inclusivos en la zona configurada
 ✓ tests/persistencia.test.ts > Conciliación y reloj fijo > indicadores sin datos no muestran 0% ni promedio 0
 ✓ tests/cupo.test.ts > Reto «Cupo de estética y bajas con antecedentes» (fixture aislada, cupo 8) > con 8 de 8 activas rechaza la novena activa y no toca el estado
 ✓ tests/cupo.test.ts > Reto «Cupo de estética y bajas con antecedentes» (fixture aislada, cupo 8) > guardarla en espera (Consulta) mantiene 8 y no inventa asistencia ni pago
 ✓ tests/cupo.test.ts > Reto «Cupo de estética y bajas con antecedentes» (fixture aislada, cupo 8) > una baja libera el lugar sin borrar asistencias y la reactivación exige capacidad actual
 ✓ tests/cupo.test.ts > Semilla y caso de aceptación del catálogo > arranca con HIFU 4/4, Dermapen 5/6, Cosmetología 6/10 y concilia sin diferencias
 ✓ tests/cupo.test.ts > Semilla y caso de aceptación del catálogo > con HIFU completo, pasar a Baja a una alumna deja 1 lugar e inscribe a una Consulta
 ✓ tests/cupo.test.ts > Semilla y caso de aceptación del catálogo > Inscripta exige seña mayor que 0 y no mayor que el precio
 ✓ tests/cupo.test.ts > Semilla y caso de aceptación del catálogo > rechaza identificador repetido y email inválido
 ✓ tests/cupo.test.ts > Semilla y caso de aceptación del catálogo > archivar libera el lugar en los contadores y conserva la ficha
 ✓ tests/cupo.test.ts > Semilla y caso de aceptación del catálogo > abrir una nueva edición en la configuración reinicia el cupo sin tocar fichas

 Test Files  3 passed (3)
      Tests  32 passed (32)
```

Si cambiás el código, volvé a correr `npm test` y reemplazá este bloque con lo que observes. No declares aprobada una prueba que no ejecutaste.

## Qué no cubren estas pruebas automáticas

No hay pruebas de componentes ni de navegador (por ejemplo, Playwright). La interfaz se revisó a mano el 29/11/2026 en el navegador integrado, a 360 px y en escritorio:

- Login con perfil.
- Caso de aceptación de HIFU: Baja de Alumna 1 y luego Alumna 19 pasa a Inscripta.
- Error de seña 0 debajo del campo.
- Fallo de guardado simulado: el borrador se conserva y al reintentar queda un solo evento.
- Conciliación sin diferencias.
- Aprobación de PRO-001 como Revisor.
- Sin scroll horizontal a 360 px y sin errores en consola.
