import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const studioRoot = path.resolve(__dirname, '..', '..');

export default defineConfig({
  root: __dirname,
  publicDir: path.join(studioRoot, 'assets'),
  plugins: [react()],
  resolve: {
    alias: {
      '@ai3d/shared': path.join(studioRoot, 'packages/shared/src/index.ts'),
      '@ai3d/animation-engine': path.join(studioRoot, 'packages/animation-engine/src/index.ts'),
      '@ai3d/three-components': path.join(studioRoot, 'packages/three-components/src/index.ts'),
      '@ai3d/video-components': path.join(studioRoot, 'packages/video-components/src/index.tsx'),
      '@ai3d/utilities': path.join(studioRoot, 'packages/utilities/src/index.ts'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false,
    fs: {
      allow: [studioRoot],
    },
  },
  build: {
    outDir: path.join(__dirname, 'dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1800,
  },
});
