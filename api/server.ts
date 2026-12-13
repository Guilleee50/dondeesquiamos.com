/**
 * API de reseñas de dondeesquiamos. Solo la ve el nginx de la web (red Docker interna, sin
 * salida a Internet); nginx decide qué rutas le llegan:
 *
 *   GET  /api/resenas          200 {resenas, yo}: las de los últimos 7 días (público) y, si la
 *                              cookie es de un invitado, {nombre}; si no, yo: null
 *   POST /api/resenas          {estacion, nota, nieve, comentario}: guarda la reseña de hoy de
 *                              este invitado en esa estación (la crea o la corrige). Solo con
 *                              sesión (401); 400 si algo no vale
 *   POST /api/resenas/borrar   {estacion}: borra la de hoy. Solo con sesión; 404 si no había
 *   POST /api/resenas/aceptar  {codigo}: enlace o código de invitación -> 200 {nombre} y cookie
 *                              de sesión; 404 si no vale (mal copiado, revocado o sin dispositivos)
 *   GET  /salud                healthcheck del contenedor
 *
 * Los POST solo se aceptan desde la propia web: JSON (otra web no puede mandarlo sin permiso
 * CORS, que no damos) y, si el navegador lo dice, Sec-Fetch-Site same-origin.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { abrir, aceptar, borrarResena, guardarResena, invitadoDeSesion, resenasRecientes } from './db.ts';
import { validarResena } from '../src/lib/resenas.ts';

export const COOKIE = '__Host-dq_sesion';
const COOKIE_MAX_AGE = 365 * 24 * 3600;
/** Un comentario de 280 caracteres con emojis y escapes JSON cabe de sobra */
const MAX_CUERPO = 4096;

export function leerCookie(cabecera: string | undefined, nombre: string): string | undefined {
  for (const parte of (cabecera ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nombre) return parte.slice(i + 1).trim();
  }
  return undefined;
}

function enviar(res: ServerResponse, estado: number, cuerpo?: unknown, cabeceras: Record<string, string> = {}) {
  const json = cuerpo === undefined ? '' : JSON.stringify(cuerpo);
  res.writeHead(estado, {
    'Cache-Control': 'no-store',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...cabeceras,
  });
  res.end(json);
}

/** POST de la propia web con JSON; si no, null */
async function leerJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  const sitio = req.headers['sec-fetch-site'];
  if (sitio !== undefined && sitio !== 'same-origin') return null;
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return null;
  let cuerpo = '';
  for await (const trozo of req) {
    cuerpo += trozo;
    if (cuerpo.length > MAX_CUERPO) return null;
  }
  try {
    const datos = JSON.parse(cuerpo || '{}');
    return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : null;
  } catch {
    return null;
  }
}

export function manejador(db: DatabaseSync) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const ruta = `${req.method} ${(req.url ?? '/').split('?')[0]}`;
      const token = leerCookie(req.headers.cookie, COOKIE);

      if (ruta === 'GET /api/resenas') {
        const yo = invitadoDeSesion(db, token);
        return enviar(res, 200, { resenas: resenasRecientes(db, yo?.numero ?? null), yo: yo ? { nombre: yo.nombre } : null });
      }

      if (ruta === 'POST /api/resenas/aceptar') {
        const datos = await leerJson(req);
        if (!datos) return enviar(res, 400, {});
        const r = aceptar(db, String(datos.codigo ?? ''), token);
        if (!r.ok) return enviar(res, 404, {});
        const cabeceras: Record<string, string> = {};
        if (r.token) cabeceras['Set-Cookie'] = `${COOKIE}=${r.token}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
        return enviar(res, 200, { nombre: r.invitado.nombre }, cabeceras);
      }

      if (ruta === 'POST /api/resenas' || ruta === 'POST /api/resenas/borrar') {
        const datos = await leerJson(req);
        if (!datos) return enviar(res, 400, {});
        const yo = invitadoDeSesion(db, token);
        if (!yo) return enviar(res, 401, {});
        const estacion = typeof datos.estacion === 'string' ? datos.estacion : '';
        if (ruta === 'POST /api/resenas/borrar') {
          return borrarResena(db, yo.numero, estacion) ? enviar(res, 200, {}) : enviar(res, 404, {});
        }
        const resena = validarResena(datos);
        if (!resena || !guardarResena(db, yo.numero, estacion, resena)) return enviar(res, 400, {});
        return enviar(res, 200, { resenas: resenasRecientes(db, yo.numero) });
      }

      if (ruta === 'GET /salud') {
        db.prepare('SELECT 1').get();
        return enviar(res, 200, 'ok');
      }

      return enviar(res, 404);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) enviar(res, 500);
      else res.end();
    }
  };
}

if (import.meta.main) {
  const db = abrir(process.env.RESENAS_DB ?? '/data/resenas.db');
  const puerto = Number(process.env.PORT ?? 8081);
  const servidor = createServer(manejador(db)).listen(puerto, () => console.log(`dondeesquiamos-api en :${puerto}`));
  // docker stop: cerrar limpio para no dejar la base de datos a medias
  for (const senal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(senal, () => servidor.close(() => (db.close(), process.exit(0))));
  }
}
