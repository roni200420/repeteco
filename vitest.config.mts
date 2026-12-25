import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      // No build quem resolve este nome é o Next, que recusa o arquivo se ele for parar no navegador.
      'server-only': 'next/dist/compiled/server-only/empty.js',
    },
  },
  test: { include: ['src/**/*.test.ts'] },
})
