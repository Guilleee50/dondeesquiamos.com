/**
 * Reseñas del día: quien está esquiando hoy en una estación cuenta cómo está. Lo comparten la
 * web (formulario y listas) y la API (api/db.ts valida con lo mismo).
 *
 * Reglas (decididas con el usuario el 2026-12-13):
 * - Escriben solo invitados (enlace personal /i/<código>); leer es público.
 * - Nota de 1 a 5 (la misma escala que la previsión, para compararlas), tipo de nieve y
 *   comentario corto opcional.
 * - Solo del día de hoy (hora de Madrid) y una por persona, estación y día: se puede corregir
 *   o borrar ese mismo día.
 * - Se enseña la de hoy destacada y las de los últimos DIAS_VISIBLES días; se guardan todas
 *   para comparar con la nota de la previsión.
 */
import type { Nota } from './nota.ts';

export const NIEVES = {
  polvo: 'Polvo',
  dura: 'Dura',
  primavera: 'Primavera',
  costra: 'Costra',
  hielo: 'Hielo',
} as const;

export type Nieve = keyof typeof NIEVES;

export const MAX_COMENTARIO = 280;
/** Hoy y los 6 días anteriores */
export const DIAS_VISIBLES = 7;

/** Lo que manda el formulario (sin estación ni fecha: las pone la ruta y el servidor) */
export interface DatosResena {
  nota: Nota;
  nieve: Nieve;
  comentario: string;
}

/** Una reseña tal como la devuelve GET /api/resenas */
export interface Resena extends DatosResena {
  id: number;
  estacion: string;
  /** AAAA-MM-DD, hora de Madrid */
  fecha: string;
  nombre: string;
  /** Es del navegador que pregunta (para editarla o borrarla) */
  mia: boolean;
}

/** Comentario limpio: sin caracteres de control, espacios seguidos ni más de MAX_COMENTARIO */
export function limpiarComentario(s: string): string {
  return s
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Datos válidos o null (lo usa la API; el formulario ya no deja mandar otra cosa) */
export function validarResena(raw: unknown): DatosResena | null {
  const d = raw as { nota?: unknown; nieve?: unknown; comentario?: unknown } | null;
  if (!d || typeof d !== 'object') return null;
  if (!Number.isInteger(d.nota) || (d.nota as number) < 1 || (d.nota as number) > 5) return null;
  if (typeof d.nieve !== 'string' || !Object.hasOwn(NIEVES, d.nieve)) return null;
  const comentario = d.comentario === undefined || d.comentario === null ? '' : d.comentario;
  if (typeof comentario !== 'string' || comentario.length > MAX_COMENTARIO * 2) return null;
  const limpio = limpiarComentario(comentario);
  if ([...limpio].length > MAX_COMENTARIO) return null;
  return { nota: d.nota as Nota, nieve: d.nieve as Nieve, comentario: limpio };
}
