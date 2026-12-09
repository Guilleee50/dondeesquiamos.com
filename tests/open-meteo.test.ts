import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { consulta, desdeOpenMeteo, resumirDia, DIAS } from '../src/lib/open-meteo.ts';
import { ESTACIONES } from '../src/lib/estaciones.ts';

const raw = JSON.parse(readFileSync(new URL('./fixtures/open-meteo.json', import.meta.url), 'utf8'));

test('la consulta pide base y cota alta de cada estación, con su altitud', () => {
  const q = new URL(`https://x${consulta()}`).searchParams;
  assert.equal(q.get('latitude')!.split(',').length, ESTACIONES.length * 2);
  assert.equal(q.get('elevation')!.split(',')[1], String(ESTACIONES[0].alta.alt));
  assert.equal(q.get('past_days'), '3');
  assert.equal(q.get('timezone'), 'Europe/Madrid');
});

test('respuesta real (9 dic 2026): 7 días por estación, con datos con sentido', () => {
  const r = desdeOpenMeteo(raw, '2026-12-09');
  assert.equal(r.size, ESTACIONES.length);
  for (const [id, dias] of r) {
    assert.equal(dias.length, DIAS, id);
    assert.equal(dias[0].fecha, '2026-12-09');
    for (const d of dias) {
      assert.ok(d.solHoras >= 0 && d.solHoras <= 8, `${id} ${d.fecha} sol ${d.solHoras}`);
      assert.ok(d.nevandoCm <= d.nieve72hCm + d.nevandoCm);
      assert.ok(d.tempMaxAlta <= d.tempMaxBase + 3, `${id}: arriba más frío que abajo`);
    }
  }
});

test('respuesta con otra forma: error', () => {
  assert.throws(() => desdeOpenMeteo({ hourly: {} }, '2026-12-09'));
  assert.throws(() => desdeOpenMeteo(raw.slice(2), '2026-12-09'));
});

/** Serie horaria sintética: 0 en todo, salvo lo que se cambie */
function serie(desde: string, horas: number, cambios: Record<string, Partial<Record<string, number>>> = {}) {
  const t0 = Date.parse(`${desde}T00:00Z`);
  const time = Array.from({ length: horas }, (_, i) => new Date(t0 + i * 3_600_000).toISOString().slice(0, 16));
  const v = (k: string, def: number) => time.map((t) => cambios[t]?.[k] ?? def);
  return { time, snowfall: v('snowfall', 0), rain: v('rain', 0), temperature_2m: v('temperature_2m', -5), wind_gusts_10m: v('wind_gusts_10m', 10), sunshine_duration: v('sunshine_duration', 3600) };
}

test('resumen del día: nieve de las 72 h hasta las 9, horas de esquí de 9 a 17', () => {
  const alta = serie('2026-12-06', 24 * 5, {
    '2026-12-06T09:00': { snowfall: 50 }, // justo en el límite: es de 8 a 9 del día 6, fuera de las 72 h
    '2026-12-06T10:00': { snowfall: 4 }, // de 9 a 10 del día 6: dentro
    '2026-12-09T09:00': { snowfall: 6 }, // de 8 a 9 del día 9: dentro
    '2026-12-09T10:00': { snowfall: 3, wind_gusts_10m: 85 }, // nevando en horas de esquí
    '2026-12-09T18:00': { wind_gusts_10m: 120 }, // fuera de horas de esquí
    '2026-12-09T13:00': { sunshine_duration: 0 },
  });
  const base = serie('2026-12-06', 24 * 5);
  const d = resumirDia(base, alta, '2026-12-09')!;
  assert.equal(d.nieve72hCm, 10);
  assert.equal(d.nevandoCm, 3);
  assert.equal(d.rachaKmh, 85);
  assert.equal(d.solHoras, 7);
});

test('lluvia del modelo con frío a nuestra altitud: no cuenta como lluvia', () => {
  const alta = serie('2026-12-06', 24 * 5, {
    '2026-12-08T12:00': { rain: 10, temperature_2m: -4 }, // «lluvia» a -4 °C: no
    '2026-12-09T12:00': { rain: 3, temperature_2m: 3 }, // lluvia a 3 °C: sí
  });
  const d = resumirDia(serie('2026-12-06', 24 * 5), alta, '2026-12-09')!;
  assert.equal(d.lluviaAltaMm, 3);
  assert.equal(d.nieve72hCm, 0);
});
