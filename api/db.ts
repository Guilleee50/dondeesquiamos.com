/**
 * Invitaciones, sesiones y reseñas del día, en SQLite (node:sqlite, sin dependencias). Mismo
 * esquema de invitaciones que los probadores de diademoto.com.
 *
 * - Una invitación es un enlace personal /i/<código> con el nombre que se enseña en sus reseñas.
 *   Se acepta con un botón en la página (no al abrir el enlace: las vistas previas de WhatsApp y
 *   compañía no gastan nada) en MAX_DISPOSITIVOS navegadores; cada uno recibe su sesión (cookie).
 * - Ni códigos ni sesiones se guardan en claro: solo su SHA-256. Si la base de datos se
 *   filtrara, no serviría para entrar. Por eso el enlace solo se ve al crear la invitación.
 * - Reseñas: una por invitación, estación y día (hora de Madrid); solo del día de hoy, que
 *   decide el servidor. Se pueden corregir o borrar ese día. Se guardan todas (para comparar
 *   con la nota de la previsión); la web enseña las de los últimos DIAS_VISIBLES días.
 * - Nada más: ni IP, ni navegador, ni email.
 *
 * Sin WAL a propósito: la copia de seguridad abre la base en solo lectura y con WAL podría
 * fallar si nadie la tiene abierta.
 */
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { estacionPorId } from '../src/lib/estaciones.ts';
import { hoyMadrid, sumarDias } from '../src/lib/fechas.ts';
import { DIAS_VISIBLES, type DatosResena, type Resena } from '../src/lib/resenas.ts';

export const MAX_DISPOSITIVOS = 3;

/** Código de invitación: 16 bytes aleatorios en base64url (22 caracteres) */
export const CODIGO_RE = /^[A-Za-z0-9_-]{22}$/;
/** Sesión: 32 bytes aleatorios en base64url (43 caracteres) */
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
/** Nombre que se enseña: letras (con tildes), espacios, guion y apóstrofo; hasta 30 */
export const NOMBRE_RE = /^[\p{L}][\p{L} '’-]{0,29}$/u;

export interface Invitado {
  numero: number;
  nombre: string;
}

export interface FilaInvitacion extends Invitado {
  creada: string;
  revocada: string | null;
  dispositivos: number;
  resenas: number;
  ultima_visita: string | null;
}

export type Aceptar = { ok: true; token: string | null; invitado: Invitado } | { ok: false };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const ahora = () => new Date().toISOString();

export function abrir(ruta: string): DatabaseSync {
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS invitaciones (
      numero      INTEGER PRIMARY KEY,
      codigo_hash TEXT NOT NULL UNIQUE,
      nombre      TEXT NOT NULL,
      creada      TEXT NOT NULL,
      revocada    TEXT
    );
    CREATE TABLE IF NOT EXISTS sesiones (
      token_hash TEXT PRIMARY KEY,
      numero     INTEGER NOT NULL REFERENCES invitaciones(numero) ON DELETE CASCADE,
      creada     TEXT NOT NULL,
      vista      TEXT NOT NULL  -- último día (AAAA-MM-DD) que se usó
    );
    CREATE TABLE IF NOT EXISTS resenas (
      id         INTEGER PRIMARY KEY,
      numero     INTEGER NOT NULL REFERENCES invitaciones(numero),
      estacion   TEXT NOT NULL,      -- id de src/lib/estaciones.ts
      fecha      TEXT NOT NULL,      -- AAAA-MM-DD, hora de Madrid
      nota       INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
      nieve      TEXT NOT NULL,      -- clave de NIEVES (src/lib/resenas.ts)
      comentario TEXT NOT NULL DEFAULT '',
      creada     TEXT NOT NULL,
      editada    TEXT,
      UNIQUE (numero, estacion, fecha)
    );
    CREATE INDEX IF NOT EXISTS resenas_fecha ON resenas (fecha);
  `);
  return db;
}

export function crearInvitacion(db: DatabaseSync, nombre: string): { numero: number; codigo: string } {
  const limpio = nombre.trim().replace(/\s+/g, ' ');
  if (!NOMBRE_RE.test(limpio)) throw new Error(`Nombre no válido: «${nombre}» (solo letras, hasta 30)`);
  const codigo = randomBytes(16).toString('base64url');
  const { lastInsertRowid } = db
    .prepare('INSERT INTO invitaciones (codigo_hash, nombre, creada) VALUES (?, ?, ?)')
    .run(sha256(codigo), limpio, ahora());
  return { numero: Number(lastInsertRowid), codigo };
}

/** El invitado de una sesión, o null si no existe o su invitación está revocada */
export function invitadoDeSesion(db: DatabaseSync, token: string | undefined, hoy = hoyMadrid()): Invitado | null {
  if (!token || !TOKEN_RE.test(token)) return null;
  const hash = sha256(token);
  const fila = db
    .prepare(
      `SELECT i.numero, i.nombre FROM sesiones s JOIN invitaciones i USING (numero)
       WHERE s.token_hash = ? AND i.revocada IS NULL`,
    )
    .get(hash) as Invitado | undefined;
  if (!fila) return null;
  db.prepare('UPDATE sesiones SET vista = ? WHERE token_hash = ? AND vista <> ?').run(hoy, hash, hoy);
  return { numero: fila.numero, nombre: fila.nombre };
}

/**
 * Aceptar una invitación (el enlace entero o solo el código). Si el navegador ya tiene sesión
 * de esa misma invitación, no gasta otro dispositivo (token null: se queda la cookie que tiene).
 */
export function aceptar(db: DatabaseSync, entrada: string, tokenActual: string | undefined): Aceptar {
  let codigo = entrada.trim();
  const enlace = codigo.match(/\/i\/([A-Za-z0-9_-]+)/);
  if (enlace) codigo = enlace[1];
  if (!CODIGO_RE.test(codigo)) return { ok: false };
  const inv = db
    .prepare('SELECT numero, nombre FROM invitaciones WHERE codigo_hash = ? AND revocada IS NULL')
    .get(sha256(codigo)) as Invitado | undefined;
  if (!inv) return { ok: false };
  const invitado = { numero: inv.numero, nombre: inv.nombre };

  if (invitadoDeSesion(db, tokenActual)?.numero === inv.numero) return { ok: true, token: null, invitado };

  const { n } = db.prepare('SELECT count(*) AS n FROM sesiones WHERE numero = ?').get(inv.numero) as { n: number };
  if (n >= MAX_DISPOSITIVOS) return { ok: false };

  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sesiones (token_hash, numero, creada, vista) VALUES (?, ?, ?, ?)').run(
    sha256(token),
    inv.numero,
    ahora(),
    hoyMadrid(),
  );
  return { ok: true, token, invitado };
}

/** Anula la invitación y cierra sus sesiones (sus reseñas se quedan). false si no había */
export function revocar(db: DatabaseSync, numero: number): boolean {
  const { changes } = db
    .prepare('UPDATE invitaciones SET revocada = ? WHERE numero = ? AND revocada IS NULL')
    .run(ahora(), numero);
  db.prepare('DELETE FROM sesiones WHERE numero = ?').run(numero);
  return Number(changes) > 0;
}

export function listaInvitaciones(db: DatabaseSync): FilaInvitacion[] {
  return db
    .prepare(
      `SELECT i.numero, i.nombre, i.creada, i.revocada,
              (SELECT count(*) FROM sesiones s WHERE s.numero = i.numero) AS dispositivos,
              (SELECT count(*) FROM resenas r WHERE r.numero = i.numero) AS resenas,
              (SELECT max(vista) FROM sesiones s WHERE s.numero = i.numero) AS ultima_visita
       FROM invitaciones i ORDER BY i.numero`,
    )
    .all() as unknown as FilaInvitacion[];
}

/**
 * Guarda la reseña de hoy de este invitado en esta estación (la crea o la corrige).
 * false si la estación no existe.
 */
export function guardarResena(db: DatabaseSync, numero: number, estacion: string, datos: DatosResena, hoy = hoyMadrid()): boolean {
  if (!estacionPorId(estacion)) return false;
  db.prepare(
    `INSERT INTO resenas (numero, estacion, fecha, nota, nieve, comentario, creada) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (numero, estacion, fecha) DO UPDATE SET
       nota = excluded.nota, nieve = excluded.nieve, comentario = excluded.comentario, editada = excluded.creada`,
  ).run(numero, estacion, hoy, datos.nota, datos.nieve, datos.comentario, ahora());
  return true;
}

/** Borra la reseña de hoy de este invitado en esta estación. false si no había */
export function borrarResena(db: DatabaseSync, numero: number, estacion: string, hoy = hoyMadrid()): boolean {
  const { changes } = db
    .prepare('DELETE FROM resenas WHERE numero = ? AND estacion = ? AND fecha = ?')
    .run(numero, estacion, hoy);
  return Number(changes) > 0;
}

/**
 * Reseñas de los últimos DIAS_VISIBLES días (todas las estaciones), de la más nueva a la más
 * vieja. `numero`: el invitado que pregunta, para marcar las suyas. Las de invitaciones
 * revocadas no se enseñan (se guardan igual).
 */
export function resenasRecientes(db: DatabaseSync, numero: number | null, hoy = hoyMadrid()): Resena[] {
  const filas = db
    .prepare(
      `SELECT r.id, r.estacion, r.fecha, r.nota, r.nieve, r.comentario, r.numero, i.nombre
       FROM resenas r JOIN invitaciones i USING (numero)
       WHERE r.fecha BETWEEN ? AND ? AND i.revocada IS NULL
       ORDER BY r.fecha DESC, coalesce(r.editada, r.creada) DESC
       LIMIT 500`,
    )
    .all(sumarDias(hoy, -(DIAS_VISIBLES - 1)), hoy) as unknown as (Omit<Resena, 'mia'> & { numero: number })[];
  return filas.map(({ numero: n, ...r }) => ({ ...r, mia: n === numero }));
}
