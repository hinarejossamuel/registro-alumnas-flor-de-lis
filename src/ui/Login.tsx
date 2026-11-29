import { useState } from 'react';
import type { Profile } from '../domain/types';
import { PANEL_KEY, PROFILE_HELP, PROFILE_LABEL } from '../config/app';
import { Button, Field, Notice, inputClass } from './kit';

export function Login({ onEnter }: { onEnter: (profile: Profile) => void }) {
  const [key, setKey] = useState('');
  const [profile, setProfile] = useState<Profile>('operacion');
  const [error, setError] = useState('');

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <form
        className="w-full max-w-md rounded-3xl border border-rosa-borde bg-white p-6 shadow-sm sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (key !== PANEL_KEY) {
            setError('La clave no coincide. Probá de nuevo.');
            return;
          }
          onEnter(profile);
        }}
      >
        <p className="text-xs font-bold uppercase tracking-widest text-rosa">Clínica Dermatoestética</p>
        <h1 className="mt-1 font-titulo text-3xl text-ciruela">Flor de Lis · Cursos</h1>
        <p className="mt-2 text-sm text-tinta-suave">Registro de alumnas y cupos por curso.</p>

        <div className="mt-6 space-y-4">
          <Field label="Clave del panel" htmlFor="clave" error={error}>
            <input
              id="clave"
              type="password"
              autoComplete="off"
              className={inputClass}
              value={key}
              aria-invalid={!!error}
              onChange={(e) => {
                setKey(e.target.value);
                setError('');
              }}
            />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-bold">Perfil de demo</legend>
            <div className="space-y-2">
              {(Object.keys(PROFILE_LABEL) as Profile[]).map((p) => (
                <label key={p} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${profile === p ? 'border-ciruela bg-rosa-suave' : 'border-rosa-borde'}`}>
                  <input type="radio" name="perfil" value={p} checked={profile === p} onChange={() => setProfile(p)} className="mt-1 accent-[#5B2A4A]" />
                  <span>
                    <span className="font-bold text-ciruela">{PROFILE_LABEL[p]}</span>
                    <span className="block text-tinta-suave">{PROFILE_HELP[p]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" variant="primary" className="w-full">
            Entrar
          </Button>
        </div>

        <div className="mt-6">
          <Notice kind="info">
            <strong>Esto no es autenticación real.</strong> La clave está escrita en el código y los perfiles son locales de demo: sirven para
            mostrar el flujo, no protegen datos. Todo se guarda solo en este navegador.
          </Notice>
        </div>
      </form>
    </main>
  );
}
