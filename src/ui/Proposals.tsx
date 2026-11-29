import { useState } from 'react';
import type { Proposal, StudentInput } from '../domain/types';
import { useData } from '../state/store';
import { ACTORS } from '../config/app';
import { STATE_LABEL, courseById, formatDateTime, formatMoney } from '../domain/rules';
import { Button, Card, Empty, Notice, PageTitle, inputClass } from './kit';

const actorLabel = (id: string | null) => Object.values(ACTORS).find((a) => a.id === id)?.label ?? id ?? '—';

export function Proposals() {
  const { state, config, actor, can, dispatch, notify } = useData();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const describe = (k: keyof StudentInput, v: unknown) => {
    if (k === 'state') return STATE_LABEL[v as keyof typeof STATE_LABEL];
    if (k === 'courseId') return courseById(config, v as string)?.name ?? 'Sin curso';
    if (k === 'deposit') return formatMoney(Number(v));
    if (k === 'shift') return v === 'manana' ? 'mañana' : 'tarde';
    return String(v);
  };
  const LABEL: Record<keyof StudentInput, string> = { alias: 'Identificador', email: 'Email', courseId: 'Curso', shift: 'Turno', deposit: 'Seña', state: 'Estado', notes: 'Observaciones' };

  const decide = (p: Proposal, decision: 'aprobada' | 'rechazada') => {
    const res = dispatch({ type: 'decidir', entity: 'propuesta', entityId: p.id, expectedVersion: null, data: { decision, note: (notes[p.id] ?? '').trim() } });
    if (res.ok) {
      notify('ok', res.message);
      setErrors((e) => ({ ...e, [p.id]: '' }));
    } else setErrors((e) => ({ ...e, [p.id]: res.error.message }));
  };

  const sorted = [...state.proposals].sort((a, b) => (a.status === 'pendiente' ? -1 : 0) - (b.status === 'pendiente' ? -1 : 0) || b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <PageTitle title="Propuestas de corrección" subtitle="Una propuesta no mueve cupos hasta que la aprueba un Revisor distinto de quien la creó." />
      {!can('decidir') && <div className="mb-4"><Notice kind="info">Con el perfil {actor.label} podés ver las propuestas. Solo el perfil Revisor las decide.</Notice></div>}
      {!sorted.length ? (
        <Empty title="No hay propuestas" text="Desde el listado de alumnas, «Proponer corrección» crea una." />
      ) : (
        <div className="space-y-3">
          {sorted.map((p) => {
            const s = state.students.find((x) => x.id === p.studentId);
            const own = p.createdBy === actor.id;
            const live = s && s.version !== p.baseVersion;
            // Valor «antes»: si ya se aplicó, sale del evento del ajuste; si no, de la ficha vigente.
            const before = (p.eventId && state.events.find((e) => e.id === p.eventId)?.before) || s;
            return (
              <Card key={p.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-titulo text-lg text-ciruela">
                      {p.id} · {s?.alias ?? p.studentId}
                    </p>
                    <p className="text-xs text-tinta-suave">
                      Creó {actorLabel(p.createdBy)} el {formatDateTime(p.createdAt, config)} · parte de la versión {p.baseVersion}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      p.status === 'pendiente' ? 'bg-rosa-suave text-ciruela' : p.status === 'aprobada' ? 'bg-ciruela text-white' : 'bg-gray-200 text-tinta-suave'
                    }`}
                  >
                    {p.status[0].toUpperCase() + p.status.slice(1)}
                  </span>
                </div>
                <p className="mt-2 text-sm">
                  <span className="font-bold">Motivo:</span> {p.reason}
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  {(Object.keys(p.changes) as (keyof StudentInput)[]).map((k) => (
                    <li key={k}>
                      <span className="text-tinta-suave">{LABEL[k]}:</span> {before ? describe(k, before[k]) : '—'} → <strong>{describe(k, p.changes[k])}</strong>
                    </li>
                  ))}
                </ul>
                {p.status !== 'pendiente' && (
                  <p className="mt-2 text-xs text-tinta-suave">
                    Decidió {actorLabel(p.decidedBy)} el {p.decidedAt ? formatDateTime(p.decidedAt, config) : '—'}
                    {p.decisionNote && ` · “${p.decisionNote}”`}
                    {p.eventId && ` · ajuste ${p.eventId}`}
                  </p>
                )}
                {p.status === 'pendiente' && live && (
                  <div className="mt-3">
                    <Notice kind="warn">La ficha cambió desde la propuesta (versión {p.baseVersion} → {s!.version}). No se puede aprobar: rechazala y pedí una nueva.</Notice>
                  </div>
                )}
                {p.status === 'pendiente' && can('decidir') && (
                  <div className="mt-3 space-y-2">
                    {own ? (
                      <Notice kind="info">La creaste vos: tiene que decidirla otra persona.</Notice>
                    ) : (
                      <>
                        <label htmlFor={`nota-${p.id}`} className="block text-sm font-bold">
                          Nota de la decisión (obligatoria para rechazar)
                        </label>
                        <input id={`nota-${p.id}`} className={inputClass} value={notes[p.id] ?? ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
                        <div className="flex flex-wrap gap-2">
                          <Button variant="primary" onClick={() => decide(p, 'aprobada')}>
                            Aprobar
                          </Button>
                          <Button onClick={() => decide(p, 'rechazada')}>Rechazar</Button>
                        </div>
                      </>
                    )}
                    {errors[p.id] && <Notice kind="error">{errors[p.id]}</Notice>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
