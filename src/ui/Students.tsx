import { useState } from 'react';
import type { Student, StudentState } from '../domain/types';
import { useData } from '../state/store';
import { NEXT_STATE, STATES, STATE_LABEL, courseById, formatDate, formatMoney, occupiesSeat } from '../domain/rules';
import { applyFilter, EMPTY_FILTER, toCsv } from '../domain/csv';
import { Button, Confirm, Empty, Notice, PageTitle, StateBadge, downloadText, inputClass } from './kit';
import { StudentForm, type FormMode } from './StudentForm';

type Pending = { kind: 'archivar' | 'baja' | 'reactivar' | 'avanzar'; student: Student } | null;

export function Students() {
  const { state, config, filter, setFilter, can, dispatch, notify } = useData();
  const [form, setForm] = useState<{ mode: FormMode; student: Student | null } | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const list = applyFilter(state.students, filter).sort((a, b) => a.id.localeCompare(b.id));
  const filtered = JSON.stringify(filter) !== JSON.stringify(EMPTY_FILTER);
  const attendanceCount = (id: string) => state.attendances.filter((a) => a.studentId === id).length;

  const run = () => {
    if (!pending) return;
    const { kind, student } = pending;
    const res = dispatch({ type: kind, entity: 'alumna', entityId: student.id, expectedVersion: student.version, data: { reason: reason.trim() } });
    if (res.ok) {
      notify('ok', res.message);
      setPending(null);
      setReason('');
      setActionError(null);
    } else setActionError(res.error.message);
  };

  const exportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(`alumnas-${stamp}.csv`, toCsv(list, config), 'text/csv;charset=utf-8');
    notify('ok', `Exportamos ${list.length} fila${list.length === 1 ? '' : 's'} con el filtro vigente.`);
  };

  const confirmText: Record<NonNullable<Pending>['kind'], (s: Student) => string> = {
    archivar: (s) =>
      `${s.alias} va a dejar de verse en el listado y en los contadores del panel${occupiesSeat(s, config) ? ', y libera su lugar' : ''}. Su ficha, asistencias e historial se conservan y se puede reactivar.`,
    baja: (s) => `${s.alias} pasa a Baja${occupiesSeat(s, config) ? ' y libera su lugar de inmediato' : ''}. Se conservan sus ${attendanceCount(s.id)} asistencias y su historial.`,
    reactivar: (s) =>
      s.state === 'baja'
        ? `${s.alias} vuelve como Inscripta en ${courseById(config, s.courseId)?.name ?? 'su curso'}. Solo se puede si hay lugar libre ahora.`
        : `${s.alias} vuelve al listado como ${STATE_LABEL[s.state]}.`,
    avanzar: (s) => `${s.alias} pasa de ${STATE_LABEL[s.state]} a ${STATE_LABEL[NEXT_STATE[s.state]!]}.`,
  };

  return (
    <>
      <PageTitle
        title="Alumnas"
        subtitle={`${list.length} ficha${list.length === 1 ? '' : 's'} con el filtro actual`}
        actions={
          <>
            <Button onClick={exportCsv} disabled={!list.length}>
              Exportar CSV
            </Button>
            {can('alta') && (
              <Button variant="primary" onClick={() => setForm({ mode: 'alta', student: null })}>
                + Nueva alumna
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 grid gap-3 rounded-2xl border border-rosa-borde bg-white p-4 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <div>
          <label htmlFor="q" className="mb-1 block text-xs font-bold text-tinta-suave">
            Buscar por identificador
          </label>
          <input id="q" className={inputClass} placeholder="Ej.: Alumna 7" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} />
        </div>
        <div>
          <label htmlFor="fc" className="mb-1 block text-xs font-bold text-tinta-suave">
            Curso
          </label>
          <select id="fc" className={inputClass} value={filter.courseId} onChange={(e) => setFilter({ ...filter, courseId: e.target.value })}>
            <option value="">Todos los cursos</option>
            <option value="sin-curso">Sin curso confirmado</option>
            {config.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="fs" className="mb-1 block text-xs font-bold text-tinta-suave">
            Estado
          </label>
          <select id="fs" className={inputClass} value={filter.state} onChange={(e) => setFilter({ ...filter, state: e.target.value as StudentState | '' })}>
            <option value="">Activos (sin Baja)</option>
            {STATES.map((s) => (
              <option key={s} value={s}>
                {STATE_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[#5B2A4A]" checked={filter.includeArchived} onChange={(e) => setFilter({ ...filter, includeArchived: e.target.checked })} />
            Incluir archivadas y bajas
          </label>
          {filtered && (
            <button type="button" className="text-left text-sm font-bold text-ciruela hover:underline" onClick={() => setFilter(EMPTY_FILTER)}>
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {!list.length ? (
        state.students.length ? (
          <Empty title="No hay alumnas con estos filtros" text="Probá con otro curso, otro estado o limpiá la búsqueda." action={<Button onClick={() => setFilter(EMPTY_FILTER)}>Limpiar filtros</Button>} />
        ) : (
          <Empty
            title="Todavía no hay alumnas"
            text="Cuando llegue la primera consulta, cargala acá."
            action={can('alta') ? <Button variant="primary" onClick={() => setForm({ mode: 'alta', student: null })}>+ Nueva alumna</Button> : undefined}
          />
        )
      ) : (
        <ul className="space-y-3">
          {list.map((s) => {
            const course = courseById(config, s.courseId);
            const next = NEXT_STATE[s.state];
            return (
              <li key={s.id} className={`rounded-2xl border bg-white p-4 ${s.archived ? 'border-dashed border-gray-300 opacity-80' : 'border-rosa-borde'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-titulo text-lg text-ciruela">
                      {s.alias} <span className="font-texto text-xs text-tinta-suave">· {s.id} · v{s.version}</span>
                    </p>
                    <p className="truncate text-sm text-tinta-suave">{course ? course.name : 'Sin curso confirmado'} · turno {s.shift === 'manana' ? 'mañana' : 'tarde'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.archived && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-bold text-tinta-suave">Archivada</span>}
                    <StateBadge state={s.state} />
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-tinta-suave">Inscripción</dt>
                    <dd>{formatDate(s.enrolledAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-suave">Seña</dt>
                    <dd>
                      {formatMoney(s.deposit)}
                      {s.priceAtEnrollment != null && <span className="text-xs text-tinta-suave"> / {formatMoney(s.priceAtEnrollment)}</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-suave">Lugar</dt>
                    <dd>{occupiesSeat(s, config) ? (s.state === 'inscripta' ? 'Reservado' : 'En uso') : 'No ocupa'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-suave">Asistencias</dt>
                    <dd>{attendanceCount(s.id)}</dd>
                  </div>
                </dl>
                {s.notes && <p className="mt-2 text-sm text-tinta-suave">“{s.notes}”</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {can('editar') && !s.archived && (
                    <Button onClick={() => setForm({ mode: 'editar', student: s })} aria-label={`Editar ${s.alias}`}>
                      Editar
                    </Button>
                  )}
                  {can('avanzar') && !s.archived && next && (
                    <Button onClick={() => setPending({ kind: 'avanzar', student: s })} aria-label={`Avanzar estado de ${s.alias}`}>
                      Avanzar estado → {STATE_LABEL[next]}
                    </Button>
                  )}
                  {can('baja') && !s.archived && s.state !== 'baja' && s.state !== 'egresada' && (
                    <Button variant="ghost" onClick={() => setPending({ kind: 'baja', student: s })}>
                      Dar de baja
                    </Button>
                  )}
                  {can('reactivar') && (s.archived || s.state === 'baja') && (
                    <Button onClick={() => setPending({ kind: 'reactivar', student: s })}>Reactivar</Button>
                  )}
                  {can('archivar') && !s.archived && (
                    <Button variant="ghost" onClick={() => setPending({ kind: 'archivar', student: s })} aria-label={`Archivar ${s.alias}`}>
                      Archivar
                    </Button>
                  )}
                  {can('proponer') && (
                    <Button variant="ghost" onClick={() => setForm({ mode: 'proponer', student: s })}>
                      Proponer corrección
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && <StudentForm key={`${form.mode}-${form.student?.id ?? 'nueva'}`} mode={form.mode} student={form.student} onClose={() => setForm(null)} />}

      {pending && (
        <Confirm
          open
          title={{ archivar: 'Archivar ficha', baja: 'Dar de baja', reactivar: 'Reactivar alumna', avanzar: 'Avanzar estado' }[pending.kind]}
          text={confirmText[pending.kind](pending.student)}
          confirmLabel={{ archivar: 'Sí, archivar', baja: 'Sí, dar de baja', reactivar: 'Reactivar', avanzar: 'Confirmar' }[pending.kind]}
          danger={pending.kind === 'archivar' || pending.kind === 'baja'}
          onConfirm={run}
          onClose={() => {
            setPending(null);
            setReason('');
            setActionError(null);
          }}
        >
          <label htmlFor="motivo" className="mt-4 block text-sm font-bold">
            Motivo (queda en el historial)
          </label>
          <input id="motivo" className={`${inputClass} mt-1`} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
          {actionError && (
            <div className="mt-3">
              <Notice kind="error">
                <strong>No se aplicó.</strong> {actionError}
              </Notice>
            </div>
          )}
        </Confirm>
      )}
    </>
  );
}
