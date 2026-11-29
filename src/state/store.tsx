import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Actor, Command, CommandType, Snapshot } from '../domain/types';
import { APP_CONFIG } from '../config/courses';
import { STORAGE_KEY } from '../config/app';
import { can, newCommandId, type RuleError } from '../domain/engine';
import { commit, failingAdapter, loadOrSeed, localStorageAdapter, replaceAll, type LoadResult } from '../domain/storage';
import { buildSeed } from '../domain/seed';
import { EMPTY_FILTER, type StudentFilter } from '../domain/csv';

export type DispatchResult = { ok: true; message: string; entityId: string | null } | { ok: false; error: RuleError };

interface Store {
  state: Snapshot | null;
  loadError: string | null;
  loadRaw: string | null;
  actor: Actor;
  saveWarning: string | null;
  simulateFailure: boolean;
  setSimulateFailure: (v: boolean) => void;
  filter: StudentFilter;
  setFilter: (f: StudentFilter) => void;
  can: (type: CommandType) => boolean;
  /** Ejecuta un comando. Si se pasa commandId (reintento), se reutiliza. */
  dispatch: (input: Omit<Command, 'id' | 'actor' | 'at'> & { id?: string }) => DispatchResult;
  restore: (snapshot: Snapshot) => { ok: true } | { ok: false; error: string };
  resetDemo: () => { ok: true } | { ok: false; error: string };
  toast: { kind: 'ok' | 'error'; text: string } | null;
  notify: (kind: 'ok' | 'error', text: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ actor, children }: { actor: Actor; children: ReactNode }) {
  const failRef = useRef(false);
  const adapter = useMemo(() => failingAdapter(localStorageAdapter(), () => failRef.current), []);
  const [initial] = useState<LoadResult>(() => loadOrSeed(adapter, STORAGE_KEY, APP_CONFIG));
  const [state, setState] = useState<Snapshot | null>(initial.ok ? initial.state : null);
  const [saveWarning, setSaveWarning] = useState<string | null>(initial.ok ? initial.warning : null);
  const [simulateFailure, setSim] = useState(false);
  const [filter, setFilter] = useState<StudentFilter>(EMPTY_FILTER);
  const [toast, setToast] = useState<Store['toast']>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;

  const notify = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const setSimulateFailure = useCallback((v: boolean) => {
    failRef.current = v;
    setSim(v);
  }, []);

  const dispatch = useCallback<Store['dispatch']>(
    (input) => {
      const current = stateRef.current;
      if (!current) return { ok: false, error: { code: 'SIN_DATOS', message: 'No hay datos cargados.' } };
      const cmd: Command = { ...input, id: input.id ?? newCommandId(), actor, at: new Date().toISOString() };
      const out = commit(adapter, STORAGE_KEY, current, cmd, APP_CONFIG, cmd.at);
      if (!out.ok) {
        if (out.error.code === 'GUARDADO_FALLIDO') setSaveWarning(out.error.message);
        return { ok: false, error: out.error };
      }
      setSaveWarning(null);
      stateRef.current = out.state;
      setState(out.state);
      return { ok: true, message: out.duplicate ? `${out.result.message} (ya estaba aplicado)` : out.result.message, entityId: out.result.entityId };
    },
    [actor, adapter],
  );

  const restore = useCallback<Store['restore']>(
    (snapshot) => {
      if (actor.profile === 'auditor') return { ok: false, error: 'El perfil Auditor no restaura copias.' };
      const res = replaceAll(adapter, STORAGE_KEY, snapshot);
      if (!res.ok) {
        setSaveWarning(res.error);
        return res;
      }
      setSaveWarning(null);
      stateRef.current = snapshot;
      setState(snapshot);
      return res;
    },
    [actor, adapter],
  );

  const resetDemo = useCallback<Store['resetDemo']>(() => restore(buildSeed(APP_CONFIG)), [restore]);

  const value: Store = {
    state,
    loadError: initial.ok ? null : initial.error,
    loadRaw: initial.ok ? null : initial.raw,
    actor,
    saveWarning,
    simulateFailure,
    setSimulateFailure,
    filter,
    setFilter,
    can: (type) => can(actor.profile, type),
    dispatch,
    restore,
    resetDemo,
    toast,
    notify,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fuera de StoreProvider');
  return s;
}

/** Igual que useStore pero garantiza datos cargados (las pantallas solo se muestran con datos). */
export function useData() {
  const s = useStore();
  if (!s.state) throw new Error('Sin datos');
  return { ...s, state: s.state, config: APP_CONFIG };
}
