/**
 * Datos de EJEMPLO para el paso 1 (diseño), mientras no hay previsión real: una borrasca del
 * noroeste (más nieve en Aran y Andorra), sol después, un día de tramontana y un día de calor.
 * Desaparece en el paso 2.
 */
import type { Dia } from './nota.ts';
import type { Estacion } from './estaciones.ts';

interface Plantilla {
  /** Nieve en 24 h en la cota alta y la parte que cae en horas de esquí */
  nieve: number;
  nevando: number;
  sol: number;
  racha: number;
  tmin: number;
  tmax: number;
  lluvia: number;
}

const DIAS: Plantilla[] = [
  { nieve: 0, nevando: 0, sol: 4, racha: 30, tmin: -6, tmax: -2, lluvia: 0 },
  { nieve: 20, nevando: 6, sol: 0, racha: 50, tmin: -9, tmax: -6, lluvia: 0 },
  { nieve: 22, nevando: 4, sol: 1, racha: 35, tmin: -11, tmax: -8, lluvia: 0 },
  { nieve: 0, nevando: 0, sol: 8, racha: 20, tmin: -12, tmax: -5, lluvia: 0 },
  { nieve: 0, nevando: 0, sol: 7, racha: 62, tmin: -10, tmax: -6, lluvia: 0 },
  { nieve: 0, nevando: 0, sol: 8, racha: 25, tmin: -1, tmax: 5, lluvia: 0 },
  { nieve: 3, nevando: 1, sol: 2, racha: 45, tmin: -3, tmax: 1, lluvia: 3 },
];

/** Cuánto le toca a cada estación de la nieve y del viento del ejemplo */
const NIEVE: Record<string, number> = {
  baqueira: 1.4, 'ordino-arcalis': 1.3, 'porte-puymorens': 1, 'la-molina': 0.8, masella: 0.8, formigueres: 0.7, 'cambre-daze': 0.6,
};
const VIENTO: Record<string, number> = {
  'cambre-daze': 1.35, formigueres: 1.3, 'la-molina': 1.1, 'porte-puymorens': 1.1, masella: 1, 'ordino-arcalis': 0.9, baqueira: 0.8,
};

/** Siete días desde `hoy` (AAAA-MM-DD) */
export function ejemplo(e: Estacion, hoy: string): Dia[] {
  const fn = NIEVE[e.id] ?? 1;
  const fv = VIENTO[e.id] ?? 1;
  const gradiente = (e.cotaAlta - e.cotaBase) * 0.0065;
  // Nieve de cada día (24 h); antes de hoy, nada
  const caida = (i: number) => (i < 0 ? 0 : DIAS[i].nieve * fn);
  return DIAS.map((p, i) => {
    const nocheAnterior = (p.nieve - p.nevando) * fn;
    const nieve72h = caida(i - 1) + caida(i - 2) + caida(i - 3) + nocheAnterior;
    const lluvia = p.lluvia * (e.cotaAlta < 2500 ? 1.5 : 0.5);
    return {
      fecha: sumarDias(hoy, i),
      nieve72hCm: Math.round(nieve72h),
      nevandoCm: Math.round(p.nevando * fn),
      lluviaAltaMm: Math.round(lluvia * 10) / 10,
      solHoras: Math.max(0, Math.min(8, p.sol - (e.pais === 'FR' && i === 3 ? 4 : 0))),
      rachaKmh: Math.round(p.racha * fv),
      tempMinAlta: p.tmin,
      tempMaxAlta: p.tmax,
      tempMinBase: Math.round(p.tmin + gradiente),
      tempMaxBase: Math.round(p.tmax + gradiente),
    };
  });
}

export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
