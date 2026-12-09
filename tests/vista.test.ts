import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejemplo } from '../src/lib/ejemplo.ts';
import { filas, mejorPlan } from '../src/lib/prevision.ts';
import { htmlDias, htmlMejores, htmlPlan, htmlTabla } from '../src/lib/vista.ts';

const fs = filas((e) => ejemplo(e, '2026-12-09'));

test('tabla: una fila por estación y una casilla enlazada por día', () => {
  const html = htmlTabla(fs);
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
