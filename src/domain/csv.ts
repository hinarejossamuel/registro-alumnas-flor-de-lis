import type { AppConfig, Student, StudentState } from './types';
import { STATE_LABEL, courseById, occupiesSeat } from './rules';

export interface StudentFilter {
  search: string;
  courseId: string; // '' = todos, 'sin-curso' = sin curso
  state: StudentState | '';
  includeArchived: boolean;
}

export const EMPTY_FILTER: StudentFilter = { search: '', courseId: '', state: '', includeArchived: false };

/**
 * Filtro del listado. Por defecto oculta archivadas y bajas (no son registros
 * activos); al filtrar por estado «Baja» o tildar «incluir archivadas» se ven.
 * Buscador, curso y estado se combinan siempre (Y lógico).
 */
export function applyFilter(students: Student[], f: StudentFilter): Student[] {
  const q = f.search.trim().toLowerCase();
  return students.filter((s) => {
    if (s.archived && !f.includeArchived) return false;
    if (!f.state && s.state === 'baja' && !f.includeArchived) return false;
    if (f.state && s.state !== f.state) return false;
    if (f.courseId === 'sin-curso' && s.courseId) return false;
    if (f.courseId && f.courseId !== 'sin-curso' && s.courseId !== f.courseId) return false;
    if (q && !s.alias.toLowerCase().includes(q) && !s.id.toLowerCase().includes(q)) return false;
    return true;
  });
}

export const CSV_HEADERS = [
  'id',
  'identificador',
  'email',
  'curso_id',
  'curso',
  'edicion',
  'turno',
  'estado',
  'ocupa_lugar',
  'sena',
  'precio_congelado',
  'fecha_inscripcion',
  'archivada',
  'version',
  'observaciones',
];

function cell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV con «;» como separador (abre bien en Excel en español). */
export function toCsv(students: Student[], config: AppConfig): string {
  const lines = [CSV_HEADERS.join(';')];
  for (const s of students) {
    lines.push(
      [
        s.id,
        s.alias,
        s.email,
        s.courseId ?? '',
        courseById(config, s.courseId)?.name ?? 'Sin curso',
        s.courseEdition ?? '',
        s.shift === 'manana' ? 'mañana' : 'tarde',
        STATE_LABEL[s.state],
        occupiesSeat(s, config) ? 'si' : 'no',
        s.deposit,
        s.priceAtEnrollment ?? '',
        s.enrolledAt,
        s.archived ? 'si' : 'no',
        s.version,
        s.notes,
      ]
        .map(cell)
        .join(';'),
    );
  }
  return lines.join('\r\n');
}

/** Lector mínimo del mismo CSV, usado por la conciliación para contar desde la exportación. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
