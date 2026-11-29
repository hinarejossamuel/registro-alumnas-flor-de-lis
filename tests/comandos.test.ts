import { describe, expect, it } from 'vitest';
import { execute } from '../src/domain/engine';
import { buildSeed } from '../src/domain/seed';
import { occupiedCount } from '../src/domain/rules';
import { AUD, FIXED_NOW, OP, REV, cmd, config, input } from './helpers';

const ctx = { config, now: FIXED_NOW };
const seed = buildSeed(config);

describe('Comandos repetidos (idempotencia)', () => {
  const data = { alias: 'Alumna 22', email: 'alumna22@ejemplo.test', courseId: 'exosomas', shift: 'manana', deposit: 20000, state: 'inscripta', notes: '' };

  it('mismo id y mismos datos: un único efecto y el mismo resultado', () => {
    const c = cmd('alta', data, { id: 'CMD-IDEM' });
    const first = execute(seed, c, ctx);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = execute(first.state, { ...c, at: '2026-12-01T10:05:00-03:00' }, ctx);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.duplicate).toBe(true);
    expect(second.result).toEqual(first.result);
    expect(second.state).toBe(first.state);
    expect(second.state.students.filter((s) => s.alias === 'Alumna 22')).toHaveLength(1);
    expect(occupiedCount(second.state.students, 'exosomas', config)).toBe(1);
  });

  it('mismo id con otros datos: rechazo sin escrituras', () => {
    const first = execute(seed, cmd('alta', data, { id: 'CMD-IDEM2' }), ctx);
    if (!first.ok) throw new Error('setup');
    const frozen = JSON.stringify(first.state);
    const other = execute(first.state, cmd('alta', { ...data, deposit: 30000 }, { id: 'CMD-IDEM2' }), ctx);
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.error.code).toBe('ID_REUTILIZADO');
    expect(JSON.stringify(first.state)).toBe(frozen);
  });

  it('reenviar el comando rechazado de la semilla devuelve el mismo rechazo', () => {
    const rec = seed.commands.find((c) => c.id === 'CMD-0006')!;
    const { status: _s, revision: _r, fingerprint: _f, result: _res, ...original } = rec;
    const out = execute(seed, original, ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error.code).toBe('CURSO_COMPLETO');
  });
});

describe('Revisiones desactualizadas', () => {
  it('editar con versión anterior a la vigente da conflicto y no escribe', () => {
    const s = seed.students.find((x) => x.alias === 'Alumna 9')!; // versión 2 por CMD-0005
    expect(s.version).toBe(2);
    const stale = execute(seed, cmd('editar', { ...input(s), notes: 'cambio viejo' }, { entityId: s.id, expectedVersion: 1 }), ctx);
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.error.code).toBe('REVISION_DESACTUALIZADA');
      expect(stale.error.message).toMatch(/versión 1.*la 2/);
    }
    // Actualizar los datos y volver a confirmar funciona.
    const fresh = execute(seed, cmd('editar', { ...input(s), notes: 'cambio al día' }, { entityId: s.id, expectedVersion: 2 }), ctx);
    expect(fresh.ok).toBe(true);
  });

  it('aprobar una propuesta sobre una ficha que cambió da conflicto', () => {
    const s = seed.students.find((x) => x.id === 'ALU-012')!;
    const edit = execute(seed, cmd('editar', { ...input(s), notes: 'nota' }, { entityId: s.id, expectedVersion: 1 }), ctx);
    if (!edit.ok) throw new Error('setup');
    const out = execute(edit.state, cmd('decidir', { decision: 'aprobada' }, { entityId: 'PRO-001', actor: REV }), ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error.code).toBe('REVISION_DESACTUALIZADA');
  });
});

describe('Perfiles de demo aplicados en el motor', () => {
  it('Auditor no cambia datos aunque invoque el motor directamente', () => {
    const out = execute(seed, cmd('baja', { reason: 'x' }, { entityId: 'ALU-001', expectedVersion: 1, actor: AUD }), ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error.code).toBe('SIN_PERMISO');
  });

  it('Revisor no puede dar altas; Operación no puede decidir propuestas', () => {
    const a = execute(seed, cmd('alta', {}, { actor: REV }), ctx);
    const b = execute(seed, cmd('decidir', { decision: 'aprobada' }, { entityId: 'PRO-001', actor: OP }), ctx);
    expect(!a.ok && a.error.code).toBe('SIN_PERMISO');
    expect(!b.ok && b.error.code).toBe('SIN_PERMISO');
  });

  it('una propuesta no mueve recursos y su creador no puede aprobarla', () => {
    const s = seed.students.find((x) => x.alias === 'Alumna 19')!;
    const prop = execute(seed, cmd('proponer', { changes: { courseId: 'exosomas', state: 'inscripta', deposit: 10000 }, reason: 'Pidió Exosomas' }, { entityId: s.id, expectedVersion: 1, actor: REV }), ctx);
    expect(prop.ok).toBe(true);
    if (!prop.ok) return;
    expect(occupiedCount(prop.state.students, 'exosomas', config)).toBe(0);
    expect(prop.state.students.find((x) => x.id === s.id)).toEqual(s);
    const self = execute(prop.state, cmd('decidir', { decision: 'aprobada' }, { entityId: prop.result.entityId, actor: REV }), ctx);
    expect(!self.ok && self.error.code).toBe('AUTOAPROBACION');
  });

  it('una corrección aprobada crea un ajuste vinculado sin reescribir antecedentes', () => {
    const eventsBefore = JSON.stringify(seed.events);
    const out = execute(seed, cmd('decidir', { decision: 'aprobada', note: 'ok' }, { entityId: 'PRO-001', actor: REV }), ctx);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(JSON.stringify(out.state.events.slice(0, seed.events.length))).toBe(eventsBefore);
    const ev = out.state.events.at(-1)!;
    expect(ev.type).toBe('correccion');
    expect(ev.proposalId).toBe('PRO-001');
    expect(ev.before!.shift).toBe('tarde');
    expect(ev.after.shift).toBe('manana');
    const p = out.state.proposals.find((x) => x.id === 'PRO-001')!;
    expect(p.status).toBe('aprobada');
    expect(p.decidedBy).not.toBe(p.createdBy);
    expect(p.eventId).toBe(ev.id);
  });
});
