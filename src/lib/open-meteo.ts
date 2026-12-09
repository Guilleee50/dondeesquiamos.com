/**
 * Previsión de Open-Meteo para todas las estaciones en UNA consulta: 14 puntos (base y cota
 * alta de cada estación), en el orden de ESTACIONES. nginx la guarda en caché (/api/nieve).
 *
 * Open-Meteo da las sumas (nieve, lluvia, sol) y la racha máxima de la hora ANTERIOR a cada
 * marca (la de las 10:00 es de 9 a 10 h); la temperatura, en el instante de la marca.
 */
import { ESTACIONES, type Estacion } from './estaciones.ts';
import type { Dia } from './nota.ts';
import { sumarDias } from './fechas.ts';

export const OPEN_METEO_ORIGIN = 'https://api.open-meteo.com';
export const API_PATH = '/api/nieve';

/**
 * Modelo elegido midiendo con tools/comparar-modelos.py (ver allí los resultados): en el Pirineo
 * su nieve es la de Météo-France, y acierta más que ICON la nieve, las rachas y la temperatura a 1 día.
 */
export const MODELO = 'best_match';

/** Días que se enseñan (hoy incluido) */
export const DIAS = 7;

const HORARIAS = ['snowfall', 'rain', 'temperature_2m', 'wind_gusts_10m', 'sunshine_duration'] as const;

/** Consulta a Open-Meteo (ruta + parámetros, sin el dominio) */
export function consulta(estaciones: Estacion[] = ESTACIONES): string {
  const puntos = estaciones.flatMap((e) => [e.base, e.alta]);
  const params = new URLSearchParams({
    latitude: puntos.map((p) => p.lat).join(','),
    longitude: puntos.map((p) => p.lon).join(','),
    elevation: puntos.map((p) => p.alt).join(','),
    hourly: HORARIAS.join(','),
    models: MODELO,
    timezone: 'Europe/Madrid',
    // 3 días atrás: la nieve de las últimas 72 h ya cuenta para hoy
    past_days: '3',
    forecast_days: String(DIAS),
  });
  return `/v1/forecast?${params}`;
}

type Serie = (number | null)[];
interface Horaria {
  time: string[];
  snowfall: Serie;
  rain: Serie;
  temperature_2m: Serie;
  wind_gusts_10m: Serie;
  sunshine_duration: Serie;
}

function horaria(raw: unknown): Horaria {
  const h = (raw as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!h || !Array.isArray(h.time)) throw new Error('Respuesta de Open-Meteo con formato inesperado');
  const n = h.time.length;
  for (const v of HORARIAS) {
    if (!Array.isArray(h[v]) || (h[v] as unknown[]).length !== n) throw new Error(`Open-Meteo: falta ${v}`);
  }
  return h as unknown as Horaria;
}

/** Índices de las horas con marca en (desde, hasta], formato «AAAA-MM-DDTHH:00» */
function entre(h: Horaria, desde: string, hasta: string): number[] {
  const r: number[] = [];
  h.time.forEach((t, i) => {
    if (t > desde && t <= hasta) r.push(i);
  });
  return r;
}

const suma = (s: Serie, is: number[]) => is.reduce((acc, i) => acc + (s[i] ?? 0), 0);

/**
 * Lluvia a NUESTRA altitud. Open-Meteo decide el tipo con la altura de su celda (más baja que la
 * cima) y `elevation` solo corrige la temperatura: daba «lluvia» a -4 °C. Aquí solo cuenta como
 * lluvia si a esa altitud hace más de LLUVIA_C. La nieve se deja como la da el modelo: pasar esa
 * «lluvia fría» a nieve se midió con tools/comparar-modelos.py y acertaba menos.
 */
const valores = (s: Serie, is: number[]) => is.map((i) => s[i]).filter((v): v is number => v != null);

export const LLUVIA_C = 1;

function lluviaReal(h: Horaria): Serie {
  return h.rain.map((r, i) => ((h.temperature_2m[i] ?? 0) > LLUVIA_C ? (r ?? 0) : 0));
}

/** Resumen de un día (horas de esquí, de 9 a 17 h) a partir de las series de la base y la cota alta */
export function resumirDia(base: Horaria, alta: Horaria, fecha: string): Dia | null {
  const h = (d: string, hh: string) => `${d}T${hh}:00`;
  const esqui = entre(alta, h(fecha, '09'), h(fecha, '17'));
  // Temperaturas en el instante: de las 9:00 a las 17:00, ambas incluidas
  const tAlta = valores(alta.temperature_2m, alta.time.flatMap((t, i) => (t >= h(fecha, '09') && t <= h(fecha, '17') ? [i] : [])));
  const tBase = valores(base.temperature_2m, base.time.flatMap((t, i) => (t >= h(fecha, '09') && t <= h(fecha, '17') ? [i] : [])));
  const rachas = valores(alta.wind_gusts_10m, esqui);
  if (esqui.length < 8 || !tAlta.length || !tBase.length || !rachas.length) return null;

  const antes = entre(alta, h(sumarDias(fecha, -3), '09'), h(fecha, '09'));

  const lluvia = entre(alta, h(sumarDias(fecha, -3), '09'), h(fecha, '17'));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    fecha,
    nieve72hCm: Math.round(suma(alta.snowfall, antes)),
    nevandoCm: Math.round(suma(alta.snowfall, esqui)),
    lluviaAltaMm: r1(suma(lluviaReal(alta), lluvia)),
    solHoras: r1(suma(alta.sunshine_duration, esqui) / 3600),
    rachaKmh: Math.round(Math.max(...rachas)),
    tempMinAlta: Math.round(Math.min(...tAlta)),
    tempMaxAlta: Math.round(Math.max(...tAlta)),
    tempMinBase: Math.round(Math.min(...tBase)),
    tempMaxBase: Math.round(Math.max(...tBase)),
  };
}

/**
 * Traduce la respuesta (una lista con un elemento por punto) a los días de cada estación, desde
 * `hoy`. Lanza un error si no tiene la forma esperada.
 */
export function desdeOpenMeteo(raw: unknown, hoy: string, estaciones: Estacion[] = ESTACIONES): Map<string, Dia[]> {
  if (!Array.isArray(raw) || raw.length !== estaciones.length * 2) {
    throw new Error('Respuesta de Open-Meteo con formato inesperado');
  }
  const r = new Map<string, Dia[]>();
  estaciones.forEach((e, i) => {
    const base = horaria(raw[2 * i]);
    const alta = horaria(raw[2 * i + 1]);
    const dias: Dia[] = [];
    for (let k = 0; k < DIAS; k++) {
      const d = resumirDia(base, alta, sumarDias(hoy, k));
      if (d) dias.push(d);
    }
    r.set(e.id, dias);
  });
  return r;
}
