import type { Nota } from './nota.ts';

/** Clases completas (Tailwind solo genera las que ve escritas enteras) */
export const CLASE_NOTA: Record<Nota, string> = {
  1: 'bg-nota-1 text-nota-fg-1',
  2: 'bg-nota-2 text-nota-fg-2',
  3: 'bg-nota-3 text-nota-fg-3',
  4: 'bg-nota-4 text-nota-fg-4',
  5: 'bg-nota-5 text-nota-fg-5',
};
