import type { AppConfig, Course, Student, StudentInput, StudentState } from './types';

export const STATES: StudentState[] = ['consulta', 'inscripta', 'cursando', 'egresada', 'baja'];

export const STATE_LABEL: Record<StudentState, string> = {
  consulta: 'Consulta',
  inscripta: 'Inscripta',
  cursando: 'Cursando',
  egresada: 'Egresada',
  baja: 'Baja',
};

/** Estados que ocupan un lugar del cupo. */
export const SEAT_STATES: StudentState[] = ['inscripta', 'cursando'];
/** Estados del ciclo de inscripción (congelan precio y edición al entrar). */
export const ENROLLED_STATES: StudentState[] = ['inscripta', 'cursando', 'egresada'];

/** Orden de «Avanzar estado». La Baja se elige a mano. */
export const NEXT_STATE: Partial<Record<StudentState, StudentState>> = {
  consulta: 'inscripta',
  inscripta: 'cursando',
  cursando: 'egresada',
};

/** Transiciones válidas para el perfil Operación (alta/edición/avance/baja). */
export const TRANSITIONS: Record<StudentState, StudentState[]> = {
  consulta: ['inscripta', 'baja'],
  inscripta: ['cursando', 'baja'],
  cursando: ['egresada', 'baja'],
  egresada: [],
  baja: [],
};

/** Estados permitidos al dar de alta. */
export const INITIAL_STATES: StudentState[] = ['consulta', 'inscripta'];

export const ALIAS_MIN = 3;
export const ALIAS_MAX = 30;
export const NOTES_MAX = 200;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function courseById(config: AppConfig, id: string | null | undefined): Course | undefined {
  return id ? config.courses.find((c) => c.id === id) : undefined;
}

/** ¿Esta ficha ocupa un lugar del cupo vigente? Es un cálculo derivado, nunca un dato guardado. */
export function occupiesSeat(
  s: Pick<Student, 'state' | 'courseId' | 'courseEdition' | 'archived'>,
  config: AppConfig,
): boolean {
  if (s.archived || !SEAT_STATES.includes(s.state)) return false;
  const course = courseById(config, s.courseId);
  return !!course && s.courseEdition === course.edition;
}

export function occupiedCount(
  students: Student[],
  courseId: string,
  config: AppConfig,
  excludeId?: string,
): number {
  return students.filter((s) => s.id !== excludeId && s.courseId === courseId && occupiesSeat(s, config)).length;
}

export interface CourseStats {
  course: Course;
  reserved: number; // Inscriptas (lugar reservado)
  attending: number; // Cursando (lugar en uso)
  occupied: number;
  free: number;
  full: boolean;
}

export function courseStats(students: Student[], config: AppConfig): CourseStats[] {
  return config.courses.map((course) => {
    const inCourse = students.filter((s) => s.courseId === course.id && occupiesSeat(s, config));
    const reserved = inCourse.filter((s) => s.state === 'inscripta').length;
    const attending = inCourse.filter((s) => s.state === 'cursando').length;
    const occupied = reserved + attending;
    return { course, reserved, attending, occupied, free: Math.max(course.capacity - occupied, 0), full: occupied >= course.capacity };
  });
}

/** Cuenta por estado de las fichas no archivadas. */
export function stateCounts(students: Student[]): Record<StudentState, number> {
  const out = { consulta: 0, inscripta: 0, cursando: 0, egresada: 0, baja: 0 } as Record<StudentState, number>;
  for (const s of students) if (!s.archived) out[s.state] += 1;
  return out;
}

/** Porcentaje o «Sin datos» si el denominador es 0. Nunca devuelve 0% sin datos. */
export function ratioLabel(numerator: number, denominator: number): string {
  if (!denominator) return 'Sin datos';
  return `${Math.round((numerator / denominator) * 100)}%`;
}

/** Promedio o null si no hay datos aplicables. */
export function average(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export function maxDeposit(s: Pick<Student, 'courseId' | 'priceAtEnrollment'>, config: AppConfig): number {
  if (s.priceAtEnrollment != null) return s.priceAtEnrollment;
  return courseById(config, s.courseId)?.price ?? 0;
}

export type FieldErrors = Partial<Record<keyof StudentInput, string>>;

/**
 * Validación de formato de los campos. La usan el formulario (para mostrar
 * errores debajo de cada campo) y el motor (para no confiar en la pantalla).
 */
export function validateFields(
  input: StudentInput,
  ctx: { students: Student[]; config: AppConfig; selfId: string | null; priceCap?: number },
): FieldErrors {
  const errors: FieldErrors = {};
  const alias = (input.alias ?? '').trim();
  if (!alias) errors.alias = 'El identificador es obligatorio.';
  else if (alias.length < ALIAS_MIN || alias.length > ALIAS_MAX)
    errors.alias = `Usá entre ${ALIAS_MIN} y ${ALIAS_MAX} caracteres.`;
  else if (ctx.students.some((s) => s.id !== ctx.selfId && s.alias.trim().toLowerCase() === alias.toLowerCase()))
    errors.alias = 'Ya hay una alumna con ese identificador.';

  const email = (input.email ?? '').trim();
  if (!email) errors.email = 'El email de contacto es obligatorio.';
  else if (!EMAIL_RE.test(email)) errors.email = 'El email no tiene un formato válido (ej.: nombre@dominio.com).';

  const course = courseById(ctx.config, input.courseId);
  if (input.courseId && !course) errors.courseId = 'Elegí un curso de la lista.';
  if (input.state !== 'consulta' && !course) errors.courseId = 'Elegí un curso para este estado.';

  if (input.shift !== 'manana' && input.shift !== 'tarde') errors.shift = 'Elegí turno mañana o tarde.';

  if (!STATES.includes(input.state)) errors.state = 'Elegí un estado válido.';

  const cap = ctx.priceCap ?? course?.price ?? 0;
  if (typeof input.deposit !== 'number' || !Number.isFinite(input.deposit)) errors.deposit = 'Ingresá un número.';
  else if (!Number.isInteger(input.deposit)) errors.deposit = 'Usá pesos enteros, sin centavos.';
  else if (input.deposit < 0) errors.deposit = 'La seña no puede ser negativa.';
  else if (!course && input.deposit > 0) errors.deposit = 'Sin curso elegido, la seña tiene que ser 0.';
  else if (input.deposit > cap) errors.deposit = `La seña no puede superar el precio del curso (${formatMoney(cap)}).`;
  else if (SEAT_STATES.includes(input.state) && input.deposit <= 0)
    errors.deposit = 'Para pasar a Inscripta hace falta una seña mayor que 0.';

  if ((input.notes ?? '').length > NOTES_MAX) errors.notes = `Hasta ${NOTES_MAX} caracteres.`;
  return errors;
}

export function formatMoney(n: number): string {
  return `$${Math.round(n).toLocaleString('es-AR')}`;
}

/** Fecha yyyy-mm-dd de un instante en la zona indicada. */
export function dateInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** ¿El instante cae dentro del período [desde, hasta] (ambos inclusive, días en la zona)? */
export function inPeriod(iso: string, from: string | null, to: string | null, timeZone: string): boolean {
  const d = dateInZone(iso, timeZone);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function formatDateTime(iso: string, config: AppConfig): string {
  return new Intl.DateTimeFormat(config.locale, {
    timeZone: config.timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDate(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

/** Próximo id correlativo derivado de los registros existentes (no se guarda un contador aparte). */
export function nextId(prefix: string, items: { id: string }[], width: number): string {
  let max = 0;
  for (const it of items) {
    const m = it.id.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(width, '0')}`;
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}
