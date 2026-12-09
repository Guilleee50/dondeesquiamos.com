/**
 * Estaciones de esquí. Añadir una = una entrada aquí (y, desde el paso 2, su línea en el
 * `map` de deploy/nginx.conf).
 *
 * - `id`: su dirección (/<id>).
 * - `lat`/`lon`: un punto de la zona esquiable (POR VERIFICAR en el paso 2, con la altitud
 *   que da Open-Meteo para ese punto).
 * - `cotaBase`/`cotaAlta`: metros; la previsión se pide a las dos alturas.
 * - `forfait`: forfaits de temporada que la incluyen (filtro «Mi forfait»).
 * - `aludes`: dónde está el boletín oficial de peligro de aludes de su zona. Nunca damos un
 *   nivel propio: para fuera pista manda el boletín.
 */
export type Forfait = 'trio';

export const FORFAITS: Record<Forfait, string> = {
  trio: 'Trio-Pyrénées',
};

export interface Boletin {
  /** Quién lo publica */
  fuente: string;
  url: string;
}

export interface Estacion {
  id: string;
  nombre: string;
  /** Zona para agrupar y para el texto («Cerdanya», «Val d'Aran»...) */
  zona: string;
  pais: 'ES' | 'AD' | 'FR';
  lat: number;
  lon: number;
  cotaBase: number;
  cotaAlta: number;
  forfait: Forfait[];
  web: string;
  aludes: Boletin;
}

const ICGC: Boletin = { fuente: 'ICGC (Catalunya)', url: 'https://bpa.icgc.cat/' };
const ANDORRA: Boletin = { fuente: "Servei Meteorològic d'Andorra", url: 'https://www.meteo.ad/' };
const METEOFRANCE: Boletin = { fuente: 'Météo-France (BRA)', url: 'https://meteofrance.com/meteo-montagne' };

export const ESTACIONES: Estacion[] = [
  { id: 'la-molina', nombre: 'La Molina', zona: 'Cerdanya', pais: 'ES', lat: 42.33, lon: 1.93, cotaBase: 1700, cotaAlta: 2537, forfait: [], web: 'https://www.lamolina.cat/', aludes: ICGC },
  { id: 'masella', nombre: 'Masella', zona: 'Cerdanya', pais: 'ES', lat: 42.35, lon: 1.9, cotaBase: 1600, cotaAlta: 2535, forfait: [], web: 'https://www.masella.com/', aludes: ICGC },
  { id: 'porte-puymorens', nombre: 'Porté-Puymorens', zona: 'Alta Cerdanya', pais: 'FR', lat: 42.55, lon: 1.83, cotaBase: 1600, cotaAlta: 2500, forfait: ['trio'], web: 'https://www.trio-pyrenees.com/', aludes: METEOFRANCE },
  { id: 'cambre-daze', nombre: "Cambre d'Aze", zona: 'Alta Cerdanya', pais: 'FR', lat: 42.47, lon: 2.11, cotaBase: 1640, cotaAlta: 2400, forfait: ['trio'], web: 'https://www.trio-pyrenees.com/', aludes: METEOFRANCE },
  { id: 'formigueres', nombre: 'Formiguères', zona: 'Capcir', pais: 'FR', lat: 42.6, lon: 2.05, cotaBase: 1700, cotaAlta: 2350, forfait: ['trio'], web: 'https://www.trio-pyrenees.com/', aludes: METEOFRANCE },
  { id: 'ordino-arcalis', nombre: 'Ordino-Arcalís', zona: 'Andorra', pais: 'AD', lat: 42.63, lon: 1.48, cotaBase: 1940, cotaAlta: 2625, forfait: [], web: 'https://www.ordinoarcalis.com/', aludes: ANDORRA },
  { id: 'baqueira', nombre: 'Baqueira Beret', zona: "Val d'Aran", pais: 'ES', lat: 42.7, lon: 0.93, cotaBase: 1500, cotaAlta: 2610, forfait: [], web: 'https://www.baqueira.es/', aludes: ICGC },
];

export function estacionPorId(id: string | null | undefined): Estacion | undefined {
  return ESTACIONES.find((e) => e.id === id);
}
