/**
 * HTML de las reseñas del día (se pinta en el navegador al llegar GET /api/resenas). Funciones
 * puras: se prueban en tests/vista-resenas.test.ts. Todo lo que escribe la gente pasa por esc().
 */
import { estacionPorId } from './estaciones.ts';
import { diaCorto, sumarDias } from './fechas.ts';
import { NOMBRE_NOTA, type Nota } from './nota.ts';
import { CLASE_NOTA, CLASE_NOTA_MARCADA } from './estilo.ts';
import { MAX_COMENTARIO, NIEVES, type Resena } from './resenas.ts';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** «hoy», «ayer» o «el jueves 11» */
export function cuando(fecha: string, hoy: string): string {
  if (fecha === hoy) return 'hoy';
  if (fecha === sumarDias(hoy, -1)) return 'ayer';
  const d = diaCorto(fecha);
  return `el ${d.semana} ${d.numero}`;
}

const deHoy = (rs: Resena[], estacion: string, hoy: string) => rs.filter((r) => r.estacion === estacion && r.fecha === hoy);

/** Media redondeada a la nota entera más cercana (para el color y el nombre) */
function media(rs: Resena[]): { valor: number; nota: Nota } {
  const valor = rs.reduce((s, r) => s + r.nota, 0) / rs.length;
  return { valor, nota: Math.min(5, Math.max(1, Math.round(valor))) as Nota };
}

const numero = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** La nieve más repetida (empate: la de la reseña más nueva) */
function nieveMasDicha(rs: Resena[]): string {
  const cuenta = new Map<string, number>();
  for (const r of rs) cuenta.set(r.nieve, (cuenta.get(r.nieve) ?? 0) + 1);
  let mejor = rs[0].nieve;
  for (const r of rs) if ((cuenta.get(r.nieve) ?? 0) > (cuenta.get(mejor) ?? 0)) mejor = r.nieve;
  return NIEVES[mejor];
}

function insignia(nota: Nota, clase = 'size-10 text-base'): string {
  return `<span class="inline-flex shrink-0 items-center justify-center rounded-xl font-black ${clase} ${CLASE_NOTA[nota]}" aria-hidden="true">${nota}</span>`;
}

/** Una reseña: nota, nieve, comentario y quién (y cuándo, si `conFecha`) */
export function htmlResena(r: Resena, hoy: string, conFecha = false): string {
  const quien = `${esc(r.nombre)}${r.mia ? ' (tú)' : ''}${conFecha ? ` · ${cuando(r.fecha, hoy)}` : ''}`;
  const comentario = r.comentario ? `<p class="mt-1 text-sm whitespace-pre-line">${esc(r.comentario)}</p>` : '';
  return `<li class="flex gap-3 py-3"><span class="sr-only">${r.nota} de 5: </span>${insignia(r.nota)}<div class="min-w-0"><p class="text-sm"><span class="font-semibold">${NOMBRE_NOTA[r.nota]}</span> · nieve ${esc(NIEVES[r.nieve].toLowerCase())}</p>${comentario}<p class="mt-1 text-xs text-muted">${quien}</p></div></li>`;
}

/**
 * Sección de reseñas de la página de una estación: lo de hoy destacado (media, nieve y cada
 * reseña) y el resto de los últimos 7 días. `prevista`: la nota de la previsión de hoy, para
 * compararla con lo que dice la gente.
 */
export function htmlResenasEstacion(rs: Resena[], estacion: string, hoy: string, prevista?: Nota): string {
  const hoyRs = deHoy(rs, estacion, hoy);
  const antes = rs.filter((r) => r.estacion === estacion && r.fecha !== hoy);
  const comparar = prevista ? ` La previsión daba ${prevista} (${NOMBRE_NOTA[prevista].toLowerCase()}).` : '';
  let html: string;
  if (hoyRs.length) {
    const m = media(hoyRs);
    const n = hoyRs.length;
    html = `<div class="rounded-3xl bg-hero p-5 text-hero-fg lg:p-6"><div class="flex items-center gap-4">${insignia(m.nota, 'size-14 text-2xl')}<div><p class="text-lg font-bold">Hoy: ${NOMBRE_NOTA[m.nota].toLowerCase()} <span class="font-normal opacity-80">(${numero(m.valor)} de 5)</span></p><p class="text-sm opacity-85">Nieve ${esc(nieveMasDicha(hoyRs).toLowerCase())} · ${n} ${n === 1 ? 'reseña' : 'reseñas'}.${comparar}</p></div></div></div>
<ul class="divide-y divide-tarjeta-borde">${hoyRs.map((r) => htmlResena(r, hoy)).join('')}</ul>`;
  } else {
    html = `<p class="rounded-3xl border border-dashed border-fg/25 p-5 text-sm text-muted">Nadie ha contado todavía cómo está hoy.${comparar}</p>`;
  }
  if (antes.length) {
    html += `<details class="group/h mt-2"><summary class="cursor-pointer py-2 text-sm font-semibold text-marca">Últimos 7 días (${antes.length})</summary><ul class="divide-y divide-tarjeta-borde">${antes.map((r) => htmlResena(r, hoy, true)).join('')}</ul></details>`;
  }
  return html;
}

/** Línea para la tarjeta de la estación en la portada: «Hoy, según 2: muy bueno · polvo» */
export function htmlResenaTarjeta(rs: Resena[], estacion: string, hoy: string): string {
  const hoyRs = deHoy(rs, estacion, hoy);
  if (!hoyRs.length) return '';
  const m = media(hoyRs);
  const quien = hoyRs.length === 1 ? hoyRs[0].nombre : `${hoyRs.length} esquiadores`;
  return `<span class="inline-flex size-5 items-center justify-center rounded text-[11px] font-black ${CLASE_NOTA[m.nota]}" aria-hidden="true">${m.nota}</span> <span>Hoy, según ${esc(quien)}: ${NOMBRE_NOTA[m.nota].toLowerCase()} · ${esc(nieveMasDicha(hoyRs).toLowerCase())}</span>`;
}

/** Últimas reseñas de todas las estaciones (portada); vacío si no hay ninguna */
export function htmlUltimas(rs: Resena[], hoy: string, max = 6): string {
  return rs
    .slice(0, max)
    .map((r) => {
      const e = estacionPorId(r.estacion);
      if (!e) return '';
      const comentario = r.comentario ? `<p class="mt-2 line-clamp-3 text-sm whitespace-pre-line">${esc(r.comentario)}</p>` : '';
      return `<li data-forfaits="${esc(e.forfait.join(' '))}"><a href="/${e.id}#resenas" class="flex h-full flex-col rounded-3xl border border-tarjeta-borde bg-tarjeta p-5 transition hover:-translate-y-0.5 hover:shadow-lg"><div class="flex items-center gap-3"><span class="sr-only">${r.nota} de 5: </span>${insignia(r.nota)}<div class="min-w-0"><p class="font-bold leading-tight">${esc(e.nombre)}</p><p class="text-xs text-muted">${NOMBRE_NOTA[r.nota]} · nieve ${esc(NIEVES[r.nieve].toLowerCase())}</p></div></div>${comentario}<p class="mt-auto pt-3 text-xs text-muted">${esc(r.nombre)} · ${cuando(r.fecha, hoy)}</p></a></li>`;
    })
    .join('');
}

/**
 * Formulario de la reseña de hoy (solo para invitados). Con `mia`, viene relleno con la suya y
 * deja borrarla. Radios de verdad (teclado y lectores de pantalla), con aspecto de botones.
 */
export function htmlFormulario(nombreEstacion: string, nombre: string, mia?: Resena): string {
  const notas = ([1, 2, 3, 4, 5] as Nota[])
    .map(
      (n) =>
        `<label class="flex-1"><input type="radio" name="nota" value="${n}" class="peer sr-only" required${mia?.nota === n ? ' checked' : ''}><span class="flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border border-tarjeta-borde bg-sheet text-center peer-checked:ring-2 peer-checked:ring-fg ${CLASE_NOTA_MARCADA[n]} peer-focus-visible:ring-2 peer-focus-visible:ring-marca"><span class="text-lg font-black">${n}</span><span class="hidden text-[11px] sm:block">${NOMBRE_NOTA[n]}</span></span></label>`,
    )
    .join('');
  const nieves = Object.entries(NIEVES)
    .map(
      ([k, v]) =>
        `<label><input type="radio" name="nieve" value="${k}" class="peer sr-only" required${mia?.nieve === k ? ' checked' : ''}><span class="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-tarjeta-borde bg-sheet px-4 text-sm font-semibold peer-checked:border-hero peer-checked:bg-hero peer-checked:text-hero-fg peer-focus-visible:ring-2 peer-focus-visible:ring-marca">${v}</span></label>`,
    )
    .join('');
  const comentario = esc(mia?.comentario ?? '');
  return `<form id="form-resena" class="flex flex-col gap-5 rounded-3xl border border-tarjeta-borde bg-tarjeta p-5 lg:p-6" novalidate>
<div><p class="text-lg font-bold">${mia ? 'Tu reseña de hoy' : `¿Estás hoy en ${esc(nombreEstacion)}, ${esc(nombre)}?`}</p><p class="text-sm text-muted">Cuenta cómo está ahora mismo. Se publica con tu nombre y solo vale para hoy.</p></div>
<fieldset><legend class="mb-2 text-sm font-semibold">¿Qué tal día de esquí?</legend><div class="flex gap-1.5">${notas}</div></fieldset>
<fieldset><legend class="mb-2 text-sm font-semibold">¿Cómo está la nieve?</legend><div class="flex flex-wrap gap-2">${nieves}</div></fieldset>
<label class="flex flex-col gap-2"><span class="text-sm font-semibold">Comentario <span class="font-normal text-muted">(opcional)</span></span><textarea name="comentario" rows="3" maxlength="${MAX_COMENTARIO}" class="rounded-xl border border-tarjeta-borde bg-sheet p-3 text-sm focus-visible:outline-2 focus-visible:outline-marca" placeholder="Fuera pista, colas, pistas abiertas, visibilidad…">${comentario}</textarea><span class="text-right text-xs text-muted" data-contador>${[...(mia?.comentario ?? '')].length}/${MAX_COMENTARIO}</span></label>
<div class="flex flex-wrap items-center gap-3"><button type="submit" class="boton boton-acento">${mia ? 'Guardar cambios' : 'Publicar reseña'}</button>${mia ? '<button type="button" data-borrar class="boton boton-borde text-sm">Borrar mi reseña</button>' : ''}<p data-mensaje class="text-sm font-semibold empty:hidden" aria-live="polite"></p></div>
</form>`;
}
