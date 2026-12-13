/**
 * HTML de las partes que dependen de la previsión (se pinta en el navegador al llegar los
 * datos). Funciones puras: se prueban en tests/vista.test.ts.
 */
import { FORFAITS, cotas, type Estacion } from './estaciones.ts';
import { icono } from './iconos.ts';
import { diaCorto, diaFrase, esFinde, esLejano, sumarDias, LEJANO_DESDE } from './fechas.ts';
import { NOMBRE_NOTA, resumen, type Nota } from './nota.ts';
import { mejorPlan, type DiaValorado, type Fila, type Plan } from './prevision.ts';
import { CLASE_NOTA } from './estilo.ts';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const forfaits = (e: Estacion) => esc(e.forfait.join(' '));

/** Titular de la portada: «El sábado, / Baqueira Beret.», el motivo y los botones */
export function htmlPlan(plan: Plan | undefined, hoy: string): string {
  if (!plan) return '<p class="text-lg">No hay previsión para estos días.</p>';
  const { estacion: e, dia: d } = plan;
  const lejano = esLejano(d.dia.fecha, hoy)
    ? '<p class="text-sm opacity-80">Orientativo: falta mucho y la previsión de nieve aún puede cambiar bastante.</p>'
    : '';
  return `<p class="titular">${esc(diaFrase(d.dia.fecha, hoy))},<br><span class="text-acento">${esc(e.nombre)}.</span></p>
<p class="max-w-md text-lg opacity-90 lg:text-xl"><span class="font-bold">${NOMBRE_NOTA[d.v.nota]}:</span> ${esc(resumen(d.v))}</p>${lejano}
<div class="flex flex-wrap gap-3 pt-2"><a href="/${e.id}#${d.dia.fecha}" class="boton boton-acento">Ver ${esc(e.nombre)} ${icono('flecha', 'size-4')}</a><a href="#semana" class="boton boton-borde">${icono('calendario', 'size-4')} Toda la semana</a></div>`;
}

/** «hoy», «mañana» o «sáb» para el eje de la gráfica */
function etiqueta(fecha: string, hoy: string): string {
  const frase = diaFrase(fecha, hoy);
  return frase === 'Hoy' || frase === 'Mañana' ? frase.toLowerCase() : diaCorto(fecha).semana;
}

/**
 * Gráfica de la nota de cada día (1 a 5) de una estación, en SVG. Línea continua hasta los días
 * orientativos y discontinua desde ahí; cada punto lleva su número (el color nunca va solo).
 * `id`: prefijo único en la página para el degradado.
 */
export function svgSemana(fila: Fila, hoy: string, destacado: string | undefined, id: string): string {
  const dias = fila.dias;
  if (!dias.length) return '';
  const W = 320, H = 140, IZQ = 14, DER = 14, ARR = 22, ABA = 24;
  const x = (i: number) => IZQ + (dias.length === 1 ? 0 : (i * (W - IZQ - DER)) / (dias.length - 1));
  const y = (n: number) => ARR + ((5 - n) / 4) * (H - ARR - ABA);
  const p = dias.map((d, i) => [x(i), y(d.v.nota)] as const);
  // Curva suave (Catmull-Rom → Bézier) tramo a tramo
  const tramo = (i: number) => {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    const f = (n: number) => n.toFixed(1);
    return `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (d[0] - b[0]) / 6)} ${f(c[1] - (d[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  };
  let firme = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  let aprox = '';
  let todo = firme;
  for (let i = 0; i < p.length - 1; i++) {
    const t = tramo(i);
    todo += t;
    if (esLejano(dias[i + 1].dia.fecha, hoy)) {
      if (!aprox) aprox = `M${p[i][0].toFixed(1)} ${p[i][1].toFixed(1)}`;
      aprox += t;
    } else firme += t;
  }
  const area = `${todo}L${p[p.length - 1][0].toFixed(1)} ${H - ABA}L${p[0][0].toFixed(1)} ${H - ABA}Z`;
  const rejilla = [1, 2, 3, 4, 5]
    .map((n) => `<line x1="${IZQ}" x2="${W - DER}" y1="${y(n)}" y2="${y(n)}" stroke="currentColor" stroke-opacity="0.1"/>`)
    .join('');
  const puntos = dias
    .map((d, i) => {
      const [px, py] = p[i];
      const mejor = d.dia.fecha === destacado;
      const punto = mejor
        ? `<circle cx="${px}" cy="${py}" r="9" fill="#8fe6d5" fill-opacity="0.25"/><circle cx="${px}" cy="${py}" r="5" fill="#ffffff"/>`
        : `<circle cx="${px}" cy="${py}" r="3.2" fill="#8fe6d5"${esLejano(d.dia.fecha, hoy) ? ' fill-opacity="0.6"' : ''}/>`;
      return `${punto}<text x="${px}" y="${py - 10}" text-anchor="middle" font-size="11" font-weight="${mejor ? 800 : 600}" fill="currentColor" fill-opacity="${mejor ? 1 : 0.75}">${d.v.nota}</text><text x="${px}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="currentColor" fill-opacity="${mejor ? 1 : 0.6}">${esc(etiqueta(d.dia.fecha, hoy))}</text>`;
    })
    .join('');
  const resumenDias = dias.map((d) => `${etiqueta(d.dia.fecha, hoy)} ${d.v.nota}`).join(', ');
  return `<svg class="w-full" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Nota de cada día en ${fila.estacion.nombre}, de 1 a 5: ${resumenDias}`)}">
<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe6d5" stop-opacity="0.35"/><stop offset="1" stop-color="#8fe6d5" stop-opacity="0"/></linearGradient></defs>
${rejilla}<path d="${area}" fill="url(#${id})"/><path d="${firme}" fill="none" stroke="#8fe6d5" stroke-width="2.5" stroke-linecap="round"/>${aprox ? `<path d="${aprox}" fill="none" stroke="#8fe6d5" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="5 5" stroke-opacity="0.75"/>` : ''}${puntos}</svg>`;
}

/**
 * Tarjeta de cristal de la cabecera: la nieve del mejor día, la gráfica de la semana y tres
 * datos de ese día. `id`: único en la página (hay una por filtro en la portada).
 */
export function htmlTarjetaSemana(fila: Fila, hoy: string, id: string): string {
  const plan = mejorPlan([fila]);
  if (!plan) return '';
  const { dia, v } = plan.dia;
  const cuando = diaFrase(dia.fecha, hoy).toLowerCase();
  const dato = (ic: Parameters<typeof icono>[0], k: string, val: string) =>
    `<div class="cristal-dato rounded-2xl p-3"><span class="text-acento">${icono(ic, 'size-5')}</span><p class="mt-2 text-[11px] leading-tight opacity-75">${esc(k)}</p><p class="text-base font-bold">${esc(val)}</p></div>`;
  return `<div class="cristal rounded-3xl p-5 text-hero-fg lg:p-6">
<div class="flex items-start justify-between gap-3"><div><p class="text-sm opacity-80">${esc(fila.estacion.nombre)} · nieve nueva ${esc(cuando)}</p><p class="mt-1 text-4xl font-bold tracking-tight">${Math.round(dia.nieve72hCm)} cm</p><p class="mt-1 text-sm font-semibold text-acento">${NOMBRE_NOTA[v.nota]}: ${v.nota} de 5${esLejano(dia.fecha, hoy) ? ' · orientativo' : ''}</p></div>
<span class="shrink-0 rounded-full border border-white/25 px-3 py-1 text-xs opacity-90">Próximos ${fila.dias.length} días</span></div>
<div class="mt-4">${svgSemana(fila, hoy, dia.fecha, id)}</div>
<div class="mt-4 grid grid-cols-3 gap-2 lg:gap-3">${dato('copo', 'Nieve 72 h', `${Math.round(dia.nieve72hCm)} cm`)}${dato('sol', 'Sol de 9 a 17 h', `${dia.solHoras.toLocaleString('es-ES')} h`)}${dato('viento', 'Rachas arriba', `${dia.rachaKmh} km/h`)}</div>
</div>`;
}

export function htmlTabla(fs: Fila[], hoy: string): string {
  const dias = fs.reduce<string[]>((a, f) => (f.dias.length > a.length ? f.dias.map((d) => d.dia.fecha) : a), []);
  const cab = dias
    .map((f) => {
      const d = diaCorto(f);
      const aprox = esLejano(f, hoy) ? '<span class="block text-[10px] font-normal normal-case">aprox.</span>' : '';
      return `<th scope="col" class="pb-1 text-xs font-semibold capitalize ${esFinde(f) ? 'text-fg' : 'text-muted'}">${esc(d.semana)}<br><span class="text-sm font-bold">${d.numero}</span>${aprox}</th>`;
    })
    .join('');
  const filas = fs
    .map((f) => {
      const e = f.estacion;
      const celdas = dias
        .map((fecha) => {
          const d = f.dias.find((x) => x.dia.fecha === fecha);
          if (!d) return '<td class="p-0"><span class="flex h-11 items-center justify-center rounded-md text-muted lg:h-14">–</span></td>';
          const c = diaCorto(fecha);
          const lejano = esLejano(fecha, hoy);
          const texto = `${NOMBRE_NOTA[d.v.nota]}${lejano ? ' (orientativo)' : ''}: ${resumen(d.v)}`;
          const estilo = lejano ? 'lejano border-2 border-dashed border-fg/35' : '';
          return `<td class="p-0"><a href="/${e.id}#${fecha}" title="${esc(texto)}" aria-label="${esc(`${c.semana} ${c.numero}, ${e.nombre}: ${d.v.nota} de 5, ${texto}`)}" class="flex h-11 items-center justify-center rounded-md text-base font-black lg:h-14 lg:text-lg ${CLASE_NOTA[d.v.nota]} ${estilo}">${d.v.nota}</a></td>`;
        })
        .join('');
      return `<tr data-forfaits="${forfaits(e)}"><th scope="row" class="py-1 pr-1 text-left align-middle"><a href="/${e.id}" class="block leading-tight hover:underline"><span class="block text-sm font-bold lg:text-base">${esc(e.nombre)}</span><span class="block text-xs font-normal text-muted">${cotas(e)}</span></a></th>${celdas}</tr>`;
    })
    .join('');
  return `<table class="mt-3 w-full table-fixed border-separate border-spacing-[3px] text-center"><thead><tr><th scope="col" class="w-[34%] lg:w-[26%]"><span class="sr-only">Estación</span></th>${cab}</tr></thead><tbody>${filas}</tbody></table>`;
}

/** Una tarjeta por estación con su mejor día (sección «Las estaciones» de la portada) */
export function htmlEstaciones(fs: Fila[], hoy: string): string {
  return fs
    .map((f) => {
      const plan = mejorPlan([f]);
      if (!plan) return '';
      const e = f.estacion;
      const d = plan.dia;
      const lejano = esLejano(d.dia.fecha, hoy);
      const chips = e.forfait.map((x) => `<span class="rounded-full bg-sheet px-2 py-0.5 text-[11px] font-semibold text-muted">${esc(FORFAITS[x])}</span>`).join('');
      const nota = `<span class="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-black ${CLASE_NOTA[d.v.nota]}${lejano ? ' lejano border-2 border-dashed border-fg/35' : ''}" aria-hidden="true">${d.v.nota}</span>`;
      // Móvil: fila compacta (nota, texto, flecha). Desde sm: tarjeta en columna
      return `<li data-forfaits="${forfaits(e)}"><a href="/${e.id}" class="group flex h-full items-center gap-4 rounded-3xl border border-tarjeta-borde bg-tarjeta p-4 transition hover:-translate-y-0.5 hover:shadow-lg sm:flex-col sm:items-stretch sm:gap-3 sm:p-5">
<div class="flex shrink-0 items-start justify-between gap-2">${nota}<span class="hidden sm:inline">${chips}</span></div>
<div class="min-w-0 flex-1 sm:flex sm:flex-col sm:gap-3"><div><h3 class="text-lg leading-tight font-bold">${esc(e.nombre)}</h3><p class="text-xs text-muted">${esc(e.zona)} · ${cotas(e)}<span class="sm:hidden">${e.forfait.map((x) => ` · ${esc(FORFAITS[x])}`).join('')}</span></p></div>
<p class="mt-1 text-sm sm:mt-0"><span class="sr-only">Previsión: </span><span class="font-semibold">${esc(diaFrase(d.dia.fecha, hoy))}: ${NOMBRE_NOTA[d.v.nota].toLowerCase()}${lejano ? ' (orientativo)' : ''}</span><span class="sr-only">, ${d.v.nota} de 5</span><br><span class="text-muted">${esc(resumen(d.v))}</span></p><p data-resena-hoy="${esc(e.id)}" class="mt-1 flex items-center gap-1.5 text-xs font-semibold empty:hidden sm:mt-0"></p></div>
<span class="flecha shrink-0 sm:mt-auto">${icono('flecha', 'size-4')}</span></a></li>`;
    })
    .join('');
}

/** Explicación de las casillas orientativas, con el primer día que lo es */
export function htmlNotaLejanos(hoy: string): string {
  const desde = diaFrase(sumarDias(hoy, LEJANO_DESDE), hoy).replace(/^El /, 'el ');
  return `<span class="inline-block size-4 rounded border-2 border-dashed border-fg/35 align-[-3px]"></span> Desde ${esc(desde)}, <strong class="text-fg">orientativo</strong>: a 3 días o más, los modelos fallan bastante la nieve y suelen quedarse cortos.`;
}

/** «Hoy», «Mañana» o «Vie 11» */
function titulo(fecha: string, hoy: string): string {
  const frase = diaFrase(fecha, hoy);
  if (frase === 'Hoy' || frase === 'Mañana') return frase;
  const d = diaCorto(fecha);
  return `${d.semana[0].toUpperCase()}${d.semana.slice(1)} ${d.numero}`;
}

/** Cabecera de la página de una estación: «El sábado.» en menta y el motivo */
export function htmlMejorDia(fila: Fila, hoy: string): string {
  const plan = mejorPlan([fila]);
  if (!plan) return '<p class="text-lg">No hay previsión para estos días.</p>';
  const d = plan.dia;
  const lejano = esLejano(d.dia.fecha, hoy) ? ' (orientativo: aún puede cambiar bastante)' : '';
  return `<p class="titular text-acento"><span class="sr-only">Mejor día: </span>${esc(diaFrase(d.dia.fecha, hoy))}.</p>
<p class="max-w-md text-lg opacity-90 lg:text-xl"><span class="font-bold">${NOMBRE_NOTA[d.v.nota]}${lejano}:</span> ${esc(resumen(d.v))}</p>`;
}

export function htmlDias(fila: Fila, hoy: string): string {
  const e = fila.estacion;
  const dato = (k: string, v: string) => `<dt class="text-muted">${esc(k)}</dt><dd class="text-right font-semibold">${esc(v)}</dd>`;
  return fila.dias
    .map(({ dia, v }: DiaValorado) => `<li id="${dia.fecha}" class="scroll-mt-4 rounded-3xl bg-tarjeta p-5 ${esLejano(dia.fecha, hoy) ? 'border-2 border-dashed border-fg/25' : 'border border-tarjeta-borde'}">
<div class="flex items-center gap-3"><span class="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-black ${CLASE_NOTA[v.nota as Nota]} ${esLejano(dia.fecha, hoy) ? 'lejano' : ''}">${v.nota}</span>
<div><p class="font-bold">${esc(titulo(dia.fecha, hoy))} · ${NOMBRE_NOTA[v.nota]}${esLejano(dia.fecha, hoy) ? ' <span class="ml-1 rounded-full bg-sheet px-2 py-0.5 text-xs font-semibold text-muted">Orientativo</span>' : ''}</p><p class="text-sm text-muted">${esc(v.motivos.join(' · '))}</p></div></div>
<dl class="mt-4 grid grid-cols-2 border-t border-tarjeta-borde pt-3 gap-x-4 gap-y-1 text-sm">
${dato('Nieve nueva (72 h)', `${dia.nieve72hCm} cm`)}
${dato('Nieva de 9 a 17 h', `${dia.nevandoCm} cm`)}
${dato('Sol', `${dia.solHoras.toLocaleString('es-ES')} h de 8`)}
${dato('Rachas arriba', `${dia.rachaKmh} km/h`)}
${dato(`Arriba (${Math.round(e.alta.alt / 10) * 10} m)`, `${dia.tempMinAlta} / ${dia.tempMaxAlta} °C`)}
${dato(`Abajo (${Math.round(e.base.alt / 10) * 10} m)`, `${dia.tempMinBase} / ${dia.tempMaxBase} °C`)}
${dia.lluviaAltaMm >= 0.5 ? dato('Lluvia arriba (72 h y el día)', `${dia.lluviaAltaMm.toLocaleString('es-ES')} mm`) : ''}
</dl></li>`)
    .join('');
}
