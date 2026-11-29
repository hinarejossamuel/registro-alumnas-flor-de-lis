import type { AppConfig, Command, Snapshot } from './types';
import { execute, type Outcome, type RuleError } from './engine';
import { validateBackup } from './backup';
import { buildSeed } from './seed';

/** Adaptador de persistencia. En la app es localStorage; en pruebas, uno en memoria. */
export interface StorageAdapter {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}

export function localStorageAdapter(): StorageAdapter {
  return {
    read: (k) => window.localStorage.getItem(k),
    write: (k, v) => window.localStorage.setItem(k, v),
    remove: (k) => window.localStorage.removeItem(k),
  };
}

export function memoryAdapter(initial: Record<string, string> = {}): StorageAdapter & { data: Record<string, string>; writes: number } {
  const data = { ...initial };
  const a = {
    data,
    writes: 0,
    read: (k: string) => (k in data ? data[k] : null),
    write: (k: string, v: string) => {
      data[k] = v;
      a.writes += 1;
    },
    remove: (k: string) => {
      delete data[k];
    },
  };
  return a;
}

/** Envuelve un adaptador y hace fallar write() cuando shouldFail() es true (simula cuota llena). */
export function failingAdapter(base: StorageAdapter, shouldFail: () => boolean): StorageAdapter {
  return {
    read: (k) => base.read(k),
    write: (k, v) => {
      if (shouldFail()) throw new DOMException('Simulación: no hay espacio en el almacenamiento local.', 'QuotaExceededError');
      base.write(k, v);
    },
    remove: (k) => base.remove(k),
  };
}

export type LoadResult =
  | { ok: true; state: Snapshot; source: 'guardado' | 'semilla' | 'migrado'; warning: string | null }
  | { ok: false; error: string; raw: string };

/**
 * Carga inicial. La semilla se carga SOLO si no existe la clave propia.
 * Si la clave existe pero está dañada, NO se recarga la semilla: se informa.
 */
export function loadOrSeed(adapter: StorageAdapter, key: string, config: AppConfig): LoadResult {
  let raw: string | null;
  try {
    raw = adapter.read(key);
  } catch {
    raw = null;
  }
  if (raw == null) {
    const seed = buildSeed(config);
    try {
      adapter.write(key, JSON.stringify(seed));
      return { ok: true, state: seed, source: 'semilla', warning: null };
    } catch {
      return { ok: true, state: seed, source: 'semilla', warning: 'No se pudieron guardar los datos de ejemplo en este navegador. Vas a ver la demo, pero los cambios no se guardarán.' };
    }
  }
  const report = validateBackup(raw, config);
  if (!report.ok || !report.snapshot) return { ok: false, error: report.errors.join(' '), raw };
  if (report.migratedFrom === 1) {
    // Migración validada completa antes de reemplazar la copia anterior.
    try {
      adapter.write(key, JSON.stringify(report.snapshot));
      return { ok: true, state: report.snapshot, source: 'migrado', warning: null };
    } catch {
      return { ok: true, state: report.snapshot, source: 'migrado', warning: 'Migramos los datos a v2 pero no se pudieron guardar. La copia v1 sigue intacta.' };
    }
  }
  return { ok: true, state: report.snapshot, source: 'guardado', warning: null };
}

export type CommitOutcome = Outcome | { ok: false; error: RuleError & { code: 'GUARDADO_FALLIDO' } };

/**
 * Aplica un comando: valida con el motor, persiste UNA vez y recién ahí
 * devuelve éxito. Si el guardado falla, devuelve el estado anterior intacto
 * (el llamador conserva borrador e id de comando para reintentar).
 */
export function commit(adapter: StorageAdapter, key: string, state: Snapshot, cmd: Command, config: AppConfig, now: string): CommitOutcome {
  const out = execute(state, cmd, { config, now });
  if (!out.ok || out.duplicate) return out;
  try {
    adapter.write(key, JSON.stringify(out.state));
  } catch {
    return {
      ok: false,
      error: {
        code: 'GUARDADO_FALLIDO',
        message: 'No se pudo guardar en este navegador. No se aplicó ningún cambio: tus datos y lo que escribiste siguen acá. Podés reintentar.',
      },
    };
  }
  return out;
}

/** Reemplaza la copia completa (restaurar). Solo toca la clave propia. */
export function replaceAll(adapter: StorageAdapter, key: string, snapshot: Snapshot): { ok: true } | { ok: false; error: string } {
  try {
    adapter.write(key, JSON.stringify(snapshot));
    return { ok: true };
  } catch {
    return { ok: false, error: 'No se pudo guardar la copia restaurada. Los datos anteriores siguen intactos.' };
  }
}
