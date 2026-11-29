import { useData } from '../state/store';
import { STATES, STATE_LABEL, average, courseStats, formatMoney, ratioLabel, stateCounts } from '../domain/rules';
import { Card, PageTitle } from './kit';

export function Panel({ onOpenCourse }: { onOpenCourse: (courseId: string) => void }) {
  const { state, config } = useData();
  const stats = courseStats(state.students, config);
  const counts = stateCounts(state.students);
  const totalCap = stats.reduce((a, s) => a + s.course.capacity, 0);
  const totalOcc = stats.reduce((a, s) => a + s.occupied, 0);
  const activeDeposits = state.students.filter((s) => !s.archived && (s.state === 'inscripta' || s.state === 'cursando')).map((s) => s.deposit);
  const avg = average(activeDeposits);

  return (
    <>
      <PageTitle title="Panel de cupos" subtitle="Cuántos lugares quedan en cada curso, sin contar a mano." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map(({ course, reserved, attending, occupied, free, full }) => (
          <Card key={course.id} className={full ? 'border-alerta' : ''}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-titulo text-lg text-ciruela">{course.name}</h2>
                <p className="text-xs text-tinta-suave">
                  {course.format} · {formatMoney(course.price)} · edición {course.edition}
                </p>
              </div>
              {full && <span className="shrink-0 rounded-full bg-alerta px-2.5 py-1 text-xs font-bold text-white">Curso completo</span>}
            </div>
            <div className="mt-4 flex items-end gap-2">
              <span className={`font-titulo text-5xl leading-none ${full ? 'text-alerta' : 'text-ciruela'}`} aria-label={`${free} lugares libres`}>
                {free}
              </span>
              <span className="pb-1 text-sm text-tinta-suave">{free === 1 ? 'lugar libre' : 'lugares libres'}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-rosa-suave" aria-hidden="true">
              <div className={`h-full ${full ? 'bg-alerta' : 'bg-rosa'}`} style={{ width: `${Math.min(100, (occupied / course.capacity) * 100)}%` }} />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <dt className="text-tinta-suave">Cupo</dt>
                <dd className="text-base font-bold">{course.capacity}</dd>
              </div>
              <div>
                <dt className="text-tinta-suave">Ocupados</dt>
                <dd className="text-base font-bold">{occupied}</dd>
              </div>
              <div>
                <dt className="text-tinta-suave">Libres</dt>
                <dd className="text-base font-bold">{free}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-tinta-suave">
              {reserved} reservados (Inscripta) · {attending} en uso (Cursando)
            </p>
            <button type="button" onClick={() => onOpenCourse(course.id)} className="mt-3 text-sm font-bold text-ciruela underline-offset-2 hover:underline">
              Ver alumnas del curso →
            </button>
          </Card>
        ))}
      </div>

      <h2 className="mt-8 font-titulo text-xl text-ciruela">Alumnas por estado</h2>
      <p className="text-xs text-tinta-suave">Fichas no archivadas.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {STATES.map((s) => (
          <Card key={s} className="text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-tinta-suave">{STATE_LABEL[s]}</p>
            <p className="font-titulo text-3xl text-ciruela">{counts[s]}</p>
            <p className="text-[11px] text-tinta-suave">{s === 'inscripta' || s === 'cursando' ? 'ocupa lugar' : 'no ocupa lugar'}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-tinta-suave">Ocupación total</p>
          <p className="font-titulo text-2xl text-ciruela">{ratioLabel(totalOcc, totalCap)}</p>
          <p className="text-xs text-tinta-suave">
            {totalOcc} de {totalCap} lugares en {stats.length} cursos
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-tinta-suave">Seña promedio de alumnas activas</p>
          <p className="font-titulo text-2xl text-ciruela">{avg == null ? 'Sin datos' : formatMoney(avg)}</p>
          <p className="text-xs text-tinta-suave">Sobre {activeDeposits.length} alumnas Inscriptas o Cursando</p>
        </Card>
      </div>
    </>
  );
}
