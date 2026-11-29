import { describe, expect, it } from 'vitest';
import { buildSeed } from '../src/domain/seed';
import { commit, failingAdapter, loadOrSeed, memoryAdapter } from '../src/domain/storage';
import { validateBackup, makeBackup } from '../src/domain/backup';
import { reconcile } from '../src/domain/reconcile';
import { average, inPeriod, occupiedCount, ratioLabel } from '../src/domain/rules';
import { FIXED_NOW, cmd, config } from './helpers';

const KEY = 'flordelis-cursos:datos';

describe('Carga inicial', () => {
  it('carga la semilla solo si no existe la clave propia', () => {
    const mem = memoryAdapter({ 'otra-app': 'no tocar' });
    const first = loadOrSeed(mem, KEY, config);
    expect(first.ok && first.source).toBe('semilla');
    expect(mem.data['otra-app']).toBe('no tocar');
    const second = loadOrSeed(mem, KEY, config);
    expect(second.ok && second.source).toBe('guardado');
  });

  it('si la clave existe pero está dañada no recarga la semilla ni la pisa', () => {
    const mem = memoryAdapter({ [KEY]: '{"schemaVersion":2,"students":[' });
    const out = loadOrSeed(mem, KEY, config);
    expect(out.ok).toBe(false);
    expect(mem.data[KEY]).toBe('{"schemaVersion":2,"students":[');
    expect(mem.writes).toBe(0);
  });
});

describe('Fallo del adaptador local', () => {
  it('fallo antes del commit: estado anterior intacto; reintentar con el mismo id guarda una sola operación', () => {
    const mem = memoryAdapter();
    let broken = true;
    const adapter = failingAdapter(mem, () => broken);
    const seed = buildSeed(config);
    const frozen = JSON.stringify(seed);
    const draft = { alias: 'Alumna 22', email: 'alumna22@ejemplo.test', courseId: 'dermapen', shift: 'tarde', deposit: 10000, state: 'inscripta', notes: 'borrador' };
    const c = cmd('alta', draft, { id: 'CMD-RETRY' });

    const fail = commit(adapter, KEY, seed, c, config, FIXED_NOW);
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.error.code).toBe('GUARDADO_FALLIDO');
    expect(JSON.stringify(seed)).toBe(frozen);
    expect(mem.data[KEY]).toBeUndefined();
    // El borrador (draft) y el id siguen disponibles en el llamador: reintentamos.
    broken = false;
    const retry = commit(adapter, KEY, seed, c, config, FIXED_NOW);
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(mem.writes).toBe(1);
    expect(retry.state.events.filter((e) => e.commandId === 'CMD-RETRY')).toHaveLength(1);
    expect(occupiedCount(retry.state.students, 'dermapen', config)).toBe(6);
    // Un tercer envío del mismo comando no vuelve a escribir.
    const again = commit(adapter, KEY, retry.state, c, config, FIXED_NOW);
    expect(again.ok && again.duplicate).toBe(true);
    expect(mem.writes).toBe(1);
  });
});

describe('Migración v1 → v2', () => {
  const seed = buildSeed(config);
  const v1 = {
    schemaVersion: 1,
    students: seed.baseline.students.map((b) => {
      const s = seed.students.find((x) => x.id === b.id)!;
      return { id: s.id, alias: s.alias, email: s.email, courseId: b.courseId, shift: s.shift, deposit: b.deposit, state: b.state, notes: s.notes, enrolledAt: s.enrolledAt };
    }),
    attendances: seed.attendances,
  };

  it('conserva ids y cantidades, agrega revision 1 y listas vacías', () => {
    const report = validateBackup(JSON.stringify(v1), config);
    expect(report.ok).toBe(true);
    expect(report.migratedFrom).toBe(1);
    const s = report.snapshot!;
    expect(s.schemaVersion).toBe(2);
    expect(s.revision).toBe(1);
    expect(s.events).toEqual([]);
    expect(s.commands).toEqual([]);
    expect(s.students.map((x) => x.id)).toEqual(v1.students.map((x) => x.id));
    expect(s.attendances).toHaveLength(v1.attendances.length);
    expect(s.students.reduce((a, x) => a + x.deposit, 0)).toBe(v1.students.reduce((a, x) => a + x.deposit, 0));
    expect(occupiedCount(s.students, 'hifu', config)).toBe(3);
    expect(reconcile(s, config).differences).toEqual([]);
  });

  it('al cargar, la v1 se migra y recién después se reemplaza la copia', () => {
    const mem = memoryAdapter({ [KEY]: JSON.stringify(v1) });
    const out = loadOrSeed(mem, KEY, config);
    expect(out.ok && out.source).toBe('migrado');
    expect(JSON.parse(mem.data[KEY]).schemaVersion).toBe(2);
  });

  it('una v1 con referencia inexistente deja intacto el estado previo', () => {
    const broken = { ...v1, attendances: [...v1.attendances, { id: 'ASI-999', studentId: 'ALU-404', courseId: 'hifu', date: '2026-11-01' }] };
    const mem = memoryAdapter({ [KEY]: JSON.stringify(broken) });
    const out = loadOrSeed(mem, KEY, config);
    expect(out.ok).toBe(false);
    expect(mem.writes).toBe(0);
    expect(JSON.parse(mem.data[KEY]).schemaVersion).toBe(1);
  });
});

describe('Rechazo de restauración inválida', () => {
  const seed = buildSeed(config);
  const good = JSON.stringify(makeBackup(seed, FIXED_NOW));

  it('acepta una copia v2 válida', () => {
    expect(validateBackup(good, config).ok).toBe(true);
  });

  it('rechaza copia truncada', () => {
    const r = validateBackup(good.slice(0, good.length / 2), config);
    expect(r.ok).toBe(false);
    expect(r.snapshot).toBeNull();
  });

  it('rechaza ids repetidos', () => {
    const dup = structuredClone(seed);
    dup.students.push({ ...dup.students[0], alias: 'Alumna X' });
    const r = validateBackup(JSON.stringify(dup), config);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/repetido/);
  });

  it('rechaza referencias inválidas y versiones desconocidas', () => {
    const bad = structuredClone(seed);
    bad.events[0].commandId = 'CMD-NO-EXISTE';
    expect(validateBackup(JSON.stringify(bad), config).ok).toBe(false);
    const unknown = { ...seed, schemaVersion: 7 };
    expect(validateBackup(JSON.stringify(unknown), config).ok).toBe(false);
  });

  it('rechaza una copia que supera el cupo', () => {
    const over = structuredClone(seed);
    const s = over.students.find((x) => x.alias === 'Alumna 19')!;
    Object.assign(s, { courseId: 'hifu', courseEdition: 1, state: 'inscripta', deposit: 1000 });
    const r = validateBackup(JSON.stringify(over), config);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/superan el cupo/);
  });
});

describe('Conciliación y reloj fijo', () => {
  it('detecta y muestra una diferencia entre fichas y eventos (no la oculta con cero)', () => {
    const seed = buildSeed(config);
    const tampered = structuredClone(seed);
    tampered.students.find((s) => s.id === 'ALU-008')!.deposit = 99999;
    const r = reconcile(tampered, config);
    expect(r.differences.some((d) => d.scope === 'Fichas' && d.detail.includes('Alumna 8'))).toBe(true);
    expect(r.differences.some((d) => d.scope === 'Señas')).toBe(true);
  });

  it('límites de período inclusivos en la zona configurada', () => {
    const tz = config.timeZone;
    // 23:59 del 30/11 en Argentina es 02:59 UTC del 01/12: cuenta como 30/11.
    expect(inPeriod('2026-12-01T02:59:00Z', '2026-11-30', '2026-11-30', tz)).toBe(true);
    expect(inPeriod('2026-12-01T03:00:00Z', '2026-11-30', '2026-11-30', tz)).toBe(false);
    expect(inPeriod(FIXED_NOW, '2026-12-01', null, tz)).toBe(true);
    expect(inPeriod(FIXED_NOW, null, '2026-11-30', tz)).toBe(false);
  });

  it('indicadores sin datos no muestran 0% ni promedio 0', () => {
    expect(ratioLabel(0, 0)).toBe('Sin datos');
    expect(ratioLabel(3, 4)).toBe('75%');
    expect(average([])).toBeNull();
  });
});
