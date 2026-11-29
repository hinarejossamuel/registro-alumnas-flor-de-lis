import type { AppConfig, BaselineStudent, Snapshot, StudentState } from './types';
import { STATES, STATE_LABEL, courseStats, occupiesSeat, stateCounts } from './rules';
import { parseCsv, toCsv } from './csv';

export interface Difference {
  scope: string;
  detail: string;
}

export interface CourseRecon {
  courseId: string;
  name: string;
  capacity: number;
  fromRecords: number; // fichas (registro fuente)
  fromEvents: number; // reconstruido desde línea base + eventos
  fromPanel: number; // lo que muestra el panel
  fromExport: number; // contado desde el CSV exportado
}

export interface Reconciliation {
  courses: CourseRecon[];
  states: { state: StudentState; fromRecords: number; fromEvents: number }[];
  deposits: { fromRecords: number; fromEvents: number };
  differences: Difference[];
  eventsChecked: number;
}

type Replayed = BaselineStudent;

/** Reconstruye el estado de cada alumna desde la línea base aplicando los eventos en orden. */
export function replay(state: Snapshot): Map<string, Replayed> {
  const map = new Map<string, Replayed>();
  for (const b of state.baseline.students) map.set(b.id, { ...b });
  const events = [...state.events].sort((a, b) => a.revision - b.revision);
  for (const e of events) {
    const a = e.after;
    map.set(e.studentId, { id: a.id, state: a.state, courseId: a.courseId, courseEdition: a.courseEdition, deposit: a.deposit, archived: a.archived });
  }
  return map;
}

export function reconcile(state: Snapshot, config: AppConfig): Reconciliation {
  const differences: Difference[] = [];
  const replayed = replay(state);

  // Cadena de eventos: revisiones consecutivas y «antes» = último «después» conocido.
  const known = new Map<string, Replayed>(state.baseline.students.map((b) => [b.id, { ...b }]));
  let lastRev = state.baseline.revision;
  for (const e of [...state.events].sort((a, b) => a.revision - b.revision)) {
    if (e.revision !== lastRev + 1) differences.push({ scope: 'Eventos', detail: `${e.id}: se esperaba la revisión ${lastRev + 1} y tiene ${e.revision}.` });
    lastRev = e.revision;
    const prev = known.get(e.studentId);
    if (e.before && prev && (prev.state !== e.before.state || prev.deposit !== e.before.deposit || prev.courseId !== e.before.courseId || prev.archived !== e.before.archived))
      differences.push({ scope: 'Eventos', detail: `${e.id}: el estado anterior registrado no coincide con el último conocido de ${e.studentId}.` });
    if (!e.before && prev) differences.push({ scope: 'Eventos', detail: `${e.id}: alta de ${e.studentId}, que ya existía.` });
    known.set(e.studentId, { id: e.after.id, state: e.after.state, courseId: e.after.courseId, courseEdition: e.after.courseEdition, deposit: e.after.deposit, archived: e.after.archived });
  }
  if (lastRev !== state.revision) differences.push({ scope: 'Revisión', detail: `La copia está en la revisión ${state.revision} y los eventos llegan a la ${lastRev}.` });

  // Ficha por ficha.
  for (const s of state.students) {
    const r = replayed.get(s.id);
    if (!r) {
      differences.push({ scope: 'Fichas', detail: `${s.alias} (${s.id}) no tiene línea base ni evento de alta.` });
      continue;
    }
    const fields: (keyof Replayed)[] = ['state', 'courseId', 'courseEdition', 'deposit', 'archived'];
    for (const f of fields)
      if (r[f] !== s[f]) differences.push({ scope: 'Fichas', detail: `${s.alias}: «${f}» en la ficha es ${String(s[f])} y desde eventos es ${String(r[f])}.` });
  }
  for (const id of replayed.keys())
    if (!state.students.some((s) => s.id === id)) differences.push({ scope: 'Fichas', detail: `Los eventos mencionan ${id}, que no está entre las fichas.` });

  // Cupos por curso: ficha vs eventos vs panel vs exportación.
  const panel = courseStats(state.students, config);
  const exported = parseCsv(toCsv(state.students, config));
  const replayList = [...replayed.values()];
  const courses: CourseRecon[] = config.courses.map((c) => {
    const fromRecords = state.students.filter((s) => s.courseId === c.id && occupiesSeat(s, config)).length;
    const fromEvents = replayList.filter((r) => r.courseId === c.id && occupiesSeat(r, config)).length;
    const fromPanel = panel.find((p) => p.course.id === c.id)!.occupied;
    const fromExport = exported.filter((row) => row.curso_id === c.id && row.ocupa_lugar === 'si').length;
    const row = { courseId: c.id, name: c.name, capacity: c.capacity, fromRecords, fromEvents, fromPanel, fromExport };
    if (new Set([fromRecords, fromEvents, fromPanel, fromExport]).size > 1)
      differences.push({ scope: 'Cupos', detail: `${c.name}: fichas ${fromRecords}, eventos ${fromEvents}, panel ${fromPanel}, exportación ${fromExport}.` });
    if (fromRecords > c.capacity) differences.push({ scope: 'Cupos', detail: `${c.name}: ${fromRecords} ocupados superan el cupo de ${c.capacity}.` });
    return row;
  });

  const recCounts = stateCounts(state.students);
  const evCounts = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<StudentState, number>;
  for (const r of replayList) if (!r.archived) evCounts[r.state] += 1;
  const states = STATES.map((st) => {
    if (recCounts[st] !== evCounts[st])
      differences.push({ scope: 'Estados', detail: `${STATE_LABEL[st]}: fichas ${recCounts[st]}, eventos ${evCounts[st]}.` });
    return { state: st, fromRecords: recCounts[st], fromEvents: evCounts[st] };
  });

  const depRecords = state.students.reduce((a, s) => a + s.deposit, 0);
  const depEvents = state.baseline.students.reduce((a, b) => a + b.deposit, 0) + state.events.reduce((a, e) => a + e.effect.depositDelta, 0);
  if (depRecords !== depEvents) differences.push({ scope: 'Señas', detail: `Total de señas: fichas $${depRecords}, eventos $${depEvents}.` });

  return { courses, states, deposits: { fromRecords: depRecords, fromEvents: depEvents }, differences, eventsChecked: state.events.length };
}
