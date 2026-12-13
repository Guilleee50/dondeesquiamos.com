/**
 * Gestión de invitaciones y reseñas desde el servidor (dentro del contenedor dondeesquiamos-api):
 *
 *   node cli.ts crear <nombre>      nueva invitación; enseña el enlace (solo esta vez). El nombre
 *                                   es el que sale en sus reseñas
 *   node cli.ts lista               invitaciones, dispositivos, reseñas y última visita
 *   node cli.ts revocar <nº>        anula la invitación y cierra sus sesiones; sus reseñas dejan
 *                                   de verse (se guardan)
 *   node cli.ts resenas             las reseñas de los últimos 7 días, con su nº
 *   node cli.ts borrar-resena <nº>  borra una reseña (por si alguna no debe estar)
 *
 * En el servidor hay un atajo: ~/homelab/dondeesquiamos/invitar.sh (repo homelab).
 */
import { MAX_DISPOSITIVOS, abrir, crearInvitacion, listaInvitaciones, resenasRecientes, revocar } from './db.ts';
import { NIEVES } from '../src/lib/resenas.ts';

const SITIO = 'https://dondeesquiamos.com';
const db = abrir(process.env.RESENAS_DB ?? '/data/resenas.db');
const [orden, ...args] = process.argv.slice(2);

function fallar(msg: string): never {
  console.error(msg);
  process.exit(1);
}

function numero(): number {
  const n = Number(args[0]);
  if (!Number.isInteger(n) || n < 1) fallar(`Uso: ${orden} <nº>`);
  return n;
}

switch (orden) {
  case 'crear': {
    const nombre = args.join(' ');
    if (!nombre) fallar('Uso: crear <nombre>');
    try {
      const { numero: n, codigo } = crearInvitacion(db, nombre);
      console.log(`Invitación nº ${n} para ${nombre.trim()}:\n\n  ${SITIO}/i/${codigo}\n`);
      console.log(`Vale para ${MAX_DISPOSITIVOS} dispositivos. Guárdalo ahora: no se puede volver a ver.`);
    } catch (err) {
      fallar((err as Error).message);
    }
    break;
  }
  case 'lista': {
    const filas = listaInvitaciones(db);
    if (filas.length === 0) console.log('Todavía no hay invitaciones.');
    for (const r of filas) {
      const estado = r.revocada ? `revocada el ${r.revocada.slice(0, 10)}` : `${r.dispositivos}/${MAX_DISPOSITIVOS} dispositivos`;
      const visita = r.ultima_visita ? `última visita ${r.ultima_visita}` : 'sin usar';
      console.log(
        `nº ${String(r.numero).padStart(3)}  ${r.nombre.padEnd(16)} creada ${r.creada.slice(0, 10)}  ${estado}  ${r.resenas} reseñas` +
          (r.revocada ? '' : `  ${visita}`),
      );
    }
    break;
  }
  case 'revocar': {
    const n = numero();
    console.log(revocar(db, n) ? `Invitación nº ${n} revocada.` : `No hay ninguna invitación nº ${n} activa.`);
    break;
  }
  case 'resenas': {
    const filas = resenasRecientes(db, null);
    if (filas.length === 0) console.log('No hay reseñas de los últimos 7 días.');
    for (const r of filas) {
      const comentario = r.comentario ? `  «${r.comentario.replace(/\s+/g, ' ')}»` : '';
      console.log(`nº ${String(r.id).padStart(4)}  ${r.fecha}  ${r.estacion.padEnd(16)} ${r.nombre.padEnd(12)} ${r.nota}/5 ${NIEVES[r.nieve]}${comentario}`);
    }
    break;
  }
  case 'borrar-resena': {
    const n = numero();
    const { changes } = db.prepare('DELETE FROM resenas WHERE id = ?').run(n);
    console.log(Number(changes) > 0 ? `Reseña nº ${n} borrada.` : `No hay ninguna reseña nº ${n}.`);
    break;
  }
  default:
    fallar('Uso: crear <nombre> | lista | revocar <nº> | resenas | borrar-resena <nº>');
}
db.close();
