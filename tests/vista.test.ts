import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejemplo } from '../src/lib/ejemplo.ts';
import { filas, mejorPlan } from '../src/lib/prevision.ts';
import { htmlDias, htmlMejores, htmlNotaLejanos, htmlPlan, htmlTabla } from '../src/lib/vista.ts';

const fs = filas((e) => ejemplo(e, '2026-12-09'));

test('tabla: una fila por estación y una casilla enlazada por día', () => {
  const html = htmlTabla(fs, '2026-12-09');
  assert.equal(html.match(/<tr data-forfaits/g)?.length, 7);
  assert.equal(html.match(/href="\/baqueira#2026-12-/g)?.length, 7);
  assert.ok(html.includes('data-forfaits="trio"'));
  assert.ok(html.includes('Cambre d&#39;Aze'), 'nombres escapados');
});

test('titular y listas', () => {
  assert.match(htmlPlan(mejorPlan(fs), '2026-12-09'), /El sábado, Baqueira Beret/);
  assert.match(htmlPlan(undefined, '2026-12-09'), /No hay previsión/);
  assert.equal(htmlMejores(fs, '2026-12-09').match(/<li/g)?.length, 7);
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
