import { test } from 'node:test';
import assert from 'node:assert/strict';
import { valorar, resumen, type Dia } from '../src/lib/nota.ts';
import { filas, mejorPlan } from '../src/lib/prevision.ts';
import { ESTACIONES } from '../src/lib/estaciones.ts';
import { ejemplo } from '../src/lib/ejemplo.ts';

const base: Dia = {
  fecha: '2026-12-12', nieve72hCm: 0, nevandoCm: 0, lluviaAltaMm: 0, solHoras: 8, rachaKmh: 15,
  tempMinAlta: -8, tempMaxAlta: -4, tempMinBase: -3, tempMaxBase: 1,
};
const dia = (c: Partial<Dia>): Dia => ({ ...base, ...c });

test('polvo y sol sin viento: excelente', () => {
  const v = valorar(dia({ nieve72hCm: 35 }));
  assert.equal(v.nota, 5);
  assert.equal(resumen(v), '35 cm de nieve nueva · Sol');
});

test('sol sin nieve nueva: flojo para fuera pista', () => {
  assert.equal(valorar(dia({})).nota, 2);
  assert.equal(valorar(dia({ nieve72hCm: 8 })).nota, 3);
});

test('nevando todo el día: mucha nieve pero poca visibilidad', () => {
  const v = valorar(dia({ nieve72hCm: 30, nevandoCm: 8, solHoras: 0 }));
  assert.equal(v.nota, 3);
  assert.match(resumen(v), /Nevando/);
});

test('rachas de cierre de remontes mandan sobre la nieve', () => {
  const v = valorar(dia({ nieve72hCm: 40, rachaKmh: 92 }));
  assert.equal(v.nota, 1);
  assert.equal(v.motivos[0], 'Rachas de 90 km/h: remontes en riesgo');
});

test('lluvia arriba: mejor no', () => {
  const v = valorar(dia({ nieve72hCm: 20, lluviaAltaMm: 5, solHoras: 1 }));
  assert.equal(v.nota, 1);
  assert.equal(v.motivos[0], 'Lluvia arriba: nieve costrosa');
});

test('calor: resta también con polvo y sol', () => {
  assert.equal(valorar(dia({ nieve72hCm: 35, tempMaxAlta: 6 })).nota, 4);
});

test('el mejor plan prefiere la nota, luego la nieve, luego el día más cercano', () => {
  const fs = filas((e) => ejemplo(e, '2026-12-09'));
  const plan = mejorPlan(fs);
  assert.ok(plan);
  assert.equal(plan.dia.v.nota, 5);
  assert.equal(plan.estacion.id, 'baqueira');
  const trio = mejorPlan(fs, 'trio');
  assert.ok(trio && trio.estacion.forfait.includes('trio'));
});

test('cada estación tiene id único y cotas con sentido', () => {
  const ids = new Set(ESTACIONES.map((e) => e.id));
  assert.equal(ids.size, ESTACIONES.length);
  for (const e of ESTACIONES) {
    assert.match(e.id, /^[a-z-]+$/);
    assert.ok(e.alta.alt > e.base.alt, e.id);
  }
});

test('umbrales de viento elegidos (opción B): 45 / 70 / 85 km/h previstos', () => {
  assert.equal(valorar(dia({ nieve72hCm: 35, rachaKmh: 44 })).nota, 5);
  assert.equal(valorar(dia({ nieve72hCm: 35, rachaKmh: 65 })).nota, 4);
  assert.equal(valorar(dia({ nieve72hCm: 35, rachaKmh: 70 })).nota, 3);
  assert.equal(valorar(dia({ nieve72hCm: 35, rachaKmh: 84 })).nota, 3);
  assert.equal(valorar(dia({ nieve72hCm: 35, rachaKmh: 85 })).nota, 1);
});
