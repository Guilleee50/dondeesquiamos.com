/**
 * HTML de las partes que dependen de la previsión (se pinta en el navegador al llegar los
 * datos). Funciones puras: se prueban en tests/vista.test.ts.
 */
import { cotas, type Estacion } from './estaciones.ts';
import { diaCorto, diaFrase, esFinde, esLejano, sumarDias, LEJANO_DESDE } from './fechas.ts';
import { NOMBRE_NOTA, resumen, type Nota } from './nota.ts';
import { mejorPlan, type DiaValorado, type Fila, type Plan } from './prevision.ts';
import { CLASE_NOTA } from './estilo.ts';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const forfaits = (e: Estacion) => esc(e.forfait.join(' '));

/** Titular de la portada: «El sábado, Baqueira Beret» */
export function htmlPlan(plan: Plan | undefined, hoy: string): string {
  if (!plan) return '<p class="text-lg">No hay previsión para estos días.</p>';
  const lejano = esLejano(plan.dia.dia.fecha, hoy)
    ? '<p class="text-sm opacity-80">Orientativo: falta mucho y la previsión de nieve aún puede cambiar bastante.</p>'
    : '';
  return `<p class="titular">${esc(diaFrase(plan.dia.dia.fecha, hoy))}, ${esc(plan.estacion.nombre)}</p>
<p class="text-lg lg:text-xl"><span class="font-bold">${NOMBRE_NOTA[plan.dia.v.nota]}:</span> ${esc(resumen(plan.dia.v))}</p>${lejano}`;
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

export function htmlMejores(fs: Fila[], hoy: string): string {
  return fs
    .map((f) => {
      const plan = mejorPlan([f]);
      if (!plan) return '';
      const d = plan.dia;
      return `<li data-forfaits="${forfaits(f.estacion)}"><a href="/${f.estacion.id}" class="flex items-center gap-3 py-3 hover:opacity-80"><span class="inline-flex size-9 shrink-0 items-center justify-center rounded-md font-black ${CLASE_NOTA[d.v.nota]}">${d.v.nota}</span><span class="min-w-0"><span class="block font-bold">${esc(f.estacion.nombre)} <span class="font-normal text-muted">· ${esc(diaFrase(d.dia.fecha, hoy).toLowerCase())}${esLejano(d.dia.fecha, hoy) ? ' (orientativo)' : ''}</span></span><span class="block text-sm text-muted">${esc(resumen(d.v))}</span></span></a></li>`;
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

export function htmlMejorDia(fila: Fila, hoy: string): string {
  const plan = mejorPlan([fila]);
  if (!plan) return 'No hay previsión para estos días.';
  const d = plan.dia;
  const lejano = esLejano(d.dia.fecha, hoy) ? ', orientativo' : '';
  return `Mejor día: <span class="font-bold">${esc(diaFrase(d.dia.fecha, hoy).toLowerCase())}</span> (${NOMBRE_NOTA[d.v.nota]}${lejano}): ${esc(resumen(d.v))}`;
}

export function htmlDias(fila: Fila, hoy: string): string {
  const e = fila.estacion;
  const dato = (k: string, v: string) => `<dt class="text-muted">${esc(k)}</dt><dd class="text-right font-semibold">${esc(v)}</dd>`;
  return fila.dias
    .map(({ dia, v }: DiaValorado) => `<li id="${dia.fecha}" class="scroll-mt-4 rounded-2xl p-4 ${esLejano(dia.fecha, hoy) ? 'border-2 border-dashed border-line' : 'border border-line'}">
<div class="flex items-center gap-3"><span class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-lg font-black ${CLASE_NOTA[v.nota as Nota]} ${esLejano(dia.fecha, hoy) ? 'lejano' : ''}">${v.nota}</span>
<div><p class="font-bold">${esc(titulo(dia.fecha, hoy))} · ${NOMBRE_NOTA[v.nota]}${esLejano(dia.fecha, hoy) ? ' <span class="ml-1 rounded-full bg-line px-2 py-0.5 text-xs font-semibold text-muted">Orientativo</span>' : ''}</p><p class="text-sm text-muted">${esc(v.motivos.join(' · '))}</p></div></div>
<dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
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
