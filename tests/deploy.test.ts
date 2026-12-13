import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { API_PATH, OPEN_METEO_ORIGIN, consulta } from '../src/lib/open-meteo.ts';

const nginx = readFileSync(new URL('../deploy/nginx.conf', import.meta.url), 'utf8');

test('nginx: /api/nieve hace la misma consulta a Open-Meteo que el código', () => {
  const host = new URL(OPEN_METEO_ORIGIN).host;
  const m = nginx.match(new RegExp(`location = ${API_PATH} \\{([\\s\\S]*?)\\n    \\}\\n`));
  assert.ok(m, `falta location = ${API_PATH}`);
  assert.ok(m[1].includes(`set $openmeteo ${host};`));
  assert.ok(m[1].includes(`proxy_pass https://$openmeteo${consulta()};`), 'la consulta de nginx no coincide con consulta(): actualízala');
  assert.ok(m[1].includes('proxy_pass_request_headers off;'), 'a Open-Meteo no le llega nada del visitante');
  assert.ok(m[1].includes('proxy_cache_valid 200 30m;'));
});

test('nginx: las reseñas van a la API y los enlaces de invitación no quedan en los logs', () => {
  assert.match(nginx, /access_log \/var\/log\/nginx\/access\.log sin_invitaciones;/);
  assert.equal(nginx.match(/^\s*server \{/gm)?.length, nginx.match(/access_log .* sin_invitaciones;/g)?.length, 'cada server con su access_log');
  assert.match(nginx, /"~\^\/i\/" "\/i\/\[oculto\]";/);
  assert.match(nginx, /location \^~ \/i\/ \{[\s\S]*?try_files \/invitacion\/index\.html =404;/);
  for (const loc of ['location = /api/resenas {', 'location ~ ^/api/resenas/(aceptar|borrar)$ {']) {
    const i = nginx.indexOf(loc);
    assert.ok(i > 0, `falta ${loc}`);
    const bloque = nginx.slice(i, nginx.indexOf('\n    }\n', i));
    assert.match(bloque, /set \$api dondeesquiamos-api:8081;/);
    assert.match(bloque, /limit_req zone=resenas_/);
    assert.match(bloque, /client_max_body_size \dk;/);
  }
});
