import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const studioRoot = path.resolve(__dirname, '..', '..');

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  resolve: {
    alias: {
      '@ai3d/shared': path.join(studioRoot, 'packages/shared/src/index.ts'),
      '@ai3d/utilities': path.join(studioRoot, 'packages/utilities/src/index.ts'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 4171,
    proxy: {
      '/api': 'http://127.0.0.1:4170',
      '/media': 'http://127.0.0.1:4170',
    },
  },
  build: {
    outDir: path.join(__dirname, 'dist'),
    emptyOutDir: true,
  },
});
