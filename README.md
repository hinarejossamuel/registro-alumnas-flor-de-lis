# Flor de Lis · Registro de alumnas y cupos

Herramienta interna para que la Clínica Dermatoestética Flor de Lis (alias del negocio, Mar del Plata) lleve a las alumnas de sus cursos. Cada ficha tiene su estado y el panel muestra cuántos lugares quedan en cada curso, sin contar a mano.

Es una demo local: React + Tailwind CSS, persistencia en `localStorage` y datos 100 % sintéticos.

- **URL de previsualización:** https://hinarejossamuel.github.io/registro-alumnas-flor-de-lis/ (clave `florDeLis2026`)
- **Repositorio:** https://github.com/hinarejossamuel/registro-alumnas-flor-de-lis
- **Especificación de dominio:** [docs/DOMINIO.md](docs/DOMINIO.md)
- **Pruebas y resultados observados:** [docs/PRUEBAS.md](docs/PRUEBAS.md)

## Cómo correrlo localmente

Requiere Node 18 o superior.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # suite de dominio (Vitest)
npm run build    # chequeo de tipos + build de producción en dist/
```

### Publicación

Cada push a `main` corre las pruebas, compila y publica en GitHub Pages con el workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml). El build usa `base: '/registro-alumnas-flor-de-lis/'` (ver `vite.config.ts`). Si el repo cambia de nombre, ajustá ese valor.

Entrá con la clave **`florDeLis2026`** y elegí un perfil de demo (Operación, Revisor o Auditor).

> La clave y los perfiles **no son autenticación real**: están escritos en el código y solo sirven para mostrar el flujo. La pantalla de entrada lo aclara.

## Configuración

### Cambiar la clave del panel

Editá `PANEL_KEY` en [`src/config/app.ts`](src/config/app.ts) y recargá la app.

### Editar la lista de cursos, su cupo y su precio

Editá [`src/config/courses.ts`](src/config/courses.ts). Cada curso tiene `id`, `name`, `format`, `price` (pesos enteros), `capacity` (cupo) y `edition`.

- **Cambiar el cupo o el precio:** cambiá el número. El precio nuevo se usa en las inscripciones nuevas; las que ya estaban conservan su precio congelado.
- **Abrir una nueva edición (reiniciar el cupo):** subí `edition` (por ejemplo, de 1 a 2). Las alumnas de la edición anterior dejan de ocupar lugar, pero conservan ficha, asistencias e historial.
- **No cambies el `id`** de un curso que ya tiene alumnas: las fichas lo referencian y una copia con referencias inválidas se rechaza al restaurar.

### Qué estados ocupan lugar

| Estado | ¿Ocupa lugar? |
|---|---|
| Consulta | No (lista de espera) |
| Inscripta | **Sí** (lugar reservado) |
| Cursando | **Sí** (lugar en uso) |
| Egresada | No |
| Baja | No |

Archivar una ficha también libera su lugar y la saca de los contadores, sin borrarla.

## Datos y almacenamiento

- **Clave propia:** todo se guarda en `localStorage["flordelis-cursos:datos"]` como una instantánea versionada (`schemaVersion: 2`, `revision`, alumnas, asistencias, eventos, comandos, propuestas y línea base). La sesión (perfil elegido) va en `sessionStorage["flordelis-cursos:sesion"]`. La app no lee ni escribe otras claves.
- **Primera carga:** si la clave no existe, se cargan los datos sintéticos. Si existe pero está dañada, la app **no** la pisa ni recarga la semilla: lo avisa y ofrece descargar lo guardado o restaurar a mano.
- **Restaurar los datos de ejemplo:** Ajustes → «Restaurar datos de prueba» (con confirmación). Solo reemplaza la clave propia. También podés borrar `flordelis-cursos:datos` desde las DevTools y recargar.
- **Aviso de guardado:** si `localStorage` falla (cuota llena, modo privado), aparece un aviso rojo arriba. El estado anterior y el formulario se conservan para reintentar. En Ajustes podés simular el fallo.

### Cómo se preparan los datos sintéticos

Están en [`src/domain/seed.ts`](src/domain/seed.ts):

1. **Línea base (revisión 1):** Alumna 1 a Alumna 20, con emails `alumnaN@ejemplo.test`, sin nombres reales ni datos de salud.
2. **5 comandos aplicados** con el motor real y reloj fijo (revisiones 2 a 6). Explican el estado inicial:
   - `CMD-0001`: alta de Alumna 21 como Consulta.
   - `CMD-0002`: Alumna 4 pasa a Inscripta, y HIFU queda completo (4/4).
   - `CMD-0003`: Baja de Alumna 18 en Depilación definitiva. Libera el lugar y conserva sus 2 asistencias.
   - `CMD-0004`: Alumna 17 egresa de Aparatología Estética.
   - `CMD-0005`: Alumna 9 completa la seña.
3. **1 comando rechazado** (`CMD-0006`, Alumna 19 pide HIFU → «Curso completo»), sin evento de dominio.
4. **2 propuestas:** `PRO-001` pendiente (cambio de turno de Alumna 12) y `PRO-002` rechazada por el Revisor. Creador y decisor son actores distintos.

La semilla se guarda ya resuelta: los comandos **no se vuelven a ejecutar** al cargar.

**Estado inicial:** HIFU 4/4 (completo), Dermapen 5/6, Cosmetología 6/10, dos Egresadas en Aparatología, una Baja en Depilación, tres Consultas sin curso confirmado y Exosomas vacío.

**Para reemplazarlos:** editá `BASE_STUDENTS`, `ATTENDANCE` y los comandos de `buildSeed()`. Después corré `npm test`, que verifica que la semilla concilie sin diferencias, y usá «Restaurar datos de prueba».

> **Nota sobre la cantidad de alumnas.** El briefing pide «14 alumnas», pero también 4 en HIFU, 5 en Dermapen, 6 en Cosmetología, 2 Egresadas, 1 Baja y 3 Consultas, que suman 20. Priorizamos los números del panel, que son los que se ven y se verifican. Por eso la semilla tiene Alumna 1 a Alumna 20, más Alumna 21 creada por `CMD-0001`. Si se prefieren 14, basta con ajustar `BASE_STUDENTS`.

## Recorrido de demostración por etapas

1. **Entrada.** Clave `florDeLis2026`, perfil **Operación**. Leé el aviso de que no es autenticación real.
2. **Panel.** HIFU 25D MAX muestra «Curso completo» en rojo con 0 libres. Abajo están los contadores por estado y los indicadores.
3. **Escenario del viernes.** En Alumnas, «Editar» a Alumna 19 → curso HIFU, estado Inscripta, seña 40000 → el formulario bloquea con «Curso completo». Guardala como Consulta: queda en espera y el panel sigue en 4/4.
4. **Baja que libera lugar.** En la ficha de Alumna 1 (HIFU), «Dar de baja» → confirmar. El panel muestra 1 lugar libre al instante. Sus asistencias e historial quedan.
5. **Inscribir en el lugar liberado.** «Editar» a Alumna 19 → HIFU, Inscripta, seña 40000 → se guarda. HIFU vuelve a 4/4.
6. **Validaciones.** «Nueva alumna» con identificador `Alumna 3` y email `sin-arroba`: los errores aparecen debajo de cada campo. Inscripta con seña 0 o mayor al precio también se rechaza.
7. **Filtros.** Curso = Dermapen + estado = Inscripta + búsqueda «8»: los tres filtros se combinan. «Exportar CSV» baja exactamente esas filas.
8. **Archivar.** Archivá una Inscripta: pide confirmación y el panel libera el lugar. Con «Incluir archivadas y bajas» la ves de nuevo y podés «Reactivar» (solo si hay lugar).
9. **Propuesta.** «Proponer corrección» sobre una ficha. La propuesta no mueve el cupo.
10. **Revisor.** «Cambiar perfil» → Revisor → Propuestas. Aprobá `PRO-001`: se crea un evento `correccion` vinculado y el historial anterior queda intacto. Una propuesta propia no se puede aprobar.
11. **Auditor.** Entrá como Auditor: no hay botones de cambio. Historial y Control son de solo lectura.
12. **Historial.** Filtrá por registro y período (inclusivo). Cada evento muestra id, comando, fecha, perfil, motivo, versión anterior y nueva, y efecto.
13. **Control.** La conciliación compara fichas, eventos, panel y exportación por curso y por estado. Debería decir «sin diferencias».
14. **Fallo y recuperación.** Ajustes → «Hacer fallar el guardado». Cargá una alumna: aparece el aviso y el formulario conserva lo escrito. Desactivá la simulación desde el mismo aviso → «Reintentar guardado» guarda una sola vez.
15. **Copia JSON.** En el pie: «Descargar copia». Después «Restaurar desde una copia» con ese archivo (válido) y con uno editado a mano con un id repetido (se rechaza completo, sin tocar nada).
16. **Recarga.** F5: los datos siguen ahí.

## Conciliación manual de un caso completo (HIFU 25D MAX, cupo 4)

| Paso | Fuente | Ocupados HIFU | Señas HIFU |
|---|---|---|---|
| Línea base (rev. 1) | Alumna 1, 2 y 3 Inscriptas; Alumna 4 en Consulta con seña | 3 | $50.000 + $50.000 + $75.000 + $50.000 = **$225.000** |
| `EVT-0002` / `CMD-0002` (rev. 3) | Alumna 4: Consulta → Inscripta; efecto `HIFU +1` | 3 + 1 = **4** | sin cambio ($225.000) |
| `CMD-0006` (rechazado) | Alumna 19 → Inscripta en HIFU: «Curso completo», sin evento | **4** | sin cambio |
| Recorrido, paso 4 | Baja de Alumna 1; efecto `HIFU −1` | **3** | sin cambio (la seña queda como antecedente) |
| Recorrido, paso 5 | Alumna 19: Consulta → Inscripta, seña $40.000; efecto `HIFU +1`, seña `+$40.000` | **4** | $265.000 |

Cómo verificarlo en la app:

1. **Panel:** HIFU 4/4.
2. **Control:** fila HIFU con fichas 4, eventos 4, panel 4 y exportación 4.
3. **CSV:** filtrá por HIFU con «Incluir archivadas y bajas» y exportá. Hay 5 filas: 4 con `ocupa_lugar = si` y Alumna 1 con `no`. La suma de la columna `sena` da $265.000.
4. **Historial:** filtrá por Alumna 1. El evento de Baja muestra la versión anterior (Inscripta, v1) y la nueva (Baja, v2).

Total general de señas de la semilla: **$1.790.000**, igual por fichas y por eventos (línea base + `depositDelta`).

## Decisiones de diseño

- **Motor de reglas puro** (`src/domain/engine.ts`): recibe estado + comando y devuelve un estado nuevo o un rechazo. La UI y las pruebas usan el mismo motor. Los permisos de perfil también se validan ahí.
- **Comandos y eventos:** cada cambio es un comando con id. El mismo id con los mismos datos es idempotente; con otros datos se rechaza. Cada comando aplicado genera un evento inmutable con antes/después y efecto.
- **Sin contadores guardados:** cupos y totales siempre se derivan de las fichas. La conciliación los reconstruye además desde la línea base + eventos y los compara con el panel y el CSV.
- **Versión por ficha** (`version`) como «revisión esperada»: una edición sobre una versión vieja da conflicto explícito.
- **Una sola escritura por operación,** y el éxito se muestra recién después de guardar. Un fallo conserva estado, borrador e id de operación.
- **Rechazos de regla no se persisten:** el criterio pide «ninguna escritura». El comando rechazado de la semilla está solo como antecedente de ejemplo.
- **Baja ≠ Archivar:** la Baja es un estado de negocio; Archivar es ocultar del día a día. Ninguna de las dos borra.
- **Mobile first:** tarjetas en lugar de tablas en las vistas principales; probado a 360 px. Se usa con teclado (diálogos nativos `<dialog>`, foco visible, Escape cierra).
- **Identidad:** rosa empolvado `#C98A9B` sobre crema `#FBF6F2`, ciruela `#5B2A4A` para títulos, rojo `#D94F4F` reservado para «Curso completo» y errores. Playfair Display para títulos y Lato para texto.

## Limitaciones de la demo

- `localStorage` es de un solo navegador: no sincroniza entre computadoras ni ofrece exclusión simultánea entre pestañas o equipos.
- La clave y los perfiles no son seguridad. Cualquiera con las DevTools puede cambiar datos.
- Los cursos se editan en el código, no desde la app.
- No hay cierres de período ni carga de asistencias desde la interfaz: las asistencias vienen en la semilla para demostrar que la Baja las conserva.
- No hay pruebas automáticas de interfaz (ver [docs/PRUEBAS.md](docs/PRUEBAS.md)).
- Kodarvia se encarga del backend, las conexiones reales, el dominio, las políticas legales y la puesta en producción.

## Estructura

```
src/
  config/      courses.ts (catálogo), app.ts (clave, claves de almacenamiento, perfiles)
  domain/      types, rules (cálculos), engine (motor), storage (adaptador + commit),
               backup (validación y migración v1→v2), seed, reconcile, csv
  state/       store.tsx (contexto React sobre el motor)
  ui/          Login, Panel, Students, StudentForm, Proposals, History, Control, Settings, Footer
tests/         pruebas de dominio con reloj fijo y fixture aislada
docs/          DOMINIO.md, PRUEBAS.md
```
