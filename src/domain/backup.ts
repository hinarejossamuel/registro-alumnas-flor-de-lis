import type { AppConfig, BaselineStudent, Snapshot, Student } from './types';
import { STATES, courseById, occupiedCount } from './rules';

export const CURRENT_SCHEMA = 2;
export const BACKUP_FORMAT = 'flordelis-cursos-copia';

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  schemaVersion: number;
  snapshot: Snapshot;
}

export interface ValidationReport {
  ok: boolean;
  errors: string[];
  /** Copia ya migrada a v2 (solo si ok). */
  snapshot: Snapshot | null;
  migratedFrom: number | null;
  summary: { students: number; events: number; commands: number; proposals: number; revision: number } | null;
}

export function makeBackup(state: Snapshot, now: string): BackupFile {
  return { format: BACKUP_FORMAT, exportedAt: now, schemaVersion: state.schemaVersion, snapshot: state };
}

function isObj(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

function dupIds(list: { id?: unknown }[], label: string, errors: string[]) {
  const seen = new Set<string>();
  for (const it of list) {
    const id = String(it.id);
    if (!it.id) errors.push(`${label}: hay un registro sin id.`);
    else if (seen.has(id)) errors.push(`${label}: el id ${id} está repetido.`);
    seen.add(id);
  }
}

/**
 * Migración v1 → v2. v1 tiene schemaVersion: 1 y las mismas entidades de la
 * semilla (alumnas y asistencias), sin eventos ni comandos.
 * Agrega revision: 1, eventos y comandos vacíos, y conserva ids y cantidades.
 */
export function migrateV1(raw: Record<string, unknown>, config: AppConfig): Snapshot {
  const students = (raw.students as Record<string, unknown>[]).map((s) => {
    const course = courseById(config, s.courseId as string | null);
    const enrolled = ['inscripta', 'cursando', 'egresada', 'baja'].includes(String(s.state));
    const st: Student = {
      id: String(s.id),
      alias: String(s.alias ?? ''),
      email: String(s.email ?? ''),
      courseId: (s.courseId as string | null) ?? null,
      shift: (s.shift as Student['shift']) ?? 'manana',
      deposit: Number(s.deposit ?? 0),
      state: s.state as Student['state'],
      notes: String(s.notes ?? ''),
      enrolledAt: String(s.enrolledAt ?? ''),
      courseEdition: (s.courseEdition as number | undefined) ?? (course ? course.edition : null),
      priceAtEnrollment: (s.priceAtEnrollment as number | undefined) ?? (course && enrolled ? course.price : null),
      archived: Boolean(s.archived ?? false),
      version: Number(s.version ?? 1),
      updatedAt: String(s.updatedAt ?? s.enrolledAt ?? ''),
    };
    return st;
  });
  return {
    schemaVersion: 2,
    app: 'flordelis-cursos',
    revision: 1,
    students,
    attendances: (raw.attendances as Snapshot['attendances']) ?? [],
    events: [],
    commands: [],
    proposals: [],
    baseline: { revision: 1, students: students.map(baselineOf) },
  };
}

export function baselineOf(s: Student): BaselineStudent {
  return { id: s.id, state: s.state, courseId: s.courseId, courseEdition: s.courseEdition, deposit: s.deposit, archived: s.archived };
}

/**
 * Valida una copia completa antes de tocar nada. Si algo falla, se rechaza
 * entera: no hay restauración parcial ni recarga automática de la semilla.
 */
export function validateBackup(input: unknown, config: AppConfig): ValidationReport {
  const errors: string[] = [];
  const bad = (msg: string): ValidationReport => ({ ok: false, errors: [msg], snapshot: null, migratedFrom: null, summary: null });

  let parsed: unknown = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return bad('El archivo no es un JSON válido o está truncado.');
    }
  }
  if (!isObj(parsed)) return bad('La copia no tiene el formato esperado.');
  let raw: Record<string, unknown> = parsed;
  if (parsed.format === BACKUP_FORMAT) {
    if (!isObj(parsed.snapshot)) return bad('La copia no trae el bloque de datos (snapshot).');
    raw = parsed.snapshot;
  }

  const version = raw.schemaVersion;
  let migratedFrom: number | null = null;
  if (version === 1) {
    if (!Array.isArray(raw.students)) return bad('Copia v1 sin lista de alumnas.');
    if (raw.attendances !== undefined && !Array.isArray(raw.attendances)) return bad('Copia v1 con asistencias en formato inválido.');
    // Validamos la v1 antes de migrar: ids y referencias.
    dupIds(raw.students as { id?: unknown }[], 'Alumnas', errors);
    if (errors.length) return { ok: false, errors, snapshot: null, migratedFrom: 1, summary: null };
    raw = migrateV1(raw, config) as unknown as Record<string, unknown>;
    migratedFrom = 1;
  } else if (version !== CURRENT_SCHEMA) {
    return bad(`Versión de esquema desconocida (${String(version)}). Esta app lee v1 y v2.`);
  }

  for (const key of ['students', 'attendances', 'events', 'commands', 'proposals'])
    if (!Array.isArray(raw[key])) return bad(`Falta la lista «${key}» o está truncada.`);
  if (typeof raw.revision !== 'number' || raw.revision < 1) return bad('La revisión de la copia no es válida.');
  if (!isObj(raw.baseline) || !Array.isArray((raw.baseline as Record<string, unknown>).students))
    return bad('Falta la línea base (baseline) para conciliar.');

  const snap = raw as unknown as Snapshot;
  dupIds(snap.students, 'Alumnas', errors);
  dupIds(snap.attendances, 'Asistencias', errors);
  dupIds(snap.events, 'Eventos', errors);
  dupIds(snap.commands, 'Comandos', errors);
  dupIds(snap.proposals, 'Propuestas', errors);

  const ids = new Set(snap.students.map((s) => s.id));
  const aliases = new Set<string>();
  for (const s of snap.students) {
    if (!isObj(s)) {
      errors.push('Hay una alumna con formato inválido.');
      continue;
    }
    if (typeof s.alias !== 'string' || !s.alias.trim()) errors.push(`Alumna ${s.id}: sin identificador.`);
    else {
      const k = s.alias.trim().toLowerCase();
      if (aliases.has(k)) errors.push(`El identificador «${s.alias}» está repetido.`);
      aliases.add(k);
    }
    if (!STATES.includes(s.state)) errors.push(`Alumna ${s.id}: estado «${String(s.state)}» desconocido.`);
    if (s.courseId && !courseById(config, s.courseId)) errors.push(`Alumna ${s.id}: el curso «${s.courseId}» no existe en la configuración.`);
    if (typeof s.deposit !== 'number' || s.deposit < 0) errors.push(`Alumna ${s.id}: seña inválida.`);
    if (typeof s.version !== 'number') errors.push(`Alumna ${s.id}: sin versión.`);
  }
  for (const a of snap.attendances) {
    if (!ids.has(a.studentId)) errors.push(`Asistencia ${a.id}: apunta a la alumna ${a.studentId}, que no existe.`);
    if (!courseById(config, a.courseId)) errors.push(`Asistencia ${a.id}: curso «${a.courseId}» inexistente.`);
  }
  const cmdIds = new Set(snap.commands.map((c) => c.id));
  const propIds = new Set(snap.proposals.map((p) => p.id));
  for (const e of snap.events) {
    if (!ids.has(e.studentId)) errors.push(`Evento ${e.id}: apunta a la alumna ${e.studentId}, que no existe.`);
    if (!cmdIds.has(e.commandId)) errors.push(`Evento ${e.id}: su comando ${e.commandId} no está en la copia.`);
    if (e.proposalId && !propIds.has(e.proposalId)) errors.push(`Evento ${e.id}: su propuesta ${e.proposalId} no existe.`);
    if (typeof e.revision !== 'number' || e.revision > snap.revision) errors.push(`Evento ${e.id}: revisión fuera de rango.`);
  }
  for (const p of snap.proposals) {
    if (!ids.has(p.studentId)) errors.push(`Propuesta ${p.id}: apunta a la alumna ${p.studentId}, que no existe.`);
    if (p.decidedBy && p.decidedBy === p.createdBy) errors.push(`Propuesta ${p.id}: creador y decisor son el mismo actor.`);
  }
  for (const b of snap.baseline.students) if (!ids.has(b.id)) errors.push(`Línea base: la alumna ${b.id} no existe.`);
  for (const c of config.courses) {
    const used = occupiedCount(snap.students, c.id, config);
    if (used > c.capacity) errors.push(`${c.name}: ${used} lugares ocupados superan el cupo de ${c.capacity}.`);
  }

  if (errors.length) return { ok: false, errors, snapshot: null, migratedFrom, summary: null };
  return {
    ok: true,
    errors: [],
    snapshot: snap,
    migratedFrom,
    summary: {
      students: snap.students.length,
      events: snap.events.length,
      commands: snap.commands.length,
      proposals: snap.proposals.length,
      revision: snap.revision,
    },
  };
}
