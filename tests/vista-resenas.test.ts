import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Resena } from '../src/lib/resenas.ts';
import { cuando, htmlFormulario, htmlResena, htmlResenaTarjeta, htmlResenasEstacion, htmlUltimas } from '../src/lib/vista-resenas.ts';

const hoy = '2026-12-13';
const r = (o: Partial<Resena>): Resena => ({
  id: 1, estacion: 'la-molina', fecha: hoy, nota: 4, nieve: 'polvo', comentario: '', nombre: 'Ana', mia: false, ...o,
});
const malo = '<img src=x onerror=alert(1)> "\'&';

test('lo que escribe la gente sale escapado', () => {
  const rs = [r({ comentario: malo, nombre: 'Ana' })];
  for (const html of [htmlResena(rs[0], hoy), htmlResenasEstacion(rs, 'la-molina', hoy), htmlUltimas(rs, hoy), htmlFormulario('La Molina', 'Ana', rs[0])]) {
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; &quot;&#39;&amp;/);
  }
  assert.doesNotMatch(htmlFormulario("Cambre d'Aze", '<b>', undefined), /<b>|d'Aze/);
});

test('estación: lo de hoy destacado con la media, y el historial aparte', () => {
  const rs = [
    r({ id: 1, nota: 5, nieve: 'polvo', nombre: 'Ana' }),
    r({ id: 2, nota: 4, nieve: 'polvo', nombre: 'Pau', mia: true }),
    r({ id: 3, nota: 2, nieve: 'hielo', fecha: '2026-12-12' }),
    r({ id: 4, estacion: 'masella' }),
  ];
  const html = htmlResenasEstacion(rs, 'la-molina', hoy, 3);
  assert.match(html, /Hoy: excelente <span[^>]*>\(4,5 de 5\)/);
  assert.match(html, /Nieve polvo · 2 reseñas\. La previsión daba 3 \(bueno\)\./);
  assert.match(html, /Pau \(tú\)/);
  assert.match(html, /Últimos 7 días \(1\)/);
  assert.match(html, /Ana · ayer/);
  assert.match(htmlResenasEstacion([], 'la-molina', hoy), /Nadie ha contado todavía/);
  assert.equal(cuando('2026-12-10', hoy), 'el jue 10');
});

test('portada: línea de hoy en la tarjeta y últimas reseñas', () => {
  assert.equal(htmlResenaTarjeta([r({ fecha: '2026-12-12' })], 'la-molina', hoy), '', 'solo las de hoy');
  assert.match(htmlResenaTarjeta([r({})], 'la-molina', hoy), /Hoy, según Ana: muy bueno · polvo/);
  assert.match(htmlResenaTarjeta([r({}), r({ id: 2, nota: 2 })], 'la-molina', hoy), /según 2 esquiadores: bueno/);
  const ultimas = htmlUltimas(Array.from({ length: 9 }, (_, i) => r({ id: i, estacion: i % 2 ? 'porte-puymorens' : 'la-molina' })), hoy);
  assert.equal(ultimas.match(/<li/g)?.length, 6);
  assert.match(ultimas, /data-forfaits="trio"/, 'el filtro «Mi forfait» también las filtra');
  assert.match(ultimas, /href="\/la-molina#resenas"/);
});

test('formulario: vacío para publicar, relleno con la tuya para corregir o borrar', () => {
  const nuevo = htmlFormulario('La Molina', 'Ana');
  assert.match(nuevo, /¿Estás hoy en La Molina, Ana\?/);
  assert.match(nuevo, /Publicar reseña/);
  assert.doesNotMatch(nuevo, /required checked|data-borrar/);
  assert.equal(nuevo.match(/name="nota"/g)?.length, 5);
  assert.equal(nuevo.match(/name="nieve"/g)?.length, 5);
  const mio = htmlFormulario('La Molina', 'Ana', r({ nota: 2, nieve: 'costra', comentario: 'Mucha costra' }));
  assert.match(mio, /value="2" class="peer sr-only" required checked/);
  assert.match(mio, /value="costra" class="peer sr-only" required checked/);
  assert.match(mio, />Mucha costra<\/textarea>/);
  assert.match(mio, /data-borrar/);
});
