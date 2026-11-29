import { useData } from '../state/store';
import { reconcile } from '../domain/reconcile';
import { applyFilter, parseCsv, toCsv } from '../domain/csv';
import { STATE_LABEL, courseById, formatMoney } from '../domain/rules';
import { Button, Card, Notice, PageTitle, downloadText } from './kit';

export function Control() {
  const { state, config, filter, notify } = useData();
  const r = reconcile(state, config);
  const filtered = applyFilter(state.students, filter);
  const csv = toCsv(filtered, config);
  const csvRows = parseCsv(csv).length;

  const filterText = [
    filter.search && `búsqueda «${filter.search}»`,
    filter.courseId && (filter.courseId === 'sin-curso' ? 'sin curso' : courseById(config, filter.courseId)?.name),
    filter.state ? STATE_LABEL[filter.state] : 'estados activos',
    filter.includeArchived && 'incluye archivadas y bajas',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <PageTitle title="Control y exportación" subtitle="Los contadores se recalculan desde los registros fuente y se comparan con los eventos, el panel y la exportación." />

      <div className="mb-4">
        {r.differences.length === 0 ? (
          <Notice kind="info">
            <strong>Conciliación sin diferencias.</strong> {state.students.length} fichas, {r.eventsChecked} eventos revisados, revisión {state.revision}.
          </Notice>
        ) : (
          <Notice kind="error">
            <strong>
              Hay {r.differences.length} diferencia{r.differences.length === 1 ? '' : 's'}.
            </strong>{' '}
            Se muestran abajo tal cual; no se corrigen solas.
          </Notice>
        )}
      </div>

      <Card>
        <h2 className="font-titulo text-lg text-ciruela">Lugares ocupados por curso</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-rosa-borde text-left text-xs text-tinta-suave">
                <th className="py-2 pr-2">Curso</th>
                <th className="px-2 text-right">Cupo</th>
                <th className="px-2 text-right">Fichas</th>
                <th className="px-2 text-right">Eventos</th>
                <th className="px-2 text-right">Panel</th>
                <th className="px-2 text-right">Exportación</th>
                <th className="pl-2 text-right">Estado</th>
              </tr>
            </thead>
            <tbody>
              {r.courses.map((c) => {
                const ok = new Set([c.fromRecords, c.fromEvents, c.fromPanel, c.fromExport]).size === 1;
                return (
                  <tr key={c.courseId} className="border-b border-rosa-suave">
                    <td className="py-2 pr-2">{c.name}</td>
                    <td className="px-2 text-right">{c.capacity}</td>
                    <td className="px-2 text-right">{c.fromRecords}</td>
                    <td className="px-2 text-right">{c.fromEvents}</td>
                    <td className="px-2 text-right">{c.fromPanel}</td>
                    <td className="px-2 text-right">{c.fromExport}</td>
                    <td className={`pl-2 text-right font-bold ${ok ? 'text-ciruela' : 'text-alerta'}`}>{ok ? 'Coincide' : 'Difiere'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-titulo text-lg text-ciruela">Alumnas por estado</h2>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-rosa-borde text-left text-xs text-tinta-suave">
                <th className="py-2">Estado</th>
                <th className="text-right">Fichas</th>
                <th className="text-right">Eventos</th>
              </tr>
            </thead>
            <tbody>
              {r.states.map((s) => (
                <tr key={s.state} className={`border-b border-rosa-suave ${s.fromRecords !== s.fromEvents ? 'text-alerta' : ''}`}>
                  <td className="py-1.5">{STATE_LABEL[s.state]}</td>
                  <td className="text-right">{s.fromRecords}</td>
                  <td className="text-right">{s.fromEvents}</td>
                </tr>
              ))}
              <tr className={r.deposits.fromRecords !== r.deposits.fromEvents ? 'text-alerta' : ''}>
                <td className="py-1.5 font-bold">Total de señas</td>
                <td className="text-right">{formatMoney(r.deposits.fromRecords)}</td>
                <td className="text-right">{formatMoney(r.deposits.fromEvents)}</td>
              </tr>
            </tbody>
          </table>
        </Card>

        <Card>
          <h2 className="font-titulo text-lg text-ciruela">Detalle de diferencias</h2>
          {r.differences.length === 0 ? (
            <p className="mt-2 text-sm text-tinta-suave">No hay diferencias entre fichas, eventos, panel y exportación.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {r.differences.map((d, i) => (
                <li key={i} className="text-alerta">
                  <strong>{d.scope}:</strong> {d.detail}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="font-titulo text-lg text-ciruela">Exportar CSV del filtro vigente</h2>
        <p className="mt-1 text-sm text-tinta-suave">Filtro: {filterText}. Se cambia desde la pantalla Alumnas.</p>
        <p className="mt-1 text-sm">
          Listado: <strong>{filtered.length}</strong> fichas · CSV: <strong>{csvRows}</strong> filas{' '}
          {filtered.length === csvRows ? <span className="text-ciruela">(coinciden)</span> : <span className="font-bold text-alerta">(no coinciden)</span>}
        </p>
        <Button
          className="mt-3"
          onClick={() => {
            downloadText(`alumnas-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
            notify('ok', `Exportamos ${csvRows} filas.`);
          }}
          disabled={!csvRows}
        >
          Descargar CSV
        </Button>
        <p className="mt-3 text-xs text-tinta-suave">La copia JSON completa (para restaurar) está en el pie de la página.</p>
      </Card>
    </>
  );
}
