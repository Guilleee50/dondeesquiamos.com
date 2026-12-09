/** La previsión de todas las estaciones ya valorada, y el mejor plan de la semana */
import { ESTACIONES, type Estacion, type Forfait } from './estaciones.ts';
import { valorar, type Dia, type Valoracion } from './nota.ts';

export interface DiaValorado {
  dia: Dia;
  v: Valoracion;
}

export interface Fila {
  estacion: Estacion;
  dias: DiaValorado[];
}

export interface Plan {
  estacion: Estacion;
  dia: DiaValorado;
}

/** `datos`: los días de cada estación (desdeOpenMeteo da un Map; los tests, una función) */
export function filas(datos: ((e: Estacion) => Dia[]) | Map<string, Dia[]>, estaciones = ESTACIONES): Fila[] {
  const de = typeof datos === 'function' ? datos : (e: Estacion) => datos.get(e.id) ?? [];
  return estaciones.map((estacion) => ({
    estacion,
    dias: de(estacion).map((dia) => ({ dia, v: valorar(dia) })),
  }));
}

/**
 * El mejor día y sitio: la nota más alta; si empatan, más nieve nueva, después más sol y
 * después el día más cercano. `forfait` limita a las estaciones de ese forfait.
 */
export function mejorPlan(fs: Fila[], forfait?: Forfait): Plan | undefined {
  let mejor: Plan | undefined;
  for (const f of fs) {
    if (forfait && !f.estacion.forfait.includes(forfait)) continue;
    for (const d of f.dias) {
      if (!mejor || compara(d, mejor.dia) > 0) mejor = { estacion: f.estacion, dia: d };
    }
  }
  return mejor;
}

function compara(a: DiaValorado, b: DiaValorado): number {
  return (
    a.v.nota - b.v.nota ||
    a.dia.nieve72hCm - b.dia.nieve72hCm ||
    a.dia.solHoras - b.dia.solHoras ||
    b.dia.fecha.localeCompare(a.dia.fecha)
  );
}
