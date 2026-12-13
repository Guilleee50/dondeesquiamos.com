/**
 * Iconos de línea (24×24, trazo de 1,8) como texto SVG: los usan los componentes Astro y las
 * partes que se pintan en el navegador (src/lib/vista.ts). Sin style="" (la CSP no lo deja).
 */
const TRAZOS = {
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  copo: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9 4l3 2 3-2M9 20l3-2 3 2M4 10.5l3.4-.5L6.2 6.9M20 13.5l-3.4.5 1.2 3.1M4 13.5l3.4.5-1.2 3.1M20 10.5l-3.4-.5 1.2-3.1"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  viento: '<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>',
  termometro: '<path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z"/><path d="M12 9v7"/>',
  escudo: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M12 8v5M12 16h.01"/>',
  montana: '<path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M7.4 10.8L9 12l1.6-1.4"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  esquiador: '<circle cx="15" cy="4" r="2"/><path d="M4 21l16-5M8 12l3-5 3 3 3 1M11 7l-1 6 4 2-1 4"/>',
  datos: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  externo: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
} as const;

export type Icono = keyof typeof TRAZOS;

/** `<svg>` del icono; `clase` para el tamaño (size-5...) y el color (hereda currentColor) */
export function icono(nombre: Icono, clase = 'size-5'): string {
  return `<svg class="${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[nombre]}</svg>`;
}
