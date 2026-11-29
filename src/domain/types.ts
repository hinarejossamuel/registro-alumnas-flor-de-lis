export type StudentState = 'consulta' | 'inscripta' | 'cursando' | 'egresada' | 'baja';
export type Shift = 'manana' | 'tarde';
export type Profile = 'operacion' | 'revisor' | 'auditor';

export interface Actor {
  id: string;
  profile: Profile;
  label: string;
}

export interface Course {
  id: string;
  name: string;
  format: string;
  sessions: number;
  hoursPerSession: number;
  /** Pesos argentinos, enteros. */
  price: number;
  capacity: number;
  edition: number;
}

export interface AppConfig {
  courses: Course[];
  timeZone: string;
  locale: string;
  shifts: Record<Shift, string>;
}

/** Datos editables de una alumna (lo que carga el formulario). */
export interface StudentInput {
  alias: string;
  email: string;
  courseId: string | null;
  shift: Shift;
  deposit: number;
  state: StudentState;
  notes: string;
}

export interface Student extends StudentInput {
  id: string;
  /** Edición del curso a la que pertenece (instantánea). */
  courseEdition: number | null;
  /** Precio del curso congelado al inscribirse (instantánea histórica). */
  priceAtEnrollment: number | null;
  /** Fecha de inscripción / primer contacto, yyyy-mm-dd en la zona configurada. */
  enrolledAt: string;
  archived: boolean;
  version: number;
  updatedAt: string;
}

export interface Attendance {
  id: string;
  studentId: string;
  courseId: string;
  date: string;
}

export type CommandType =
  | 'alta'
  | 'editar'
  | 'avanzar'
  | 'baja'
  | 'archivar'
  | 'reactivar'
  | 'proponer'
  | 'decidir';

export interface Command {
  id: string;
  type: CommandType;
  entity: 'alumna' | 'propuesta';
  entityId: string | null;
  actor: Actor;
  at: string;
  /** Versión de la ficha que la persona tenía a la vista. */
  expectedVersion: number | null;
  data: Record<string, unknown>;
}

export interface CommandResult {
  ok: boolean;
  code: string;
  message: string;
  entityId: string | null;
  eventId: string | null;
}

export interface CommandRecord extends Command {
  status: 'aplicado' | 'rechazado';
  /** Revisión del estado que produjo (null si fue rechazado). */
  revision: number | null;
  fingerprint: string;
  result: CommandResult;
}

export type StudentSnapshot = Omit<Student, 'updatedAt'>;

export interface SeatEffect {
  courseId: string;
  delta: number;
}

export interface Effect {
  stateFrom: StudentState | null;
  stateTo: StudentState;
  seats: SeatEffect[];
  depositDelta: number;
  archived: 'archivada' | 'reactivada' | null;
}

export type EventType =
  | 'alta'
  | 'edicion'
  | 'avance'
  | 'baja'
  | 'archivo'
  | 'reactivacion'
  | 'correccion'
  | 'propuesta_creada'
  | 'propuesta_rechazada';

export interface DomainEvent {
  id: string;
  commandId: string;
  type: EventType;
  studentId: string;
  proposalId: string | null;
  at: string;
  actorId: string;
  profile: Profile;
  reason: string;
  revision: number;
  before: StudentSnapshot | null;
  after: StudentSnapshot;
  effect: Effect;
}

export interface Proposal {
  id: string;
  studentId: string;
  baseVersion: number;
  changes: Partial<StudentInput>;
  reason: string;
  createdBy: string;
  createdAt: string;
  status: 'pendiente' | 'aprobada' | 'rechazada';
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string;
  eventId: string | null;
}

/** Estado base de cada alumna en la revisión 1, para reconstruir desde eventos. */
export interface BaselineStudent {
  id: string;
  state: StudentState;
  courseId: string | null;
  courseEdition: number | null;
  deposit: number;
  archived: boolean;
}

export interface Snapshot {
  schemaVersion: 2;
  app: 'flordelis-cursos';
  revision: number;
  students: Student[];
  attendances: Attendance[];
  events: DomainEvent[];
  commands: CommandRecord[];
  proposals: Proposal[];
  baseline: { revision: number; students: BaselineStudent[] };
}
