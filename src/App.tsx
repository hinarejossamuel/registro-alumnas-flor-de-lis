import { useState } from 'react';
import type { Profile } from './domain/types';
import { ACTORS, PROFILE_LABEL, SESSION_KEY } from './config/app';
import { StoreProvider, useStore } from './state/store';
import { Login } from './ui/Login';
import { Panel } from './ui/Panel';
import { Students } from './ui/Students';
import { Proposals } from './ui/Proposals';
import { History } from './ui/History';
import { Control } from './ui/Control';
import { Settings } from './ui/Settings';
import { Footer } from './ui/Footer';
import { Button, Notice, downloadText } from './ui/kit';
import { EMPTY_FILTER } from './domain/csv';

type View = 'panel' | 'alumnas' | 'propuestas' | 'historial' | 'control' | 'ajustes';
const VIEWS: { id: View; label: string }[] = [
  { id: 'panel', label: 'Panel' },
  { id: 'alumnas', label: 'Alumnas' },
  { id: 'propuestas', label: 'Propuestas' },
  { id: 'historial', label: 'Historial' },
  { id: 'control', label: 'Control' },
  { id: 'ajustes', label: 'Ajustes' },
];

function readSession(): Profile | null {
  try {
    const v = window.sessionStorage.getItem(SESSION_KEY);
    return v === 'operacion' || v === 'revisor' || v === 'auditor' ? v : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(readSession);

  if (!profile)
    return (
      <Login
        onEnter={(p) => {
          try {
            window.sessionStorage.setItem(SESSION_KEY, p);
          } catch {
            /* la sesión vive solo en memoria */
          }
          setProfile(p);
        }}
      />
    );

  return (
    <StoreProvider key={profile} actor={ACTORS[profile]}>
      <Shell
        onExit={() => {
          try {
            window.sessionStorage.removeItem(SESSION_KEY);
          } catch {
            /* nada */
          }
          setProfile(null);
        }}
      />
    </StoreProvider>
  );
}

function Shell({ onExit }: { onExit: () => void }) {
  const { state, loadError, loadRaw, actor, saveWarning, toast, setFilter, resetDemo, simulateFailure } = useStore();
  const [view, setView] = useState<View>('panel');

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-rosa-borde bg-crema/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pt-3">
          <div>
            <p className="font-titulo text-xl leading-tight text-ciruela">Flor de Lis · Cursos</p>
            <p className="text-[11px] text-tinta-suave">Demo local · no es autenticación real</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-rosa bg-white px-3 py-1 text-xs font-bold text-ciruela">Perfil: {PROFILE_LABEL[actor.profile]}</span>
            <Button variant="ghost" onClick={onExit} className="min-h-[32px] px-3 py-1 text-xs">
              Cambiar perfil
            </Button>
          </div>
        </div>
        <nav aria-label="Secciones" className="mx-auto max-w-6xl overflow-x-auto px-4">
          <ul className="flex gap-1 py-2">
            {VIEWS.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setView(v.id)}
                  aria-current={view === v.id ? 'page' : undefined}
                  className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ciruela ${
                    view === v.id ? 'bg-ciruela text-white' : 'text-ciruela hover:bg-rosa-suave'
                  }`}
                >
                  {v.label}
                  {v.id === 'propuestas' && state && state.proposals.some((p) => p.status === 'pendiente') && (
                    <span className="ml-1 inline-block h-2 w-2 rounded-full bg-rosa align-middle" aria-label="hay propuestas pendientes" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {saveWarning && (
          <div className="mb-4">
            <Notice kind="error">
              <strong>Aviso de guardado:</strong> {saveWarning}
            </Notice>
          </div>
        )}
        {simulateFailure && (
          <div className="mb-4">
            <Notice kind="warn">Está activa la simulación de fallo de guardado (Ajustes). Ningún cambio se va a guardar hasta que la desactives.</Notice>
          </div>
        )}

        {!state ? (
          <div className="mx-auto max-w-xl space-y-4">
            <Notice kind="error">
              <strong>No pudimos leer los datos guardados.</strong> No los pisamos ni recargamos la semilla automáticamente. Detalle: {loadError}
            </Notice>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => loadRaw && downloadText('flordelis-cursos-datos-danados.json', loadRaw, 'application/json')}>Descargar lo guardado</Button>
              {actor.profile !== 'auditor' && (
                <Button variant="danger" onClick={() => resetDemo()}>
                  Restaurar datos de prueba
                </Button>
              )}
            </div>
            <p className="text-sm text-tinta-suave">También podés restaurar una copia válida desde el pie.</p>
          </div>
        ) : (
          <>
            {view === 'panel' && (
              <Panel
                onOpenCourse={(courseId) => {
                  setFilter({ ...EMPTY_FILTER, courseId });
                  setView('alumnas');
                }}
              />
            )}
            {view === 'alumnas' && <Students />}
            {view === 'propuestas' && <Proposals />}
            {view === 'historial' && <History />}
            {view === 'control' && <Control />}
            {view === 'ajustes' && <Settings />}
          </>
        )}
      </main>

      <Footer />

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {toast && (
          <div className={`pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm font-bold shadow-lg ${toast.kind === 'ok' ? 'bg-ciruela text-white' : 'bg-alerta text-white'}`}>
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
}
