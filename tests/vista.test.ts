import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejemplo } from '../src/lib/ejemplo.ts';
import { filas, mejorPlan } from '../src/lib/prevision.ts';
import { htmlDias, htmlEstaciones, htmlNotaLejanos, htmlPlan, htmlTabla, htmlTarjetaSemana, svgSemana } from '../src/lib/vista.ts';

const fs = filas((e) => ejemplo(e, '2026-12-09'));

test('tabla: una fila por estación y una casilla enlazada por día', () => {
  const html = htmlTabla(fs, '2026-12-09');
  assert.equal(html.match(/<tr data-forfaits/g)?.length, 7);
  assert.equal(html.match(/href="\/baqueira#2026-12-/g)?.length, 7);
  assert.ok(html.includes('data-forfaits="trio"'));
  assert.ok(html.includes('Cambre d&#39;Aze'), 'nombres escapados');
});

test('titular y listas', () => {
  const plan = htmlPlan(mejorPlan(fs), '2026-12-09');
  assert.match(plan, /El sábado,<br><span class="text-acento">Baqueira Beret\.<\/span>/);
  assert.match(plan, /href="\/baqueira#2026-12-12"/);
  assert.match(htmlPlan(undefined, '2026-12-09'), /No hay previsión/);
  const tarjetas = htmlEstaciones(fs, '2026-12-09');
  assert.equal(tarjetas.match(/<li data-forfaits/g)?.length, 7);
  assert.equal(tarjetas.match(/Trio-Pyrénées/g)?.length, 6, "chip en tarjeta y texto en móvil");
  const dias = htmlDias(fs[6], '2026-12-09');
  assert.equal(dias.match(/<li id="2026-12-/g)?.length, 7);
  assert.match(dias, /Hoy ·/);
});

test('días orientativos: desde 3 días vista, marcados también con texto', () => {
  const html = htmlTabla(fs, '2026-12-09');
  // 7 estaciones × 4 días (sáb 12 a mar 15)
  assert.equal(html.match(/ lejano /g)?.length, 28);
  assert.equal(html.match(/aprox\./g)?.length, 4);
  assert.match(html, /title="Excelente \(orientativo\)/);
  assert.match(htmlNotaLejanos('2026-12-09'), /Desde el sábado, <strong[^>]*>orientativo/);
  assert.match(htmlPlan(mejorPlan(fs), '2026-12-09'), /Orientativo: falta mucho/);
  assert.doesNotMatch(htmlPlan(mejorPlan(fs), '2026-12-11'), /Orientativo/);
  assert.equal(htmlDias(fs[6], '2026-12-09').match(/>Orientativo</g)?.length, 4);
});

test('gráfica de la semana: un punto con su nota por día, discontinua en los orientativos', () => {
  const svg = svgSemana(fs[6], '2026-12-09', '2026-12-12', 'g');
  assert.equal(svg.match(/<circle [^>]*r="3.2"/g)?.length, 6, '6 días normales');
  assert.equal(svg.match(/<circle [^>]*r="5"/g)?.length, 1, 'el mejor día, destacado');
  assert.equal(svg.match(/stroke-dasharray/g)?.length, 1);
  assert.match(svg, /aria-label="Nota de cada día en Baqueira Beret, de 1 a 5: hoy \d, mañana \d,/);
  assert.doesNotMatch(svgSemana(fs[6], '2026-12-13', undefined, 'g'), /stroke-dasharray/, 'sin orientativos, toda continua');
  assert.equal(svgSemana({ estacion: fs[6].estacion, dias: [] }, '2026-12-09', undefined, 'g'), '');
  const tarjeta = htmlTarjetaSemana(fs[6], '2026-12-09', 'g');
  assert.match(tarjeta, /Baqueira Beret · nieve nueva el sábado/);
  assert.match(tarjeta, /orientativo/);
});
