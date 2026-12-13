/** Llamadas del navegador a la API de reseñas (api/server.ts, detrás de nginx) */
import type { DatosResena, Resena } from './resenas.ts';

export interface EstadoResenas {
  resenas: Resena[];
  /** El invitado de este navegador, o null */
  yo: { nombre: string } | null;
}

const json = (cuerpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify(cuerpo),
  credentials: 'same-origin',
});

export async function cargarResenas(): Promise<EstadoResenas> {
  const res = await fetch('/api/resenas', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Guarda la reseña de hoy; devuelve las reseñas ya actualizadas. Error con status si falla */
export async function guardarResena(estacion: string, datos: DatosResena): Promise<Resena[]> {
  const res = await fetch('/api/resenas', json({ estacion, ...datos }));
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return (await res.json()).resenas;
}

export async function borrarResena(estacion: string): Promise<void> {
  const res = await fetch('/api/resenas/borrar', json({ estacion }));
  if (!res.ok && res.status !== 404) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
}

/** Acepta la invitación del enlace; el nombre del invitado, o null si el enlace no vale */
export async function aceptarInvitacion(codigo: string): Promise<string | null> {
  const res = await fetch('/api/resenas/aceptar', json({ codigo }));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).nombre;
}
