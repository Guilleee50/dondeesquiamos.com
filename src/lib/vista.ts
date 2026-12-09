/**
 * HTML de las partes que dependen de la previsión (se pinta en el navegador al llegar los
 * datos). Funciones puras: se prueban en tests/vista.test.ts.
 */
import { cotas, type Estacion } from './estaciones.ts';
import { diaCorto, diaFrase, esFinde } from './fechas.ts';
import { NOMBRE_NOTA, resumen, type Nota } from './nota.ts';
import { mejorPlan, type DiaValorado, type Fila, type Plan } from './prevision.ts';
import { CLASE_NOTA } from './estilo.ts';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const forfaits = (e: Estacion) => esc(e.forfait.join(' '));

/** Titular de la portada: «El sábado, Baqueira Beret» */
export function htmlPlan(plan: Plan | undefined, hoy: string): string {
  if (!plan) return '<p class="text-lg">No hay previsión para estos días.</p>';
  return `<p class="titular">${esc(diaFrase(plan.dia.dia.fecha, hoy))}, ${esc(plan.estacion.nombre)}</p>
<p class="text-lg lg:text-xl"><span class="font-bold">${NOMBRE_NOTA[plan.dia.v.nota]}:</span> ${esc(resumen(plan.dia.v))}</p>`;
}

export function htmlTabla(fs: Fila[]): string {
  const dias = fs.reduce<string[]>((a, f) => (f.dias.length > a.length ? f.dias.map((d) => d.dia.fecha) : a), []);
  const cab = dias
    .map((f) => {
      const d = diaCorto(f);
      return `<th scope="col" class="pb-1 text-xs font-semibold capitalize ${esFinde(f) ? 'text-fg' : 'text-muted'}">${esc(d.semana)}<br><span class="text-sm font-bold">${d.numero}</span></th>`;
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
          const texto = `${NOMBRE_NOTA[d.v.nota]}: ${resumen(d.v)}`;
          return `<td class="p-0"><a href="/${e.id}#${fecha}" title="${esc(texto)}" aria-label="${esc(`${c.semana} ${c.numero}, ${e.nombre}: ${d.v.nota} de 5, ${texto}`)}" class="flex h-11 items-center justify-center rounded-md text-base font-black lg:h-14 lg:text-lg ${CLASE_NOTA[d.v.nota]}">${d.v.nota}</a></td>`;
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
      return `<li data-forfaits="${forfaits(f.estacion)}"><a href="/${f.estacion.id}" class="flex items-center gap-3 py-3 hover:opacity-80"><span class="inline-flex size-9 shrink-0 items-center justify-center rounded-md font-black ${CLASE_NOTA[d.v.nota]}">${d.v.nota}</span><span class="min-w-0"><span class="block font-bold">${esc(f.estacion.nombre)} <span class="font-normal text-muted">· ${esc(diaFrase(d.dia.fecha, hoy).toLowerCase())}</span></span><span class="block text-sm text-muted">${esc(resumen(d.v))}</span></span></a></li>`;
    })
    .join('');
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
  return `Mejor día: <span class="font-bold">${esc(diaFrase(d.dia.fecha, hoy).toLowerCase())}</span> (${NOMBRE_NOTA[d.v.nota]}): ${esc(resumen(d.v))}`;
}

export function htmlDias(fila: Fila, hoy: string): string {
  const e = fila.estacion;
  const dato = (k: string, v: string) => `<dt class="text-muted">${esc(k)}</dt><dd class="text-right font-semibold">${esc(v)}</dd>`;
  return fila.dias
    .map(({ dia, v }: DiaValorado) => `<li id="${dia.fecha}" class="scroll-mt-4 rounded-2xl border border-line p-4">
<div class="flex items-center gap-3"><span class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-lg font-black ${CLASE_NOTA[v.nota as Nota]}">${v.nota}</span>
<div><p class="font-bold">${esc(titulo(dia.fecha, hoy))} · ${NOMBRE_NOTA[v.nota]}</p><p class="text-sm text-muted">${esc(v.motivos.join(' · '))}</p></div></div>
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
