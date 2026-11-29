import { useState } from 'react';
import type { DomainEvent, EventType, StudentSnapshot } from '../domain/types';
import { useData } from '../state/store';
import { PROFILE_LABEL } from '../config/app';
import { STATE_LABEL, courseById, formatDateTime, formatMoney, inPeriod } from '../domain/rules';
import { Card, Empty, PageTitle, inputClass } from './kit';

const TYPE_LABEL: Record<EventType, string> = {
  alta: 'Alta',
  edicion: 'Edición',
  avance: 'Avance de estado',
  baja: 'Baja',
  archivo: 'Archivo',
  reactivacion: 'Reactivación',
  correccion: 'Corrección (ajuste)',
  propuesta_creada: 'Propuesta creada',
  propuesta_rechazada: 'Propuesta rechazada',
};

export function History() {
  const { state, config } = useData();
  const [studentId, setStudentId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState<'eventos' | 'comandos'>('eventos');

  const events = state.events
    .filter((e) => (!studentId || e.studentId === studentId) && inPeriod(e.at, from || null, to || null, config.timeZone))
    .sort((a, b) => b.revision - a.revision);
  const commands = state.commands
    .filter((c) => (!studentId || c.entityId === studentId || c.result.entityId === studentId) && inPeriod(c.at, from || null, to || null, config.timeZone))
    .slice()
    .reverse();
  const alias = (id: string) => state.students.find((s) => s.id === id)?.alias ?? id;

  const snap = (s: StudentSnapshot | null) =>
    s
      ? `v${s.version} · ${STATE_LABEL[s.state]} · ${courseById(config, s.courseId)?.name ?? 'sin curso'} · ${formatMoney(s.deposit)} · turno ${s.shift === 'manana' ? 'mañana' : 'tarde'}${s.archived ? ' · archivada' : ''}`
      : '— (no existía)';

  const effect = (e: DomainEvent) => {
    const parts: string[] = [];
    if (e.effect.stateFrom !== e.effect.stateTo) parts.push(`${e.effect.stateFrom ? STATE_LABEL[e.effect.stateFrom] : 'nueva'} → ${STATE_LABEL[e.effect.stateTo]}`);
    for (const s of e.effect.seats) parts.push(`${courseById(config, s.courseId)?.name ?? s.courseId}: ${s.delta > 0 ? '+' : ''}${s.delta} lugar`);
    if (e.effect.depositDelta) parts.push(`seña ${e.effect.depositDelta > 0 ? '+' : ''}${formatMoney(e.effect.depositDelta)}`);
    if (e.effect.archived) parts.push(e.effect.archived);
    return parts.length ? parts.join(' · ') : 'Sin efecto sobre cupos ni estados';
  };

  return (
    <>
      <PageTitle title="Historial de movimientos" subtitle="Antecedentes de solo lectura: no se pueden borrar ni editar." />
      <div className="mb-4 grid gap-3 rounded-2xl border border-rosa-borde bg-white p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="h-reg" className="mb-1 block text-xs font-bold text-tinta-suave">
            Registro
          </label>
          <select id="h-reg" className={inputClass} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            <option value="">Todas las alumnas</option>
            {[...state.students].sort((a, b) => a.id.localeCompare(b.id)).map((s) => (
              <option key={s.id} value={s.id}>
                {s.alias} ({s.id})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="h-from" className="mb-1 block text-xs font-bold text-tinta-suave">
            Desde (inclusive)
          </label>
          <input id="h-from" type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="h-to" className="mb-1 block text-xs font-bold text-tinta-suave">
            Hasta (inclusive)
          </label>
          <input id="h-to" type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <div role="tablist" className="mb-4 flex gap-2">
        {(['eventos', 'comandos'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${tab === t ? 'bg-ciruela text-white' : 'bg-white text-ciruela border border-rosa-borde'}`}
          >
            {t === 'eventos' ? `Eventos (${events.length})` : `Comandos (${commands.length})`}
          </button>
        ))}
      </div>

      {tab === 'eventos' ? (
        !events.length ? (
          <Empty title="Sin movimientos" text="No hay eventos para ese registro o período." />
        ) : (
          <ol className="space-y-3">
            {events.map((e) => (
              <li key={e.id}>
                <Card>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold text-ciruela">
                      {TYPE_LABEL[e.type]} · {alias(e.studentId)}
                    </p>
                    <p className="text-xs text-tinta-suave">{formatDateTime(e.at, config)}</p>
                  </div>
                  <p className="mt-1 text-sm">{effect(e)}</p>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                    <div><dt className="inline text-tinta-suave">Evento: </dt><dd className="inline font-mono">{e.id}</dd></div>
                    <div><dt className="inline text-tinta-suave">Comando: </dt><dd className="inline break-all font-mono">{e.commandId}</dd></div>
                    <div><dt className="inline text-tinta-suave">Perfil de demo: </dt><dd className="inline">{PROFILE_LABEL[e.profile]} ({e.actorId})</dd></div>
                    <div><dt className="inline text-tinta-suave">Revisión: </dt><dd className="inline">{e.revision}</dd></div>
                    {e.proposalId && <div><dt className="inline text-tinta-suave">Propuesta: </dt><dd className="inline">{e.proposalId}</dd></div>}
                    <div className="sm:col-span-2"><dt className="inline text-tinta-suave">Motivo: </dt><dd className="inline">{e.reason || '—'}</dd></div>
                    <div className="sm:col-span-2"><dt className="inline text-tinta-suave">Versión anterior: </dt><dd className="inline">{snap(e.before)}</dd></div>
                    <div className="sm:col-span-2"><dt className="inline text-tinta-suave">Versión nueva: </dt><dd className="inline">{snap(e.after)}</dd></div>
                  </dl>
                </Card>
              </li>
            ))}
          </ol>
        )
      ) : !commands.length ? (
        <Empty title="Sin comandos" text="No hay comandos para ese registro o período." />
      ) : (
        <ol className="space-y-3">
          {commands.map((c) => (
            <li key={c.id}>
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-ciruela">
                    {c.type} · <span className="font-mono text-sm">{c.id}</span>
                  </p>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${c.status === 'aplicado' ? 'bg-rosa-suave text-ciruela' : 'bg-alerta-suave text-alerta'}`}>
                    {c.status === 'aplicado' ? `Aplicado · rev. ${c.revision}` : 'Rechazado · sin evento'}
                  </span>
                </div>
                <p className="mt-1 text-sm">{c.result.message}</p>
                <p className="mt-1 text-xs text-tinta-suave">
                  {formatDateTime(c.at, config)} · {PROFILE_LABEL[c.actor.profile]} ({c.actor.id}) · entidad {c.entityId ?? c.result.entityId ?? '—'} · revisión esperada{' '}
                  {c.expectedVersion ?? '—'}
                </p>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
