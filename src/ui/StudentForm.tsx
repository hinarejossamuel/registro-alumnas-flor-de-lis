import { useMemo, useRef, useState } from 'react';
import type { Student, StudentInput, StudentState } from '../domain/types';
import { useData } from '../state/store';
import {
  INITIAL_STATES,
  NOTES_MAX,
  SEAT_STATES,
  STATES,
  STATE_LABEL,
  TRANSITIONS,
  courseById,
  formatMoney,
  occupiedCount,
  occupiesSeat,
  validateFields,
  type FieldErrors,
} from '../domain/rules';
import { newCommandId, settle } from '../domain/engine';
import { Button, Field, Modal, Notice, inputClass } from './kit';

export type FormMode = 'alta' | 'editar' | 'proponer';

interface Props {
  mode: FormMode;
  student: Student | null;
  onClose: () => void;
}

const EMPTY: StudentInput = { alias: '', email: '', courseId: null, shift: 'manana', deposit: 0, state: 'consulta', notes: '' };

export function StudentForm({ mode, student, onClose }: Props) {
  const { state, config, dispatch, notify, simulateFailure, setSimulateFailure } = useData();
  const [values, setValues] = useState<StudentInput>(() =>
    student ? { alias: student.alias, email: student.email, courseId: student.courseId, shift: student.shift, deposit: student.deposit, state: student.state, notes: student.notes } : EMPTY,
  );
  const [depositText, setDepositText] = useState(String(values.deposit));
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState<Partial<Record<keyof StudentInput, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<{ message: string; fields?: FieldErrors; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Id de operación: se conserva si el guardado falla, para reintentar sin duplicar.
  const opId = useRef(newCommandId());

  const live = state.students.find((s) => s.id === student?.id) ?? null;
  const stale = !!(student && live && live.version !== student.version);

  const stateOptions: StudentState[] =
    mode === 'alta' ? INITIAL_STATES : mode === 'proponer' ? STATES : [student!.state, ...TRANSITIONS[student!.state]];

  // Vista previa de cómo quedaría la ficha (mismas reglas que el motor).
  const preview = useMemo(() => {
    const base: Student = student ?? { ...EMPTY, id: '__nueva__', courseEdition: null, priceAtEnrollment: null, enrolledAt: '', archived: false, version: 0, updatedAt: '' };
    return settle(student, { ...base, ...values }, config);
  }, [values, student, config]);

  const course = courseById(config, values.courseId);
  const priceCap = preview.priceAtEnrollment ?? course?.price ?? 0;
  const fieldErrors = validateFields(values, { students: state.students, config, selfId: student?.id ?? null, priceCap });

  const capacityBlocked = (() => {
    if (!course || !SEAT_STATES.includes(values.state)) return null;
    if (student && occupiesSeat(student, config) && student.courseId === course.id && student.courseEdition === course.edition) return null;
    const used = occupiedCount(state.students, course.id, config, student?.id);
    return used >= course.capacity ? `Curso completo: ${course.name} tiene ${used} de ${course.capacity} lugares ocupados. Guardala como Consulta (en espera) o elegí otro curso.` : null;
  })();

  const shown = (k: keyof StudentInput) => (submitted || touched[k] ? fieldErrors[k] ?? serverError?.fields?.[k] : serverError?.fields?.[k]);
  const set = <K extends keyof StudentInput>(k: K, v: StudentInput[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    setServerError(null);
  };
  const blur = (k: keyof StudentInput) => setTouched((t) => ({ ...t, [k]: true }));

  const title = mode === 'alta' ? 'Nueva alumna' : mode === 'editar' ? `Editar ${student!.alias}` : `Proponer corrección · ${student!.alias}`;
  const hasErrors = Object.keys(fieldErrors).length > 0;
  const reasonMissing = mode === 'proponer' && reason.trim().length < 5;

  const submit = () => {
    setSubmitted(true);
    if (hasErrors || capacityBlocked || reasonMissing) return;
    setBusy(true);
    const res =
      mode === 'alta'
        ? dispatch({ id: opId.current, type: 'alta', entity: 'alumna', entityId: null, expectedVersion: null, data: { ...values, reason } })
        : mode === 'editar'
          ? dispatch({ id: opId.current, type: 'editar', entity: 'alumna', entityId: student!.id, expectedVersion: student!.version, data: { ...values, reason } })
          : dispatch({ id: opId.current, type: 'proponer', entity: 'alumna', entityId: student!.id, expectedVersion: student!.version, data: { changes: values, reason } });
    setBusy(false);
    if (res.ok) {
      notify('ok', res.message);
      onClose();
      return;
    }
    setServerError(res.error);
    // Un rechazo de regla requiere cambiar datos: nuevo id. Un fallo de guardado conserva el id para reintentar.
    if (res.error.code !== 'GUARDADO_FALLIDO') opId.current = newCommandId();
  };

  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={submit} disabled={busy || (!!capacityBlocked && submitted)}>
            {serverError?.code === 'GUARDADO_FALLIDO' ? 'Reintentar guardado' : mode === 'proponer' ? 'Enviar a revisión' : 'Guardar'}
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-4"
      >
        {mode === 'proponer' && (
          <Notice kind="info">
            La propuesta no cambia la ficha ni el cupo hasta que un Revisor distinto de quien la crea la apruebe. Parte de la versión {student!.version}.
          </Notice>
        )}
        {stale && (
          <Notice kind="warn">
            Esta ficha cambió desde que abriste el formulario (versión {student!.version} → {live!.version}). Si guardás, el sistema va a pedirte que
            revises los datos actualizados.
          </Notice>
        )}
        {serverError && (
          <Notice kind="error">
            <strong>No se guardó.</strong> {serverError.message}
            {serverError.code === 'GUARDADO_FALLIDO' && simulateFailure && (
              <button type="button" className="mt-2 block font-bold underline" onClick={() => setSimulateFailure(false)}>
                Desactivar la simulación de fallo (demo)
              </button>
            )}
          </Notice>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Identificador *" htmlFor="f-alias" error={shown('alias')} hint="Ej.: Alumna 22. De 3 a 30 caracteres, sin repetir. Nunca nombres reales.">
            <input
              id="f-alias"
              className={inputClass}
              value={values.alias}
              maxLength={40}
              aria-invalid={!!shown('alias')}
              aria-describedby={shown('alias') ? 'f-alias-error' : undefined}
              onChange={(e) => set('alias', e.target.value)}
              onBlur={() => blur('alias')}
            />
          </Field>
          <Field label="Email de contacto *" htmlFor="f-email" error={shown('email')}>
            <input
              id="f-email"
              type="email"
              inputMode="email"
              className={inputClass}
              value={values.email}
              aria-invalid={!!shown('email')}
              aria-describedby={shown('email') ? 'f-email-error' : undefined}
              onChange={(e) => set('email', e.target.value)}
              onBlur={() => blur('email')}
            />
          </Field>
          <Field label="Curso" htmlFor="f-course" error={capacityBlocked ? 'Curso completo' : shown('courseId')}>
            <select
              id="f-course"
              className={inputClass}
              value={values.courseId ?? ''}
              aria-invalid={!!(capacityBlocked || shown('courseId'))}
              onChange={(e) => set('courseId', e.target.value || null)}
              onBlur={() => blur('courseId')}
            >
              <option value="">A definir (solo Consulta)</option>
              {config.courses.map((c) => {
                const free = c.capacity - occupiedCount(state.students, c.id, config, student?.id);
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} — {free <= 0 ? 'completo' : `${free} libre${free === 1 ? '' : 's'}`}
                  </option>
                );
              })}
            </select>
          </Field>
          <Field label="Turno" htmlFor="f-shift" error={shown('shift')}>
            <select id="f-shift" className={inputClass} value={values.shift} onChange={(e) => set('shift', e.target.value as StudentInput['shift'])}>
              <option value="manana">{config.shifts.manana}</option>
              <option value="tarde">{config.shifts.tarde}</option>
            </select>
          </Field>
          <Field
            label="Seña abonada ($)"
            htmlFor="f-deposit"
            error={shown('deposit')}
            hint={course ? `De $0 a ${formatMoney(priceCap)}${preview.priceAtEnrollment != null ? ' (precio congelado)' : ''}.` : 'Elegí un curso para cargar seña.'}
          >
            <input
              id="f-deposit"
              inputMode="numeric"
              className={inputClass}
              value={depositText}
              aria-invalid={!!shown('deposit')}
              aria-describedby={shown('deposit') ? 'f-deposit-error' : undefined}
              onChange={(e) => {
                const t = e.target.value.replace(/[^\d]/g, '');
                setDepositText(t);
                set('deposit', t === '' ? Number.NaN : Number(t));
              }}
              onBlur={() => blur('deposit')}
            />
          </Field>
          <Field label="Estado" htmlFor="f-state" error={shown('state')} hint={SEAT_STATES.includes(values.state) ? 'Este estado ocupa un lugar del cupo.' : 'Este estado no ocupa lugar.'}>
            <select id="f-state" className={inputClass} value={values.state} onChange={(e) => set('state', e.target.value as StudentState)}>
              {stateOptions.map((s) => (
                <option key={s} value={s}>
                  {STATE_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {capacityBlocked && <Notice kind="error">{capacityBlocked}</Notice>}

        <Field label={`Observaciones (${values.notes.length}/${NOTES_MAX})`} htmlFor="f-notes" error={shown('notes')} hint="Sin datos de salud ni datos personales reales.">
          <textarea
            id="f-notes"
            rows={3}
            className={inputClass}
            value={values.notes}
            aria-invalid={!!shown('notes')}
            onChange={(e) => set('notes', e.target.value)}
            onBlur={() => blur('notes')}
          />
        </Field>

        <Field
          label={mode === 'proponer' ? 'Motivo de la corrección *' : 'Motivo (opcional, queda en el historial)'}
          htmlFor="f-reason"
          error={mode === 'proponer' && submitted && reasonMissing ? 'Contá el motivo (al menos 5 caracteres).' : undefined}
        >
          <input id="f-reason" className={inputClass} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
