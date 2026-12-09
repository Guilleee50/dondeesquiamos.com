/**
 * Estaciones de esquí. Añadir una = una entrada aquí (y, desde el paso 2, su línea en el
 * `map` de deploy/nginx.conf).
 *
 * - `id`: su dirección (/<id>).
 * - `base`/`alta`: dónde se pide la previsión. Salida del remonte más bajo y llegada del más
 *   alto según OpenStreetMap, con la altitud del terreno de Open-Meteo (Copernicus DEM 90 m),
 *   comprobado el 2026-12-09. La altitud se manda a Open-Meteo (`elevation`) para que corrija
 *   la temperatura. Son las cotas que se enseñan (pueden diferir unos metros de los folletos).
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

export interface Punto {
  lat: number;
  lon: number;
  /** Metros */
  alt: number;
}

export interface Estacion {
  id: string;
  nombre: string;
  /** Zona para agrupar y para el texto («Cerdanya», «Val d'Aran»...) */
  zona: string;
  pais: 'ES' | 'AD' | 'FR';
  base: Punto;
  alta: Punto;
  forfait: Forfait[];
  web: string;
  aludes: Boletin;
}

const ICGC: Boletin = { fuente: 'ICGC (Catalunya)', url: 'https://bpa.icgc.cat/' };
const ANDORRA: Boletin = { fuente: "Servei Meteorològic d'Andorra", url: 'https://www.meteo.ad/' };
const METEOFRANCE: Boletin = { fuente: 'Météo-France (BRA)', url: 'https://meteofrance.com/meteo-montagne' };

export const ESTACIONES: Estacion[] = [
  { id: 'la-molina', nombre: 'La Molina', zona: 'Cerdanya', pais: 'ES', base: { lat: 42.335, lon: 1.9374, alt: 1662 }, alta: { lat: 42.3197, lon: 1.8934, alt: 2524 }, forfait: [], web: 'https://www.lamolina.cat/', aludes: ICGC },
  { id: 'masella', nombre: 'Masella', zona: 'Cerdanya', pais: 'ES', base: { lat: 42.3499, lon: 1.9018, alt: 1621 }, alta: { lat: 42.3213, lon: 1.895, alt: 2510 }, forfait: [], web: 'https://www.masella.com/', aludes: ICGC },
  { id: 'porte-puymorens', nombre: 'Porté-Puymorens', zona: 'Alta Cerdanya', pais: 'FR', base: { lat: 42.5468, lon: 1.8244, alt: 1624 }, alta: { lat: 42.5445, lon: 1.7904, alt: 2336 }, forfait: ['trio'], web: 'https://www.porte-puymorens.net/', aludes: METEOFRANCE },
  { id: 'cambre-daze', nombre: "Cambre d'Aze", zona: 'Alta Cerdanya', pais: 'FR', base: { lat: 42.4846, lon: 2.1194, alt: 1626 }, alta: { lat: 42.4612, lon: 2.1151, alt: 2372 }, forfait: ['trio'], web: 'https://www.trio-pyrenees.com/', aludes: METEOFRANCE },
  { id: 'formigueres', nombre: 'Formiguères', zona: 'Capcir', pais: 'FR', base: { lat: 42.5749, lon: 2.071, alt: 1639 }, alta: { lat: 42.5786, lon: 2.0319, alt: 2359 }, forfait: ['trio'], web: 'https://www.trio-pyrenees.com/', aludes: METEOFRANCE },
  { id: 'ordino-arcalis', nombre: 'Ordino-Arcalís', zona: 'Andorra', pais: 'AD', base: { lat: 42.631, lon: 1.501, alt: 1941 }, alta: { lat: 42.638, lon: 1.4744, alt: 2625 }, forfait: [], web: 'https://www.ordinoarcalis.com/', aludes: ANDORRA },
  { id: 'baqueira', nombre: 'Baqueira Beret', zona: "Val d'Aran", pais: 'ES', base: { lat: 42.6968, lon: 0.9341, alt: 1475 }, alta: { lat: 42.6923, lon: 0.9757, alt: 2459 }, forfait: [], web: 'https://www.baqueira.es/', aludes: ICGC },
];

/** «1660–2520 m»: las cotas de la previsión, redondeadas a 10 m */
export function cotas(e: Estacion): string {
  const r = (m: number) => Math.round(m / 10) * 10;
  return `${r(e.base.alt)}–${r(e.alta.alt)} m`;
}

export function estacionPorId(id: string | null | undefined): Estacion | undefined {
  return ESTACIONES.find((e) => e.id === id);
}
