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
