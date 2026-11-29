import type { Actor, AppConfig, Attendance, Command, CommandRecord, Proposal, Shift, Snapshot, Student, StudentState } from './types';
import { baselineOf } from './backup';
import { execute, fingerprint } from './engine';
import { ACTORS } from '../config/app';

/**
 * Datos sintéticos de la demo. Todos los identificadores son «Alumna N» y los
 * emails usan el dominio reservado ejemplo.test. No hay datos reales ni de salud.
 *
 * Cómo se arma:
 * 1. Línea base (revisión 1): alumnas 1 a 20 tal como estaban al importar.
 * 2. Se ejecutan 5 comandos reales con el motor y reloj fijo (revisiones 2 a 6).
 *    Esos comandos explican el estado inicial y NO se vuelven a ejecutar al cargar:
 *    la semilla se guarda ya resuelta.
 * 3. Se agrega 1 comando rechazado (sin evento de dominio) y 2 propuestas.
 *
 * Para reemplazar la semilla, editá BASE_STUDENTS / SEED_COMMANDS y usá
 * «Restaurar datos de prueba» en Ajustes.
 */

type Row = [n: number, courseId: string | null, state: StudentState, deposit: number, shift: Shift, enrolledAt: string, notes?: string];

const BASE_STUDENTS: Row[] = [
  // HIFU 25D MAX (cupo 4): 3 inscriptas + Alumna 4 en consulta con seña (se inscribe en CMD-0002)
  [1, 'hifu', 'inscripta', 50000, 'manana', '2026-11-10'],
  [2, 'hifu', 'inscripta', 50000, 'manana', '2026-11-11'],
  [3, 'hifu', 'inscripta', 75000, 'tarde', '2026-11-12'],
  [4, 'hifu', 'consulta', 50000, 'tarde', '2026-11-18', 'Pagó la seña por transferencia; falta confirmar inscripción.'],
  // Dermapen (cupo 6): 5 ocupados
  [5, 'dermapen', 'cursando', 60000, 'manana', '2026-10-28'],
  [6, 'dermapen', 'cursando', 60000, 'manana', '2026-10-29'],
  [7, 'dermapen', 'cursando', 120000, 'tarde', '2026-10-30'],
  [8, 'dermapen', 'inscripta', 40000, 'tarde', '2026-11-14'],
  [9, 'dermapen', 'inscripta', 30000, 'tarde', '2026-11-15'],
  // Cosmetología (cupo 10): 6 ocupados
  [10, 'cosmetologia', 'cursando', 130000, 'manana', '2026-10-01'],
  [11, 'cosmetologia', 'cursando', 130000, 'manana', '2026-10-02'],
  [12, 'cosmetologia', 'cursando', 260000, 'tarde', '2026-10-03'],
  [13, 'cosmetologia', 'cursando', 100000, 'tarde', '2026-10-05'],
  [14, 'cosmetologia', 'inscripta', 80000, 'manana', '2026-11-16'],
  [15, 'cosmetologia', 'inscripta', 80000, 'tarde', '2026-11-17'],
  // Aparatología Estética: dos egresadas (Alumna 17 egresa en CMD-0004)
  [16, 'aparatologia', 'egresada', 180000, 'manana', '2026-09-01'],
  [17, 'aparatologia', 'cursando', 180000, 'tarde', '2026-09-02'],
  // Depilación definitiva: Alumna 18 cursaba y se da de baja en CMD-0003
  [18, 'depilacion', 'cursando', 85000, 'manana', '2026-10-20'],
  // Consultas sin curso confirmado (Alumna 21 entra en CMD-0001)
  [19, null, 'consulta', 0, 'tarde', '2026-11-19', 'Preguntó por HIFU para el lunes.'],
  [20, null, 'consulta', 0, 'manana', '2026-11-19', 'Duda entre Dermapen y Exosomas.'],
];

/** Asistencias registradas (consumo físico del lugar), separadas de la reserva. */
const ATTENDANCE: [n: number, courseId: string, dates: string[]][] = [
  [5, 'dermapen', ['2026-11-23']],
  [6, 'dermapen', ['2026-11-23']],
  [7, 'dermapen', ['2026-11-23']],
  [10, 'cosmetologia', ['2026-11-02', '2026-11-09', '2026-11-16']],
  [11, 'cosmetologia', ['2026-11-02', '2026-11-09', '2026-11-16']],
  [12, 'cosmetologia', ['2026-11-02', '2026-11-09', '2026-11-16']],
  [13, 'cosmetologia', ['2026-11-02', '2026-11-09']],
  [16, 'aparatologia', ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28']],
  [17, 'aparatologia', ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28']],
  [18, 'depilacion', ['2026-11-03', '2026-11-10']],
];

const sid = (n: number) => `ALU-${String(n).padStart(3, '0')}`;

function baseStudent(config: AppConfig, row: Row): Student {
  const [n, courseId, state, deposit, shift, enrolledAt, notes] = row;
  const course = courseId ? config.courses.find((c) => c.id === courseId) : undefined;
  const enrolled = state !== 'consulta';
  return {
    id: sid(n),
    alias: `Alumna ${n}`,
    email: `alumna${n}@ejemplo.test`,
    courseId,
    shift,
    deposit,
    state,
    notes: notes ?? '',
    enrolledAt,
    courseEdition: course ? course.edition : null,
    priceAtEnrollment: course && enrolled ? course.price : null,
    archived: false,
    version: 1,
    updatedAt: `${enrolledAt}T12:00:00-03:00`,
  };
}

function cmd(id: string, actor: Actor, at: string, type: Command['type'], entityId: string | null, expectedVersion: number | null, data: Record<string, unknown>): Command {
  return { id, type, entity: 'alumna', entityId, actor, at, expectedVersion, data };
}

export function buildSeed(config: AppConfig): Snapshot {
  const op = ACTORS.operacion;
  const students = BASE_STUDENTS.map((r) => baseStudent(config, r));
  const attendances: Attendance[] = [];
  let a = 0;
  for (const [n, courseId, dates] of ATTENDANCE)
    for (const date of dates) attendances.push({ id: `ASI-${String(++a).padStart(3, '0')}`, studentId: sid(n), courseId, date });

  let state: Snapshot = {
    schemaVersion: 2,
    app: 'flordelis-cursos',
    revision: 1,
    students,
    attendances,
    events: [],
    commands: [],
    proposals: [],
    baseline: { revision: 1, students: students.map(baselineOf) },
  };

  const applied: Command[] = [
    cmd('CMD-0001', op, '2026-11-24T10:15:00-03:00', 'alta', null, null, {
      alias: 'Alumna 21', email: 'alumna21@ejemplo.test', courseId: null, shift: 'tarde', deposit: 0, state: 'consulta',
      notes: 'Escribió por mensaje; quiere saber fechas de Exosomas.', reason: 'Consulta recibida por mensaje',
    }),
    cmd('CMD-0002', op, '2026-11-25T11:00:00-03:00', 'avanzar', sid(4), 1, { reason: 'Seña confirmada' }),
    cmd('CMD-0003', op, '2026-11-26T09:30:00-03:00', 'baja', sid(18), 1, { reason: 'Se mudó de ciudad; conserva sus 2 asistencias' }),
    cmd('CMD-0004', op, '2026-11-26T18:10:00-03:00', 'avanzar', sid(17), 1, { reason: 'Completó los 4 encuentros' }),
    cmd('CMD-0005', op, '2026-11-27T16:40:00-03:00', 'editar', sid(9), 1, {
      ...pickInput(students.find((s) => s.id === sid(9))!), deposit: 60000, reason: 'Completó la seña',
    }),
  ];
  for (const c of applied) {
    const out = execute(state, c, { config, now: c.at });
    if (!out.ok) throw new Error(`La semilla no es coherente: ${c.id} → ${out.error.message}`);
    state = out.state;
  }

  // Comando rechazado: sin evento de dominio y sin tocar el estado.
  const rejected = cmd('CMD-0006', op, '2026-11-27T17:05:00-03:00', 'editar', sid(19), 1, {
    ...pickInput(state.students.find((s) => s.id === sid(19))!), courseId: 'hifu', state: 'inscripta', deposit: 40000, reason: 'Pidió lugar en HIFU',
  });
  const out = execute(state, rejected, { config, now: rejected.at });
  if (out.ok) throw new Error('CMD-0006 debía rechazarse por curso completo');
  const rejRecord: CommandRecord = {
    ...rejected,
    status: 'rechazado',
    revision: null,
    fingerprint: fingerprint(rejected),
    result: { ok: false, code: out.error.code, message: out.error.message, entityId: sid(19), eventId: null },
  };

  const proposals: Proposal[] = [
    {
      id: 'PRO-001',
      studentId: sid(12),
      baseVersion: state.students.find((s) => s.id === sid(12))!.version,
      changes: { shift: 'manana' },
      reason: 'Pidió pasar al turno mañana por un cambio de trabajo',
      createdBy: ACTORS.operacion.id,
      createdAt: '2026-11-27T18:00:00-03:00',
      status: 'pendiente',
      decidedBy: null,
      decidedAt: null,
      decisionNote: '',
      eventId: null,
    },
    {
      id: 'PRO-002',
      studentId: sid(16),
      baseVersion: 1,
      changes: { deposit: 90000 },
      reason: 'Corregir la seña: figura el pago total en lugar de la seña',
      createdBy: ACTORS.operacion.id,
      createdAt: '2026-11-25T12:00:00-03:00',
      status: 'rechazada',
      decidedBy: ACTORS.revisor.id,
      decidedAt: '2026-11-25T15:30:00-03:00',
      decisionNote: 'El recibo confirma el pago total; se mantiene $180.000.',
      eventId: null,
    },
  ];

  return { ...state, commands: [...state.commands, rejRecord], proposals };
}

function pickInput(s: Student) {
  return { alias: s.alias, email: s.email, courseId: s.courseId, shift: s.shift, deposit: s.deposit, state: s.state, notes: s.notes };
}
