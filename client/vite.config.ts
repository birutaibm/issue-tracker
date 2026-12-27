import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@shared': path.resolve(import.meta.dirname, '../../src/shared'),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../dist/client',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-vue',
              test: /node_modules[\\/](?:vue(?:[\\/]|$)|@vue[\\/]|vue-router(?:[\\/]|$)|pinia(?:[\\/]|$))/,
            },
            {
              name: 'vendor-marked',
              test: /node_modules[\\/](?:marked(?:[\\/]|$)|dompurify(?:[\\/]|$))/,
            },
            {
              name: 'vendor-shiki',
              test: /node_modules[\\/](?:shiki(?:[\\/]|$)|@shiki[\\/])/,
            },
            {
              name: 'vendor-mermaid',
              test: /node_modules[\\/](?:mermaid(?:[\\/]|$)|@mermaid[\\/])/,
            },
          ],
        },
      },
    },
  },
});
