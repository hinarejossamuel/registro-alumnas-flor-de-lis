import type { AppConfig, Course } from '../domain/types';

/**
 * Catálogo de cursos. Es configuración fija: la app no los crea ni los borra.
 *
 * - price: precio en pesos argentinos (enteros, sin centavos).
 * - capacity: cupo de lugares por edición.
 * - edition: número de edición vigente. Para abrir una nueva edición (y
 *   reiniciar el cupo) subí este número: las alumnas de la edición anterior
 *   dejan de ocupar lugar en la nueva, pero conservan su ficha e historial.
 */
export const COURSES: Course[] = [
  { id: 'aparatologia', name: 'Aparatología Estética', format: '4 encuentros de 3 horas', sessions: 4, hoursPerSession: 3, price: 180000, capacity: 8, edition: 1 },
  { id: 'cosmetologia', name: 'Cosmetología', format: '8 encuentros de 3 horas', sessions: 8, hoursPerSession: 3, price: 260000, capacity: 10, edition: 1 },
  { id: 'dermapen', name: 'Dermapen', format: '2 encuentros de 4 horas', sessions: 2, hoursPerSession: 4, price: 120000, capacity: 6, edition: 1 },
  { id: 'hifu', name: 'HIFU 25D MAX', format: '1 jornada de 5 horas', sessions: 1, hoursPerSession: 5, price: 150000, capacity: 4, edition: 1 },
  { id: 'depilacion', name: 'Depilación definitiva', format: '3 encuentros de 3 horas', sessions: 3, hoursPerSession: 3, price: 170000, capacity: 6, edition: 1 },
  { id: 'exosomas', name: 'Exosomas facial y capilar', format: '1 jornada de 4 horas', sessions: 1, hoursPerSession: 4, price: 140000, capacity: 5, edition: 1 },
];

export const APP_CONFIG: AppConfig = {
  courses: COURSES,
  timeZone: 'America/Argentina/Buenos_Aires',
  locale: 'es-AR',
  shifts: {
    manana: 'Mañana (9 a 12)',
    tarde: 'Tarde (15 a 18)',
  },
};
