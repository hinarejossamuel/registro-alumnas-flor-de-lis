import { useState } from 'react';
import { useData } from '../state/store';
import { STORAGE_KEY } from '../config/app';
import { formatMoney } from '../domain/rules';
import { Button, Card, Confirm, Notice, PageTitle } from './kit';

export function Settings() {
  const { config, actor, resetDemo, notify, simulateFailure, setSimulateFailure } = useData();
  const [confirm, setConfirm] = useState(false);
  const canReset = actor.profile !== 'auditor';

  return (
    <>
      <PageTitle title="Ajustes" subtitle="Configuración de la demo y datos de prueba." />

      <Card>
        <h2 className="font-titulo text-lg text-ciruela">Datos de prueba</h2>
        <p className="mt-1 text-sm text-tinta-suave">
          Vuelve a cargar los cursos de ejemplo, las alumnas sintéticas, el historial y las propuestas iniciales. Solo toca la clave <code className="rounded bg-crema px-1">{STORAGE_KEY}</code> de este
          navegador; no borra nada de otras apps.
        </p>
        <Button className="mt-3" variant="danger" onClick={() => setConfirm(true)} disabled={!canReset}>
          Restaurar datos de prueba
        </Button>
        {!canReset && <p className="mt-2 text-xs text-tinta-suave">El perfil Auditor no cambia datos.</p>}
      </Card>

      <Card className="mt-4">
        <h2 className="font-titulo text-lg text-ciruela">Simular fallo de guardado</h2>
        <p className="mt-1 text-sm text-tinta-suave">
          Para probar la recuperación: mientras esté activo, cada guardado falla como si el almacenamiento estuviera lleno. El estado anterior y lo que escribiste en el formulario se
          conservan, y podés reintentar con el mismo id de operación.
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" className="h-4 w-4 accent-[#D94F4F]" checked={simulateFailure} onChange={(e) => setSimulateFailure(e.target.checked)} />
          Hacer fallar el guardado
        </label>
      </Card>

      <Card className="mt-4">
        <h2 className="font-titulo text-lg text-ciruela">Cursos configurados</h2>
        <p className="mt-1 text-sm text-tinta-suave">
          Lista fija: se edita en <code className="rounded bg-crema px-1">src/config/courses.ts</code>. Subir la «edición» de un curso abre una nueva edición y reinicia su cupo.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-rosa-borde text-left text-xs text-tinta-suave">
                <th className="py-2">Curso</th>
                <th>Duración</th>
                <th className="text-right">Precio</th>
                <th className="text-right">Cupo</th>
                <th className="text-right">Edición</th>
              </tr>
            </thead>
            <tbody>
              {config.courses.map((c) => (
                <tr key={c.id} className="border-b border-rosa-suave">
                  <td className="py-1.5">{c.name}</td>
                  <td>{c.format}</td>
                  <td className="text-right">{formatMoney(c.price)}</td>
                  <td className="text-right">{c.capacity}</td>
                  <td className="text-right">{c.edition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-tinta-suave">
          Horario de ejemplo: {config.shifts.manana} y {config.shifts.tarde}, de lunes a viernes. Zona horaria: {config.timeZone}.
        </p>
      </Card>

      <div className="mt-4">
        <Notice kind="info">
          Inscripta y Cursando ocupan lugar. Consulta (en espera), Egresada y Baja no. Archivar oculta la ficha del listado y de los contadores sin borrarla.
        </Notice>
      </div>

      <Confirm
        open={confirm}
        title="Restaurar datos de prueba"
        text="Se reemplazan todos los datos de esta app en este navegador por los datos de ejemplo. Lo que hayas cargado se pierde, salvo que antes exportes una copia JSON desde el pie."
        confirmLabel="Sí, restaurar"
        danger
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          const r = resetDemo();
          setConfirm(false);
          if (r.ok) notify('ok', 'Restauramos los datos de prueba.');
          else notify('error', r.error);
        }}
      />
    </>
  );
}
