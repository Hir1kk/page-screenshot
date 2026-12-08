import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './src/manifest';

// Страницы, которых нет в manifest, подключаем явно. Для vitest это не нужно (иначе он путает точки входа с тестами).
const pages = process.env.VITEST ? undefined : { viewer: 'src/viewer/viewer.html', history: 'src/history/history.html' };

export default defineConfig({
  plugins: process.env.VITEST ? [] : [crx({ manifest })],
  build: { target: 'es2022', rollupOptions: { input: pages } },
  server: { port: 5173, strictPort: true, hmr: { port: 5173 } },
});
