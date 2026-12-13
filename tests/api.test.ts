import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MAX_DISPOSITIVOS, abrir, aceptar, borrarResena, crearInvitacion, guardarResena, invitadoDeSesion, listaInvitaciones, resenasRecientes, revocar } from '../api/db.ts';
import { COOKIE, manejador } from '../api/server.ts';
import { MAX_COMENTARIO, limpiarComentario, validarResena } from '../src/lib/resenas.ts';

const datos = { nota: 4, nieve: 'polvo', comentario: '' } as const;

test('invitaciones: se aceptan en 3 dispositivos, no se guardan en claro y se revocan', () => {
  const db = abrir(':memory:');
  const { numero, codigo } = crearInvitacion(db, '  Guillermo  ');
  assert.equal(listaInvitaciones(db)[0].nombre, 'Guillermo');
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM invitaciones').all()).includes(codigo), false, 'solo el hash');
  assert.throws(() => crearInvitacion(db, '<script>'), /Nombre no válido/);

  const tokens: string[] = [];
  for (let i = 0; i < MAX_DISPOSITIVOS; i++) {
    const r = aceptar(db, i === 0 ? `https://dondeesquiamos.com/i/${codigo}` : codigo, undefined);
    assert.ok(r.ok && r.token);
    tokens.push(r.token);
  }
  assert.deepEqual(aceptar(db, codigo, undefined), { ok: false }, 'sin dispositivos libres');
  const otra = aceptar(db, codigo, tokens[0]);
  assert.ok(otra.ok && otra.token === null, 'el mismo navegador no gasta otro');
  assert.deepEqual(aceptar(db, 'x'.repeat(22), undefined), { ok: false });

  assert.equal(invitadoDeSesion(db, tokens[1])?.numero, numero);
  assert.ok(revocar(db, numero));
  assert.equal(invitadoDeSesion(db, tokens[1]), null);
  assert.deepEqual(aceptar(db, codigo, undefined), { ok: false });
});

test('reseñas: una por persona, estación y día; solo hoy; se corrige y se borra', () => {
  const db = abrir(':memory:');
  const a = crearInvitacion(db, 'Ana').numero;
  const b = crearInvitacion(db, 'Pau').numero;
  assert.ok(guardarResena(db, a, 'la-molina', datos, '2026-12-13'));
  assert.ok(guardarResena(db, a, 'la-molina', { ...datos, nota: 2, nieve: 'hielo' }, '2026-12-13'), 'corrige');
  assert.ok(guardarResena(db, b, 'la-molina', datos, '2026-12-13'));
  assert.ok(guardarResena(db, a, 'la-molina', datos, '2026-12-07'), 'otro día, otra reseña');
  assert.ok(guardarResena(db, a, 'masella', datos, '2026-12-06'));
  assert.equal(guardarResena(db, a, 'no-existe', datos, '2026-12-13'), false);

  const r = resenasRecientes(db, a, '2026-12-13');
  assert.equal(r.length, 3, 'la del 6 ya no se ve (7 días: del 7 al 13)');
  const mia = r.find((x) => x.mia && x.fecha === '2026-12-13')!;
  assert.equal(mia.nota, 2);
  assert.equal(mia.nieve, 'hielo');
  assert.equal(r.filter((x) => x.mia).length, 2);
  assert.equal(resenasRecientes(db, null, '2026-12-13').filter((x) => x.mia).length, 0);

  assert.ok(borrarResena(db, a, 'la-molina', '2026-12-13'));
  assert.equal(borrarResena(db, a, 'la-molina', '2026-12-13'), false);
  assert.equal(borrarResena(db, a, 'la-molina', '2026-12-14'), false, 'la de otro día no se toca');
  revocar(db, b);
  assert.equal(resenasRecientes(db, null, '2026-12-13').length, 1, 'las de invitaciones revocadas no se ven');
});

test('validar y limpiar lo que manda el formulario', () => {
  assert.deepEqual(validarResena({ nota: 5, nieve: 'polvo' }), { nota: 5, nieve: 'polvo', comentario: '' });
  assert.equal(validarResena({ nota: 6, nieve: 'polvo' }), null);
  assert.equal(validarResena({ nota: 3.5, nieve: 'polvo' }), null);
  assert.equal(validarResena({ nota: 3, nieve: 'toString' }), null);
  assert.equal(validarResena({ nota: 3, nieve: 'dura', comentario: 'a'.repeat(MAX_COMENTARIO + 1) }), null);
  assert.equal(validarResena({ nota: 3, nieve: 'dura', comentario: 7 }), null);
  assert.ok(validarResena({ nota: 3, nieve: 'dura', comentario: '❄️'.repeat(MAX_COMENTARIO / 2) }));
  assert.equal(limpiarComentario('  hola‮   mundo\n\n\n\nadiós\u0000 '), 'hola mundo\n\nadiós');
});

test('servidor: leer es público, escribir solo con sesión y desde la propia web', async () => {
  const db = abrir(':memory:');
  const { codigo } = crearInvitacion(db, 'Guillermo');
  const srv = createServer(manejador(db)).listen(0);
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const post = (ruta: string, cuerpo: unknown, cabeceras: Record<string, string> = {}) =>
    fetch(base + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras }, body: JSON.stringify(cuerpo) });
  try {
    let res = await fetch(`${base}/api/resenas`);
    assert.deepEqual(await res.json(), { resenas: [], yo: null });

    res = await post('/api/resenas', { estacion: 'baqueira', ...datos });
    assert.equal(res.status, 401);

    res = await post('/api/resenas/aceptar', { codigo }, { 'Sec-Fetch-Site': 'cross-site' });
    assert.equal(res.status, 400, 'otra web no puede');
    res = await post('/api/resenas/aceptar', { codigo: 'mal' });
    assert.equal(res.status, 404);
    res = await post('/api/resenas/aceptar', { codigo });
    assert.equal(res.status, 200);
    const cookie = res.headers.get('set-cookie')!;
    assert.match(cookie, new RegExp(`^${COOKIE}=[A-Za-z0-9_-]{43}; Path=/; Max-Age=\\d+; HttpOnly; Secure; SameSite=Lax$`));
    const sesion = { Cookie: cookie.split(';')[0] };

    res = await post('/api/resenas', { estacion: 'baqueira', nota: 9, nieve: 'polvo' }, sesion);
    assert.equal(res.status, 400);
    res = await post('/api/resenas', { estacion: 'baqueira', ...datos, comentario: 'Polvo arriba, <b>colas</b>' }, sesion);
    assert.equal(res.status, 200);
    const { resenas } = await res.json();
    assert.equal(resenas[0].comentario, 'Polvo arriba, <b>colas</b>', 'se guarda tal cual: la web lo escapa al pintarlo');
    assert.equal(resenas[0].mia, true);

    res = await fetch(`${base}/api/resenas`);
    const publico = await res.json();
    assert.equal(publico.resenas[0].nombre, 'Guillermo');
    assert.equal(publico.resenas[0].mia, false);
    assert.equal('numero' in publico.resenas[0], false, 'no sale el nº de invitación');
    res = await fetch(`${base}/api/resenas`, { headers: sesion });
    assert.deepEqual((await res.json()).yo, { nombre: 'Guillermo' });

    res = await post('/api/resenas/borrar', { estacion: 'baqueira' }, sesion);
    assert.equal(res.status, 200);
    res = await post('/api/resenas/borrar', { estacion: 'baqueira' }, sesion);
    assert.equal(res.status, 404);
    assert.equal((await fetch(`${base}/salud`)).status, 200);
  } finally {
    srv.close();
  }
});
