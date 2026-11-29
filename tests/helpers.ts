import type { Actor, AppConfig, Command, Snapshot, Student } from '../src/domain/types';
import { APP_CONFIG } from '../src/config/courses';
import { ACTORS } from '../src/config/app';
import { baselineOf } from '../src/domain/backup';

/** Reloj fijo para todas las pruebas. */
export const FIXED_NOW = '2026-12-01T10:00:00-03:00';
export const config: AppConfig = APP_CONFIG;
export const OP = ACTORS.operacion;
export const REV = ACTORS.revisor;
export const AUD = ACTORS.auditor;

let n = 0;
export function cmd(type: Command['type'], data: Record<string, unknown>, opts: { id?: string; entityId?: string | null; expectedVersion?: number | null; actor?: Actor } = {}): Command {
  return {
    id: opts.id ?? `CMD-T${++n}`,
    type,
    entity: type === 'decidir' ? 'propuesta' : 'alumna',
    entityId: opts.entityId ?? null,
    actor: opts.actor ?? OP,
    at: FIXED_NOW,
    expectedVersion: opts.expectedVersion ?? null,
    data,
  };
}

/** Fixture aislada: un curso de capacidad 8 (no reemplaza el catálogo comercial). */
export const fixtureConfig: AppConfig = {
  ...APP_CONFIG,
  courses: [{ id: 'prueba8', name: 'Curso de prueba (cupo 8)', format: 'fixture', sessions: 1, hoursPerSession: 1, price: 100000, capacity: 8, edition: 1 }],
};

export function fixtureStudent(i: number, overrides: Partial<Student> = {}): Student {
  return {
    id: `ALU-${String(i).padStart(3, '0')}`,
    alias: `Alumna ${i}`,
    email: `alumna${i}@ejemplo.test`,
    courseId: 'prueba8',
    shift: 'manana',
    deposit: 10000,
    state: 'inscripta',
    notes: '',
    enrolledAt: '2026-11-20',
    courseEdition: 1,
    priceAtEnrollment: 100000,
    archived: false,
    version: 1,
    updatedAt: '2026-11-20T12:00:00-03:00',
    ...overrides,
  };
}

export function snapshotWith(students: Student[]): Snapshot {
  return {
    schemaVersion: 2,
    app: 'flordelis-cursos',
    revision: 1,
    students,
    attendances: [],
    events: [],
    commands: [],
    proposals: [],
    baseline: { revision: 1, students: students.map(baselineOf) },
  };
}

export function input(s: Student) {
  return { alias: s.alias, email: s.email, courseId: s.courseId, shift: s.shift, deposit: s.deposit, state: s.state, notes: s.notes };
}
