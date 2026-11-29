import type {
  AppConfig,
  Command,
  CommandRecord,
  CommandResult,
  CommandType,
  DomainEvent,
  Effect,
  EventType,
  Profile,
  Proposal,
  SeatEffect,
  Snapshot,
  Student,
  StudentInput,
  StudentSnapshot,
  StudentState,
} from './types';
import {
  ENROLLED_STATES,
  INITIAL_STATES,
  NEXT_STATE,
  NOTES_MAX,
  STATE_LABEL,
  TRANSITIONS,
  courseById,
  dateInZone,
  maxDeposit,
  nextId,
  occupiedCount,
  occupiesSeat,
  stableStringify,
  validateFields,
  type FieldErrors,
} from './rules';

/**
 * Motor de reglas. Funciones puras: reciben el estado confirmado y un comando
 * y devuelven un estado nuevo completo o un rechazo. Nunca mutan el estado de
 * entrada, así que un rechazo deja intacto el estado anterior.
 */

export interface EngineContext {
  config: AppConfig;
  /** Instante actual (ISO). Inyectado para poder fijar el reloj en pruebas. */
  now: string;
}

export interface RuleError {
  code: string;
  message: string;
  fields?: FieldErrors;
}

export type Outcome =
  | { ok: true; state: Snapshot; result: CommandResult; duplicate: boolean }
  | { ok: false; error: RuleError };

/** Qué comandos puede ejecutar cada perfil de demo. Se valida acá, no solo en los botones. */
export const PERMISSIONS: Record<Profile, CommandType[]> = {
  operacion: ['alta', 'editar', 'avanzar', 'baja', 'archivar', 'reactivar', 'proponer'],
  revisor: ['proponer', 'decidir'],
  auditor: [],
};

export function can(profile: Profile, type: CommandType): boolean {
  return PERMISSIONS[profile].includes(type);
}

export function fingerprint(cmd: Command): string {
  return stableStringify({
    type: cmd.type,
    entityId: cmd.entityId,
    expectedVersion: cmd.expectedVersion,
    actorId: cmd.actor.id,
    data: cmd.data,
  });
}

export function snapshotOf(s: Student): StudentSnapshot {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { updatedAt: _u, ...rest } = s;
  return { ...rest };
}

function fail(code: string, message: string, fields?: FieldErrors): { ok: false; error: RuleError } {
  return { ok: false, error: { code, message, fields } };
}

interface Change {
  students?: Student[];
  proposals?: Proposal[];
  event: {
    type: EventType;
    studentId: string;
    proposalId?: string | null;
    reason: string;
    before: StudentSnapshot | null;
    after: StudentSnapshot;
  };
  entityId: string;
  message: string;
}

export function execute(state: Snapshot, cmd: Command, ctx: EngineContext): Outcome {
  // 1) Idempotencia: mismo id + mismos datos → mismo resultado, sin efecto nuevo.
  const fp = fingerprint(cmd);
  const prev = state.commands.find((c) => c.id === cmd.id);
  if (prev) {
    if (prev.fingerprint !== fp)
      return fail('ID_REUTILIZADO', 'Ese id de operación ya se usó con otros datos. No se aplicó ningún cambio.');
    if (prev.status === 'aplicado') return { ok: true, state, result: prev.result, duplicate: true };
    return fail(prev.result.code, prev.result.message);
  }

  // 2) Permisos de demo (también si se invoca el motor sin pasar por botones).
  if (!can(cmd.actor.profile, cmd.type))
    return fail('SIN_PERMISO', `El perfil ${cmd.actor.label} no puede ejecutar «${cmd.type}». No se cambió nada.`);

  // 3) Regla de negocio.
  const out = handle(state, cmd, ctx);
  if ('error' in out) return { ok: false, error: out.error };
  return commitChange(state, cmd, ctx, out, fp);
}

function commitChange(state: Snapshot, cmd: Command, ctx: EngineContext, change: Change, fp: string): Outcome {
  const revision = state.revision + 1;
  const eventId = nextId('EVT', state.events, 4);
  const { before, after } = change.event;
  const event: DomainEvent = {
    id: eventId,
    commandId: cmd.id,
    type: change.event.type,
    studentId: change.event.studentId,
    proposalId: change.event.proposalId ?? null,
    at: ctx.now,
    actorId: cmd.actor.id,
    profile: cmd.actor.profile,
    reason: change.event.reason,
    revision,
    before,
    after,
    effect: effectOf(before, after, ctx.config),
  };
  const result: CommandResult = { ok: true, code: 'APLICADO', message: change.message, entityId: change.entityId, eventId };
  const record: CommandRecord = { ...cmd, status: 'aplicado', revision, fingerprint: fp, result };
  const next: Snapshot = {
    ...state,
    revision,
    students: change.students ?? state.students,
    proposals: change.proposals ?? state.proposals,
    events: [...state.events, event],
    commands: [...state.commands, record],
  };
  return { ok: true, state: next, result, duplicate: false };
}

export function effectOf(before: StudentSnapshot | null, after: StudentSnapshot, config: AppConfig): Effect {
  const seats = new Map<string, number>();
  if (before && occupiesSeat(before, config)) seats.set(before.courseId!, (seats.get(before.courseId!) ?? 0) - 1);
  if (occupiesSeat(after, config)) seats.set(after.courseId!, (seats.get(after.courseId!) ?? 0) + 1);
  const list: SeatEffect[] = [...seats].filter(([, d]) => d !== 0).map(([courseId, delta]) => ({ courseId, delta }));
  let archived: Effect['archived'] = null;
  if (before && !before.archived && after.archived) archived = 'archivada';
  if (before && before.archived && !after.archived) archived = 'reactivada';
  return {
    stateFrom: before ? before.state : null,
    stateTo: after.state,
    seats: list,
    depositDelta: after.deposit - (before?.deposit ?? 0),
    archived,
  };
}

/** Ajusta edición y precio congelado según el curso y el estado resultante. */
export function settle(before: Student | null, after: Student, config: AppConfig): Student {
  const course = courseById(config, after.courseId);
  if (!course) return { ...after, courseId: null, courseEdition: null, priceAtEnrollment: null };
  const courseChanged = !before || before.courseId !== after.courseId;
  const entering = ENROLLED_STATES.includes(after.state) && (!before || !ENROLLED_STATES.includes(before.state));
  let { courseEdition, priceAtEnrollment } = after;
  if (courseChanged || entering) {
    courseEdition = course.edition;
    priceAtEnrollment = ENROLLED_STATES.includes(after.state) ? course.price : null;
  } else if (after.state === 'consulta') {
    priceAtEnrollment = null;
  }
  if (courseEdition == null) courseEdition = course.edition;
  return { ...after, courseEdition, priceAtEnrollment };
}

/** Invariantes que ninguna operación puede romper. */
export function checkInvariants(state: Snapshot, before: Student | null, after: Student, config: AppConfig): RuleError | null {
  const fields = validateFields(after, {
    students: state.students,
    config,
    selfId: after.id,
    priceCap: maxDeposit(after, config),
  });
  if (Object.keys(fields).length) {
    if (fields.deposit && fields.deposit.startsWith('Para pasar a Inscripta'))
      return { code: 'SENA_REQUERIDA', message: fields.deposit, fields };
    return { code: 'DATOS_INVALIDOS', message: 'Revisá los campos marcados.', fields };
  }
  if (occupiesSeat(after, config)) {
    const keepsSameSeat =
      before && occupiesSeat(before, config) && before.courseId === after.courseId && before.courseEdition === after.courseEdition;
    if (!keepsSameSeat) {
      const course = courseById(config, after.courseId)!;
      const used = occupiedCount(state.students, course.id, config, after.id);
      if (used >= course.capacity)
        return {
          code: 'CURSO_COMPLETO',
          message: `Curso completo: ${course.name} tiene ${used} de ${course.capacity} lugares ocupados.`,
          fields: { courseId: 'Curso completo' },
        };
    }
  }
  return null;
}

function replaceStudent(list: Student[], s: Student): Student[] {
  return list.map((x) => (x.id === s.id ? s : x));
}

function findStudent(state: Snapshot, cmd: Command): Student | RuleError {
  const s = state.students.find((x) => x.id === cmd.entityId);
  if (!s) return { code: 'NO_EXISTE', message: 'No encontramos esa ficha. Puede que la hayan restaurado desde una copia.' };
  if (cmd.expectedVersion != null && cmd.expectedVersion !== s.version)
    return {
      code: 'REVISION_DESACTUALIZADA',
      message: `La ficha de ${s.alias} cambió mientras la tenías abierta (viste la versión ${cmd.expectedVersion}, la vigente es la ${s.version}). Revisá los datos actualizados y volvé a confirmar.`,
    };
  return s;
}

function readInput(data: Record<string, unknown>): StudentInput {
  return {
    alias: String(data.alias ?? '').trim(),
    email: String(data.email ?? '').trim(),
    courseId: data.courseId ? String(data.courseId) : null,
    shift: data.shift === 'tarde' ? 'tarde' : data.shift === 'manana' ? 'manana' : (String(data.shift) as 'manana'),
    deposit: typeof data.deposit === 'number' ? data.deposit : Number(data.deposit),
    state: String(data.state ?? 'consulta') as StudentState,
    notes: String(data.notes ?? ''),
  };
}

function isError(x: unknown): x is RuleError {
  return !!x && typeof x === 'object' && 'code' in x && 'message' in x && !('id' in x);
}

function handle(state: Snapshot, cmd: Command, ctx: EngineContext): Change | { error: RuleError } {
  const { config, now } = ctx;
  const reason = String(cmd.data.reason ?? '').trim();

  switch (cmd.type) {
    case 'alta': {
      const input = readInput(cmd.data);
      if (!INITIAL_STATES.includes(input.state))
        return { error: { code: 'TRANSICION_INVALIDA', message: 'Una alumna nueva entra como Consulta o Inscripta.', fields: { state: 'Elegí Consulta o Inscripta.' } } };
      const id = nextId('ALU', state.students, 3);
      const draft: Student = settle(
        null,
        { ...input, id, courseEdition: null, priceAtEnrollment: null, enrolledAt: dateInZone(now, config.timeZone), archived: false, version: 1, updatedAt: now },
        config,
      );
      const err = checkInvariants(state, null, draft, config);
      if (err) return { error: err };
      return {
        students: [...state.students, draft],
        event: { type: 'alta', studentId: id, reason, before: null, after: snapshotOf(draft) },
        entityId: id,
        message: `${draft.alias} quedó guardada como ${STATE_LABEL[draft.state]}.`,
      };
    }

    case 'editar': {
      const s = findStudent(state, cmd);
      if (isError(s)) return { error: s };
      if (s.archived) return { error: { code: 'ARCHIVADA', message: 'La ficha está archivada. Reactivala antes de editarla.' } };
      const input = readInput(cmd.data);
      if (input.state !== s.state && !TRANSITIONS[s.state].includes(input.state))
        return {
          error: {
            code: 'TRANSICION_INVALIDA',
            message: `No se puede pasar de ${STATE_LABEL[s.state]} a ${STATE_LABEL[input.state]} desde la edición. Para corregir un estado, proponé una corrección.`,
            fields: { state: 'Transición no permitida.' },
          },
        };
      const draft = settle(s, { ...s, ...input, version: s.version + 1, updatedAt: now }, config);
      if (sameData(s, draft)) return { error: { code: 'SIN_CAMBIOS', message: 'No hay cambios para guardar.' } };
      const err = checkInvariants(state, s, draft, config);
      if (err) return { error: err };
      return {
        students: replaceStudent(state.students, draft),
        event: { type: 'edicion', studentId: s.id, reason, before: snapshotOf(s), after: snapshotOf(draft) },
        entityId: s.id,
        message: `Guardamos los cambios de ${draft.alias}.`,
      };
    }

    case 'avanzar': {
      const s = findStudent(state, cmd);
      if (isError(s)) return { error: s };
      if (s.archived) return { error: { code: 'ARCHIVADA', message: 'La ficha está archivada. Reactivala antes de avanzarla.' } };
      const to = NEXT_STATE[s.state];
      if (!to) return { error: { code: 'TRANSICION_INVALIDA', message: `${STATE_LABEL[s.state]} no tiene un estado siguiente.` } };
      if (to === 'inscripta' && !s.courseId)
        return { error: { code: 'CURSO_REQUERIDO', message: 'Elegí un curso (con «Editar») antes de inscribir.' } };
      const draft = settle(s, { ...s, state: to, version: s.version + 1, updatedAt: now }, config);
      const err = checkInvariants(state, s, draft, config);
      if (err) return { error: err };
      return {
        students: replaceStudent(state.students, draft),
        event: { type: 'avance', studentId: s.id, reason, before: snapshotOf(s), after: snapshotOf(draft) },
        entityId: s.id,
        message: `${s.alias} pasó a ${STATE_LABEL[to]}.`,
      };
    }

    case 'baja': {
      const s = findStudent(state, cmd);
      if (isError(s)) return { error: s };
      if (s.state === 'baja') return { error: { code: 'TRANSICION_INVALIDA', message: `${s.alias} ya está de baja.` } };
      if (s.state === 'egresada') return { error: { code: 'TRANSICION_INVALIDA', message: 'Una egresada no se da de baja. Si fue un error, proponé una corrección.' } };
      const draft: Student = { ...s, state: 'baja', version: s.version + 1, updatedAt: now };
      return {
        students: replaceStudent(state.students, draft),
        event: { type: 'baja', studentId: s.id, reason, before: snapshotOf(s), after: snapshotOf(draft) },
        entityId: s.id,
        message: `${s.alias} quedó de baja. Sus asistencias y su historial se conservan.`,
      };
    }

    case 'archivar': {
      const s = findStudent(state, cmd);
      if (isError(s)) return { error: s };
      if (s.archived) return { error: { code: 'ARCHIVADA', message: `${s.alias} ya está archivada.` } };
      const draft: Student = { ...s, archived: true, version: s.version + 1, updatedAt: now };
      return {
        students: replaceStudent(state.students, draft),
        event: { type: 'archivo', studentId: s.id, reason, before: snapshotOf(s), after: snapshotOf(draft) },
        entityId: s.id,
        message: `${s.alias} quedó archivada y dejó de contar en el panel.`,
      };
    }

    case 'reactivar': {
      const s = findStudent(state, cmd);
      if (isError(s)) return { error: s };
      if (!s.archived && s.state !== 'baja')
        return { error: { code: 'TRANSICION_INVALIDA', message: `${s.alias} ya está activa.` } };
      const nextState: StudentState = s.state === 'baja' ? 'inscripta' : s.state;
      if (nextState === 'inscripta' && !s.courseId)
        return { error: { code: 'CURSO_REQUERIDO', message: 'La ficha no tiene curso: no se puede reactivar como Inscripta.' } };
      const draft = settle(s, { ...s, archived: false, state: nextState, version: s.version + 1, updatedAt: now }, config);
      const err = checkInvariants(state, s, draft, config);
      if (err) return { error: err };
      return {
        students: replaceStudent(state.students, draft),
        event: { type: 'reactivacion', studentId: s.id, reason, before: snapshotOf(s), after: snapshotOf(draft) },
        entityId: s.id,
        message: `${s.alias} volvió a estar activa como ${STATE_LABEL[draft.state]}.`,
      };
    }

    case 'proponer': {
      const s = findStudent(state, cmd);
      if (isError(s)) return { error: s };
      if (reason.length < 5) return { error: { code: 'MOTIVO_REQUERIDO', message: 'Contá el motivo de la corrección (al menos 5 caracteres).' } };
      const changes = pickChanges(s, (cmd.data.changes ?? {}) as Partial<StudentInput>);
      if (!Object.keys(changes).length) return { error: { code: 'SIN_CAMBIOS', message: 'La propuesta no cambia ningún dato.' } };
      const candidate = settle(s, { ...s, ...changes }, config);
      const fields = validateFields(candidate, { students: state.students, config, selfId: s.id, priceCap: maxDeposit(candidate, config) });
      if (Object.keys(fields).length) return { error: { code: 'DATOS_INVALIDOS', message: 'Revisá los campos marcados.', fields } };
      const id = nextId('PRO', state.proposals, 3);
      const proposal: Proposal = {
        id,
        studentId: s.id,
        baseVersion: s.version,
        changes,
        reason,
        createdBy: cmd.actor.id,
        createdAt: now,
        status: 'pendiente',
        decidedBy: null,
        decidedAt: null,
        decisionNote: '',
        eventId: null,
      };
      return {
        proposals: [...state.proposals, proposal],
        event: { type: 'propuesta_creada', studentId: s.id, proposalId: id, reason, before: snapshotOf(s), after: snapshotOf(s) },
        entityId: id,
        message: `Propuesta ${id} enviada a revisión. Todavía no cambia la ficha ni el cupo.`,
      };
    }

    case 'decidir': {
      const p = state.proposals.find((x) => x.id === cmd.entityId);
      if (!p) return { error: { code: 'NO_EXISTE', message: 'No encontramos esa propuesta.' } };
      if (p.status !== 'pendiente') return { error: { code: 'YA_DECIDIDA', message: `La propuesta ${p.id} ya fue ${p.status}.` } };
      if (p.createdBy === cmd.actor.id)
        return { error: { code: 'AUTOAPROBACION', message: 'No podés decidir una propuesta que creaste vos. Tiene que revisarla otra persona.' } };
      const decision = cmd.data.decision;
      const note = String(cmd.data.note ?? '').trim();
      const s = state.students.find((x) => x.id === p.studentId);
      if (!s) return { error: { code: 'REFERENCIA_INVALIDA', message: 'La propuesta apunta a una ficha que no existe.' } };
      if (decision === 'rechazada') {
        if (note.length < 3) return { error: { code: 'MOTIVO_REQUERIDO', message: 'Contá por qué se rechaza.' } };
        const updated: Proposal = { ...p, status: 'rechazada', decidedBy: cmd.actor.id, decidedAt: now, decisionNote: note };
        return {
          proposals: state.proposals.map((x) => (x.id === p.id ? updated : x)),
          event: { type: 'propuesta_rechazada', studentId: s.id, proposalId: p.id, reason: note, before: snapshotOf(s), after: snapshotOf(s) },
          entityId: p.id,
          message: `Propuesta ${p.id} rechazada. La ficha no cambió.`,
        };
      }
      if (decision !== 'aprobada') return { error: { code: 'DATOS_INVALIDOS', message: 'La decisión tiene que ser aprobada o rechazada.' } };
      if (s.version !== p.baseVersion)
        return {
          error: {
            code: 'REVISION_DESACTUALIZADA',
            message: `La ficha de ${s.alias} cambió desde que se hizo la propuesta (versión ${p.baseVersion} → ${s.version}). Rechazala y pedí una nueva sobre los datos actuales.`,
          },
        };
      const draft = settle(s, { ...s, ...p.changes, version: s.version + 1, updatedAt: now }, config);
      const err = checkInvariants(state, s, draft, config);
      if (err) return { error: err };
      const updated: Proposal = { ...p, status: 'aprobada', decidedBy: cmd.actor.id, decidedAt: now, decisionNote: note, eventId: nextId('EVT', state.events, 4) };
      return {
        students: replaceStudent(state.students, draft),
        proposals: state.proposals.map((x) => (x.id === p.id ? updated : x)),
        event: { type: 'correccion', studentId: s.id, proposalId: p.id, reason: p.reason, before: snapshotOf(s), after: snapshotOf(draft) },
        entityId: p.id,
        message: `Corrección ${p.id} aplicada como ajuste vinculado. El historial anterior queda intacto.`,
      };
    }
  }
  return { error: { code: 'COMANDO_DESCONOCIDO', message: 'Operación desconocida.' } };
}

const EDITABLE: (keyof StudentInput)[] = ['alias', 'email', 'courseId', 'shift', 'deposit', 'state', 'notes'];

function sameData(a: Student, b: Student): boolean {
  return EDITABLE.every((k) => a[k] === b[k]);
}

function pickChanges(s: Student, raw: Partial<StudentInput>): Partial<StudentInput> {
  const out: Partial<StudentInput> = {};
  for (const k of EDITABLE) {
    if (!(k in raw)) continue;
    let v = raw[k] as unknown;
    if (k === 'deposit') v = Number(v);
    if (k === 'courseId') v = v ? String(v) : null;
    if (k === 'notes' && typeof v === 'string' && v.length > NOTES_MAX) v = v.slice(0, NOTES_MAX);
    if (v !== s[k]) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Crea un comando con id nuevo. La UI conserva el id mientras reintenta un guardado fallido. */
export function newCommandId(): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(16).slice(2, 10);
  return `CMD-${Date.now().toString(36)}-${rnd}`;
}
