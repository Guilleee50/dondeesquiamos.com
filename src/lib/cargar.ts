/** Pide la previsión a nuestro servidor (nginx con caché de Open-Meteo) y la valora */
import { API_PATH, desdeOpenMeteo } from './open-meteo.ts';
import { filas, type Fila } from './prevision.ts';
import { hoyMadrid } from './fechas.ts';
import { ESTACIONES, type Estacion } from './estaciones.ts';

export interface Prevision {
  hoy: string;
  filas: Fila[];
}

export async function cargar(estaciones: Estacion[] = ESTACIONES): Promise<Prevision> {
  const res = await fetch(API_PATH, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const hoy = hoyMadrid();
  const datos = desdeOpenMeteo(await res.json(), hoy);
  return { hoy, filas: filas(datos, estaciones) };
}

/** «Previsión de las 21:40» con la hora de la respuesta */
export function horaActual(): string {
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date());
}
