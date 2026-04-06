/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/arxiv-atlas/',
  plugins: [react()],
  test: {
    globals: true,
    setupFiles: ['./tests/setup.ts'],
  },
})
