import type { Actor, Profile } from '../domain/types';

/**
 * Clave del panel. NO es autenticación real: está escrita en el código y
 * cualquiera que lea el código la ve. Sirve solo para la demo.
 * Para cambiarla, editá este valor y recargá la app.
 */
export const PANEL_KEY = 'florDeLis2026';

/** Clave propia de almacenamiento: la app solo lee y escribe esta clave. */
export const STORAGE_KEY = 'flordelis-cursos:datos';
/** Sesión de la demo (perfil elegido). Vive en sessionStorage. */
export const SESSION_KEY = 'flordelis-cursos:sesion';

/** Actores sintéticos de demo, uno por perfil. */
export const ACTORS: Record<Profile, Actor> = {
  operacion: { id: 'demo-operacion', profile: 'operacion', label: 'Operación (demo)' },
  revisor: { id: 'demo-revisor', profile: 'revisor', label: 'Revisor (demo)' },
  auditor: { id: 'demo-auditor', profile: 'auditor', label: 'Auditor (demo)' },
};

export const PROFILE_LABEL: Record<Profile, string> = {
  operacion: 'Operación',
  revisor: 'Revisor',
  auditor: 'Auditor',
};

export const PROFILE_HELP: Record<Profile, string> = {
  operacion: 'Da de alta, edita, avanza estados, archiva y propone correcciones.',
  revisor: 'Aprueba o rechaza correcciones propuestas (nunca las propias).',
  auditor: 'Consulta conciliación e historial. No cambia datos.',
};
