// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Dominio por decidir: hasta entonces, sin `site`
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
