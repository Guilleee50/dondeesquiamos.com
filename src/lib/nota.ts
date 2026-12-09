/**
 * La nota de un día de esquí (1 a 5) pensada para freeride: nieve reciente, sol y buena
 * visibilidad, poco viento y temperatura agradable. Umbrales provisionales: en el paso 3 se
 * deciden con datos.
 *
 * La nota NO tiene en cuenta el peligro de aludes: eso lo dice el boletín oficial, que la web
 * enseña siempre al lado.
 */

/** Resumen de un día en una estación (horas de esquí, 9 a 17 h) */
export interface Dia {
  /** AAAA-MM-DD, hora de Madrid */
  fecha: string;
  /** Nieve caída en la cota alta en las 72 h antes de las 9 de la mañana de ese día (cm) */
  nieve72hCm: number;
  /** Nieve que cae en la cota alta durante las horas de esquí (cm) */
  nevandoCm: number;
  /** Lluvia en la cota alta durante las 72 h previas y el día (mm): estropea la nieve */
  lluviaAltaMm: number;
  /** Horas de sol entre 9 y 17 h (0 a 8) */
  solHoras: number;
  /** Racha máxima en la cota alta entre 9 y 17 h (km/h) */
  rachaKmh: number;
  /** Temperatura en la cota alta entre 9 y 17 h (°C) */
  tempMinAlta: number;
  tempMaxAlta: number;
  /** Temperatura en la cota base entre 9 y 17 h (°C) */
  tempMinBase: number;
  tempMaxBase: number;
}

export type Nota = 1 | 2 | 3 | 4 | 5;

export const NOMBRE_NOTA: Record<Nota, string> = {
  5: 'Excelente',
  4: 'Muy bueno',
  3: 'Bueno',
  2: 'Flojo',
  1: 'Mejor no',
};

export interface Valoracion {
  nota: Nota;
  /** Lo que más pesa, ya en frase corta (el primero, el más importante) */
  motivos: string[];
}

/** Umbrales provisionales (paso 3: medir y decidir con el usuario) */
export const UMBRALES = {
  polvoCm: 30,
  nieveBuenaCm: 15,
  algoDeNieveCm: 5,
  solBuenoH: 6,
  solAlgoH: 3,
  /** Nevando así durante el día: mala visibilidad */
  nevandoCm: 3,
  /**
   * Rachas PREVISTAS en la cima (los modelos exageran ~7 km/h): elegidas por el usuario con
   * tools/umbrales-viento.py, la opción con menos falsas alarmas. Avisan de rachas MEDIDAS de
   * 40, 60 y 80 km/h: detectan el 75 / 66 / 69 % con 29 / 12 / 23 % de falsas alarmas.
   */
  rachaMolestaKmh: 45,
  rachaFuerteKmh: 70,
  /** Con rachas así es probable que cierren remontes de arriba (80 medidas: referencia general, sin datos de cierres) */
  rachaCierreKmh: 85,
  lluviaMm: 2,
  /** Por encima de esto en la cota alta, la nieve se vuelve pesada */
  calorAltaC: 4,
  /** Por debajo de esto (máxima en la cota alta), frío que se nota */
  frioAltaC: -12,
};

interface Factor {
  puntos: number;
  /** Cuanto más alto, antes sale el motivo */
  peso: number;
  texto: string;
}

export function valorar(d: Dia, u = UMBRALES): Valoracion {
  const factores: Factor[] = [];
  const nieve = Math.round(d.nieve72hCm);
  const lluvia = d.lluviaAltaMm >= u.lluviaMm;

  // Nieve reciente (lo que más importa para fuera pista)
  if (lluvia) {
    factores.push({ puntos: -3, peso: 10, texto: 'Lluvia arriba: nieve costrosa' });
  } else if (nieve >= u.polvoCm) {
    factores.push({ puntos: 3, peso: 9, texto: `${nieve} cm de nieve nueva` });
  } else if (nieve >= u.nieveBuenaCm) {
    factores.push({ puntos: 2, peso: 8, texto: `${nieve} cm de nieve nueva` });
  } else if (nieve >= u.algoDeNieveCm) {
    factores.push({ puntos: 1, peso: 5, texto: `${nieve} cm de nieve nueva` });
  } else {
    factores.push({ puntos: 0, peso: 1, texto: 'Sin nieve nueva' });
  }

  // Cielo: nevando no se ve nada; si no, cuenta el sol
  if (d.nevandoCm >= u.nevandoCm) {
    factores.push({ puntos: 0, peso: 7, texto: 'Nevando: poca visibilidad' });
  } else if (d.solHoras >= u.solBuenoH) {
    factores.push({ puntos: 2, peso: 6, texto: 'Sol' });
  } else if (d.solHoras >= u.solAlgoH) {
    factores.push({ puntos: 1, peso: 3, texto: 'Sol a ratos' });
  } else {
    factores.push({ puntos: 0, peso: 4, texto: 'Nublado' });
  }

  // Viento en la cota alta
  const racha = Math.round(d.rachaKmh / 5) * 5;
  if (d.rachaKmh >= u.rachaCierreKmh) {
    factores.push({ puntos: -4, peso: 11, texto: `Rachas de ${racha} km/h: remontes en riesgo` });
  } else if (d.rachaKmh >= u.rachaFuerteKmh) {
    factores.push({ puntos: -2, peso: 8.5, texto: `Rachas de ${racha} km/h arriba` });
  } else if (d.rachaKmh >= u.rachaMolestaKmh) {
    factores.push({ puntos: -1, peso: 4.5, texto: `Algo de viento (${racha} km/h)` });
  }

  // Temperatura
  if (d.tempMaxAlta > u.calorAltaC && !lluvia) {
    factores.push({ puntos: -1, peso: 5.5, texto: 'Calor: nieve pesada por la tarde' });
  } else if (d.tempMaxAlta < u.frioAltaC) {
    factores.push({ puntos: -1, peso: 4, texto: `Mucho frío (${Math.round(d.tempMaxAlta)} °C arriba)` });
  }

  // Nieve (0-3) + cielo (0-2) - viento y temperatura: 5 solo con polvo, sol y nada en contra
  const total = factores.reduce((s, f) => s + f.puntos, 0);
  const nota = Math.min(5, Math.max(1, total)) as Nota;
  const motivos = factores
    .filter((f) => f.peso > 1 || factores.length === 1)
    .sort((a, b) => b.peso - a.peso)
    .map((f) => f.texto);
  return { nota, motivos: motivos.length ? motivos : ['Sin nieve nueva'] };
}

/** Frase corta para una casilla o un aviso: los dos motivos que más pesan */
export function resumen(v: Valoracion): string {
  return v.motivos.slice(0, 2).join(' · ');
}
