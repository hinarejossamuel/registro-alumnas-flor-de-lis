import { describe, expect, it } from 'vitest';
import { execute } from '../src/domain/engine';
import { occupiedCount } from '../src/domain/rules';
import { buildSeed } from '../src/domain/seed';
import { reconcile } from '../src/domain/reconcile';
import { FIXED_NOW, cmd, config, fixtureConfig, fixtureStudent, input, snapshotWith } from './helpers';

describe('Reto «Cupo de estética y bajas con antecedentes» (fixture aislada, cupo 8)', () => {
  const eight = Array.from({ length: 8 }, (_, i) => fixtureStudent(i + 1, { state: i < 4 ? 'inscripta' : 'cursando' }));
  const base = snapshotWith(eight);
  const ctx = { config: fixtureConfig, now: FIXED_NOW };
  const ninth = { alias: 'Alumna 9', email: 'alumna9@ejemplo.test', courseId: 'prueba8', shift: 'tarde', deposit: 10000, notes: '' };

  it('con 8 de 8 activas rechaza la novena activa y no toca el estado', () => {
    const before = JSON.stringify(base);
    const out = execute(base, cmd('alta', { ...ninth, state: 'inscripta' }), ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.error.code).toBe('CURSO_COMPLETO');
      expect(out.error.message).toContain('Curso completo');
    }
    expect(JSON.stringify(base)).toBe(before);
    expect(occupiedCount(base.students, 'prueba8', fixtureConfig)).toBe(8);
  });

  it('guardarla en espera (Consulta) mantiene 8 y no inventa asistencia ni pago', () => {
    const out = execute(base, cmd('alta', { ...ninth, deposit: 0, state: 'consulta' }), ctx);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const s = out.state;
    expect(occupiedCount(s.students, 'prueba8', fixtureConfig)).toBe(8);
    expect(s.attendances).toHaveLength(0);
    const created = s.students.find((x) => x.alias === 'Alumna 9')!;
    expect(created.state).toBe('consulta');
    expect(created.deposit).toBe(0);
    expect(created.priceAtEnrollment).toBeNull();
    expect(s.events.at(-1)!.effect.seats).toEqual([]);
    expect(s.events.at(-1)!.effect.depositDelta).toBe(0);
  });

  it('una baja libera el lugar sin borrar asistencias y la reactivación exige capacidad actual', () => {
    const withAtt = { ...base, attendances: [{ id: 'ASI-001', studentId: 'ALU-005', courseId: 'prueba8', date: '2026-11-25' }] };
    const baja = execute(withAtt, cmd('baja', { reason: 'test' }, { entityId: 'ALU-005', expectedVersion: 1 }), ctx);
    expect(baja.ok).toBe(true);
    if (!baja.ok) return;
    expect(occupiedCount(baja.state.students, 'prueba8', fixtureConfig)).toBe(7);
    expect(baja.state.attendances).toHaveLength(1);

    // Otra alumna toma el lugar liberado…
    const otra = execute(baja.state, cmd('alta', { ...ninth, state: 'inscripta' }), ctx);
    expect(otra.ok).toBe(true);
    if (!otra.ok) return;
    // …y reactivar a la de baja se rechaza porque ya no hay capacidad.
    const react = execute(otra.state, cmd('reactivar', {}, { entityId: 'ALU-005', expectedVersion: 2 }), ctx);
    expect(react.ok).toBe(false);
    if (!react.ok) expect(react.error.code).toBe('CURSO_COMPLETO');
    expect(otra.state.students.find((s) => s.id === 'ALU-005')!.state).toBe('baja');
  });
});

describe('Semilla y caso de aceptación del catálogo', () => {
  const seed = buildSeed(config);
  const ctx = { config, now: FIXED_NOW };

  it('arranca con HIFU 4/4, Dermapen 5/6, Cosmetología 6/10 y concilia sin diferencias', () => {
    expect(occupiedCount(seed.students, 'hifu', config)).toBe(4);
    expect(occupiedCount(seed.students, 'dermapen', config)).toBe(5);
    expect(occupiedCount(seed.students, 'cosmetologia', config)).toBe(6);
    expect(seed.students.filter((s) => s.courseId === 'aparatologia' && s.state === 'egresada')).toHaveLength(2);
    expect(seed.students.filter((s) => s.state === 'baja')).toHaveLength(1);
    expect(seed.students.filter((s) => s.state === 'consulta' && !s.courseId)).toHaveLength(3);
    expect(seed.commands).toHaveLength(6);
    expect(seed.commands.filter((c) => c.status === 'aplicado').map((c) => c.revision)).toEqual([2, 3, 4, 5, 6]);
    expect(seed.events).toHaveLength(5);
    expect(seed.proposals.map((p) => p.status)).toEqual(['pendiente', 'rechazada']);
    expect(reconcile(seed, config).differences).toEqual([]);
  });

  it('con HIFU completo, pasar a Baja a una alumna deja 1 lugar e inscribe a una Consulta', () => {
    const blocked = seed.students.find((s) => s.alias === 'Alumna 19')!;
    const first = execute(seed, cmd('editar', { ...input(blocked), courseId: 'hifu', state: 'inscripta', deposit: 40000 }, { entityId: blocked.id, expectedVersion: 1 }), ctx);
    expect(first.ok).toBe(false);

    const baja = execute(seed, cmd('baja', { reason: 'No puede asistir el lunes' }, { entityId: 'ALU-001', expectedVersion: 1 }), ctx);
    expect(baja.ok).toBe(true);
    if (!baja.ok) return;
    expect(occupiedCount(baja.state.students, 'hifu', config)).toBe(3);

    const ok = execute(baja.state, cmd('editar', { ...input(blocked), courseId: 'hifu', state: 'inscripta', deposit: 40000 }, { entityId: blocked.id, expectedVersion: 1 }), ctx);
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(occupiedCount(ok.state.students, 'hifu', config)).toBe(4);
    expect(ok.state.students.find((s) => s.id === blocked.id)!.priceAtEnrollment).toBe(150000);
    expect(reconcile(ok.state, config).differences).toEqual([]);
  });

  it('Inscripta exige seña mayor que 0 y no mayor que el precio', () => {
    const c = seed.students.find((s) => s.alias === 'Alumna 20')!;
    const zero = execute(seed, cmd('editar', { ...input(c), courseId: 'exosomas', state: 'inscripta', deposit: 0 }, { entityId: c.id, expectedVersion: 1 }), ctx);
    expect(!zero.ok && zero.error.code).toBe('SENA_REQUERIDA');
    const over = execute(seed, cmd('editar', { ...input(c), courseId: 'exosomas', state: 'inscripta', deposit: 140001 }, { entityId: c.id, expectedVersion: 1 }), ctx);
    expect(!over.ok && over.error.fields?.deposit).toMatch(/precio del curso/);
    const ok = execute(seed, cmd('editar', { ...input(c), courseId: 'exosomas', state: 'inscripta', deposit: 140000 }, { entityId: c.id, expectedVersion: 1 }), ctx);
    expect(ok.ok).toBe(true);
  });

  it('rechaza identificador repetido y email inválido', () => {
    const out = execute(seed, cmd('alta', { alias: 'alumna 3', email: 'sin-arroba', courseId: null, shift: 'manana', deposit: 0, state: 'consulta', notes: '' }), ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.error.fields?.alias).toMatch(/Ya hay una alumna/);
      expect(out.error.fields?.email).toMatch(/formato válido/);
    }
  });

  it('archivar libera el lugar en los contadores y conserva la ficha', () => {
    const out = execute(seed, cmd('archivar', { reason: 'prueba' }, { entityId: 'ALU-002', expectedVersion: 1 }), ctx);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(occupiedCount(out.state.students, 'hifu', config)).toBe(3);
    expect(out.state.students.find((s) => s.id === 'ALU-002')!.archived).toBe(true);
    expect(out.state.students).toHaveLength(seed.students.length);
  });

  it('abrir una nueva edición en la configuración reinicia el cupo sin tocar fichas', () => {
    const nextEdition = { ...config, courses: config.courses.map((c) => (c.id === 'hifu' ? { ...c, edition: 2 } : c)) };
    expect(occupiedCount(seed.students, 'hifu', nextEdition)).toBe(0);
    expect(occupiedCount(seed.students, 'hifu', config)).toBe(4);
  });
});
