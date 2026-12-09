/** Fechas en hora de Madrid, en castellano */

const TZ = 'Europe/Madrid';

/** Hoy (AAAA-MM-DD) en Madrid */
export function hoyMadrid(ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(ahora);
}

const DIA = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' });
const DIA_LARGO = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' });

/** «sáb 12» */
export function diaCorto(fecha: string): { semana: string; numero: string } {
  const d = new Date(`${fecha}T12:00:00Z`);
  return { semana: DIA.format(d).replace('.', ''), numero: String(d.getUTCDate()) };
}

/** «Hoy», «Mañana» o «el sábado» */
export function diaFrase(fecha: string, hoy: string): string {
  const dif = Math.round((Date.parse(fecha) - Date.parse(hoy)) / 86_400_000);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Mañana';
  const nombre = DIA_LARGO.format(new Date(`${fecha}T12:00:00Z`));
  return `El ${nombre}`;
}

export function esFinde(fecha: string): boolean {
  const d = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
}

/** AAAA-MM-DD + n días */
export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Desde cuántos días vista la previsión es solo orientativa: a 3 días los modelos aciertan poco
 * la nieve y se quedan cortos (tools/comparar-modelos.py: CSI 0,07-0,40 frente a 0,43-0,65 a 1 día)
 */
export const LEJANO_DESDE = 3;

export function esLejano(fecha: string, hoy: string): boolean {
  return Math.round((Date.parse(fecha) - Date.parse(hoy)) / 86_400_000) >= LEJANO_DESDE;
}
