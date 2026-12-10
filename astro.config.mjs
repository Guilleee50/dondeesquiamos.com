// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://dondeesquiamos.com',
  // Astro 7 quita por defecto los espacios entre elementos seguidos («<b>a</b> <i>b</i>» → «ab»):
  // con true se comprime como en Astro 6, sin juntar palabras
  compressHTML: true,
  build: {
    // CSS siempre en archivo aparte: la CSP de nginx solo permite estilos propios
    inlineStylesheets: 'never',
  },
  vite: {
    plugins: [tailwindcss()],
    // Nada incrustado en el HTML: la CSP solo permite archivos propios
    build: { assetsInlineLimit: 0 },
  },
});
