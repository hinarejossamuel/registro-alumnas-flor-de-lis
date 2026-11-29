/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En GitHub Pages la app vive en /registro-alumnas-flor-de-lis/. En local, en la raíz.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/registro-alumnas-flor-de-lis/' : '/',
  plugins: [react()],
  server: { port: 5173 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}));
